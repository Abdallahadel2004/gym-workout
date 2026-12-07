import { useMemo, useState } from 'react';
import { Copy, Edit3, Play, Plus, Trash2 } from 'lucide-react';
import { formatRelativeDate } from '../lib/gym.ts';
import type {
  ActiveSession,
  Exercise,
  WorkoutFocus,
  WorkoutRoutine,
} from '../types.ts';
import { ExercisePhoto } from './ExercisePhoto.tsx';

const FOCUS_FILTERS: Array<'All' | WorkoutFocus> = [
  'All',
  'Legs',
  'Arms',
  'Chest',
  'Back',
  'Shoulders',
  'Core',
  'Full body',
];

interface SplitsViewProps {
  routines: readonly WorkoutRoutine[];
  exercisesById: Map<string, Exercise>;
  activeSession: ActiveSession | null;
  onStartRoutine: (routine: WorkoutRoutine) => void;
  onResumeActive: () => void;
  onCreateRoutine: () => void;
  onEditRoutine: (routine: WorkoutRoutine) => void;
  onDuplicateRoutine: (routine: WorkoutRoutine) => void;
  onDeleteRoutine: (routineId: string) => void;
  onInspectExercise: (exercise: Exercise) => void;
}

export function SplitsView({
  routines,
  exercisesById,
  activeSession,
  onStartRoutine,
  onResumeActive,
  onCreateRoutine,
  onEditRoutine,
  onDuplicateRoutine,
  onDeleteRoutine,
  onInspectExercise,
}: SplitsViewProps) {
  const [filter, setFilter] = useState<'All' | WorkoutFocus>('All');

  const visible = useMemo(() => {
    if (filter === 'All') return routines;
    return routines.filter((r) => r.focus === filter);
  }, [routines, filter]);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">My splits</h1>
          <p className="page-subtitle">
            Save your own Leg, Arm, Chest, or Back templates for quick loading
          </p>
        </div>

        <button
          type="button"
          className="btn btn-primary"
          onClick={onCreateRoutine}
        >
          <Plus size={16} strokeWidth={1.6} />
          <span>New split</span>
        </button>
      </div>

      {routines.length > 0 && (
        <div className="chip-row" style={{ marginBottom: 16 }}>
          {FOCUS_FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              className={`chip ${filter === f ? 'is-accent' : ''}`}
              onClick={() => setFilter(f)}
            >
              {f}
            </button>
          ))}
        </div>
      )}

      {visible.length === 0 ? (
        <div className="empty-state">
          <div className="section-title">
            {routines.length === 0
              ? 'No saved splits yet'
              : 'No splits in this body group'}
          </div>
          <div className="secondary-text">
            Build a split here or pick workouts on the home tab and click Save
            as split inside your session
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={onCreateRoutine}
          >
            <Plus size={16} strokeWidth={1.6} />
            <span>Create split</span>
          </button>
        </div>
      ) : (
        <div className="card-grid">
          {visible.map((routine) => {
            const totalSets = routine.exercises.reduce(
              (sum, ex) => sum + ex.sets.length,
              0,
            );
            const isThisActive = activeSession?.routineId === routine.id;
            const thumbItems = routine.exercises
              .slice(0, 4)
              .map((item) => exercisesById.get(item.exerciseId))
              .filter((ex): ex is Exercise => Boolean(ex));

            return (
              <div key={routine.id} className="card routine-card">
                <div className="routine-header-row">
                  <div>
                    <h2 className="routine-title">{routine.name}</h2>
                    <div className="muted-text mono" style={{ marginTop: 4 }}>
                      {routine.exercises.length} exercises · {totalSets} sets
                      {routine.lastPerformedAt
                        ? ` · ${formatRelativeDate(routine.lastPerformedAt)}`
                        : ''}
                    </div>
                  </div>
                  <span className="meta-tag">{routine.focus}</span>
                </div>

                {thumbItems.length > 0 && (
                  <div className="routine-thumbs">
                    {thumbItems.map((ex) => (
                      <button
                        key={ex.id}
                        type="button"
                        className="routine-thumb-cell"
                        title={ex.name}
                        onClick={() => onInspectExercise(ex)}
                      >
                        <ExercisePhoto
                          images={ex.images}
                          name={ex.name}
                          station={ex.station}
                          variant="fill"
                        />
                      </button>
                    ))}
                  </div>
                )}

                <ul className="routine-list-preview">
                  {routine.exercises.slice(0, 4).map((item) => {
                    const meta = exercisesById.get(item.exerciseId);
                    if (!meta) return null;
                    return (
                      <li key={item.id} className="routine-preview-item">
                        <span className="text-truncate">{meta.name}</span>
                        <span className="mono muted-text">
                          {item.sets.length}×
                        </span>
                      </li>
                    );
                  })}
                  {routine.exercises.length > 4 && (
                    <li className="muted-text">
                      +{routine.exercises.length - 4} more
                    </li>
                  )}
                </ul>

                <div className="routine-actions">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    style={{ flex: 1 }}
                    onClick={() =>
                      isThisActive ? onResumeActive() : onStartRoutine(routine)
                    }
                  >
                    <Play size={15} strokeWidth={1.5} />
                    <span>{isThisActive ? 'Resume' : 'Start session'}</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-icon"
                    aria-label={`Edit ${routine.name}`}
                    onClick={() => onEditRoutine(routine)}
                  >
                    <Edit3 size={15} strokeWidth={1.5} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-icon"
                    aria-label={`Duplicate ${routine.name}`}
                    onClick={() => onDuplicateRoutine(routine)}
                  >
                    <Copy size={15} strokeWidth={1.5} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon"
                    aria-label={`Delete ${routine.name}`}
                    onClick={() => onDeleteRoutine(routine.id)}
                  >
                    <Trash2 size={15} strokeWidth={1.5} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
