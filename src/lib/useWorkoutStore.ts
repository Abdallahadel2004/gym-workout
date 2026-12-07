import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import type { AppState } from '../types.ts';
import { loadState, saveState, STORAGE_KEY } from './gym.ts';
import { supabase, syncWorkoutHistory } from './supabase.ts';
import {
  acceptCloudHistory,
  applyPendingHistory,
  clearWorkoutChanges,
  combineSessionChanges,
  pendingSessionChanges,
  readWorkoutChanges,
  stageSessionChanges,
  storeWorkoutChanges,
  workoutOutboxPrefix,
} from './workoutHistory.ts';
import type { SessionChange, WorkoutCache } from './workoutHistory.ts';

function readOutbox(key: string) {
  try {
    return readWorkoutChanges(window.localStorage, key);
  } catch {
    return [];
  }
}

function loadCache(key: string, userId?: string): WorkoutCache {
  const state = loadState(key);
  if (userId) state.sessions = applyPendingHistory(state.sessions, readOutbox(key).map(({ change }) => change));
  return { state, pendingIds: [], revision: 0 };
}

export function useWorkoutStore(userId?: string) {
  const key = userId ? `${STORAGE_KEY}:${userId}` : STORAGE_KEY;
  const [cache, setCache] = useState(() => loadCache(key, userId));
  const [locallySaved, setLocallySaved] = useState(true);
  const [syncStatus, setSyncStatus] = useState<'device' | 'syncing' | 'synced' | 'offline' | 'error' | 'setup'>(
    userId ? 'syncing' : 'device',
  );
  const [refresh, setRefresh] = useState(0);
  const retrySync = useCallback(() => setRefresh((value) => value + 1), []);
  const latest = useRef(cache);
  const written = useRef(new Map<string, SessionChange['session']>());

  const setState: Dispatch<SetStateAction<AppState>> = useCallback((update) => {
    setCache((current) => {
      const state = typeof update === 'function' ? update(current.state) : update;
      if (state === current.state) return current;
      return userId ? stageSessionChanges(current, state) : { ...current, state };
    });
  }, [userId]);

  useLayoutEffect(() => {
    latest.current = cache;
    let pendingSaved = true;
    if (userId && cache.pendingIds.length > 0) {
      const changes = pendingSessionChanges(cache).filter(({ id, session }) => written.current.get(id) !== session);
      try {
        if (changes.length > 0) storeWorkoutChanges(window.localStorage, key, changes);
        for (const { id, session } of changes) written.current.set(id, session);
      } catch {
        pendingSaved = false;
      }
    } else {
      written.current.clear();
    }
    setLocallySaved(saveState(cache.state, key) && pendingSaved);
  }, [cache, key, userId]);

  useEffect(() => {
    if (!userId) return;
    const onVisible = () => {
      if (document.visibilityState === 'visible') retrySync();
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key?.startsWith(workoutOutboxPrefix(key)) && event.newValue !== null) retrySync();
    };
    window.addEventListener('online', retrySync);
    window.addEventListener('offline', retrySync);
    window.addEventListener('storage', onStorage);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('online', retrySync);
      window.removeEventListener('offline', retrySync);
      window.removeEventListener('storage', onStorage);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [key, retrySync, userId]);

  useEffect(() => {
    if (!supabase || !userId) return;
    if (!navigator.onLine) {
      setSyncStatus('offline');
      return;
    }

    const request = new AbortController();
    const snapshot = latest.current;
    const outbox = readOutbox(key);
    const pending = combineSessionChanges([
      ...outbox.map(({ change }) => change),
      ...pendingSessionChanges(snapshot),
    ]);
    setSyncStatus('syncing');
    void syncWorkoutHistory(supabase, userId, pending, request.signal)
      .then((sessions) => {
        if (request.signal.aborted) return;
        if (outbox.length > 0) {
          try {
            clearWorkoutChanges(window.localStorage, outbox);
          } catch {
            // A saved change is safe to send again if the local entry remains.
          }
        }
        setCache((current) => acceptCloudHistory(current, snapshot.revision, sessions));
        if (latest.current.revision === snapshot.revision) setSyncStatus('synced');
      })
      .catch((error: unknown) => {
        if (request.signal.aborted) return;
        const missingTable = (error as { code?: string } | null)?.code === 'PGRST205';
        setSyncStatus(missingTable ? 'setup' : 'error');
      });
    return () => request.abort();
  }, [cache.revision, key, refresh, userId]);

  return { state: cache.state, setState, syncStatus, retrySync, locallySaved };
}
