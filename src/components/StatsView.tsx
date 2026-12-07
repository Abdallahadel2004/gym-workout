import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Plus, Trash2 } from 'lucide-react';
import {
  computeStats,
  formatClock,
  formatDurationShort,
  formatVolume,
  formatWeightNumber,
  kgToUnit,
  todayIsoDate,
  unitToKg,
} from '../lib/gym.ts';
import type { HeatmapCell } from '../lib/gym.ts';
import type {
  BodyweightEntry,
  CompletedSession,
  Exercise,
  Unit,
} from '../types.ts';
import { ExercisePhoto } from './ExercisePhoto.tsx';

interface StatsViewProps {
  sessions: readonly CompletedSession[];
  exercisesById: Map<string, Exercise>;
  bodyweightLog: readonly BodyweightEntry[];
  unit: Unit;
  onAddBodyweight: (date: string, weightKg: number) => void;
  onDeleteBodyweight: (id: string) => void;
  onDeleteSession: (sessionId: string) => void;
  onInspectExercise: (exercise: Exercise) => void;
}

const DAY_LABELS = ['Mon', '', 'Wed', '', 'Fri', '', 'Sun'];

export function StatsView({
  sessions,
  exercisesById,
  bodyweightLog,
  unit,
  onAddBodyweight,
  onDeleteBodyweight,
  onDeleteSession,
  onInspectExercise,
}: StatsViewProps) {
  const stats = useMemo(
    () => computeStats(sessions, exercisesById),
    [sessions, exercisesById],
  );

  const [selectedCell, setSelectedCell] = useState<HeatmapCell | null>(null);
  const [expandedSessionId, setExpandedSessionId] = useState<string | null>(
    null,
  );
  const [bwInput, setBwInput] = useState('');
  const [bwDate, setBwDate] = useState(() => todayIsoDate());

  const sortedBw = useMemo(
    () => [...bodyweightLog].sort((a, b) => a.date.localeCompare(b.date)),
    [bodyweightLog],
  );

  const orderedSessions = useMemo(
    () => [...sessions].sort((a, b) => b.finishedAt.localeCompare(a.finishedAt)),
    [sessions],
  );

  const handleLogWeight = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(bwInput);
    if (!Number.isFinite(val) || val <= 0 || !bwDate) return;
    onAddBodyweight(bwDate, unitToKg(val, unit));
    setBwInput('');
  };

  // SVG chart coordinates for bodyweight
  const chartData = useMemo(() => {
    if (sortedBw.length === 0) return null;
    const width = 560;
    const height = 170;
    const padL = 44;
    const padR = 16;
    const padT = 16;
    const padB = 26;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    const values = sortedBw.map((b) => kgToUnit(b.weightKg, unit));
    const minVal = Math.min(...values);
    const maxVal = Math.max(...values);
    const padding = minVal === maxVal ? 2 : (maxVal - minVal) * 0.2;
    const yMin = Math.max(0, Math.floor((minVal - padding) * 2) / 2);
    const yMax = Math.ceil((maxVal + padding) * 2) / 2;
    const ySpan = Math.max(1, yMax - yMin);

    const points = sortedBw.map((entry, idx) => {
      const val = kgToUnit(entry.weightKg, unit);
      const x =
        sortedBw.length === 1
          ? padL + plotW / 2
          : padL + (idx / (sortedBw.length - 1)) * plotW;
      const y = padT + (1 - (val - yMin) / ySpan) * plotH;
      return { x, y, val, date: entry.date, id: entry.id };
    });

    const polyline = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const baselineY = (padT + plotH).toFixed(1);
    const areaPath =
      points.length > 1
        ? `M ${points[0].x.toFixed(1)} ${baselineY} ` +
          points.map((p) => `L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ') +
          ` L ${points[points.length - 1].x.toFixed(1)} ${baselineY} Z`
        : '';
    const yTicks = [yMax, (yMax + yMin) / 2, yMin].map((v) => ({
      label: Number.isInteger(v) ? String(v) : v.toFixed(1),
      y: padT + (1 - (v - yMin) / ySpan) * plotH,
    }));

    const firstVal = values[0];
    const lastVal = values[values.length - 1];
    const delta = Math.round((lastVal - firstVal) * 10) / 10;

    return {
      width,
      height,
      padL,
      padR,
      points,
      polyline,
      areaPath,
      yTicks,
      delta,
      lastVal,
    };
  }, [sortedBw, unit]);

  const totalHoursText =
    stats.totalDurationMs >= 3_600_000
      ? `${(stats.totalDurationMs / 3_600_000).toFixed(1)}h`
      : `${Math.round(stats.totalDurationMs / 60_000)}m`;

  const avgMin =
    stats.totalSessions > 0 ? Math.round(stats.avgDurationMs / 60_000) : 0;

  return (
    <div className="list-stack" style={{ gap: 16 }}>
      <div className="page-header" style={{ marginBottom: 8 }}>
        <div>
          <h1 className="page-title">Stats & progress</h1>
          <p className="page-subtitle">
            Sessions logged, training volume, consistency, and personal records
          </p>
        </div>
      </div>

      {/* Row 1: 4 Compact Stat Cards (Numbers Only) */}
      <div className="stat-cards-row">
        <div className="stat-card">
          <span className="stat-label">Sessions completed</span>
          <span className="stat-value">{stats.totalSessions}</span>
          <span className="stat-caption mono">
            {stats.sessionsThisWeek} this week
          </span>
        </div>

        <div className="stat-card">
          <span className="stat-label">Weekly streak</span>
          <span className="stat-value">{stats.weeklyStreak} wk</span>
          <span className="stat-caption">Consecutive active weeks</span>
        </div>

        <div className="stat-card">
          <span className="stat-label">Total volume</span>
          <span className="stat-value">
            {formatVolume(stats.totalVolumeKg, unit)} {unit}
          </span>
          <span className="stat-caption mono">
            {stats.totalCompletedSets} completed sets
          </span>
        </div>

        <div className="stat-card">
          <span className="stat-label">Time trained</span>
          <span className="stat-value">{totalHoursText}</span>
          <span className="stat-caption mono">Avg {avgMin}m per session</span>
        </div>
      </div>

      {/* Row 2: 12-Week Workout Consistency Heatmap */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="row-between">
          <div>
            <h2 className="section-title">Workout consistency</h2>
            <div className="muted-text">Last 12 weeks</div>
          </div>
          <div className="row-wrap muted-text mono" style={{ fontSize: 11 }}>
            <span>Less</span>
            <span
              className="heatmap-cell"
              style={{ width: 12, height: 12, display: 'inline-block' }}
            />
            <span
              className="heatmap-cell is-l1"
              style={{ width: 12, height: 12, display: 'inline-block' }}
            />
            <span
              className="heatmap-cell is-l2"
              style={{ width: 12, height: 12, display: 'inline-block' }}
            />
            <span
              className="heatmap-cell is-l3"
              style={{ width: 12, height: 12, display: 'inline-block' }}
            />
            <span>More</span>
          </div>
        </div>

        <div className="heatmap-scroll">
          <div className="heatmap-wrap">
            <div className="heatmap-day-labels">
              {DAY_LABELS.map((lbl, idx) => (
                <span key={idx}>{lbl}</span>
              ))}
            </div>

            <div className="heatmap-weeks">
              {stats.heatmapWeeks.map((week, wIdx) => {
                const firstDay = new Date(`${week[0].date}T00:00:00`);
                const prevWeekFirst =
                  wIdx > 0
                    ? new Date(`${stats.heatmapWeeks[wIdx - 1][0].date}T00:00:00`)
                    : null;
                const showMonth =
                  wIdx === 0 ||
                  (prevWeekFirst &&
                    firstDay.getMonth() !== prevWeekFirst.getMonth());
                const monthLabel = showMonth
                  ? firstDay.toLocaleDateString('en-US', { month: 'short' })
                  : '';

                return (
                  <div key={week[0].date} className="heatmap-week-col">
                    <div className="heatmap-month-label">{monthLabel}</div>
                    {week.map((cell) => {
                      const levelClass =
                        cell.count === 0
                          ? ''
                          : cell.sets >= 16 || cell.count >= 2
                            ? 'is-l3'
                            : cell.sets >= 8
                              ? 'is-l2'
                              : 'is-l1';
                      const isSelected = selectedCell?.date === cell.date;
                      return (
                        <button
                          key={cell.date}
                          type="button"
                          aria-label={`${cell.date}: ${cell.count} sessions`}
                          className={`heatmap-cell ${levelClass} ${
                            cell.isToday ? 'is-today' : ''
                          } ${cell.isFuture ? 'is-future' : ''} ${
                            isSelected ? 'is-selected' : ''
                          }`}
                          onClick={() => setSelectedCell(cell)}
                        />
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="muted-text mono">
          {selectedCell
            ? selectedCell.count > 0
              ? `${selectedCell.date}: ${selectedCell.titles.join(', ')} (${selectedCell.sets} sets, ${formatDurationShort(selectedCell.durationMs)})`
              : `${selectedCell.date}: Rest day`
            : 'Tap any square to inspect that day'}
        </div>
      </div>

      {/* Row 3: Asymmetric 2-col (Bodyweight Trend Chart + Muscle Breakdown) */}
      <div className="stats-asymmetric">
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="row-between">
            <div>
              <h2 className="section-title">Bodyweight tracker</h2>
              <div className="muted-text mono">
                {chartData
                  ? `Latest ${chartData.lastVal} ${unit}${
                      sortedBw.length > 1
                        ? ` (${chartData.delta >= 0 ? '+' : ''}${chartData.delta} ${unit} overall)`
                        : ''
                    }`
                  : 'Log weight to track trend over time'}
              </div>
            </div>
          </div>

          <form
            onSubmit={handleLogWeight}
            className="row-wrap"
            style={{ gap: 8 }}
          >
            <input
              type="number"
              inputMode="decimal"
              step="0.1"
              min="20"
              max="400"
              placeholder={`Weight (${unit})`}
              aria-label={`Bodyweight in ${unit}`}
              className="input"
              style={{ width: 132 }}
              value={bwInput}
              onChange={(e) => setBwInput(e.target.value)}
            />
            <input
              type="date"
              aria-label="Bodyweight date"
              className="input"
              style={{ width: 156 }}
              value={bwDate}
              onChange={(e) => setBwDate(e.target.value)}
            />
            <button type="submit" className="btn btn-primary btn-sm" style={{ height: 40 }}>
              <Plus size={15} strokeWidth={1.5} />
              <span>Log weight</span>
            </button>
          </form>

          {chartData ? (
            <svg
              viewBox={`0 0 ${chartData.width} ${chartData.height}`}
              style={{ width: '100%', height: 'auto', display: 'block' }}
              role="img"
              aria-label="Bodyweight trend chart"
            >
              <defs>
                <linearGradient id="bwArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="rgba(200,245,66,0.18)" />
                  <stop offset="100%" stopColor="rgba(200,245,66,0)" />
                </linearGradient>
              </defs>
              {chartData.yTicks.map((tick, idx) => (
                <g key={idx}>
                  <line
                    x1={chartData.padL}
                    x2={chartData.width - chartData.padR}
                    y1={tick.y}
                    y2={tick.y}
                    stroke="rgba(255,255,255,0.08)"
                    strokeWidth="1"
                  />
                  <text
                    x={chartData.padL - 8}
                    y={tick.y + 4}
                    textAnchor="end"
                    fill="#868690"
                    fontSize="11"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {tick.label}
                  </text>
                </g>
              ))}

              {chartData.areaPath && (
                <path d={chartData.areaPath} fill="url(#bwArea)" />
              )}

              {chartData.points.length > 1 && (
                <polyline
                  fill="none"
                  stroke="#C8F542"
                  strokeWidth="2"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  points={chartData.polyline}
                />
              )}

              {chartData.points.map((pt) => (
                <g key={pt.id}>
                  <circle cx={pt.x} cy={pt.y} r="4" fill="#C8F542" />
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r="6"
                    fill="none"
                    stroke="#09090B"
                    strokeWidth="1.5"
                  />
                </g>
              ))}

              <text
                x={chartData.padL}
                y={chartData.height - 6}
                fill="#868690"
                fontSize="11"
                fontFamily="JetBrains Mono, monospace"
              >
                {sortedBw[0].date}
              </text>
              {sortedBw.length > 1 && (
                <text
                  x={chartData.width - chartData.padR}
                  y={chartData.height - 6}
                  textAnchor="end"
                  fill="#868690"
                  fontSize="11"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {sortedBw[sortedBw.length - 1].date}
                </text>
              )}
            </svg>
          ) : (
            <div className="empty-state" style={{ padding: 24 }}>
              <div className="muted-text">No bodyweight entries yet</div>
            </div>
          )}

          {sortedBw.length > 0 && (
            <div className="row-wrap" style={{ gap: 8 }}>
              {[...sortedBw].reverse().slice(0, 5).map((entry) => (
                <span
                  key={entry.id}
                  className="station-tag"
                  style={{ gap: 8 }}
                >
                  <span>
                    {entry.date} · {formatWeightNumber(entry.weightKg, unit)}{' '}
                    {unit}
                  </span>
                  <button
                    type="button"
                    aria-label={`Delete entry ${entry.date}`}
                    onClick={() => onDeleteBodyweight(entry.id)}
                    style={{ color: 'var(--text-muted)', display: 'inline-flex' }}
                  >
                    <Trash2 size={12} strokeWidth={1.5} />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Ranked Muscle Group Breakdown */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <h2 className="section-title">Sets by muscle group</h2>
            <div className="muted-text">Completed working sets</div>
          </div>

          {stats.muscleGroupSets.length === 0 ? (
            <div className="empty-state" style={{ padding: 24 }}>
              <div className="muted-text">
                Complete a session to see muscle balance
              </div>
            </div>
          ) : (
            <div className="bar-list">
              {stats.muscleGroupSets.map((row) => (
                <div key={row.group} className="bar-row">
                  <div className="bar-row-head">
                    <span>{row.group}</span>
                    <span className="mono muted-text">
                      {row.sets} ({row.sharePct}%)
                    </span>
                  </div>
                  <div className="bar-track">
                    <div
                      className="bar-fill"
                      style={{ width: `${Math.max(4, row.sharePct)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Row 4: Personal Records & Session History */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="row-between">
          <h2 className="section-title">Personal records</h2>
          <span className="muted-text mono">
            {stats.personalRecords.length} lifts tracked
          </span>
        </div>

        {stats.personalRecords.length === 0 ? (
          <div className="muted-text">
            Log weighted sets in a session to record your personal bests
          </div>
        ) : (
          <div className="list-stack" style={{ gap: 8 }}>
            {stats.personalRecords.slice(0, 10).map((pr) => {
              const meta = exercisesById.get(pr.exerciseId);
              if (!meta) return null;
              return (
                <div
                  key={pr.exerciseId}
                  className="picker-row"
                  style={{ justifyContent: 'space-between' }}
                >
                  <button
                    type="button"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      minWidth: 0,
                      textAlign: 'left',
                    }}
                    onClick={() => onInspectExercise(meta)}
                  >
                    <ExercisePhoto
                      images={meta.images}
                      name={meta.name}
                      station={meta.station}
                      variant="thumb"
                    />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 500 }}>{meta.name}</div>
                      <div className="muted-text mono">{meta.station}</div>
                    </div>
                  </button>

                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <div className="mono" style={{ color: 'var(--accent)', fontWeight: 500 }}>
                      {formatWeightNumber(pr.maxWeightKg, unit)} {unit} ×{' '}
                      {pr.repsAtMaxWeight}
                    </div>
                    <div className="muted-text mono">
                      Est. 1RM {formatWeightNumber(pr.est1RmKg, unit)} {unit}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="row-between">
          <h2 className="section-title">Session history</h2>
          <span className="muted-text mono">{orderedSessions.length} total</span>
        </div>

        {orderedSessions.length === 0 ? (
          <div className="muted-text">
            No completed sessions yet. Start any workout and press Stop & finish
            when done
          </div>
        ) : (
          <div className="list-stack" style={{ gap: 8 }}>
            {orderedSessions.map((sess) => {
              const isOpen = expandedSessionId === sess.id;
              let doneSets = 0;
              let volKg = 0;
              for (const ex of sess.exercises) {
                for (const s of ex.sets) {
                  if (s.completed) {
                    doneSets += 1;
                    volKg += s.weightKg * s.reps;
                  }
                }
              }

              return (
                <div
                  key={sess.id}
                  className="card"
                  style={{ backgroundColor: 'var(--bg-page)', padding: 12 }}
                >
                  <div className="row-between">
                    <button
                      type="button"
                      style={{ textAlign: 'left', flex: 1, minWidth: 0 }}
                      onClick={() =>
                        setExpandedSessionId(isOpen ? null : sess.id)
                      }
                    >
                      <div className="row-wrap">
                        <span style={{ fontWeight: 500 }}>{sess.name}</span>
                        <span className="meta-tag">{sess.focus}</span>
                      </div>
                      <div className="muted-text mono" style={{ marginTop: 4 }}>
                        {new Date(sess.finishedAt).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                        })}{' '}
                        · {formatClock(sess.durationMs)} · {doneSets} sets ·{' '}
                        {formatVolume(volKg, unit)} {unit}
                      </div>
                    </button>

                    <div className="row-wrap" style={{ gap: 4 }}>
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon"
                        aria-label="Toggle session details"
                        onClick={() =>
                          setExpandedSessionId(isOpen ? null : sess.id)
                        }
                      >
                        {isOpen ? (
                          <ChevronUp size={16} strokeWidth={1.5} />
                        ) : (
                          <ChevronDown size={16} strokeWidth={1.5} />
                        )}
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon"
                        aria-label={`Delete ${sess.name}`}
                        onClick={() => onDeleteSession(sess.id)}
                      >
                        <Trash2 size={15} strokeWidth={1.5} />
                      </button>
                    </div>
                  </div>

                  {isOpen && (
                    <div
                      className="list-stack"
                      style={{
                        gap: 6,
                        marginTop: 12,
                        paddingTop: 12,
                        borderTop: '1px solid var(--border)',
                      }}
                    >
                      {sess.exercises.map((ex) => {
                        const meta = exercisesById.get(ex.exerciseId);
                        const completed = ex.sets.filter((s) => s.completed);
                        if (!meta || completed.length === 0) return null;
                        return (
                          <div key={ex.id} className="row-between">
                            <span className="secondary-text">{meta.name}</span>
                            <span className="mono muted-text">
                              {completed
                                .map(
                                  (s) =>
                                    `${formatWeightNumber(s.weightKg, unit)}×${s.reps}`,
                                )
                                .join(', ')}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
