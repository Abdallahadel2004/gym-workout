import { useMemo, useState } from 'react';
import { Check, Info, RotateCcw, Search, X } from 'lucide-react';
import type { BodyGroup, EquipmentType, Exercise } from '../types.ts';
import { ExercisePhoto } from './ExercisePhoto.tsx';
import { FilterDisclosure } from './FilterDisclosure.tsx';

const BODY_GROUPS: Array<'All' | BodyGroup> = [
  'All',
  'Legs',
  'Arms',
  'Chest',
  'Back',
  'Shoulders',
  'Core',
  'Cardio',
];

const EQUIPMENTS: Array<'All' | EquipmentType> = [
  'All',
  'Machine',
  'Cable',
  'Dumbbell',
  'Barbell',
  'EZ curl bar',
  'Bodyweight',
  'Kettlebell',
  'Bands',
];

interface ExercisePickerModalProps {
  exercises: readonly Exercise[];
  initialSelectedIds?: readonly string[];
  onConfirm: (selectedIds: string[]) => void;
  onInspect: (exercise: Exercise) => void;
  onClose: () => void;
}

export function ExercisePickerModal({
  exercises,
  initialSelectedIds = [],
  onConfirm,
  onInspect,
  onClose,
}: ExercisePickerModalProps) {
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState<'All' | BodyGroup>('All');
  const [equipment, setEquipment] = useState<'All' | EquipmentType>('All');
  const [muscle, setMuscle] = useState<string>('All');
  const [mechanic, setMechanic] = useState<'All' | 'compound' | 'isolation'>('All');
  const [level, setLevel] = useState<'All' | 'beginner' | 'intermediate' | 'expert'>('All');
  const [onlySelected, setOnlySelected] = useState(false);
  const [hideAdded, setHideAdded] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [limit, setLimit] = useState(40);

  const alreadySet = useMemo(
    () => new Set(initialSelectedIds),
    [initialSelectedIds],
  );
  const selectedSet = useMemo(() => new Set(selected), [selected]);

  const groupCounts = useMemo(() => {
    const counts: Record<string, number> = { All: exercises.length };
    for (const ex of exercises) {
      counts[ex.group] = (counts[ex.group] ?? 0) + 1;
    }
    return counts;
  }, [exercises]);

  const availableMuscles = useMemo(() => {
    const set = new Set<string>();
    for (const ex of exercises) {
      if (group !== 'All' && ex.group !== group) continue;
      for (const m of ex.primaryMuscles) set.add(m.toLowerCase());
    }
    return Array.from(set).sort();
  }, [exercises, group]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return exercises.filter((ex) => {
      if (group !== 'All' && ex.group !== group) return false;
      if (equipment !== 'All' && ex.equipment !== equipment) return false;
      if (
        muscle !== 'All' &&
        !ex.primaryMuscles.some((m) => m.toLowerCase() === muscle)
      ) {
        return false;
      }
      if (mechanic !== 'All' && ex.mechanic !== mechanic) return false;
      if (level !== 'All' && ex.level.toLowerCase() !== level) return false;
      if (onlySelected && !selectedSet.has(ex.id)) return false;
      if (hideAdded && alreadySet.has(ex.id)) return false;
      if (!q) return true;
      return (
        ex.name.toLowerCase().includes(q) ||
        ex.station.toLowerCase().includes(q) ||
        ex.equipment.toLowerCase().includes(q) ||
        ex.primaryMuscles.some((m) => m.toLowerCase().includes(q))
      );
    });
  }, [
    exercises,
    query,
    group,
    equipment,
    muscle,
    mechanic,
    level,
    onlySelected,
    hideAdded,
    selectedSet,
    alreadySet,
  ]);

  const advancedFilterCount =
    [equipment !== 'All', muscle !== 'All', mechanic !== 'All', level !== 'All', onlySelected, hideAdded].filter(Boolean).length;
  const hasActiveFilters = query !== '' || group !== 'All' || advancedFilterCount > 0;

  const resetFilters = () => {
    setQuery('');
    setGroup('All');
    setEquipment('All');
    setMuscle('All');
    setMechanic('All');
    setLevel('All');
    setOnlySelected(false);
    setHideAdded(false);
    setLimit(40);
  };

  const visible = filtered.slice(0, limit);

  const toggleSelect = (id: string) => {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Choose exercises"
      onClick={onClose}
    >
      <div
        className="modal-panel picker-panel"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <div>
            <h2 className="section-title">Add exercises</h2>
            <div className="muted-text" role="status">
              {filtered.length} {filtered.length === 1 ? 'exercise' : 'exercises'}
            </div>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            aria-label="Close exercise picker"
            onClick={onClose}
          >
            <X size={18} strokeWidth={1.5} />
          </button>
        </div>

        {/* Pinned Search & Multi-Layer Filter Bar */}
        <div className="picker-filter-bar">
          <div className="search-wrap">
            <Search size={16} strokeWidth={1.5} className="search-icon" />
            <input
              type="search"
              className="input search-input"
              aria-label="Search exercises"
              placeholder="Exercise, muscle, or machine"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setLimit(40);
              }}
            />
            {query && (
              <button
                type="button"
                className="search-clear-btn"
                aria-label="Clear search"
                onClick={() => setQuery('')}
              >
                <X size={15} strokeWidth={1.5} />
              </button>
            )}
          </div>

          <div className="chip-row">
            {BODY_GROUPS.map((g) => (
              <button
                key={g}
                type="button"
                className={`chip ${group === g ? 'is-accent' : ''}`}
                aria-pressed={group === g}
                onClick={() => {
                  setGroup(g);
                  setMuscle('All');
                  setLimit(40);
                }}
              >
                <span>{g}</span>
                <span className="chip-count">{groupCounts[g] ?? 0}</span>
              </button>
            ))}
          </div>

          <FilterDisclosure count={advancedFilterCount}>
            <div className="chip-row">
              {EQUIPMENTS.map((eq) => (
                <button
                  key={eq}
                  type="button"
                  className={`chip ${equipment === eq ? 'is-selected' : ''}`}
                  aria-pressed={equipment === eq}
                  onClick={() => {
                    setEquipment(eq);
                    setLimit(40);
                  }}
                >
                  {eq === 'All' ? 'All equipment' : eq}
                </button>
              ))}
            </div>

            <div className="chip-row">
              <button
                type="button"
                className={`chip ${muscle === 'All' ? 'is-volt-soft' : ''}`}
                onClick={() => {
                  setMuscle('All');
                  setLimit(40);
                }}
              >
                All muscles
              </button>
              {availableMuscles.map((m) => (
                <button
                  key={m}
                  type="button"
                  className={`chip ${muscle === m ? 'is-volt-soft' : ''}`}
                  style={{ textTransform: 'capitalize' }}
                  onClick={() => {
                    setMuscle(m);
                    setLimit(40);
                  }}
                >
                  {m}
                </button>
              ))}
            </div>

            <div className="filter-meta-row">
              <div className="row-wrap" style={{ gap: 8 }}>
                <select
                  aria-label="Filter by movement mechanic"
                  className="select filter-select"
                  value={mechanic}
                  onChange={(e) => {
                    setMechanic(
                      e.target.value as 'All' | 'compound' | 'isolation',
                    );
                    setLimit(40);
                  }}
                >
                  <option value="All">All mechanics</option>
                  <option value="compound">Compound</option>
                  <option value="isolation">Isolation</option>
                </select>

                <select
                  aria-label="Filter by difficulty level"
                  className="select filter-select"
                  value={level}
                  onChange={(e) => {
                    setLevel(
                      e.target.value as
                        | 'All'
                        | 'beginner'
                        | 'intermediate'
                        | 'expert',
                    );
                    setLimit(40);
                  }}
                >
                  <option value="All">All levels</option>
                  <option value="beginner">Beginner</option>
                  <option value="intermediate">Intermediate</option>
                  <option value="expert">Expert</option>
                </select>

                {selected.length > 0 && (
                  <button
                    type="button"
                    className={`chip ${onlySelected ? 'is-volt-soft' : ''}`}
                    onClick={() => {
                      setOnlySelected((prev) => !prev);
                      setLimit(40);
                    }}
                  >
                    <Check size={13} strokeWidth={1.8} />
                    <span>Selected ({selected.length})</span>
                  </button>
                )}

                {initialSelectedIds.length > 0 && (
                  <button
                    type="button"
                    className={`chip ${hideAdded ? 'is-selected' : ''}`}
                    onClick={() => {
                      setHideAdded((prev) => !prev);
                      setLimit(40);
                    }}
                  >
                    Hide added
                  </button>
                )}

                {hasActiveFilters && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={resetFilters}
                  >
                    <RotateCcw size={14} strokeWidth={1.5} />
                    <span>Reset</span>
                  </button>
                )}
              </div>
            </div>
          </FilterDisclosure>
        </div>

        {/* Scrollable Exercise Results */}
        <div className="modal-body" style={{ flex: 1 }}>
          <div className="list-stack" style={{ gap: 8 }}>
            {visible.map((ex) => {
              const isSelected = selectedSet.has(ex.id);
              const isExisting = alreadySet.has(ex.id);
              return (
                <div
                  key={ex.id}
                  className={`picker-row ${isSelected ? 'is-selected' : ''}`}
                >
                  <button
                    type="button"
                    className="picker-row-main"
                    aria-pressed={isSelected}
                    onClick={() => toggleSelect(ex.id)}
                  >
                    <ExercisePhoto
                      images={ex.images}
                      name={ex.name}
                      station={ex.station}
                      variant="thumb"
                    />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="text-truncate" style={{ fontWeight: 500 }}>
                        {ex.name}
                      </div>
                      <div className="muted-text mono text-truncate">
                        {ex.station} · {ex.group}
                      </div>
                      {isExisting && (
                        <div
                          className="muted-text"
                          style={{ color: 'var(--accent)' }}
                        >
                          Already in workout
                        </div>
                      )}
                    </div>
                  </button>

                  <button
                    type="button"
                    className="btn btn-ghost btn-icon"
                    aria-label={`Inspect ${ex.name}`}
                    onClick={() => onInspect(ex)}
                  >
                    <Info size={16} strokeWidth={1.5} />
                  </button>

                  <button
                    type="button"
                    className={`check-btn picker-check ${isSelected ? 'is-checked' : ''}`}
                    aria-label={isSelected ? `Deselect ${ex.name}` : `Select ${ex.name}`}
                    onClick={() => toggleSelect(ex.id)}
                  >
                    <Check size={16} strokeWidth={1.8} />
                  </button>
                </div>
              );
            })}

            {visible.length === 0 && (
              <div className="empty-state">
                <div className="secondary-text">
                  No exercises match these filters
                </div>
                {hasActiveFilters && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={resetFilters}
                  >
                    Reset filters
                  </button>
                )}
              </div>
            )}

            {visible.length < filtered.length && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setLimit((prev) => prev + 40)}
              >
                Show more ({filtered.length - visible.length} remaining)
              </button>
            )}
          </div>
        </div>

        <div className="modal-foot">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={selected.length === 0}
            onClick={() => onConfirm(selected)}
          >
            Add {selected.length > 0 ? selected.length : ''} selected
          </button>
        </div>
      </div>
    </div>
  );
}
