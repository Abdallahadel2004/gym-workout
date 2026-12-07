import { useEffect, useMemo, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  BarChart2,
  Bookmark,
  Download,
  Dumbbell,
  Pause,
  Play,
  Settings,
  Timer,
  Upload,
  X,
} from 'lucide-react';
import rawExercises from './data/exercises.json';
import { ActiveSessionView } from './components/ActiveSessionView.tsx';
import { CatalogView } from './components/CatalogView.tsx';
import { CloudSettings } from './components/CloudSettings.tsx';
import { ExerciseDetailModal } from './components/ExerciseDetailModal.tsx';
import { SplitsView } from './components/SplitsView.tsx';
import { StatsView } from './components/StatsView.tsx';
import { WorkoutBuilderModal } from './components/WorkoutBuilderModal.tsx';
import {
  addOrUpdateExerciseInSession,
  createId,
  formatClock,
  getHistoricalBestByExercise,
  getLastPerformanceByExercise,
  getSessionElapsedMs,
  loadState,
  parseBackupJson,
  pauseSession,
  playRestChime,
  resumeSession,
  saveSessionAsRoutine,
  startEmptySession,
  startSessionFromRoutine,
  todayIsoDate,
} from './lib/gym.ts';
import { supabase } from './lib/supabase.ts';
import { useWorkoutStore } from './lib/useWorkoutStore.ts';
import { mergeSessionHistory } from './lib/workoutHistory.ts';
import type {
  ActiveSession,
  CompletedSession,
  Exercise,
  Unit,
  WorkoutRoutine,
} from './types.ts';

type Tab = 'catalog' | 'session' | 'splits' | 'stats';

const EXERCISES: Exercise[] = rawExercises as Exercise[];

export function App() {
  const [account, setAccount] = useState<Session | null | undefined>(supabase ? undefined : null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    const subscription = supabase?.auth.onAuthStateChange((_event, session) => setAccount(session));
    return () => subscription?.data.subscription.unsubscribe();
  }, []);

  if (account === undefined) return <main className="main-area" role="status">Loading Ironlog…</main>;

  return (
    <WorkoutApp
      key={account?.user.id ?? 'device'}
      user={account?.user}
      settingsOpen={settingsOpen}
      setSettingsOpen={setSettingsOpen}
    />
  );
}

function WorkoutApp({ user, settingsOpen, setSettingsOpen }: {
  user: Session['user'] | undefined;
  settingsOpen: boolean;
  setSettingsOpen: React.Dispatch<React.SetStateAction<boolean>>;
}) {
  const { state, setState, syncStatus, retrySync, locallySaved } = useWorkoutStore(user?.id);
  const [tab, setTab] = useState<Tab>('catalog');
  const [now, setNow] = useState(() => Date.now());

  const [inspectedExercise, setInspectedExercise] = useState<Exercise | null>(
    null,
  );
  const [builderState, setBuilderState] = useState<{
    open: boolean;
    routine: WorkoutRoutine | null;
    initialExerciseId?: string;
  }>({ open: false, routine: null });
  const [backupFeedback, setBackupFeedback] = useState<{
    kind: 'ok' | 'err';
    text: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const exercisesById = useMemo(
    () => new Map(EXERCISES.map((ex) => [ex.id, ex])),
    [],
  );

  const deviceSessions = useMemo(() => user ? loadState().sessions : [], [user?.id]);
  const [deviceHistoryImported, setDeviceHistoryImported] = useState(false);
  const legacySessionCount = deviceHistoryImported ? 0 :
    mergeSessionHistory(state.sessions, deviceSessions).length - state.sessions.length;

  // Live ticker when active session timer or rest countdown is running.
  const hasRunningClock =
    state.activeSession?.runningSince != null ||
    state.activeSession?.restEndsAt != null;

  useEffect(() => {
    if (!hasRunningClock) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 500);
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        setNow(Date.now());
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [hasRunningClock]);

  // Chime once and clear restEndsAt when countdown completes.
  useEffect(() => {
    const restEndsAt = state.activeSession?.restEndsAt;
    if (restEndsAt != null && now >= restEndsAt) {
      playRestChime();
      setState((prev) =>
        prev.activeSession
          ? { ...prev, activeSession: { ...prev.activeSession, restEndsAt: null } }
          : prev,
      );
    }
  }, [state.activeSession?.restEndsAt, now, setState]);

  const lastPerformance = useMemo(
    () => getLastPerformanceByExercise(state.sessions),
    [state.sessions],
  );

  const historyBestMap = useMemo(
    () => getHistoricalBestByExercise(state.sessions),
    [state.sessions],
  );

  const handleSaveMachineNote = (exerciseId: string, note: string) => {
    setState((prev) => ({
      ...prev,
      machineNotes: {
        ...prev.machineNotes,
        [exerciseId]: note,
      },
    }));
  };

  const handleSetExerciseInSession = (
    exercise: Exercise,
    targetSets: number,
  ) => {
    const t = Date.now();
    const prevSets = lastPerformance.get(exercise.id);
    setState((prev) => ({
      ...prev,
      activeSession: addOrUpdateExerciseInSession(
        prev.activeSession,
        exercise,
        targetSets,
        prevSets,
        t,
      ),
    }));
  };

  const handleStartRoutine = (routine: WorkoutRoutine) => {
    const t = Date.now();
    setNow(t);
    setState((prev) => ({
      ...prev,
      activeSession: startSessionFromRoutine(routine, t),
    }));
    setTab('session');
  };

  const handleStartEmpty = () => {
    const t = Date.now();
    setNow(t);
    setState((prev) => ({
      ...prev,
      activeSession: startEmptySession('My session', 'Full body', t),
    }));
    setTab('session');
  };

  const handleUpdateSession = (
    updater: (prev: ActiveSession) => ActiveSession,
  ) => {
    setState((prev) =>
      prev.activeSession
        ? { ...prev, activeSession: updater(prev.activeSession) }
        : prev,
    );
  };

  const handleSaveSessionAsSplit = () => {
    setState((prev) => {
      if (!prev.activeSession || prev.activeSession.exercises.length === 0) {
        return prev;
      }
      const routine = saveSessionAsRoutine(prev.activeSession);
      return {
        ...prev,
        routines: [routine, ...prev.routines],
      };
    });
  };

  const handleFinishSession = () => {
    const t = Date.now();
    setState((prev) => {
      const active = prev.activeSession;
      if (!active) return prev;
      const durationMs = getSessionElapsedMs(active, t);
      const finishedIso = new Date(t).toISOString();
      const completed: CompletedSession = {
        id: active.id,
        routineId: active.routineId,
        name: active.name,
        focus: active.focus,
        startedAt: active.startedAt,
        finishedAt: finishedIso,
        durationMs,
        exercises: active.exercises,
      };
      const nextRoutines = active.routineId
        ? prev.routines.map((r) =>
            r.id === active.routineId
              ? { ...r, lastPerformedAt: finishedIso }
              : r,
          )
        : prev.routines;
      return {
        ...prev,
        routines: nextRoutines,
        sessions: [...prev.sessions, completed],
        activeSession: null,
      };
    });
    setTab('stats');
  };

  const handleDiscardSession = () => {
    setState((prev) => ({ ...prev, activeSession: null }));
    setTab('catalog');
  };

  const handleSaveRoutine = (
    saved: WorkoutRoutine,
    startImmediately: boolean,
  ) => {
    const t = Date.now();
    setState((prev) => {
      const exists = prev.routines.some((r) => r.id === saved.id);
      const nextRoutines = exists
        ? prev.routines.map((r) => (r.id === saved.id ? saved : r))
        : [saved, ...prev.routines];
      return {
        ...prev,
        routines: nextRoutines,
        activeSession: startImmediately
          ? startSessionFromRoutine(saved, t)
          : prev.activeSession,
      };
    });
    setBuilderState({ open: false, routine: null });
    if (startImmediately) {
      setNow(t);
      setTab('session');
    }
  };

  const handleDuplicateRoutine = (routine: WorkoutRoutine) => {
    const copy: WorkoutRoutine = {
      ...routine,
      id: createId('routine'),
      name: `${routine.name} copy`,
      lastPerformedAt: undefined,
      exercises: routine.exercises.map((ex) => ({
        ...ex,
        id: createId('rex'),
        sets: ex.sets.map((s) => ({ ...s, id: createId('set') })),
      })),
    };
    setState((prev) => ({ ...prev, routines: [copy, ...prev.routines] }));
  };

  const handleDeleteRoutine = (routineId: string) => {
    setState((prev) => ({
      ...prev,
      routines: prev.routines.filter((r) => r.id !== routineId),
    }));
  };

  const handleAddExerciseToRoutine = (routineId: string, exerciseId: string) => {
    setState((prev) => ({
      ...prev,
      routines: prev.routines.map((r) =>
        r.id !== routineId
          ? r
          : {
              ...r,
              exercises: [
                ...r.exercises,
                {
                  id: createId('rex'),
                  exerciseId,
                  sets: [
                    { id: createId('set'), weightKg: 20, reps: 10 },
                    { id: createId('set'), weightKg: 20, reps: 10 },
                    { id: createId('set'), weightKg: 20, reps: 10 },
                  ],
                },
              ],
            },
      ),
    }));
  };

  const handleExportBackup = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ironlog-backup-${todayIsoDate()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupFeedback({ kind: 'ok', text: 'Backup downloaded' });
  };

  const handleImportBackup = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const imported = parseBackupJson(text);
      setState((prev) => user
        ? { ...imported, sessions: mergeSessionHistory(prev.sessions, imported.sessions) }
        : imported,
      );
      setBackupFeedback({
        kind: 'ok',
        text: `Imported ${imported.routines.length} splits and ${imported.sessions.length} sessions`,
      });
    } catch (err) {
      setBackupFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Invalid backup file',
      });
    }
  };

  const activeSession = state.activeSession;
  const activeElapsed = activeSession
    ? getSessionElapsedMs(activeSession, now)
    : 0;
  const isClockRunning = activeSession?.runningSince != null;
  const activeExerciseCount = activeSession?.exercises.length ?? 0;
  const activeSetCount =
    activeSession?.exercises.reduce((sum, ex) => sum + ex.sets.length, 0) ?? 0;

  const sessionBadge = activeSession
    ? isClockRunning || activeElapsed > 0
      ? formatClock(activeElapsed)
      : String(activeExerciseCount)
    : undefined;

  const inspectedSetCount =
    inspectedExercise && activeSession
      ? (activeSession.exercises.find(
          (e) => e.exerciseId === inspectedExercise.id,
        )?.sets.length ?? 0)
      : 0;

  const navItems: Array<{
    id: Tab;
    label: string;
    icon: typeof Dumbbell;
    badge?: string;
  }> = [
    { id: 'catalog', label: 'Workouts', icon: Dumbbell },
    {
      id: 'session',
      label: 'My session',
      icon: Timer,
      badge: sessionBadge,
    },
    {
      id: 'splits',
      label: 'My splits',
      icon: Bookmark,
      badge: state.routines.length > 0 ? String(state.routines.length) : undefined,
    },
    { id: 'stats', label: 'Stats', icon: BarChart2 },
  ];

  return (
    <div className="app-shell">
      {/* Desktop Sidebar */}
      <aside className="sidebar">
        <div>
          <div className="brand-row">
            <img src="/icon.svg" alt="" className="brand-mark" />
            <span className="brand-name">Ironlog</span>
          </div>

          <nav className="sidebar-nav" aria-label="Primary navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`sidebar-link ${tab === item.id ? 'is-active' : ''}`}
                  onClick={() => setTab(item.id)}
                >
                  <Icon size={18} strokeWidth={1.5} />
                  <span>{item.label}</span>
                  {item.badge && (
                    <span
                      className={`sidebar-link-badge ${
                        item.id === 'splits' ? 'is-muted' : ''
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <button
          type="button"
          className="sidebar-link"
          onClick={() => setSettingsOpen((prev) => !prev)}
        >
          <Settings size={18} strokeWidth={1.5} />
          <span>Settings & backup</span>
          <span className="sidebar-link-badge is-muted">
            {state.settings.unit}
          </span>
        </button>
      </aside>

      {/* Mobile Top Bar */}
      <header className="mobile-topbar">
        <div className="brand-row">
          <img src="/icon.svg" alt="" className="brand-mark" />
          <span className="brand-name">Ironlog</span>
        </div>

        <div className="row-wrap" style={{ gap: 8 }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm mono"
            onClick={() =>
              setState((prev) => ({
                ...prev,
                settings: {
                  ...prev.settings,
                  unit: prev.settings.unit === 'kg' ? 'lb' : 'kg',
                },
              }))
            }
          >
            {state.settings.unit}
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            aria-label="Open settings and backup"
            onClick={() => setSettingsOpen((prev) => !prev)}
          >
            <Settings size={18} strokeWidth={1.5} />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="main-area">
        {!locallySaved && (
          <p className="save-notice" role="alert">This browser couldn’t save your data. Export a backup in Settings.</p>
        )}
        {tab === 'catalog' && (
          <CatalogView
            exercises={EXERCISES}
            activeSession={activeSession}
            routines={state.routines}
            unit={state.settings.unit}
            machineNotes={state.machineNotes}
            bestMap={historyBestMap}
            onSetExerciseSets={handleSetExerciseInSession}
            onInspectExercise={setInspectedExercise}
            onStartRoutine={handleStartRoutine}
            onCreateSplit={() =>
              setBuilderState({ open: true, routine: null })
            }
          />
        )}

        {tab === 'session' && (
          <ActiveSessionView
            session={activeSession}
            now={now}
            unit={state.settings.unit}
            defaultRestSec={state.settings.defaultRestSec}
            autoStartRest={state.settings.autoStartRest}
            exercisesById={exercisesById}
            machineNotes={state.machineNotes}
            lastPerformance={lastPerformance}
            historyBestMap={historyBestMap}
            onSaveMachineNote={handleSaveMachineNote}
            onUpdateSession={handleUpdateSession}
            onStartEmptySession={handleStartEmpty}
            onSaveAsSplit={handleSaveSessionAsSplit}
            onBrowseCatalog={() => setTab('catalog')}
            onFinishSession={handleFinishSession}
            onDiscardSession={handleDiscardSession}
            onInspectExercise={setInspectedExercise}
          />
        )}

        {tab === 'splits' && (
          <SplitsView
            routines={state.routines}
            exercisesById={exercisesById}
            activeSession={activeSession}
            onStartRoutine={handleStartRoutine}
            onResumeActive={() => setTab('session')}
            onCreateRoutine={() =>
              setBuilderState({ open: true, routine: null })
            }
            onEditRoutine={(routine) =>
              setBuilderState({ open: true, routine })
            }
            onDuplicateRoutine={handleDuplicateRoutine}
            onDeleteRoutine={handleDeleteRoutine}
            onInspectExercise={setInspectedExercise}
          />
        )}

        {tab === 'stats' && (
          <>
            {supabase && (
              <button type="button" className="btn btn-ghost btn-sm history-sync-link" onClick={() => setSettingsOpen(true)}>
                {user ? (syncStatus === 'synced' ? 'History synced' : 'Workout sync status') : 'Sign in to sync history'}
              </button>
            )}
            <StatsView
              sessions={state.sessions}
              exercisesById={exercisesById}
              bodyweightLog={state.bodyweightLog}
              unit={state.settings.unit}
              onAddBodyweight={(date, weightKg) =>
                setState((prev) => ({
                  ...prev,
                  bodyweightLog: [
                    ...prev.bodyweightLog.filter((b) => b.date !== date),
                    { id: createId('bw'), date, weightKg },
                  ].sort((a, b) => a.date.localeCompare(b.date)),
                }))
              }
              onDeleteBodyweight={(id) =>
                setState((prev) => ({
                  ...prev,
                  bodyweightLog: prev.bodyweightLog.filter((b) => b.id !== id),
                }))
              }
              onDeleteSession={(sessionId) =>
                setState((prev) => ({
                  ...prev,
                  sessions: prev.sessions.filter((s) => s.id !== sessionId),
                }))
              }
              onInspectExercise={setInspectedExercise}
            />
          </>
        )}
      </main>

      {/* Docked Active Session Bar when picking from Catalog or viewing Stats */}
      {activeSession && tab !== 'session' && (
        <div className="docked-session-bar">
          <div className="docked-session-meta">
            <div className="docked-session-title">{activeSession.name}</div>
            <div className="docked-session-sub">
              {activeExerciseCount} workouts · {activeSetCount} sets
              {isClockRunning || activeElapsed > 0
                ? ` · ${formatClock(activeElapsed)}`
                : ' · Timer ready'}
            </div>
          </div>

          <div className="row-wrap" style={{ gap: 6 }}>
            <button
              type="button"
              className="btn btn-secondary btn-icon"
              aria-label={
                isClockRunning ? 'Pause session timer' : 'Start session timer'
              }
              onClick={() => {
                const t = Date.now();
                handleUpdateSession((prev) =>
                  prev.runningSince !== null
                    ? pauseSession(prev, t)
                    : resumeSession(prev, t),
                );
              }}
            >
              {isClockRunning ? (
                <Pause size={15} strokeWidth={1.6} />
              ) : (
                <Play size={15} strokeWidth={1.6} />
              )}
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setTab('session')}
            >
              Open session
            </button>
          </div>
        </div>
      )}

      {/* Mobile Bottom Navigation */}
      <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isLive = item.id === 'session' && Boolean(activeSession);
          return (
            <button
              key={item.id}
              type="button"
              className={`mobile-nav-btn ${tab === item.id ? 'is-active' : ''} ${
                isLive ? 'is-live' : ''
              }`}
              aria-current={tab === item.id ? 'page' : undefined}
              aria-label={item.id === 'session' && item.badge ? `${item.label}, ${item.badge}` : item.label}
              onClick={() => setTab(item.id)}
            >
              <Icon size={18} strokeWidth={1.5} />
              <span>
                {item.id === 'session' && item.badge
                  ? item.badge
                  : item.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Settings & Backup Popover */}
      {settingsOpen && (
        <div className="settings-backdrop" onClick={() => setSettingsOpen(false)}>
          <div
            className="popover-panel"
            role="dialog"
            aria-modal="true"
            aria-label="Settings and backup"
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => {
              if (event.key === 'Escape') setSettingsOpen(false);
            }}
          >
            <div className="row-between">
              <h2 className="section-title">Settings & backup</h2>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                aria-label="Close settings"
                onClick={() => setSettingsOpen(false)}
              >
                <X size={16} strokeWidth={1.5} />
              </button>
            </div>

            <CloudSettings
              user={user}
              status={syncStatus}
              legacySessionCount={legacySessionCount}
              onRetry={retrySync}
              onImportHistory={() => {
                setState((prev) => ({ ...prev, sessions: mergeSessionHistory(prev.sessions, deviceSessions) }));
                setDeviceHistoryImported(true);
              }}
            />

            <div className="list-stack" style={{ gap: 8 }}>
              <span className="secondary-text">Weight unit</span>
              <div className="row-wrap">
                {(['kg', 'lb'] as Unit[]).map((u) => (
                  <button
                    key={u}
                    type="button"
                    className={`chip ${state.settings.unit === u ? 'is-accent' : ''}`}
                    onClick={() =>
                      setState((prev) => ({
                        ...prev,
                        settings: { ...prev.settings, unit: u },
                      }))
                    }
                  >
                    {u === 'kg' ? 'Kilograms (kg)' : 'Pounds (lb)'}
                  </button>
                ))}
              </div>
            </div>

            <div className="list-stack" style={{ gap: 8 }}>
              <span className="secondary-text">Auto rest timer after set</span>
              <div className="row-wrap">
                {[0, 60, 90, 120, 180].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    className={`chip ${
                      (state.settings.autoStartRest
                        ? state.settings.defaultRestSec
                        : 0) === sec
                        ? 'is-volt-soft'
                        : ''
                    }`}
                    onClick={() =>
                      setState((prev) => ({
                        ...prev,
                        settings: {
                          ...prev.settings,
                          autoStartRest: sec > 0,
                          defaultRestSec:
                            sec > 0 ? sec : prev.settings.defaultRestSec,
                        },
                      }))
                    }
                  >
                    {sec === 0 ? 'Off' : `${sec}s`}
                  </button>
                ))}
              </div>
            </div>

            <div className="list-stack" style={{ gap: 8 }}>
              <span className="secondary-text">Local data backup</span>
              <div className="row-wrap">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleExportBackup}
                >
                  <Download size={14} strokeWidth={1.5} />
                  <span>Export JSON</span>
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload size={14} strokeWidth={1.5} />
                  <span>Import JSON</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json"
                  style={{ display: 'none' }}
                  onChange={handleImportBackup}
                />
              </div>
              {backupFeedback && (
                <div
                  className="muted-text"
                  style={{
                    color:
                      backupFeedback.kind === 'ok'
                        ? 'var(--positive)'
                        : 'var(--negative)',
                  }}
                >
                  {backupFeedback.text}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Exercise Details & Machine Setup Modal */}
      {inspectedExercise && (
        <ExerciseDetailModal
          exercise={inspectedExercise}
          unit={state.settings.unit}
          machineNote={state.machineNotes[inspectedExercise.id] ?? ''}
          onSaveMachineNote={handleSaveMachineNote}
          routines={state.routines}
          sessionSetCount={inspectedSetCount}
          onSetSessionCount={handleSetExerciseInSession}
          onAddToRoutine={handleAddExerciseToRoutine}
          onCreateRoutineWithExercise={(exerciseId) =>
            setBuilderState({
              open: true,
              routine: null,
              initialExerciseId: exerciseId,
            })
          }
          lastSets={lastPerformance.get(inspectedExercise.id)}
          personalBest={historyBestMap.get(inspectedExercise.id)}
          onClose={() => setInspectedExercise(null)}
        />
      )}

      {/* Split Builder Modal */}
      {builderState.open && (
        <WorkoutBuilderModal
          routine={builderState.routine}
          initialExerciseId={builderState.initialExerciseId}
          exercises={EXERCISES}
          exercisesById={exercisesById}
          unit={state.settings.unit}
          machineNotes={state.machineNotes}
          onSaveMachineNote={handleSaveMachineNote}
          onInspectExercise={setInspectedExercise}
          onSave={handleSaveRoutine}
          onClose={() => setBuilderState({ open: false, routine: null })}
        />
      )}
    </div>
  );
}
export default App;
