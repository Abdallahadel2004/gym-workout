import { useState } from 'react';
import { Check, Cpu, Minus, Plus, X } from 'lucide-react';
import type { ExerciseBest } from '../lib/gym.ts';
import { formatWeightNumber } from '../lib/gym.ts';
import type { Exercise, SessionSet, Unit, WorkoutRoutine } from '../types.ts';
import { ExercisePhoto } from './ExercisePhoto.tsx';

interface ExerciseDetailModalProps {
  exercise: Exercise;
  unit: Unit;
  machineNote: string;
  onSaveMachineNote: (exerciseId: string, note: string) => void;
  routines: readonly WorkoutRoutine[];
  sessionSetCount: number;
  onSetSessionCount: (exercise: Exercise, targetSets: number) => void;
  onAddToRoutine: (routineId: string, exerciseId: string) => void;
  onCreateRoutineWithExercise: (exerciseId: string) => void;
  lastSets?: readonly SessionSet[];
  personalBest?: ExerciseBest;
  onClose: () => void;
}

export function ExerciseDetailModal({
  exercise,
  unit,
  machineNote,
  onSaveMachineNote,
  routines,
  sessionSetCount,
  onSetSessionCount,
  onAddToRoutine,
  onCreateRoutineWithExercise,
  lastSets,
  personalBest,
  onClose,
}: ExerciseDetailModalProps) {
  const [selectedRoutineId, setSelectedRoutineId] = useState(
    routines[0]?.id ?? '',
  );
  const [addedBanner, setAddedBanner] = useState<string | null>(null);

  const handleAddToRoutine = () => {
    if (!selectedRoutineId) return;
    const routine = routines.find((r) => r.id === selectedRoutineId);
    onAddToRoutine(selectedRoutineId, exercise.id);
    setAddedBanner(`Added to ${routine?.name ?? 'split'}`);
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={exercise.name}
      onClick={onClose}
    >
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div>
            <h2 className="section-title">{exercise.name}</h2>
            <div className="muted-text" style={{ textTransform: 'capitalize' }}>
              {exercise.group} · {exercise.equipment} · {exercise.level}
            </div>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            aria-label="Close exercise details"
            onClick={onClose}
          >
            <X size={18} strokeWidth={1.5} />
          </button>
        </div>

        <div className="modal-body">
          {/* Single clean static photo */}
          <ExercisePhoto
            images={exercise.images}
            name={exercise.name}
            station={exercise.station}
            variant="detail"
            zoomable
          />

          {/* Machine & Station Callout */}
          <div
            className="card"
            style={{ backgroundColor: 'var(--bg-raised)', padding: 12 }}
          >
            <div className="row-between" style={{ marginBottom: 8 }}>
              <span className="station-tag">
                <Cpu size={14} strokeWidth={1.5} />
                <span>{exercise.station}</span>
              </span>
              {exercise.mechanic && (
                <span className="meta-tag" style={{ textTransform: 'capitalize' }}>
                  {exercise.mechanic}
                </span>
              )}
            </div>
            <div className="secondary-text" style={{ textTransform: 'capitalize' }}>
              Primary: {exercise.primaryMuscles.join(', ') || 'General'}
              {exercise.secondaryMuscles.length > 0
                ? ` · Secondary: ${exercise.secondaryMuscles.join(', ')}`
                : ''}
            </div>
          </div>

          {/* Personal Machine Setup Note */}
          <div>
            <label
              htmlFor="detail-machine-note"
              className="secondary-text"
              style={{ display: 'block', marginBottom: 6 }}
            >
              My machine setup note
            </label>
            <input
              id="detail-machine-note"
              className="input"
              value={machineNote}
              placeholder="Seat pin, pulley height, handle grip..."
              onChange={(e) => onSaveMachineNote(exercise.id, e.target.value)}
            />
          </div>

          {/* PR & Last Performance */}
          {(personalBest || (lastSets && lastSets.length > 0)) && (
            <div
              className="card"
              style={{
                backgroundColor: 'var(--bg-page)',
                padding: 12,
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              {personalBest && (
                <div className="row-between">
                  <span className="secondary-text">Personal record</span>
                  <span className="mono" style={{ color: 'var(--accent)' }}>
                    {formatWeightNumber(personalBest.maxWeightKg, unit)} {unit} ×{' '}
                    {personalBest.repsAtMaxWeight}
                  </span>
                </div>
              )}
              {lastSets && lastSets.length > 0 && (
                <div className="row-between">
                  <span className="secondary-text">Last session</span>
                  <span className="mono secondary-text">
                    {lastSets
                      .map(
                        (s) =>
                          `${formatWeightNumber(s.weightKg, unit)}${unit}×${s.reps}`,
                      )
                      .join(', ')}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Setup & Instructions */}
          {exercise.instructions.length > 0 && (
            <div className="list-stack" style={{ gap: 8 }}>
              <div className="section-title" style={{ fontSize: 14 }}>
                How to set up and perform
              </div>
              <ol
                style={{
                  margin: 0,
                  paddingLeft: 18,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                  color: 'var(--text-secondary)',
                }}
              >
                {exercise.instructions.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>
            </div>
          )}

          {addedBanner && (
            <div
              className="mono"
              style={{ color: 'var(--positive)', fontSize: 13 }}
            >
              {addedBanner}
            </div>
          )}
        </div>

        <div className="modal-foot" style={{ justifyContent: 'space-between' }}>
          <div className="row-wrap" style={{ flex: 1 }}>
            {routines.length > 0 && (
              <>
                <select
                  aria-label="Choose split"
                  className="select"
                  style={{ width: 'auto', minWidth: 140, height: 36 }}
                  value={selectedRoutineId}
                  onChange={(e) => setSelectedRoutineId(e.target.value)}
                >
                  {routines.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleAddToRoutine}
                >
                  <Plus size={15} strokeWidth={1.5} />
                  <span>Save to split</span>
                </button>
              </>
            )}
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                onClose();
                onCreateRoutineWithExercise(exercise.id);
              }}
            >
              New split
            </button>
          </div>

          {sessionSetCount > 0 ? (
            <div className="in-session-bar" style={{ height: 36 }}>
              <span className="in-session-label">
                <Check size={14} strokeWidth={2} style={{ verticalAlign: -2 }} /> In
                session
              </span>
              <div className="stepper is-volt">
                <button
                  type="button"
                  className="stepper-btn"
                  aria-label="Decrease sets"
                  onClick={() =>
                    onSetSessionCount(exercise, sessionSetCount - 1)
                  }
                >
                  <Minus size={14} strokeWidth={1.5} />
                </button>
                <span className="stepper-val">{sessionSetCount} sets</span>
                <button
                  type="button"
                  className="stepper-btn"
                  aria-label="Increase sets"
                  onClick={() =>
                    onSetSessionCount(exercise, sessionSetCount + 1)
                  }
                >
                  <Plus size={14} strokeWidth={1.5} />
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => onSetSessionCount(exercise, 3)}
            >
              <Plus size={15} strokeWidth={1.5} />
              <span>Add to session</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
