import { useMemo, useState } from 'react';
import {
  Check,
  ChevronRight,
  Cpu,
  Info,
  LayoutGrid,
  List,
  Minus,
  Play,
  Plus,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import type { ExerciseBest } from '../lib/gym.ts';
import { formatWeightNumber } from '../lib/gym.ts';
import type {
  ActiveSession,
  BodyGroup,
  EquipmentType,
  Exercise,
  Unit,
  WorkoutRoutine,
} from '../types.ts';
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

interface CatalogViewProps {
  exercises: readonly Exercise[];
  activeSession: ActiveSession | null;
  routines: readonly WorkoutRoutine[];
  unit: Unit;
  machineNotes: Record<string, string>;
  bestMap: Map<string, ExerciseBest>;
  onSetExerciseSets: (exercise: Exercise, targetSets: number) => void;
  onInspectExercise: (exercise: Exercise) => void;
  onStartRoutine: (routine: WorkoutRoutine) => void;
  onCreateSplit: () => void;
}

export function CatalogView({
  exercises,
  activeSession,
  routines,
  unit,
  machineNotes,
  bestMap,
  onSetExerciseSets,
  onInspectExercise,
  onStartRoutine,
  onCreateSplit,
}: CatalogViewProps) {
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState<'All' | BodyGroup>('All');
  const [equipment, setEquipment] = useState<'All' | EquipmentType>('All');
  const [muscle, setMuscle] = useState<string>('All');
  const [mechanic, setMechanic] = useState<'All' | 'compound' | 'isolation'>('All');
  const [level, setLevel] = useState<'All' | 'beginner' | 'intermediate' | 'expert'>('All');
  const [onlyInSession, setOnlyInSession] = useState(false);
  const [density, setDensity] = useState<'grid' | 'list'>('grid');
  const [limit, setLimit] = useState(48);

  const sessionSetCounts = useMemo(() => {
    const map = new Map<string, number>();
    if (!activeSession) return map;
    for (const ex of activeSession.exercises) {
      map.set(ex.exerciseId, ex.sets.length);
    }
    return map;
  }, [activeSession]);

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
      if (onlyInSession && !sessionSetCounts.has(ex.id)) return false;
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
    onlyInSession,
    sessionSetCounts,
  ]);

  const advancedFilterCount =
    [equipment !== 'All', muscle !== 'All', mechanic !== 'All', level !== 'All', onlyInSession].filter(Boolean).length;
  const hasActiveFilters = query !== '' || group !== 'All' || advancedFilterCount > 0;

  const resetFilters = () => {
    setQuery('');
    setGroup('All');
    setEquipment('All');
    setMuscle('All');
    setMechanic('All');
    setLevel('All');
    setOnlyInSession(false);
    setLimit(48);
  };

  const visible = filtered.slice(0, limit);
  const inSessionCount = activeSession?.exercises.length ?? 0;

  return (
    <div>
      <header className="catalog-header">
        <h1 className="page-title">Workouts</h1>
        <button type="button" className="btn btn-secondary" onClick={onCreateSplit}>
          <Plus size={16} strokeWidth={1.8} />
          New split
        </button>
      </header>
      {routines.length > 0 && (
        <div className="chip-row splits-quickbar" aria-label="My saved splits">
          {routines.map((routine) => (
            <button key={routine.id} type="button" className="chip" onClick={() => onStartRoutine(routine)}>
              <Play size={14} strokeWidth={1.8} />
              {routine.name}
            </button>
          ))}
        </div>
      )}

      {/* Multi-Layer Filtration Panel */}
      <section className="filter-panel" aria-label="Filter workouts">
        <div className="filter-search-row">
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
                setLimit(48);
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

          <div className="view-toggle" role="group" aria-label="Card layout">
            <button
              type="button"
              className={`view-toggle-btn ${density === 'grid' ? 'is-active' : ''}`}
              aria-label="Grid view"
              aria-pressed={density === 'grid'}
              onClick={() => setDensity('grid')}
            >
              <LayoutGrid size={16} strokeWidth={1.5} />
            </button>
            <button
              type="button"
              className={`view-toggle-btn ${density === 'list' ? 'is-active' : ''}`}
              aria-label="List view"
              aria-pressed={density === 'list'}
              onClick={() => setDensity('list')}
            >
              <List size={16} strokeWidth={1.5} />
            </button>
          </div>
        </div>

        {/* Body Group Tabs */}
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
                setLimit(48);
              }}
            >
              <span>{g}</span>
              <span className="chip-count">{groupCounts[g] ?? 0}</span>
            </button>
          ))}
        </div>

        <FilterDisclosure count={advancedFilterCount}>
          {/* Machine / Equipment Filter */}
          <div className="chip-row">
            {EQUIPMENTS.map((eq) => (
              <button
                key={eq}
                type="button"
                className={`chip ${equipment === eq ? 'is-selected' : ''}`}
                aria-pressed={equipment === eq}
                onClick={() => {
                  setEquipment(eq);
                  setLimit(48);
                }}
              >
                {eq === 'All' ? 'All equipment' : eq}
              </button>
            ))}
          </div>

          {/* Specific Target Muscle Sub-Filter */}
          <div className="chip-row">
            <button
              type="button"
              className={`chip ${muscle === 'All' ? 'is-volt-soft' : ''}`}
              onClick={() => {
                setMuscle('All');
                setLimit(48);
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
                  setLimit(48);
                }}
              >
                {m}
              </button>
            ))}
          </div>

          {/* Mechanic, Level, In-Session & Result Count */}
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
                  setLimit(48);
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
                  setLimit(48);
                }}
              >
                <option value="All">All levels</option>
                <option value="beginner">Beginner</option>
                <option value="intermediate">Intermediate</option>
                <option value="expert">Expert</option>
              </select>

              {inSessionCount > 0 && (
                <button
                  type="button"
                  className={`chip ${onlyInSession ? 'is-volt-soft' : ''}`}
                  onClick={() => {
                    setOnlyInSession((prev) => !prev);
                    setLimit(48);
                  }}
                >
                  <Check size={13} strokeWidth={1.8} />
                  <span>In session ({inSessionCount})</span>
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
      </section>

      {/* Results */}
      <p className="catalog-results secondary-text" role="status">
        {filtered.length} {filtered.length === 1 ? 'exercise' : 'exercises'}
      </p>
      {visible.length === 0 ? (
        <div className="empty-state">
          <div className="section-title">No workouts match these filters</div>
          <div className="secondary-text">
            Clear a filter or search for another muscle or machine
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={resetFilters}
          >
            Reset filters
          </button>
        </div>
      ) : density === 'grid' ? (
        <div className="card-grid card-grid-3">
          {visible.map((ex) => {
            const setCount = sessionSetCounts.get(ex.id) ?? 0;
            const note = machineNotes[ex.id];
            const pr = bestMap.get(ex.id);
            const primaryMuscle = ex.primaryMuscles[0] ?? ex.group;

            return (
              <article
                key={ex.id}
                className={`workout-card ${setCount > 0 ? 'is-in-session' : ''}`}
              >
                <div className="workout-media">
                  <ExercisePhoto
                    images={ex.images}
                    name={ex.name}
                    station={ex.station}
                    variant="fill"
                    zoomable
                  />
                </div>

                <div className="workout-body">
                  <button
                    type="button"
                    className="workout-title"
                    onClick={() => onInspectExercise(ex)}
                  >
                    {ex.name}
                    <ChevronRight size={18} strokeWidth={1.5} aria-hidden="true" />
                  </button>

                  <div className="workout-station">
                    <Cpu size={13} strokeWidth={1.5} />
                    <span className="station-tag-text">
                      {ex.station}
                      {note ? ` · ${note}` : ''}
                    </span>
                  </div>

                  <div className="row-between">
                    <span className="workout-sub">
                      {ex.group} · {primaryMuscle}
                    </span>
                    {pr && (
                      <span className="muted-text mono" style={{ fontSize: 12 }}>
                        Best {formatWeightNumber(pr.maxWeightKg, unit)}
                        {unit}×{pr.repsAtMaxWeight}
                      </span>
                    )}
                  </div>

                  <div className="workout-footer">
                    {setCount > 0 ? (
                      <div className="in-session-bar">
                        <span className="in-session-label">In session</span>
                        <div className="stepper is-volt">
                          <button
                            type="button"
                            className="stepper-btn"
                            aria-label={`Decrease sets for ${ex.name}`}
                            onClick={() => onSetExerciseSets(ex, setCount - 1)}
                          >
                            <Minus size={14} strokeWidth={1.5} />
                          </button>
                          <span className="stepper-val">
                            {setCount} {setCount === 1 ? 'set' : 'sets'}
                          </span>
                          <button
                            type="button"
                            className="stepper-btn"
                            aria-label={`Increase sets for ${ex.name}`}
                            onClick={() => onSetExerciseSets(ex, setCount + 1)}
                          >
                            <Plus size={14} strokeWidth={1.5} />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ width: '100%' }}
                        onClick={() => onSetExerciseSets(ex, 3)}
                      >
                        <Plus size={16} strokeWidth={1.6} />
                        <span>Add to session</span>
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="list-stack" style={{ gap: 8 }}>
          {visible.map((ex) => {
            const setCount = sessionSetCounts.get(ex.id) ?? 0;
            const note = machineNotes[ex.id];
            return (
              <div
                key={ex.id}
                className={`workout-row ${setCount > 0 ? 'is-in-session' : ''}`}
              >
                <button
                  type="button"
                  className="workout-row-main"
                  onClick={() => onInspectExercise(ex)}
                >
                  <ExercisePhoto
                    images={ex.images}
                    name={ex.name}
                    station={ex.station}
                    variant="thumb"
                  />
                  <div style={{ minWidth: 0 }}>
                    <div
                      className="text-truncate"
                      style={{ fontWeight: 500, fontSize: 15 }}
                    >
                      {ex.name}
                    </div>
                    <div className="muted-text mono text-truncate">
                      {ex.station}
                      {note ? ` · ${note}` : ''} · {ex.group}
                    </div>
                  </div>
                </button>

                <div className="row-wrap" style={{ gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon"
                    aria-label={`Details for ${ex.name}`}
                    onClick={() => onInspectExercise(ex)}
                  >
                    <Info size={16} strokeWidth={1.5} />
                  </button>

                  {setCount > 0 ? (
                    <div className="stepper is-volt">
                      <button
                        type="button"
                        className="stepper-btn"
                        aria-label={`Decrease sets for ${ex.name}`}
                        onClick={() => onSetExerciseSets(ex, setCount - 1)}
                      >
                        <Minus size={14} strokeWidth={1.5} />
                      </button>
                      <span className="stepper-val">{setCount} sets</span>
                      <button
                        type="button"
                        className="stepper-btn"
                        aria-label={`Increase sets for ${ex.name}`}
                        onClick={() => onSetExerciseSets(ex, setCount + 1)}
                      >
                        <Plus size={14} strokeWidth={1.5} />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => onSetExerciseSets(ex, 3)}
                    >
                      <Plus size={14} strokeWidth={1.6} />
                      <span>Add</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {visible.length < filtered.length && (
        <div style={{ marginTop: 20, textAlign: 'center' }}>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setLimit((prev) => prev + 48)}
          >
            Load more ({filtered.length - visible.length} remaining)
          </button>
        </div>
      )}
    </div>
  );
}
