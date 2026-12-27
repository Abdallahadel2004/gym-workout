import { useEffect, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Cpu,
  Dumbbell,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Square,
  Timer,
  Trash2,
  X,
} from 'lucide-react';
import { triggerTapFeedback } from '../lib/feedback.ts';
import {
  addSetToSessionExercise,
  formatClock,
  formatVolume,
  formatWeightNumber,
  getBestPriorForActiveSet,
  getSetCelebration,
  getSessionElapsedMs,
  isNewSetPR,
  kgToUnit,
  pauseSession,
  resumeSession,
  setSessionExerciseSetCount,
  toggleSessionSet,
  unitToKg,
} from '../lib/gym.ts';
import type { ExerciseBest, SetCelebration } from '../lib/gym.ts';
import type {
  ActiveSession,
  Exercise,
  SessionSet,
  Unit,
  WorkoutFocus,
} from '../types.ts';
import { ExercisePhoto } from './ExercisePhoto.tsx';
import { StopwatchPanel } from './StopwatchPanel.tsx';

const REST_PRESETS = [60, 90, 120, 180];
const FOCUS_OPTIONS: WorkoutFocus[] = [
  'Legs',
  'Arms',
  'Chest',
  'Back',
  'Shoulders',
  'Core',
  'Cardio',
  'Full body',
];

interface ActiveSessionViewProps {
  session: ActiveSession | null;
  now: number;
  unit: Unit;
  defaultRestSec: number;
  autoStartRest: boolean;
  exercisesById: Map<string, Exercise>;
  machineNotes: Record<string, string>;
  lastPerformance: Map<string, SessionSet[]>;
  historyBestMap: Map<string, ExerciseBest>;
  onSaveMachineNote: (exerciseId: string, note: string) => void;
  onUpdateSession: (updater: (prev: ActiveSession) => ActiveSession) => void;
  onStartEmptySession: () => void;
  onSaveAsSplit: () => void;
  onBrowseCatalog: () => void;
  onFinishSession: () => void;
  onDiscardSession: () => void;
  onInspectExercise: (exercise: Exercise) => void;
}

interface SwipeSetRowProps {
  canDelete: boolean;
  onDelete: () => void;
  children: React.ReactNode;
}

function SwipeSetRow({ canDelete, onDelete, children }: SwipeSetRowProps) {
  const [offsetX, setOffsetX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startXRef = useRef<number | null>(null);
  const startYRef = useRef<number | null>(null);
  const baseOffsetRef = useRef(0);

  if (!canDelete) {
    return <>{children}</>;
  }

  const handleTouchStart = (e: React.TouchEvent) => {
    startXRef.current = e.touches[0].clientX;
    startYRef.current = e.touches[0].clientY;
    baseOffsetRef.current = offsetX;
    setDragging(true);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (startXRef.current === null || startYRef.current === null) return;
    const dx = e.touches[0].clientX - startXRef.current;
    const dy = e.touches[0].clientY - startYRef.current;
    if (Math.abs(dy) > Math.abs(dx) && Math.abs(offsetX) < 8) return;
    const next = Math.max(-130, Math.min(0, baseOffsetRef.current + dx));
    setOffsetX(next);
  };

  const handleTouchEnd = () => {
    setDragging(false);
    startXRef.current = null;
    startYRef.current = null;
    if (offsetX <= -115) {
      setOffsetX(0);
      onDelete();
    } else if (offsetX <= -44) {
      setOffsetX(-88);
    } else {
      setOffsetX(0);
    }
  };

  return (
    <div className="swipe-row">
      <button
        type="button"
        className="swipe-delete"
        aria-label="Delete set"
        onClick={() => {
          setOffsetX(0);
          onDelete();
        }}
      >
        <Trash2 size={15} strokeWidth={1.8} />
        <span>Delete</span>
      </button>
      <div
        className={`swipe-content ${dragging ? 'is-dragging' : ''}`}
        style={{ transform: `translateX(${offsetX}px)` }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        {children}
      </div>
    </div>
  );
}

export function ActiveSessionView({
  session,
  now,
  unit,
  defaultRestSec,
  autoStartRest,
  exercisesById,
  machineNotes,
  lastPerformance,
  historyBestMap,
  onSaveMachineNote,
  onUpdateSession,
  onStartEmptySession,
  onSaveAsSplit,
  onBrowseCatalog,
  onFinishSession,
  onDiscardSession,
  onInspectExercise,
}: ActiveSessionViewProps) {
  const [stopwatchOpen, setStopwatchOpen] = useState(false);
  const [collapsedExercises, setCollapsedExercises] = useState<
    Record<string, boolean>
  >({});
  const toggleExerciseCollapsed = (exerciseItemId: string) => {
    setCollapsedExercises((prev) => ({
      ...prev,
      [exerciseItemId]: !prev[exerciseItemId],
    }));
  };
  const [finishConfirmOpen, setFinishConfirmOpen] = useState(false);
  const [splitSavedBanner, setSplitSavedBanner] = useState(false);
  const [undoStack, setUndoStack] = useState<
    Array<{ label: string; snapshot: ActiveSession }>
  >([]);
  const [recentUndoLabel, setRecentUndoLabel] = useState<string | null>(null);
  const undoTimerRef = useRef<number | null>(null);
  const [celebration, setCelebration] = useState<{
    kind: Exclude<SetCelebration, null>;
    id: number;
    detail: string;
  } | null>(null);
  const celebrationTimerRef = useRef<number | null>(null);

  const showCelebration = (
    kind: Exclude<SetCelebration, null>,
    detail: string,
  ) => {
    if (celebrationTimerRef.current !== null) {
      window.clearTimeout(celebrationTimerRef.current);
    }
    setCelebration({ kind, id: Date.now(), detail });
    celebrationTimerRef.current = window.setTimeout(() => {
      setCelebration(null);
      celebrationTimerRef.current = null;
    }, 2600);
  };

  useEffect(() => {
    return () => {
      if (undoTimerRef.current !== null) {
        window.clearTimeout(undoTimerRef.current);
      }
      if (celebrationTimerRef.current !== null) {
        window.clearTimeout(celebrationTimerRef.current);
      }
    };
  }, []);

  if (!session) {
    return (
      <div className="list-stack" style={{ gap: 16 }}>
        <div className="page-header" style={{ marginBottom: 0 }}>
          <div>
            <h1 className="page-title">My session</h1>
            <p className="page-subtitle">
              Add workouts from the 880-exercise catalog or start a blank timer
            </p>
          </div>
          <div className="header-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onStartEmptySession}
            >
              <Play size={15} strokeWidth={1.6} />
              <span>Start empty timer</span>
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={onBrowseCatalog}
            >
              <Dumbbell size={15} strokeWidth={1.6} />
              <span>Browse 880 workouts</span>
            </button>
          </div>
        </div>

        <StopwatchPanel />
      </div>
    );
  }

  const isRunning = session.runningSince !== null;
  const elapsedMs = getSessionElapsedMs(session, now);
  const hasStartedOnce = elapsedMs > 0 || isRunning;

  const restRemainingMs =
    session.restEndsAt !== null ? Math.max(0, session.restEndsAt - now) : 0;
  const restActive = session.restEndsAt !== null && restRemainingMs > 0;
  const restRatio =
    restActive && session.restTotalSec > 0
      ? Math.min(1, restRemainingMs / (session.restTotalSec * 1000))
      : 0;

  let completedSets = 0;
  let totalSets = 0;
  let completedVolumeKg = 0;
  let prCount = 0;
  for (const ex of session.exercises) {
    for (const s of ex.sets) {
      totalSets += 1;
      if (s.completed) {
        completedSets += 1;
        completedVolumeKg += s.weightKg * s.reps;
        if (s.isPR) prCount += 1;
      }
    }
  }

  const completionPct =
    totalSets > 0 ? Math.round((completedSets / totalSets) * 100) : 0;
  const ringRadius = 26;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc * (1 - completionPct / 100);

  const toggleClock = () => {
    const t = Date.now();
    onUpdateSession((prev) =>
      prev.runningSince !== null ? pauseSession(prev, t) : resumeSession(prev, t),
    );
  };

  const startRest = (seconds: number) => {
    if (seconds <= 0) return;
    const t = Date.now();
    onUpdateSession((prev) => ({
      ...prev,
      restTotalSec: seconds,
      restEndsAt: t + seconds * 1000,
    }));
  };

  const adjustRest = (deltaSec: number) => {
    const t = Date.now();
    onUpdateSession((prev) => {
      if (prev.restEndsAt === null) return prev;
      const nextEnds = prev.restEndsAt + deltaSec * 1000;
      if (nextEnds <= t) {
        return { ...prev, restEndsAt: null };
      }
      const nextTotal = Math.max(
        prev.restTotalSec,
        Math.ceil((nextEnds - t) / 1000),
      );
      return { ...prev, restEndsAt: nextEnds, restTotalSec: nextTotal };
    });
  };

  const pushUndo = (label: string, snapshot: ActiveSession) => {
    setUndoStack((prev) => [...prev.slice(-14), { label, snapshot }]);
    setRecentUndoLabel(label);
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
    }
    undoTimerRef.current = window.setTimeout(() => {
      setRecentUndoLabel(null);
      undoTimerRef.current = null;
    }, 5000);
  };

  const handleUndo = () => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const top = prev[prev.length - 1];
      onUpdateSession(() => top.snapshot);
      return prev.slice(0, -1);
    });
    setRecentUndoLabel(null);
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
  };

  const handleToggleSet = (
    exerciseItemId: string,
    setId: string,
    wasCompleted: boolean,
  ) => {
    const t = Date.now();
    if (!wasCompleted) {
      pushUndo('Set logged', session);
      triggerTapFeedback('check');
    } else {
      setRecentUndoLabel(null);
      triggerTapFeedback('undo');
    }
    if (!wasCompleted) {
      const item = session.exercises.find((ex) => ex.id === exerciseItemId);
      const setIndex = item?.sets.findIndex((s) => s.id === setId) ?? -1;
      const set = setIndex >= 0 ? item?.sets[setIndex] : undefined;
      if (item && set) {
        const kind = getSetCelebration(
          set.weightKg,
          set.reps,
          getBestPriorForActiveSet(
            item.exerciseId,
            set.id,
            session.exercises,
            historyBestMap,
          ),
          lastPerformance.get(item.exerciseId),
          setIndex,
        );
        if (kind) {
          const exerciseName =
            exercisesById.get(item.exerciseId)?.name ?? 'New set';
          showCelebration(
            kind,
            `${exerciseName} · ${formatWeightNumber(set.weightKg, unit)} ${unit} × ${set.reps}`,
          );
        }
      }
    }
    onUpdateSession((prev) =>
      toggleSessionSet(
        prev,
        exerciseItemId,
        setId,
        historyBestMap,
        { autoStartRest, defaultRestSec },
        t,
      ).session,
    );
  };

  const handleDeleteSpecificSet = (exerciseItemId: string, setId: string) => {
    pushUndo('Set removed', session);
    triggerTapFeedback('delete');
    onUpdateSession((prev) => ({
      ...prev,
      exercises: prev.exercises.map((ex) =>
        ex.id !== exerciseItemId || ex.sets.length <= 1
          ? ex
          : { ...ex, sets: ex.sets.filter((s) => s.id !== setId) },
      ),
    }));
  };

  const updateSetValue = (
    exerciseItemId: string,
    setId: string,
    field: 'weightKg' | 'reps',
    value: number,
  ) => {
    onUpdateSession((prev) => ({
      ...prev,
      exercises: prev.exercises.map((ex) => {
        if (ex.id !== exerciseItemId) return ex;
        return {
          ...ex,
          sets: ex.sets.map((s) => {
            if (s.id !== setId) return s;
            const updated = { ...s, [field]: value };
            if (updated.completed) {
              const priorBest = getBestPriorForActiveSet(
                ex.exerciseId,
                s.id,
                prev.exercises,
                historyBestMap,
              );
              updated.isPR = isNewSetPR(
                updated.weightKg,
                updated.reps,
                priorBest,
              );
            }
            return updated;
          }),
        };
      }),
    }));
  };

  const applyLastSet = (
    exerciseItemId: string,
    setId: string,
    lastSet: SessionSet,
  ) => {
    onUpdateSession((prev) => ({
      ...prev,
      exercises: prev.exercises.map((ex) =>
        ex.id !== exerciseItemId
          ? ex
          : {
              ...ex,
              sets: ex.sets.map((s) =>
                s.id !== setId
                  ? s
                  : { ...s, weightKg: lastSet.weightKg, reps: lastSet.reps },
              ),
            },
      ),
    }));
  };

  return (
    <div className="list-stack" style={{ gap: 16 }}>
      {/* Fitness UI Tracker Hero */}
      <div className="tracker-hero">
        <div className="tracker-top">
          <div className="tracker-identity">
            <div className="ring-wrap" aria-label={`${completionPct}% sets complete`}>
              <svg width="64" height="64" viewBox="0 0 64 64" className="ring-svg">
                <circle
                  cx="32"
                  cy="32"
                  r={ringRadius}
                  fill="none"
                  stroke="rgba(255,255,255,0.08)"
                  strokeWidth="5"
                />
                <circle
                  cx="32"
                  cy="32"
                  r={ringRadius}
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeDasharray={ringCirc}
                  strokeDashoffset={ringOffset}
                />
              </svg>
              <span className="ring-center">{completionPct}%</span>
            </div>

            <div style={{ minWidth: 0, flex: 1 }}>
              <input
                aria-label="Session name"
                className="session-title-input"
                value={session.name}
                onChange={(e) =>
                  onUpdateSession((prev) => ({ ...prev, name: e.target.value }))
                }
              />
              <div className="row-wrap" style={{ gap: 8, marginTop: 4 }}>
                <select
                  aria-label="Session focus"
                  className="select filter-select session-focus-select"
                  value={session.focus}
                  onChange={(e) =>
                    onUpdateSession((prev) => ({
                      ...prev,
                      focus: e.target.value as WorkoutFocus,
                    }))
                  }
                >
                  {FOCUS_OPTIONS.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
                <span className="muted-text mono">
                  {completedSets}/{totalSets} sets ·{' '}
                  {formatVolume(completedVolumeKg, unit)} {unit}
                </span>
              </div>
            </div>
          </div>

          <div className="session-clock-block">
            <div
              className={`session-clock ${!isRunning ? 'is-paused' : ''}`}
              aria-label="Session timer"
            >
              {formatClock(elapsedMs)}
            </div>
            <span className="muted-text">
              {isRunning
                ? 'Timer running'
                : hasStartedOnce
                  ? 'Paused'
                  : 'Ready to start'}
            </span>
          </div>
        </div>

        <div className="row-wrap">
          <button
            type="button"
            className={`btn btn-sm ${isRunning ? 'btn-secondary' : 'btn-primary'}`}
            onClick={toggleClock}
          >
            {isRunning ? (
              <>
                <Pause size={15} strokeWidth={1.6} />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play size={15} strokeWidth={1.6} />
                <span>{hasStartedOnce ? 'Resume' : 'Start timer'}</span>
              </>
            )}
          </button>

          <button
            type="button"
            className={`btn btn-sm ${stopwatchOpen ? 'btn-light' : 'btn-secondary'}`}
            onClick={() => setStopwatchOpen((prev) => !prev)}
          >
            <Timer size={15} strokeWidth={1.5} />
            <span>Stopwatch</span>
          </button>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onBrowseCatalog}
          >
            <Plus size={15} strokeWidth={1.6} />
            <span>Add workouts</span>
          </button>

          {session.exercises.length > 0 && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                onSaveAsSplit();
                setSplitSavedBanner(true);
                window.setTimeout(() => setSplitSavedBanner(false), 2400);
              }}
            >
              <BookmarkPlus size={15} strokeWidth={1.5} />
              <span>{splitSavedBanner ? 'Saved to My splits' : 'Save as split'}</span>
            </button>
          )}

          {!restActive && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => startRest(defaultRestSec || 90)}
            >
              <span>Rest {defaultRestSec || 90}s</span>
            </button>
          )}

          {undoStack.length > 0 && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              title={`Undo: ${undoStack[undoStack.length - 1].label}`}
              onClick={handleUndo}
            >
              <RotateCcw size={14} strokeWidth={1.6} />
              <span>Undo</span>
            </button>
          )}

          <button
            type="button"
            className="btn btn-primary btn-sm"
            style={{ marginLeft: 'auto' }}
            onClick={() => {
              onUpdateSession((prev) => pauseSession(prev, Date.now()));
              setFinishConfirmOpen(true);
            }}
          >
            <Square size={14} strokeWidth={1.6} />
            <span>Stop & finish</span>
          </button>
        </div>

        {recentUndoLabel && undoStack.length > 0 && (
          <div className="undo-toast" role="status">
            <span className="secondary-text">{recentUndoLabel}</span>
            <div className="row-wrap" style={{ gap: 6 }}>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                style={{ height: 28, padding: '0 10px', fontSize: 12 }}
                onClick={handleUndo}
              >
                <RotateCcw size={13} strokeWidth={1.7} />
                <span>Undo</span>
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                style={{ width: 28, height: 28 }}
                aria-label="Dismiss undo notice"
                onClick={() => setRecentUndoLabel(null)}
              >
                <X size={14} strokeWidth={1.5} />
              </button>
            </div>
          </div>
        )}

        {/* Auto Rest Countdown Strip */}
        {restActive && (
          <div className="rest-banner">
            <div className="rest-banner-row">
              <div className="row-wrap">
                <span className="secondary-text">Rest timer</span>
                <span
                  className="mono"
                  style={{ fontSize: 18, fontWeight: 500, color: 'var(--accent)' }}
                >
                  {formatClock(restRemainingMs)}
                </span>
              </div>

              <div className="row-wrap" style={{ gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => adjustRest(-15)}
                >
                  -15s
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => adjustRest(15)}
                >
                  +15s
                </button>
                {REST_PRESETS.map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    className={`chip ${session.restTotalSec === sec ? 'is-volt-soft' : ''}`}
                    style={{ height: 28, padding: '0 8px', fontSize: 12 }}
                    onClick={() => startRest(sec)}
                  >
                    {sec}s
                  </button>
                ))}
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() =>
                    onUpdateSession((prev) => ({ ...prev, restEndsAt: null }))
                  }
                >
                  Skip
                </button>
              </div>
            </div>

            <div className="rest-track">
              <div
                className="rest-fill"
                style={{ transform: `scaleX(${restRatio})` }}
              />
            </div>
          </div>
        )}
      </div>

      {stopwatchOpen && <StopwatchPanel />}

      {/* Exercise Cards */}
      {session.exercises.length === 0 ? (
        <div className="empty-state">
          <div className="section-title">No workouts added to this session yet</div>
          <div className="secondary-text">
            Pick any movement from the 880-workout catalog to build your session
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={onBrowseCatalog}
          >
            <Plus size={16} strokeWidth={1.6} />
            <span>Pick from 880 workouts</span>
          </button>
        </div>
      ) : (
        session.exercises.map((item) => {
          const meta = exercisesById.get(item.exerciseId);
          if (!meta) return null;
          const lastSets = lastPerformance.get(item.exerciseId);
          const isCollapsed = Boolean(collapsedExercises[item.id]);
          const itemCompletedSets = item.sets.filter((s) => s.completed).length;

          return (
            <div
              key={item.id}
              className="card"
              style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
            >
              <div className="row-between session-exercise-head">
                <button
                  type="button"
                  className="workout-row-main session-exercise-name"
                  onClick={() => onInspectExercise(meta)}
                >
                  <ExercisePhoto
                    images={meta.images}
                    name={meta.name}
                    station={meta.station}
                    variant="thumb"
                  />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 500, fontSize: 15 }}>
                      {meta.name}
                    </div>
                    <div className="workout-station">
                      <Cpu size={13} strokeWidth={1.5} />
                      <span>{meta.station}</span>
                      {isCollapsed && (
                        <span className="mono">
                          · {itemCompletedSets}/{item.sets.length} done
                        </span>
                      )}
                    </div>
                  </div>
                </button>

                <div className="row-wrap session-exercise-actions">
                  <div className="stepper">
                    <button
                      type="button"
                      className="stepper-btn"
                      aria-label={`Decrease sets for ${meta.name}`}
                      onClick={() => {
                        if (item.sets.length > 1) {
                          pushUndo('Set removed', session);
                        }
                        onUpdateSession((prev) => ({
                          ...prev,
                          exercises: prev.exercises.map((ex) =>
                            ex.id !== item.id
                              ? ex
                              : {
                                  ...ex,
                                  sets: setSessionExerciseSetCount(
                                    ex.sets,
                                    ex.sets.length - 1,
                                  ),
                                },
                          ),
                        }));
                      }}
                    >
                      <Minus size={14} strokeWidth={1.5} />
                    </button>
                    <span className="stepper-val">{item.sets.length} sets</span>
                    <button
                      type="button"
                      className="stepper-btn"
                      aria-label={`Increase sets for ${meta.name}`}
                      onClick={() =>
                        onUpdateSession((prev) => ({
                          ...prev,
                          exercises: prev.exercises.map((ex) =>
                            ex.id !== item.id
                              ? ex
                              : {
                                  ...ex,
                                  sets: setSessionExerciseSetCount(
                                    ex.sets,
                                    ex.sets.length + 1,
                                  ),
                                },
                          ),
                        }))
                      }
                    >
                      <Plus size={14} strokeWidth={1.5} />
                    </button>
                  </div>

                  <button
                    type="button"
                    className="btn btn-ghost btn-icon"
                    aria-label={
                      isCollapsed ? `Show ${meta.name}` : `Collapse ${meta.name}`
                    }
                    aria-expanded={!isCollapsed}
                    title={isCollapsed ? 'Show exercise' : 'Collapse exercise'}
                    onClick={() => toggleExerciseCollapsed(item.id)}
                  >
                    {isCollapsed ? (
                      <ChevronDown size={16} strokeWidth={1.6} />
                    ) : (
                      <ChevronUp size={16} strokeWidth={1.6} />
                    )}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon"
                    aria-label={`Remove ${meta.name}`}
                    onClick={() => {
                      pushUndo(`Removed ${meta.name}`, session);
                      onUpdateSession((prev) => ({
                        ...prev,
                        exercises: prev.exercises.filter((e) => e.id !== item.id),
                      }));
                    }}
                  >
                    <Trash2 size={16} strokeWidth={1.5} />
                  </button>
                </div>
              </div>

              {!isCollapsed && (
                <>
              <input
                  className="input input-sm"
                  aria-label={`Machine setup note for ${meta.name}`}
                placeholder="Machine setup note (seat pin, pulley height...)"
                value={machineNotes[item.exerciseId] ?? ''}
                onChange={(e) =>
                  onSaveMachineNote(item.exerciseId, e.target.value)
                }
              />

              <div className="set-table">
                <div className="set-grid-head">
                  <span style={{ textAlign: 'center' }}>Set</span>
                  <span>Last time</span>
                  <span style={{ textAlign: 'center' }}>{unit}</span>
                  <span style={{ textAlign: 'center' }}>Reps</span>
                  <span style={{ textAlign: 'center' }}>Done</span>
                </div>

                {item.sets.map((set, sIdx) => {
                  const prevSet = lastSets?.[sIdx];
                  return (
                    <SwipeSetRow
                      key={set.id}
                      canDelete={item.sets.length > 1}
                      onDelete={() => handleDeleteSpecificSet(item.id, set.id)}
                    >
                      <div
                        className={`set-grid-row ${set.completed ? 'is-done' : ''}`}
                      >
                      <div className="set-num">
                        {sIdx + 1}
                        {set.isPR && (
                          <div style={{ marginTop: 2 }}>
                            <span className="pr-badge">PR</span>
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        className="last-set-btn"
                        disabled={!prevSet}
                        title={
                          prevSet
                            ? 'Tap to copy last weight and reps'
                            : 'No previous data'
                        }
                        onClick={() =>
                          prevSet && applyLastSet(item.id, set.id, prevSet)
                        }
                      >
                        {prevSet
                          ? `${formatWeightNumber(prevSet.weightKg, unit)} × ${prevSet.reps}`
                          : '—'}
                      </button>

                      <input
                        type="number"
                        inputMode="decimal"
                        step="0.5"
                        min="0"
                        aria-label={`Set ${sIdx + 1} weight in ${unit}`}
                        className="input input-compact"
                        value={kgToUnit(set.weightKg, unit) || ''}
                        placeholder="0"
                        onChange={(e) => {
                          const raw = parseFloat(e.target.value);
                          updateSetValue(
                            item.id,
                            set.id,
                            'weightKg',
                            Number.isFinite(raw) ? unitToKg(raw, unit) : 0,
                          );
                        }}
                      />

                      <input
                        type="number"
                        inputMode="numeric"
                        min="0"
                        aria-label={`Set ${sIdx + 1} reps`}
                        className="input input-compact"
                        value={set.reps || ''}
                        placeholder="0"
                        onChange={(e) => {
                          const raw = parseInt(e.target.value, 10);
                          updateSetValue(
                            item.id,
                            set.id,
                            'reps',
                            Number.isFinite(raw) ? Math.max(0, raw) : 0,
                          );
                        }}
                      />

                      <button
                        type="button"
                        className={`check-btn ${set.completed ? 'is-checked' : ''}`}
                        title={
                          set.completed
                            ? 'Cancel completed set'
                            : 'Mark set complete'
                        }
                        aria-label={
                          set.completed
                            ? `Cancel set ${sIdx + 1}`
                            : `Mark set ${sIdx + 1} complete`
                        }
                        onClick={() =>
                          handleToggleSet(item.id, set.id, set.completed)
                        }
                      >
                        {set.completed ? (
                          <>
                            <RotateCcw size={13} strokeWidth={1.8} />
                            <span>Undo</span>
                          </>
                        ) : (
                          <>
                            <Check size={15} strokeWidth={2} />
                            <span>Done</span>
                          </>
                        )}
                      </button>
                      </div>
                    </SwipeSetRow>
                  );
                })}
              </div>

              <div className="row-between">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() =>
                    onUpdateSession((prev) => ({
                      ...prev,
                      exercises: prev.exercises.map((ex) =>
                        ex.id !== item.id
                          ? ex
                          : { ...ex, sets: addSetToSessionExercise(ex.sets) },
                      ),
                    }))
                  }
                >
                  <Plus size={14} strokeWidth={1.6} />
                  <span>Add set</span>
                </button>

                {item.sets.length > 1 && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      pushUndo('Set removed', session);
                      onUpdateSession((prev) => ({
                        ...prev,
                        exercises: prev.exercises.map((ex) =>
                          ex.id !== item.id
                            ? ex
                            : { ...ex, sets: ex.sets.slice(0, -1) },
                        ),
                      }));
                    }}
                  >
                    Remove last set
                  </button>
                )}
              </div>
                </>
              )}
            </div>
          );
        })
      )}

      <button
        type="button"
        className="btn btn-secondary"
        onClick={onBrowseCatalog}
      >
        <Plus size={16} strokeWidth={1.6} />
        <span>Add more workouts from catalog</span>
      </button>

      {celebration && (
        <div
          className="celebration-backdrop"
          role="status"
          aria-live="polite"
          onClick={() => setCelebration(null)}
        >
          <div
            key={celebration.id}
            className={`celebration-pop celebration-pop--${celebration.kind}`}
          >
            <div className="celebration-emoji" aria-hidden="true">
              {celebration.kind === 'pr' ? '🏆' : '😤'}
            </div>
            <div className="celebration-title" dir="rtl" lang="ar">
              {celebration.kind === 'pr' ? 'فحل قوي' : 'علق قوي'}
            </div>
            <div className="celebration-detail">{celebration.detail}</div>
            <div className="celebration-subtitle">
              {celebration.kind === 'pr'
                ? 'New personal record!'
                : 'Less than last time — next set, take it back.'}
            </div>
          </div>
        </div>
      )}

      {/* Finish / Stopper Summary Modal */}
      {finishConfirmOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Finish workout session"
          onClick={() => setFinishConfirmOpen(false)}
        >
          <div
            className="modal-panel"
            style={{ maxWidth: 440 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-head">
              <h2 className="section-title">Finish session</h2>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                aria-label="Close finish modal"
                onClick={() => setFinishConfirmOpen(false)}
              >
                <X size={18} strokeWidth={1.5} />
              </button>
            </div>

            <div className="modal-body">
              <div
                className="stat-cards-row"
                style={{ gridTemplateColumns: 'repeat(2, 1fr)', marginBottom: 0 }}
              >
                <div className="stat-card">
                  <span className="stat-label">Duration</span>
                  <span className="stat-value" style={{ fontSize: 22 }}>
                    {formatClock(elapsedMs)}
                  </span>
                </div>
                <div className="stat-card">
                  <span className="stat-label">Completed sets</span>
                  <span className="stat-value" style={{ fontSize: 22 }}>
                    {completedSets}
                  </span>
                </div>
                <div className="stat-card">
                  <span className="stat-label">Volume lifted</span>
                  <span className="stat-value" style={{ fontSize: 22 }}>
                    {formatVolume(completedVolumeKg, unit)} {unit}
                  </span>
                </div>
                <div className="stat-card">
                  <span className="stat-label">Personal records</span>
                  <span
                    className="stat-value"
                    style={{
                      fontSize: 22,
                      color: prCount > 0 ? 'var(--accent)' : 'var(--text-primary)',
                    }}
                  >
                    {prCount}
                  </span>
                </div>
              </div>

              {completedSets === 0 && (
                <div className="secondary-text">
                  No sets are checked off yet. Check off sets or save anyway to
                  record your session time.
                </div>
              )}
            </div>

            <div className="modal-foot" style={{ justifyContent: 'space-between' }}>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={onDiscardSession}
              >
                Discard
              </button>
              <div className="row-wrap">
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    onUpdateSession((prev) => resumeSession(prev, Date.now()));
                    setFinishConfirmOpen(false);
                  }}
                >
                  Resume workout
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={onFinishSession}
                >
                  Save session
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
