import type { AppState, CompletedSession } from '../types.ts';

export interface WorkoutCache {
  state: AppState;
  pendingIds: string[];
  revision: number;
}

export interface SessionChange {
  id: string;
  session: CompletedSession | null;
}

interface StoredWorkoutChange {
  key: string;
  value: string;
  change: SessionChange;
}

export function workoutOutboxPrefix(key: string): string {
  return `${key}:pending:`;
}

export function storeWorkoutChanges(storage: Pick<Storage, 'setItem'>, key: string, changes: readonly SessionChange[]) {
  for (const change of changes) {
    const operation = change.session === null ? 'delete' : 'save';
    storage.setItem(`${workoutOutboxPrefix(key)}${operation}:${change.id}`, JSON.stringify(change));
  }
}

export function readWorkoutChanges(storage: Pick<Storage, 'length' | 'getItem' | 'key'>, key: string): StoredWorkoutChange[] {
  const entries: StoredWorkoutChange[] = [];
  const prefix = workoutOutboxPrefix(key);
  for (let index = 0; index < storage.length; index += 1) {
    const entryKey = storage.key(index);
    if (!entryKey?.startsWith(prefix)) continue;
    const value = storage.getItem(entryKey);
    if (value === null) continue;
    try {
      const change = JSON.parse(value) as SessionChange;
      if (typeof change?.id === 'string' &&
        (change.session === null || (change.session?.id === change.id && Array.isArray(change.session.exercises)))) {
        entries.push({ key: entryKey, value, change });
      }
    } catch {
      // An invalid entry must not prevent the remaining workouts from syncing.
    }
  }
  return entries;
}

export function clearWorkoutChanges(storage: Pick<Storage, 'getItem' | 'removeItem'>, entries: readonly StoredWorkoutChange[]) {
  for (const { key, value } of entries) {
    if (storage.getItem(key) === value) storage.removeItem(key);
  }
}

export function combineSessionChanges(changes: readonly SessionChange[]): SessionChange[] {
  const byId = new Map<string, SessionChange>();
  for (const change of changes) {
    if (!byId.has(change.id) || change.session === null) byId.set(change.id, change);
  }
  return [...byId.values()];
}

export function applyPendingHistory(sessions: readonly CompletedSession[], changes: readonly SessionChange[]): CompletedSession[] {
  const byId = new Map(sessions.map((session) => [session.id, session]));
  for (const change of combineSessionChanges(changes)) {
    if (change.session === null) byId.delete(change.id);
    else if (!byId.has(change.id)) byId.set(change.id, change.session);
  }
  return [...byId.values()];
}

export function stageSessionChanges(cache: WorkoutCache, state: AppState): WorkoutCache {
  if (state.sessions === cache.state.sessions) return { ...cache, state };

  const before = new Set(cache.state.sessions.map(({ id }) => id));
  const after = new Set(state.sessions.map(({ id }) => id));
  const changed = [
    ...[...after].filter((id) => !before.has(id)),
    ...[...before].filter((id) => !after.has(id)),
  ];

  if (changed.length === 0) return { ...cache, state };
  return {
    state,
    pendingIds: [...new Set([...cache.pendingIds, ...changed])],
    revision: cache.revision + 1,
  };
}

export function pendingSessionChanges(cache: WorkoutCache): SessionChange[] {
  const sessionsById = new Map(cache.state.sessions.map((session) => [session.id, session]));
  return cache.pendingIds.map((id) => ({ id, session: sessionsById.get(id) ?? null }));
}

export function acceptCloudHistory(
  cache: WorkoutCache,
  syncedRevision: number,
  sessions: CompletedSession[],
): WorkoutCache {
  if (cache.revision !== syncedRevision) return cache;
  return { ...cache, state: { ...cache.state, sessions }, pendingIds: [] };
}

export function mergeSessionHistory(
  current: readonly CompletedSession[],
  imported: readonly CompletedSession[],
): CompletedSession[] {
  const byId = new Map(current.map((session) => [session.id, session]));
  for (const session of imported) {
    if (!byId.has(session.id)) byId.set(session.id, session);
  }
  return [...byId.values()];
}
