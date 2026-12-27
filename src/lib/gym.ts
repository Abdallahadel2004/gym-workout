import type {
  ActiveSession,
  AppSettings,
  AppState,
  BodyGroup,
  BodyweightEntry,
  CompletedSession,
  Exercise,
  RoutineSet,
  SessionExercise,
  SessionSet,
  Unit,
  WorkoutFocus,
  WorkoutRoutine,
} from '../types.ts';

export const STORAGE_KEY = 'ironlog_state_v1';
const LB_PER_KG = 2.20462;

export function createId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function roundHalf(value: number): number {
  return Math.round(value * 2) / 2;
}

export function kgToUnit(weightKg: number, unit: Unit): number {
  if (!Number.isFinite(weightKg) || weightKg <= 0) return 0;
  return unit === 'kg' ? roundHalf(weightKg) : roundHalf(weightKg * LB_PER_KG);
}

export function unitToKg(value: number, unit: Unit): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return unit === 'kg' ? value : Math.round((value / LB_PER_KG) * 100) / 100;
}

export function formatWeightNumber(weightKg: number, unit: Unit): string {
  const val = kgToUnit(weightKg, unit);
  return Number.isInteger(val) ? String(val) : val.toFixed(1);
}

export function formatVolume(volumeKg: number, unit: Unit): string {
  const val = unit === 'kg' ? Math.round(volumeKg) : Math.round(volumeKg * LB_PER_KG);
  return val.toLocaleString('en-US');
}

export function addSetToExercise(sets: readonly RoutineSet[]): RoutineSet[] {
  const last = sets[sets.length - 1];
  return [
    ...sets,
    {
      id: createId('set'),
      weightKg: last ? last.weightKg : 20,
      reps: last ? last.reps : 10,
    },
  ];
}

export function addSetToSessionExercise(sets: readonly SessionSet[]): SessionSet[] {
  const last = sets[sets.length - 1];
  return [
    ...sets,
    {
      id: createId('sset'),
      weightKg: last ? last.weightKg : 20,
      reps: last ? last.reps : 10,
      completed: false,
    },
  ];
}

export function setExerciseSetCount(
  sets: readonly RoutineSet[],
  targetCount: number,
): RoutineSet[] {
  const clamped = Math.max(1, Math.min(20, Math.round(targetCount)));
  if (sets.length === clamped) return [...sets];
  if (sets.length > clamped) return sets.slice(0, clamped);
  let next = [...sets];
  while (next.length < clamped) {
    next = addSetToExercise(next);
  }
  return next;
}

export function getSessionElapsedMs(
  session: Pick<ActiveSession, 'accumulatedMs' | 'runningSince'>,
  now = Date.now(),
): number {
  if (session.runningSince === null) return Math.max(0, session.accumulatedMs);
  return Math.max(0, session.accumulatedMs + (now - session.runningSince));
}

export function pauseSession(
  session: ActiveSession,
  now = Date.now(),
): ActiveSession {
  if (session.runningSince === null) return session;
  return {
    ...session,
    accumulatedMs: getSessionElapsedMs(session, now),
    runningSince: null,
  };
}

export function resumeSession(
  session: ActiveSession,
  now = Date.now(),
): ActiveSession {
  if (session.runningSince !== null) return session;
  return {
    ...session,
    runningSince: now,
  };
}

export function formatClock(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hours > 0
    ? `${hours}:${pad(mins)}:${pad(secs)}`
    : `${pad(mins)}:${pad(secs)}`;
}

export function formatDurationShort(ms: number): string {
  const totalMin = Math.max(1, Math.round(ms / 60000));
  if (totalMin < 60) return `${totalMin}m`;
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

export function playRestChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playTone = (freq: number, start: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.12, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration);
    };

    playTone(523.25, now, 0.16);
    playTone(659.25, now + 0.14, 0.22);
    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 600);
  } catch {
    // Audio playback may be blocked prior to user interaction or unsupported.
  }
}

export interface ExerciseBest {
  exerciseId: string;
  maxWeightKg: number;
  repsAtMaxWeight: number;
  est1RmKg: number;
  achievedAt: string;
}

export function getLastPerformanceByExercise(
  sessions: readonly CompletedSession[],
): Map<string, SessionSet[]> {
  const map = new Map<string, SessionSet[]>();
  const ordered = [...sessions].sort((a, b) =>
    b.finishedAt.localeCompare(a.finishedAt),
  );
  for (const session of ordered) {
    for (const ex of session.exercises) {
      if (map.has(ex.exerciseId)) continue;
      const done = ex.sets.filter((s) => s.completed);
      if (done.length > 0) {
        map.set(ex.exerciseId, done);
      }
    }
  }
  return map;
}

export function getHistoricalBestByExercise(
  sessions: readonly CompletedSession[],
): Map<string, ExerciseBest> {
  const map = new Map<string, ExerciseBest>();
  for (const session of sessions) {
    for (const ex of session.exercises) {
      for (const set of ex.sets) {
        if (!set.completed || set.weightKg <= 0 || set.reps <= 0) continue;
        const est1RmKg = set.weightKg * (1 + set.reps / 30);
        const prev = map.get(ex.exerciseId);
        const beatsWeight =
          !prev ||
          set.weightKg > prev.maxWeightKg ||
          (set.weightKg === prev.maxWeightKg && set.reps > prev.repsAtMaxWeight);
        if (beatsWeight) {
          map.set(ex.exerciseId, {
            exerciseId: ex.exerciseId,
            maxWeightKg: set.weightKg,
            repsAtMaxWeight: set.reps,
            est1RmKg: prev ? Math.max(prev.est1RmKg, est1RmKg) : est1RmKg,
            achievedAt: session.finishedAt,
          });
        } else if (prev && est1RmKg > prev.est1RmKg) {
          map.set(ex.exerciseId, { ...prev, est1RmKg });
        }
      }
    }
  }
  return map;
}

export function isNewSetPR(
  weightKg: number,
  reps: number,
  prevBest?: ExerciseBest,
): boolean {
  if (weightKg <= 0 || reps <= 0) return false;
  if (!prevBest) return true;
  if (weightKg > prevBest.maxWeightKg) return true;
  if (weightKg === prevBest.maxWeightKg && reps > prevBest.repsAtMaxWeight) {
    return true;
  }
  return false;
}

export type SetCelebration = 'pr' | 'below-last' | null;

/**
 * Decide which popup a just-completed set earns.
 * A new personal record wins. Otherwise the set is compared with the
 * same-numbered set from the last time this exercise was performed
 * (falling back to that session's last set): strictly less weight, or
 * the same weight for fewer reps, counts as below last time.
 */
export function getSetCelebration(
  weightKg: number,
  reps: number,
  priorBest: ExerciseBest | undefined,
  lastSets: readonly SessionSet[] | undefined,
  setIndex: number,
): SetCelebration {
  if (weightKg <= 0 || reps <= 0) return null;
  if (isNewSetPR(weightKg, reps, priorBest)) return 'pr';
  if (!lastSets || lastSets.length === 0) return null;
  const last = lastSets[Math.min(setIndex, lastSets.length - 1)];
  if (!last || last.weightKg <= 0 || last.reps <= 0) return null;
  if (weightKg < last.weightKg) return 'below-last';
  if (weightKg === last.weightKg && reps < last.reps) return 'below-last';
  return null;
}

export function getBestPriorForActiveSet(
  exerciseId: string,
  currentSetId: string,
  activeExercises: readonly SessionExercise[],
  historyBestMap: Map<string, ExerciseBest>,
): ExerciseBest | undefined {
  let best = historyBestMap.get(exerciseId);
  for (const ex of activeExercises) {
    if (ex.exerciseId !== exerciseId) continue;
    for (const s of ex.sets) {
      if (s.id === currentSetId || !s.completed || s.weightKg <= 0 || s.reps <= 0) {
        continue;
      }
      if (isNewSetPR(s.weightKg, s.reps, best)) {
        best = {
          exerciseId,
          maxWeightKg: s.weightKg,
          repsAtMaxWeight: s.reps,
          est1RmKg: s.weightKg * (1 + s.reps / 30),
          achievedAt: s.completedAt ?? new Date().toISOString(),
        };
      }
    }
  }
  return best;
}

export function toggleSessionSet(
  session: ActiveSession,
  exerciseItemId: string,
  setId: string,
  historyBestMap: Map<string, ExerciseBest>,
  settings: Pick<AppSettings, 'autoStartRest' | 'defaultRestSec'>,
  now = Date.now(),
): { session: ActiveSession; markedComplete: boolean } {
  let markedComplete = false;
  let targetExerciseId = '';

  const toggledExercises = session.exercises.map((ex) => {
    if (ex.id !== exerciseItemId) return ex;
    targetExerciseId = ex.exerciseId;
    return {
      ...ex,
      sets: ex.sets.map((s) => {
        if (s.id !== setId) return s;
        markedComplete = !s.completed;
        return {
          ...s,
          completed: markedComplete,
          completedAt: markedComplete ? new Date(now).toISOString() : undefined,
          isPR: false,
        };
      }),
    };
  });

  // Recompute PR flags sequentially across completed sets for the affected exercise.
  let runningBest = targetExerciseId
    ? historyBestMap.get(targetExerciseId)
    : undefined;
  const nextExercises = toggledExercises.map((ex) => {
    if (ex.exerciseId !== targetExerciseId) return ex;
    return {
      ...ex,
      sets: ex.sets.map((s) => {
        if (!s.completed || s.weightKg <= 0 || s.reps <= 0) {
          return { ...s, isPR: false };
        }
        const pr = isNewSetPR(s.weightKg, s.reps, runningBest);
        if (pr) {
          runningBest = {
            exerciseId: ex.exerciseId,
            maxWeightKg: s.weightKg,
            repsAtMaxWeight: s.reps,
            est1RmKg: s.weightKg * (1 + s.reps / 30),
            achievedAt: s.completedAt ?? new Date(now).toISOString(),
          };
        }
        return { ...s, isPR: pr };
      }),
    };
  });

  const shouldStartRest =
    markedComplete && settings.autoStartRest && settings.defaultRestSec > 0;
  const autoStartClock =
    markedComplete &&
    session.runningSince === null &&
    session.accumulatedMs === 0;

  return {
    markedComplete,
    session: {
      ...session,
      runningSince: autoStartClock ? now : session.runningSince,
      exercises: nextExercises,
      restTotalSec: shouldStartRest
        ? settings.defaultRestSec
        : session.restTotalSec,
      restEndsAt: markedComplete
        ? shouldStartRest
          ? now + settings.defaultRestSec * 1000
          : session.restEndsAt
        : null,
    },
  };
}

export function toLocalDateKey(dateInput: Date | string): string {
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function todayIsoDate(now = Date.now()): string {
  return toLocalDateKey(new Date(now));
}

function startOfMondayWeek(d: Date): Date {
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const offset = (copy.getDay() + 6) % 7;
  copy.setDate(copy.getDate() - offset);
  return copy;
}

export interface HeatmapCell {
  date: string;
  count: number;
  sets: number;
  durationMs: number;
  titles: string[];
  isToday: boolean;
  isFuture: boolean;
}

export interface MuscleBreakdownRow {
  group: BodyGroup;
  sets: number;
  sharePct: number;
}

export interface GymStats {
  totalSessions: number;
  sessionsThisWeek: number;
  weeklyStreak: number;
  totalVolumeKg: number;
  totalCompletedSets: number;
  totalDurationMs: number;
  avgDurationMs: number;
  muscleGroupSets: MuscleBreakdownRow[];
  heatmapWeeks: HeatmapCell[][];
  personalRecords: ExerciseBest[];
}

export function computeStats(
  sessions: readonly CompletedSession[],
  exercisesById: Map<string, Exercise>,
  now = Date.now(),
): GymStats {
  const todayDate = new Date(now);
  const todayKey = toLocalDateKey(todayDate);
  const currentWeekStart = startOfMondayWeek(todayDate);
  const currentWeekMs = currentWeekStart.getTime();

  let totalVolumeKg = 0;
  let totalCompletedSets = 0;
  let totalDurationMs = 0;
  let sessionsThisWeek = 0;

  const muscleCounts = new Map<BodyGroup, number>();
  const activeWeekKeys = new Set<string>();
  const dayBuckets = new Map<
    string,
    { count: number; sets: number; durationMs: number; titles: string[] }
  >();

  for (const session of sessions) {
    totalDurationMs += Math.max(0, session.durationMs);
    const finishedDate = new Date(session.finishedAt);
    const dayKey = toLocalDateKey(finishedDate);
    const weekKey = toLocalDateKey(startOfMondayWeek(finishedDate));
    activeWeekKeys.add(weekKey);
    if (finishedDate.getTime() >= currentWeekMs) {
      sessionsThisWeek += 1;
    }

    let sessionSets = 0;
    for (const ex of session.exercises) {
      const meta = exercisesById.get(ex.exerciseId);
      for (const set of ex.sets) {
        if (!set.completed) continue;
        totalCompletedSets += 1;
        sessionSets += 1;
        if (set.weightKg > 0 && set.reps > 0) {
          totalVolumeKg += set.weightKg * set.reps;
        }
        if (meta) {
          muscleCounts.set(meta.group, (muscleCounts.get(meta.group) ?? 0) + 1);
        }
      }
    }

    const bucket = dayBuckets.get(dayKey) ?? {
      count: 0,
      sets: 0,
      durationMs: 0,
      titles: [],
    };
    bucket.count += 1;
    bucket.sets += sessionSets;
    bucket.durationMs += Math.max(0, session.durationMs);
    bucket.titles.push(session.name);
    dayBuckets.set(dayKey, bucket);
  }

  // Weekly streak: count consecutive weeks with >= 1 session ending this week or last week.
  let weeklyStreak = 0;
  const cursorWeek = new Date(currentWeekStart);
  if (!activeWeekKeys.has(toLocalDateKey(cursorWeek))) {
    cursorWeek.setDate(cursorWeek.getDate() - 7);
  }
  while (activeWeekKeys.has(toLocalDateKey(cursorWeek))) {
    weeklyStreak += 1;
    cursorWeek.setDate(cursorWeek.getDate() - 7);
  }

  // 12-week Monday-Sunday heatmap ending the current week.
  const heatmapWeeks: HeatmapCell[][] = [];
  const startGrid = new Date(currentWeekStart);
  startGrid.setDate(startGrid.getDate() - 11 * 7);
  const endOfToday = new Date(
    todayDate.getFullYear(),
    todayDate.getMonth(),
    todayDate.getDate(),
    23,
    59,
    59,
    999,
  ).getTime();

  for (let w = 0; w < 12; w++) {
    const week: HeatmapCell[] = [];
    for (let d = 0; d < 7; d++) {
      const cellDate = new Date(startGrid);
      cellDate.setDate(startGrid.getDate() + w * 7 + d);
      const key = toLocalDateKey(cellDate);
      const bucket = dayBuckets.get(key);
      week.push({
        date: key,
        count: bucket?.count ?? 0,
        sets: bucket?.sets ?? 0,
        durationMs: bucket?.durationMs ?? 0,
        titles: bucket?.titles ?? [],
        isToday: key === todayKey,
        isFuture: cellDate.getTime() > endOfToday,
      });
    }
    heatmapWeeks.push(week);
  }

  const muscleGroupSets: MuscleBreakdownRow[] = Array.from(muscleCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([group, sets]) => ({
      group,
      sets,
      sharePct:
        totalCompletedSets > 0 ? Math.round((sets / totalCompletedSets) * 100) : 0,
    }));

  const personalRecords = Array.from(
    getHistoricalBestByExercise(sessions).values(),
  ).sort((a, b) => b.maxWeightKg - a.maxWeightKg);

  return {
    totalSessions: sessions.length,
    sessionsThisWeek,
    weeklyStreak,
    totalVolumeKg,
    totalCompletedSets,
    totalDurationMs,
    avgDurationMs:
      sessions.length > 0 ? Math.round(totalDurationMs / sessions.length) : 0,
    muscleGroupSets,
    heatmapWeeks,
    personalRecords,
  };
}

export function startSessionFromRoutine(
  routine: WorkoutRoutine,
  now = Date.now(),
): ActiveSession {
  return {
    id: createId('sess'),
    routineId: routine.id,
    name: routine.name,
    focus: routine.focus,
    startedAt: new Date(now).toISOString(),
    accumulatedMs: 0,
    runningSince: now,
    restEndsAt: null,
    restTotalSec: 90,
    exercises: routine.exercises.map((ex) => ({
      id: createId('sex'),
      exerciseId: ex.exerciseId,
      sets: ex.sets.map((s) => ({
        id: createId('sset'),
        weightKg: s.weightKg,
        reps: s.reps,
        completed: false,
      })),
    })),
  };
}

export function startEmptySession(
  name = 'Custom session',
  focus: WorkoutFocus = 'Full body',
  now = Date.now(),
): ActiveSession {
  return {
    id: createId('sess'),
    name,
    focus,
    startedAt: new Date(now).toISOString(),
    accumulatedMs: 0,
    runningSince: now,
    restEndsAt: null,
    restTotalSec: 90,
    exercises: [],
  };
}

export function createDraftSession(
  name = 'My session',
  focus: WorkoutFocus = 'Full body',
  now = Date.now(),
): ActiveSession {
  return {
    id: createId('sess'),
    name,
    focus,
    startedAt: new Date(now).toISOString(),
    accumulatedMs: 0,
    runningSince: null,
    restEndsAt: null,
    restTotalSec: 90,
    exercises: [],
  };
}

export function setSessionExerciseSetCount(
  sets: readonly SessionSet[],
  targetCount: number,
  defaultWeightKg = 20,
  defaultReps = 10,
): SessionSet[] {
  const clamped = Math.max(1, Math.min(20, Math.round(targetCount)));
  if (sets.length === clamped) return [...sets];
  if (sets.length > clamped) return sets.slice(0, clamped);
  const next = [...sets];
  while (next.length < clamped) {
    const last = next[next.length - 1];
    next.push({
      id: createId('sset'),
      weightKg: last ? last.weightKg : defaultWeightKg,
      reps: last ? last.reps : defaultReps,
      completed: false,
    });
  }
  return next;
}

export function addOrUpdateExerciseInSession(
  session: ActiveSession | null,
  exercise: Exercise,
  targetSets: number,
  lastSets?: readonly SessionSet[],
  now = Date.now(),
): ActiveSession | null {
  const cleanTarget = Math.max(0, Math.min(20, Math.round(targetSets)));

  if (cleanTarget === 0) {
    if (!session) return null;
    const remaining = session.exercises.filter(
      (ex) => ex.exerciseId !== exercise.id,
    );
    if (
      remaining.length === 0 &&
      session.accumulatedMs === 0 &&
      session.runningSince === null
    ) {
      return null;
    }
    return { ...session, exercises: remaining };
  }

  const baseSession =
    session ?? createDraftSession(`${exercise.group} session`, exercise.group, now);
  const existingIdx = baseSession.exercises.findIndex(
    (ex) => ex.exerciseId === exercise.id,
  );
  const defaultWeight = exercise.equipment === 'Bodyweight' ? 0 : 20;
  const defaultReps = exercise.equipment === 'Bodyweight' ? 12 : 10;

  if (existingIdx >= 0) {
    const nextExercises = baseSession.exercises.map((ex, idx) =>
      idx !== existingIdx
        ? ex
        : {
            ...ex,
            sets: setSessionExerciseSetCount(
              ex.sets,
              cleanTarget,
              defaultWeight,
              defaultReps,
            ),
          },
    );
    return { ...baseSession, exercises: nextExercises };
  }

  const seededSets: SessionSet[] = Array.from({ length: cleanTarget }, (_, i) => {
    const prev = lastSets?.[i] ?? lastSets?.[lastSets.length - 1];
    return {
      id: createId('sset'),
      weightKg: prev ? prev.weightKg : defaultWeight,
      reps: prev ? prev.reps : defaultReps,
      completed: false,
    };
  });

  // Update session focus when adding into an empty draft session.
  const shouldUpdateMeta =
    baseSession.exercises.length === 0 && baseSession.name === 'My session';

  return {
    ...baseSession,
    name: shouldUpdateMeta ? `${exercise.group} session` : baseSession.name,
    focus: shouldUpdateMeta ? exercise.group : baseSession.focus,
    exercises: [
      ...baseSession.exercises,
      {
        id: createId('sex'),
        exerciseId: exercise.id,
        sets: seededSets,
      },
    ],
  };
}

export function saveSessionAsRoutine(
  session: ActiveSession,
  customName?: string,
): WorkoutRoutine {
  const name = (customName ?? session.name).trim() || `${session.focus} split`;
  return {
    id: createId('routine'),
    name,
    focus: session.focus,
    exercises: session.exercises.map((ex) => ({
      id: createId('rex'),
      exerciseId: ex.exerciseId,
      sets: ex.sets.map((s) => ({
        id: createId('set'),
        weightKg: s.weightKg,
        reps: s.reps,
      })),
    })),
  };
}

export function formatRelativeDate(iso: string, now = Date.now()): string {
  const then = new Date(iso).getTime();
  if (!Number.isFinite(then)) return '';
  const diffDays = Math.floor((now - then) / 86_400_000);
  if (diffDays <= 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function defaultSettings(): AppSettings {
  return {
    unit: 'kg',
    defaultRestSec: 90,
    autoStartRest: true,
  };
}

const LEGACY_STARTER_IDS = new Set([
  'routine-legs',
  'routine-arms',
  'routine-chest-back',
  'routine-machines',
]);

export function stripLegacyStarterRoutines(
  routines: readonly WorkoutRoutine[],
): WorkoutRoutine[] {
  return routines.filter(
    (r) => !(LEGACY_STARTER_IDS.has(r.id) && !r.lastPerformedAt),
  );
}

export function createDefaultState(): AppState {
  return {
    routines: [],
    activeSession: null,
    sessions: [],
    machineNotes: {},
    bodyweightLog: [],
    settings: defaultSettings(),
  };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const VALID_FOCUS = new Set<string>([
  'Legs',
  'Arms',
  'Chest',
  'Back',
  'Shoulders',
  'Core',
  'Cardio',
  'Full body',
]);

/** Validate and normalize untrusted state from localStorage or JSON backup import. */
export function parseBackupJson(jsonText: string): AppState {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('Backup file is not valid JSON.');
  }
  if (!isObject(parsed)) {
    throw new Error('Backup file must be a JSON object.');
  }
  if (!Array.isArray(parsed.routines) || !Array.isArray(parsed.sessions)) {
    throw new Error('Backup file is missing routines or sessions arrays.');
  }

  const routines: WorkoutRoutine[] = parsed.routines
    .filter(isObject)
    .map((r) => ({
      id: typeof r.id === 'string' && r.id ? r.id : createId('routine'),
      name:
        typeof r.name === 'string' && r.name.trim()
          ? r.name.trim()
          : 'Untitled workout',
      focus:
        typeof r.focus === 'string' && VALID_FOCUS.has(r.focus)
          ? (r.focus as WorkoutFocus)
          : 'Full body',
      lastPerformedAt:
        typeof r.lastPerformedAt === 'string' ? r.lastPerformedAt : undefined,
      exercises: Array.isArray(r.exercises)
        ? r.exercises.filter(isObject).map((ex) => ({
            id: typeof ex.id === 'string' && ex.id ? ex.id : createId('rex'),
            exerciseId:
              typeof ex.exerciseId === 'string' ? ex.exerciseId : 'Barbell_Squat',
            sets: Array.isArray(ex.sets)
              ? ex.sets.filter(isObject).map((s) => ({
                  id: typeof s.id === 'string' && s.id ? s.id : createId('set'),
                  weightKg:
                    typeof s.weightKg === 'number' && Number.isFinite(s.weightKg)
                      ? Math.max(0, s.weightKg)
                      : 0,
                  reps:
                    typeof s.reps === 'number' && Number.isFinite(s.reps)
                      ? Math.max(0, Math.round(s.reps))
                      : 0,
                }))
              : [],
          }))
        : [],
    }));

  const sanitizeSessionExercises = (raw: unknown): SessionExercise[] =>
    Array.isArray(raw)
      ? raw.filter(isObject).map((ex) => ({
          id: typeof ex.id === 'string' && ex.id ? ex.id : createId('sex'),
          exerciseId:
            typeof ex.exerciseId === 'string' ? ex.exerciseId : 'Barbell_Squat',
          sets: Array.isArray(ex.sets)
            ? ex.sets.filter(isObject).map((s) => ({
                id: typeof s.id === 'string' && s.id ? s.id : createId('sset'),
                weightKg:
                  typeof s.weightKg === 'number' && Number.isFinite(s.weightKg)
                    ? Math.max(0, s.weightKg)
                    : 0,
                reps:
                  typeof s.reps === 'number' && Number.isFinite(s.reps)
                    ? Math.max(0, Math.round(s.reps))
                    : 0,
                completed: Boolean(s.completed),
                completedAt:
                  typeof s.completedAt === 'string' ? s.completedAt : undefined,
                isPR: typeof s.isPR === 'boolean' ? s.isPR : undefined,
              }))
            : [],
        }))
      : [];

  const sessions: CompletedSession[] = parsed.sessions
    .filter(isObject)
    .map((s) => ({
      id: typeof s.id === 'string' && s.id ? s.id : createId('sess'),
      routineId: typeof s.routineId === 'string' ? s.routineId : undefined,
      name:
        typeof s.name === 'string' && s.name.trim()
          ? s.name.trim()
          : 'Gym session',
      focus:
        typeof s.focus === 'string' && VALID_FOCUS.has(s.focus)
          ? (s.focus as WorkoutFocus)
          : 'Full body',
      startedAt:
        typeof s.startedAt === 'string'
          ? s.startedAt
          : new Date().toISOString(),
      finishedAt:
        typeof s.finishedAt === 'string'
          ? s.finishedAt
          : new Date().toISOString(),
      durationMs:
        typeof s.durationMs === 'number' && Number.isFinite(s.durationMs)
          ? Math.max(0, s.durationMs)
          : 0,
      exercises: sanitizeSessionExercises(s.exercises),
    }));

  let activeSession: ActiveSession | null = null;
  if (isObject(parsed.activeSession)) {
    const a = parsed.activeSession;
    activeSession = {
      id: typeof a.id === 'string' && a.id ? a.id : createId('sess'),
      routineId: typeof a.routineId === 'string' ? a.routineId : undefined,
      name:
        typeof a.name === 'string' && a.name.trim()
          ? a.name.trim()
          : 'Active session',
      focus:
        typeof a.focus === 'string' && VALID_FOCUS.has(a.focus)
          ? (a.focus as WorkoutFocus)
          : 'Full body',
      startedAt:
        typeof a.startedAt === 'string'
          ? a.startedAt
          : new Date().toISOString(),
      accumulatedMs:
        typeof a.accumulatedMs === 'number' && Number.isFinite(a.accumulatedMs)
          ? Math.max(0, a.accumulatedMs)
          : 0,
      runningSince:
        typeof a.runningSince === 'number' && Number.isFinite(a.runningSince)
          ? a.runningSince
          : null,
      restEndsAt:
        typeof a.restEndsAt === 'number' && Number.isFinite(a.restEndsAt)
          ? a.restEndsAt
          : null,
      restTotalSec:
        typeof a.restTotalSec === 'number' && Number.isFinite(a.restTotalSec)
          ? Math.max(15, Math.round(a.restTotalSec))
          : 90,
      exercises: sanitizeSessionExercises(a.exercises),
    };
  }

  const machineNotes: Record<string, string> = {};
  if (isObject(parsed.machineNotes)) {
    for (const [k, v] of Object.entries(parsed.machineNotes)) {
      if (typeof v === 'string' && v.trim()) {
        machineNotes[k] = v.slice(0, 140);
      }
    }
  }

  const bodyweightLog: BodyweightEntry[] = Array.isArray(parsed.bodyweightLog)
    ? parsed.bodyweightLog
        .filter(isObject)
        .filter(
          (b) =>
            typeof b.date === 'string' &&
            /^\d{4}-\d{2}-\d{2}$/.test(b.date) &&
            typeof b.weightKg === 'number' &&
            Number.isFinite(b.weightKg) &&
            b.weightKg > 0,
        )
        .map((b) => ({
          id: typeof b.id === 'string' && b.id ? b.id : createId('bw'),
          date: b.date as string,
          weightKg: b.weightKg as number,
        }))
        .sort((a, b) => a.date.localeCompare(b.date))
    : [];

  const rawSettings = isObject(parsed.settings) ? parsed.settings : {};
  const settings: AppSettings = {
    unit: rawSettings.unit === 'lb' ? 'lb' : 'kg',
    defaultRestSec:
      typeof rawSettings.defaultRestSec === 'number' &&
      Number.isFinite(rawSettings.defaultRestSec)
        ? Math.max(0, Math.round(rawSettings.defaultRestSec))
        : 90,
    autoStartRest:
      typeof rawSettings.autoStartRest === 'boolean'
        ? rawSettings.autoStartRest
        : true,
  };

  return {
    routines,
    activeSession,
    sessions,
    machineNotes,
    bodyweightLog,
    settings,
  };
}

export function loadState(key = STORAGE_KEY): AppState {
  if (typeof window === 'undefined') return createDefaultState();
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return createDefaultState();
    const parsed = parseBackupJson(raw);
    return {
      ...parsed,
      routines: stripLegacyStarterRoutines(parsed.routines),
    };
  } catch {
    return createDefaultState();
  }
}

export function saveState(state: AppState, key = STORAGE_KEY): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(key, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
