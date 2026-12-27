import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import type { CompletedSession, Exercise, WorkoutRoutine } from '../types.ts';
import {
  addOrUpdateExerciseInSession,
  addSetToExercise,
  computeStats,
  createDefaultState,
  formatClock,
  getSessionElapsedMs,
  getSetCelebration,
  isNewSetPR,
  parseBackupJson,
  pauseSession,
  resumeSession,
  saveSessionAsRoutine,
  setExerciseSetCount,
  startEmptySession,
  stripLegacyStarterRoutines,
  toggleSessionSet,
} from './gym.ts';
import { extractStation, mapBodyGroup } from './station.ts';
import * as history from './workoutHistory.ts';

const exercises: Exercise[] = JSON.parse(
  readFileSync(new URL('../data/exercises.json', import.meta.url), 'utf8'),
);
const exercisesById = new Map(exercises.map((e) => [e.id, e]));

describe('workout history sync', () => {
  const session: CompletedSession = {
    id: 'session-phone',
    name: 'Leg day',
    focus: 'Legs',
    startedAt: '2026-12-07T10:00:00.000Z',
    finishedAt: '2026-12-07T10:25:00.000Z',
    durationMs: 1500000,
    exercises: [],
  };
  const desktop = { ...session, id: 'session-desktop' };

  it('queues a finished session and its deletion and keeps later changes during sync', () => {
    const empty = { state: createDefaultState(), pendingIds: [], revision: 0 };
    const finished = history.stageSessionChanges(empty, { ...empty.state, sessions: [session] });
    const deleted = history.stageSessionChanges(finished, { ...finished.state, sessions: [] });

    assert.deepEqual(history.pendingSessionChanges(finished), [{ id: session.id, session }]);
    assert.deepEqual(history.pendingSessionChanges(deleted), [{ id: session.id, session: null }]);
    assert.equal(history.acceptCloudHistory(deleted, finished.revision, [session]), deleted);

    const synced = history.acceptCloudHistory(finished, finished.revision, [desktop, session]);
    assert.deepEqual(synced.state.sessions, [desktop, session]);
    assert.deepEqual(synced.pendingIds, []);
  });

  it('imports device history by ID and preserves sessions already in the account', () => {
    const duplicate = { ...session, name: 'Old backup' };
    assert.deepEqual(history.mergeSessionHistory([session], [duplicate, desktop, desktop]), [session, desktop]);
  });

  it('keeps two tabs’ pending workouts and prevents a delayed save from undoing a deletion', () => {
    const values = new Map<string, string>();
    const storage = {
      get length() { return values.size; },
      key: (index: number) => [...values.keys()][index] ?? null,
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    };

    history.storeWorkoutChanges(storage, 'a', [{ id: session.id, session }]);
    const firstUpload = history.readWorkoutChanges(storage, 'a');
    history.storeWorkoutChanges(storage, 'a', [{ id: desktop.id, session: desktop }]);
    history.storeWorkoutChanges(storage, 'a', [{ id: session.id, session: null }]);

    assert.deepEqual(history.applyPendingHistory([], history.readWorkoutChanges(storage, 'a').map(({ change }) => change)), [desktop]);
    assert.deepEqual(history.readWorkoutChanges(storage, 'b'), []);
    history.clearWorkoutChanges(storage, firstUpload);
    assert.equal(history.readWorkoutChanges(storage, 'a').length, 2);
  });
});

describe('station & body group mapping', () => {
  it('extracts readable machines, cable pulleys, and bench setups', () => {
    assert.equal(
      extractStation({
        name: 'Leg Press',
        equipment: 'machine',
        instructions: ['Sit on the leg press machine.'],
      }),
      'Leg press machine',
    );
    assert.equal(
      extractStation({
        name: 'Triceps Pushdown - Rope Attachment',
        equipment: 'cable',
        instructions: ['Attach a rope attachment to a high pulley.'],
      }),
      'Cable · High pulley + rope',
    );
    assert.equal(
      extractStation({
        name: 'Incline Dumbbell Press',
        equipment: 'dumbbell',
        instructions: ['Lie back on an incline bench.'],
      }),
      'Dumbbell · Incline bench',
    );
    assert.equal(
      extractStation({
        name: 'Pushups',
        equipment: 'body only',
        instructions: ['Lie on the floor face down.'],
      }),
      'Bodyweight',
    );
    assert.equal(mapBodyGroup(['quadriceps'], 'strength'), 'Legs');
    assert.equal(mapBodyGroup(['biceps'], 'strength'), 'Arms');
    assert.equal(mapBodyGroup(['quadriceps'], 'cardio'), 'Cardio');
  });
});

describe('dataset & direct catalog session builder', () => {
  it('bundles 880 exercises and all 873 available catalog photos', () => {
    assert.equal(exercises.length, 880);
    const withPhotos = exercises.filter((ex) => ex.images.length >= 1);
    assert.equal(withPhotos.length, 873);
    for (const exercise of withPhotos) {
      assert.ok(existsSync(new URL(`../../public/exercise-photos/${exercise.images[0]}`, import.meta.url)), exercise.name);
    }
  });

  it('adds, resizes, and removes exercises directly in active session', () => {
    const legPress = exercisesById.get('Leg_Press')!;
    const curl = exercisesById.get('Barbell_Curl')!;
    assert.ok(legPress && curl);

    let session = addOrUpdateExerciseInSession(null, legPress, 3);
    assert.ok(session);
    assert.equal(session.runningSince, null);
    assert.equal(session.exercises.length, 1);
    assert.equal(session.exercises[0].sets.length, 3);

    session = addOrUpdateExerciseInSession(session, legPress, 4);
    assert.equal(session!.exercises[0].sets.length, 4);

    session = addOrUpdateExerciseInSession(session, curl, 3);
    assert.equal(session!.exercises.length, 2);

    const saved = saveSessionAsRoutine(session!, 'My leg & arm day');
    assert.equal(saved.name, 'My leg & arm day');
    assert.equal(saved.exercises.length, 2);

    // Removing all exercises when draft timer hasn't started clears session.
    session = addOrUpdateExerciseInSession(session, legPress, 0);
    session = addOrUpdateExerciseInSession(session, curl, 0);
    assert.equal(session, null);
  });

  it('strips untouched legacy v1 starter routines while keeping user splits', () => {
    const mixed: WorkoutRoutine[] = [
      { id: 'routine-legs', name: 'Leg day', focus: 'Legs', exercises: [] },
      {
        id: 'routine-arms',
        name: 'Arms',
        focus: 'Arms',
        exercises: [],
        lastPerformedAt: '2026-12-01T10:00:00Z',
      },
      { id: 'custom-1', name: 'My leg split', focus: 'Legs', exercises: [] },
    ];
    const cleaned = stripLegacyStarterRoutines(mixed);
    assert.equal(cleaned.length, 2);
    assert.deepEqual(
      cleaned.map((r) => r.id),
      ['routine-arms', 'custom-1'],
    );
  });
});

describe('set helpers & pause-safe session stopwatch', () => {
  it('adds and resizes sets cleanly', () => {
    const base = [{ id: 's1', weightKg: 60, reps: 10 }];
    const added = addSetToExercise(base);
    assert.equal(added.length, 2);
    assert.equal(added[1].weightKg, 60);
    assert.equal(added[1].reps, 10);

    const grown = setExerciseSetCount(base, 4);
    assert.equal(grown.length, 4);
    const trimmed = setExerciseSetCount(grown, 2);
    assert.equal(trimmed.length, 2);
  });

  it('tracks elapsed wall-clock time across pause and resume', () => {
    const t0 = 1_000_000;
    let session = startEmptySession('Leg workout', 'Legs', t0);
    assert.equal(getSessionElapsedMs(session, t0 + 65_000), 65_000);
    assert.equal(formatClock(65_000), '01:05');

    session = pauseSession(session, t0 + 65_000);
    assert.equal(session.runningSince, null);
    assert.equal(getSessionElapsedMs(session, t0 + 200_000), 65_000);

    session = resumeSession(session, t0 + 200_000);
    assert.equal(getSessionElapsedMs(session, t0 + 205_000), 70_000);
    assert.equal(formatClock(3_661_000), '1:01:01');
  });

  it('toggles a set complete and cancels/undoes it cleanly while recomputing PRs', () => {
    const legPress = exercisesById.get('Leg_Press')!;
    let session = addOrUpdateExerciseInSession(null, legPress, 2)!;
    const item = session.exercises[0];
    const bestMap = new Map();
    const settings = { autoStartRest: true, defaultRestSec: 90 };
    const t0 = 5_000_000;

    // Check set 1 by mistake
    const res1 = toggleSessionSet(session, item.id, item.sets[0].id, bestMap, settings, t0);
    session = res1.session;
    assert.equal(res1.markedComplete, true);
    assert.equal(session.exercises[0].sets[0].completed, true);
    assert.equal(session.exercises[0].sets[0].isPR, true);
    assert.equal(session.restEndsAt, t0 + 90_000);

    // Check set 2 (same weight/reps, so not PR while set 1 is checked)
    const res2 = toggleSessionSet(session, item.id, item.sets[1].id, bestMap, settings, t0 + 10_000);
    session = res2.session;
    assert.equal(session.exercises[0].sets[1].isPR, false);

    // Cancel / undo set 1 -> set 1 unchecks, rest timer cancels, set 2 becomes PR
    const resUndo = toggleSessionSet(session, item.id, item.sets[0].id, bestMap, settings, t0 + 12_000);
    session = resUndo.session;
    assert.equal(resUndo.markedComplete, false);
    assert.equal(session.exercises[0].sets[0].completed, false);
    assert.equal(session.exercises[0].sets[0].isPR, false);
    assert.equal(session.restEndsAt, null);
    assert.equal(session.exercises[0].sets[1].isPR, true);
  });
});

describe('stats, PRs & backup validation', () => {
  it('computes sessions count, weekly streak, volume, muscle breakdown, PRs, and heatmap', () => {
    const now = new Date('2026-12-07T15:00:00').getTime();
    const sessions: CompletedSession[] = [
      {
        id: 'c1',
        name: 'Leg day',
        focus: 'Legs',
        startedAt: '2026-11-30T10:00:00',
        finishedAt: '2026-11-30T10:45:00',
        durationMs: 45 * 60_000,
        exercises: [
          {
            id: 'e1',
            exerciseId: 'Leg_Press',
            sets: [
              { id: 's1', weightKg: 100, reps: 10, completed: true },
              { id: 's2', weightKg: 120, reps: 8, completed: true },
            ],
          },
        ],
      },
      {
        id: 'c2',
        name: 'Arms & shoulders',
        focus: 'Arms',
        startedAt: '2026-12-07T10:00:00',
        finishedAt: '2026-12-07T10:30:00',
        durationMs: 30 * 60_000,
        exercises: [
          {
            id: 'e2',
            exerciseId: 'Barbell_Curl',
            sets: [
              { id: 's3', weightKg: 30, reps: 10, completed: true },
              { id: 's4', weightKg: 35, reps: 8, completed: false },
            ],
          },
        ],
      },
    ];

    const stats = computeStats(sessions, exercisesById, now);
    assert.equal(stats.totalSessions, 2);
    assert.equal(stats.sessionsThisWeek, 1);
    assert.equal(stats.weeklyStreak, 2);
    assert.equal(stats.totalCompletedSets, 3);
    assert.equal(stats.totalVolumeKg, 100 * 10 + 120 * 8 + 30 * 10);
    assert.equal(stats.heatmapWeeks.length, 12);
    assert.equal(stats.heatmapWeeks[11][0].count, 1);
    assert.equal(stats.muscleGroupSets[0].group, 'Legs');
    assert.equal(stats.muscleGroupSets[0].sets, 2);

    const legPressBest = stats.personalRecords.find(
      (p) => p.exerciseId === 'Leg_Press',
    );
    assert.ok(legPressBest);
    assert.equal(legPressBest.maxWeightKg, 120);
    assert.equal(isNewSetPR(125, 6, legPressBest), true);
    assert.equal(isNewSetPR(120, 8, legPressBest), false);
    assert.equal(isNewSetPR(120, 10, legPressBest), true);
  });
  it('celebrates a PR and flags a set below last time', () => {
    const best = {
      exerciseId: 'Leg_Press',
      maxWeightKg: 120,
      repsAtMaxWeight: 8,
      est1RmKg: 152,
      achievedAt: '2026-11-30T10:45:00',
    };
    const lastSets = [
      { id: 'l1', weightKg: 100, reps: 10, completed: true },
      { id: 'l2', weightKg: 120, reps: 8, completed: true },
    ];
    // New PR wins, even though it is also above last time.
    assert.equal(getSetCelebration(125, 6, best, lastSets, 1), 'pr');
    assert.equal(getSetCelebration(120, 10, best, lastSets, 1), 'pr');
    // Less weight than the same set last time, or same weight fewer reps.
    assert.equal(getSetCelebration(90, 10, best, lastSets, 0), 'below-last');
    assert.equal(getSetCelebration(100, 8, best, lastSets, 0), 'below-last');
    // Matching last time is neither a PR nor below it.
    assert.equal(getSetCelebration(100, 10, best, lastSets, 0), null);
    // No history at all: first logged set is a PR, empty sets are ignored.
    assert.equal(getSetCelebration(60, 10, undefined, undefined, 0), 'pr');
    assert.equal(getSetCelebration(0, 10, best, lastSets, 0), null);
  });


  it('rejects invalid backup JSON and accepts valid backup payloads', () => {
    assert.throws(() => parseBackupJson('not json'));
    assert.throws(() => parseBackupJson('{"routines": "bad"}'));

    const valid = parseBackupJson(
      JSON.stringify({
        routines: [],
        activeSession: null,
        sessions: [],
        machineNotes: { Leg_Press: 'Seat pin 4' },
        bodyweightLog: [{ id: 'b1', date: '2026-12-07', weightKg: 78.5 }],
        settings: { unit: 'kg', defaultRestSec: 90, autoStartRest: true },
      }),
    );
    assert.equal(valid.machineNotes.Leg_Press, 'Seat pin 4');
    assert.equal(valid.bodyweightLog.length, 1);
    assert.equal(valid.settings.unit, 'kg');
  });
});
