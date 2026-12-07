import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Minus,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  addSetToExercise,
  createId,
  kgToUnit,
  setExerciseSetCount,
  unitToKg,
} from '../lib/gym.ts';
import type {
  Exercise,
  RoutineExercise,
  Unit,
  WorkoutFocus,
  WorkoutRoutine,
} from '../types.ts';
import { ExercisePhoto } from './ExercisePhoto.tsx';
import { ExercisePickerModal } from './ExercisePickerModal.tsx';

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

interface WorkoutBuilderModalProps {
  routine: WorkoutRoutine | null;
  initialExerciseId?: string;
  exercises: readonly Exercise[];
  exercisesById: Map<string, Exercise>;
  unit: Unit;
  machineNotes: Record<string, string>;
  onSaveMachineNote: (exerciseId: string, note: string) => void;
  onInspectExercise: (exercise: Exercise) => void;
  onSave: (routine: WorkoutRoutine, startImmediately: boolean) => void;
  onClose: () => void;
}

export function WorkoutBuilderModal({
  routine,
  initialExerciseId,
  exercises,
  exercisesById,
  unit,
  machineNotes,
  onSaveMachineNote,
  onInspectExercise,
  onSave,
  onClose,
}: WorkoutBuilderModalProps) {
  const initialExercise = initialExerciseId
    ? exercisesById.get(initialExerciseId)
    : undefined;

  const [name, setName] = useState(
    routine?.name ?? (initialExercise ? `${initialExercise.group} workout` : ''),
  );
  const [focus, setFocus] = useState<WorkoutFocus>(
    routine?.focus ?? initialExercise?.group ?? 'Legs',
  );
  const [items, setItems] = useState<RoutineExercise[]>(() => {
    if (routine) {
      return routine.exercises.map((ex) => ({
        ...ex,
        sets: ex.sets.map((s) => ({ ...s })),
      }));
    }
    if (initialExerciseId) {
      return [
        {
          id: createId('rex'),
          exerciseId: initialExerciseId,
          sets: [
            { id: createId('set'), weightKg: 20, reps: 10 },
            { id: createId('set'), weightKg: 20, reps: 10 },
            { id: createId('set'), weightKg: 20, reps: 10 },
          ],
        },
      ];
    }
    return [];
  });
  const [pickerOpen, setPickerOpen] = useState(false);

  const handleAddExercises = (selectedIds: string[]) => {
    setItems((prev) => [
      ...prev,
      ...selectedIds.map((exerciseId) => ({
        id: createId('rex'),
        exerciseId,
        sets: [
          { id: createId('set'), weightKg: 20, reps: 10 },
          { id: createId('set'), weightKg: 20, reps: 10 },
          { id: createId('set'), weightKg: 20, reps: 10 },
        ],
      })),
    ]);
    setPickerOpen(false);
  };

  const moveItem = (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= items.length) return;
    setItems((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(nextIdx, 0, moved);
      return copy;
    });
  };

  const updateSetField = (
    itemIndex: number,
    setId: string,
    field: 'weightKg' | 'reps',
    value: number,
  ) => {
    setItems((prev) =>
      prev.map((item, idx) =>
        idx !== itemIndex
          ? item
          : {
              ...item,
              sets: item.sets.map((s) =>
                s.id !== setId ? s : { ...s, [field]: value },
              ),
            },
      ),
    );
  };

  const handleSubmit = (startImmediately: boolean) => {
    const cleanName = name.trim() || `${focus} workout`;
    onSave(
      {
        id: routine?.id ?? createId('routine'),
        name: cleanName,
        focus,
        exercises: items,
        lastPerformedAt: routine?.lastPerformedAt,
      },
      startImmediately,
    );
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={routine ? 'Edit workout' : 'Create workout'}
      onClick={onClose}
    >
      <div
        className="modal-panel"
        style={{ maxWidth: 760, height: '90vh' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <h2 className="section-title">
            {routine ? 'Edit workout' : 'New custom workout'}
          </h2>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            aria-label="Close workout builder"
            onClick={onClose}
          >
            <X size={18} strokeWidth={1.5} />
          </button>
        </div>

        <div className="modal-body" style={{ flex: 1 }}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr auto',
              gap: 12,
            }}
          >
            <div>
              <label
                htmlFor="builder-name"
                className="secondary-text"
                style={{ display: 'block', marginBottom: 6 }}
              >
                Workout name
              </label>
              <input
                id="builder-name"
                className="input"
                placeholder="Leg workout, Arm day, Push..."
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div>
              <label
                htmlFor="builder-focus"
                className="secondary-text"
                style={{ display: 'block', marginBottom: 6 }}
              >
                Split focus
              </label>
              <select
                id="builder-focus"
                className="select"
                value={focus}
                onChange={(e) => setFocus(e.target.value as WorkoutFocus)}
              >
                {FOCUS_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="row-between">
            <span className="secondary-text mono">
              {items.length} exercises ·{' '}
              {items.reduce((sum, ex) => sum + ex.sets.length, 0)} sets
            </span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setPickerOpen(true)}
            >
              <Plus size={16} strokeWidth={1.5} />
              <span>Add exercises</span>
            </button>
          </div>

          {items.length === 0 ? (
            <div className="empty-state">
              <div className="secondary-text">
                Pick exercises from the 880-movement library to build this workout
              </div>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setPickerOpen(true)}
              >
                <Plus size={16} strokeWidth={1.5} />
                <span>Browse exercises</span>
              </button>
            </div>
          ) : (
            <div className="list-stack">
              {items.map((item, idx) => {
                const meta = exercisesById.get(item.exerciseId);
                if (!meta) return null;
                return (
                  <div
                    key={item.id}
                    className="card"
                    style={{
                      backgroundColor: 'var(--bg-page)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 12,
                    }}
                  >
                    <div className="row-between" style={{ alignItems: 'flex-start' }}>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 12,
                          minWidth: 0,
                          flex: 1,
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => onInspectExercise(meta)}
                          aria-label={`Inspect ${meta.name}`}
                        >
                          <ExercisePhoto
                            images={meta.images}
                            name={meta.name}
                            station={meta.station}
                            variant="thumb"
                          />
                        </button>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 500 }}>{meta.name}</div>
                          <div className="muted-text mono">{meta.station}</div>
                        </div>
                      </div>

                      <div className="row-wrap" style={{ gap: 4 }}>
                        <button
                          type="button"
                          className="btn btn-ghost btn-icon"
                          aria-label="Move up"
                          disabled={idx === 0}
                          onClick={() => moveItem(idx, -1)}
                        >
                          <ArrowUp size={16} strokeWidth={1.5} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-icon"
                          aria-label="Move down"
                          disabled={idx === items.length - 1}
                          onClick={() => moveItem(idx, 1)}
                        >
                          <ArrowDown size={16} strokeWidth={1.5} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-icon"
                          aria-label={`Remove ${meta.name}`}
                          onClick={() =>
                            setItems((prev) =>
                              prev.filter((row) => row.id !== item.id),
                            )
                          }
                        >
                          <Trash2 size={16} strokeWidth={1.5} />
                        </button>
                      </div>
                    </div>

                    <div className="row-between" style={{ gap: 8 }}>
                      <input
                        className="input"
                        style={{ height: 34, fontSize: 13 }}
                        placeholder="Machine pin or setup note..."
                        value={machineNotes[item.exerciseId] ?? ''}
                        onChange={(e) =>
                          onSaveMachineNote(item.exerciseId, e.target.value)
                        }
                      />

                      <div className="stepper">
                        <button
                          type="button"
                          className="stepper-btn"
                          aria-label="Decrease sets"
                          onClick={() =>
                            setItems((prev) =>
                              prev.map((row, rIdx) =>
                                rIdx !== idx
                                  ? row
                                  : {
                                      ...row,
                                      sets: setExerciseSetCount(
                                        row.sets,
                                        row.sets.length - 1,
                                      ),
                                    },
                              ),
                            )
                          }
                        >
                          <Minus size={14} strokeWidth={1.5} />
                        </button>
                        <span className="stepper-val">
                          {item.sets.length}{' '}
                          {item.sets.length === 1 ? 'set' : 'sets'}
                        </span>
                        <button
                          type="button"
                          className="stepper-btn"
                          aria-label="Increase sets"
                          onClick={() =>
                            setItems((prev) =>
                              prev.map((row, rIdx) =>
                                rIdx !== idx
                                  ? row
                                  : {
                                      ...row,
                                      sets: setExerciseSetCount(
                                        row.sets,
                                        row.sets.length + 1,
                                      ),
                                    },
                              ),
                            )
                          }
                        >
                          <Plus size={14} strokeWidth={1.5} />
                        </button>
                      </div>
                    </div>

                    <div className="list-stack" style={{ gap: 6 }}>
                      <div
                        className="builder-set-row muted-text"
                        style={{ fontSize: 12 }}
                      >
                        <span style={{ textAlign: 'center' }}>Set</span>
                        <span style={{ textAlign: 'center' }}>
                          Weight ({unit})
                        </span>
                        <span style={{ textAlign: 'center' }}>Reps</span>
                        <span />
                      </div>
                      {item.sets.map((set, sIdx) => (
                        <div key={set.id} className="builder-set-row">
                          <span className="set-num">{sIdx + 1}</span>
                          <input
                            type="number"
                            inputMode="decimal"
                            step="0.5"
                            min="0"
                            aria-label={`Set ${sIdx + 1} weight`}
                            className="input input-compact"
                            value={kgToUnit(set.weightKg, unit) || ''}
                            placeholder="0"
                            onChange={(e) => {
                              const raw = parseFloat(e.target.value);
                              updateSetField(
                                idx,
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
                              updateSetField(
                                idx,
                                set.id,
                                'reps',
                                Number.isFinite(raw) ? Math.max(0, raw) : 0,
                              );
                            }}
                          />
                          <button
                            type="button"
                            className="btn btn-ghost btn-icon"
                            aria-label={`Remove set ${sIdx + 1}`}
                            disabled={item.sets.length <= 1}
                            onClick={() =>
                              setItems((prev) =>
                                prev.map((row, rIdx) =>
                                  rIdx !== idx
                                    ? row
                                    : {
                                        ...row,
                                        sets: row.sets.filter(
                                          (s) => s.id !== set.id,
                                        ),
                                      },
                                ),
                              )
                            }
                          >
                            <X size={14} strokeWidth={1.5} />
                          </button>
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() =>
                        setItems((prev) =>
                          prev.map((row, rIdx) =>
                            rIdx !== idx
                              ? row
                              : { ...row, sets: addSetToExercise(row.sets) },
                          ),
                        )
                      }
                    >
                      <Plus size={14} strokeWidth={1.5} />
                      <span>Add set</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="modal-foot">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={items.length === 0}
            style={{ opacity: items.length === 0 ? 0.45 : 1 }}
            onClick={() => handleSubmit(false)}
          >
            Save workout
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={items.length === 0}
            style={{ opacity: items.length === 0 ? 0.45 : 1 }}
            onClick={() => handleSubmit(true)}
          >
            Save & start
          </button>
        </div>
      </div>

      {pickerOpen && (
        <ExercisePickerModal
          exercises={exercises}
          initialSelectedIds={items.map((i) => i.exerciseId)}
          onConfirm={handleAddExercises}
          onInspect={onInspectExercise}
          onClose={() => setPickerOpen(false)}
        />
      )}
    </div>
  );
}
