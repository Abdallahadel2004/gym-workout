import { useEffect, useState } from 'react';
import { Flag, Pause, Play, RotateCcw, Timer } from 'lucide-react';
import { formatClock, playRestChime } from '../lib/gym.ts';

const PRESETS_SEC = [30, 45, 60, 90, 120, 180];

function formatTenthsClock(ms: number): string {
  const safe = Math.max(0, ms);
  const tenths = Math.floor((safe % 1000) / 100);
  return `${formatClock(safe)}.${tenths}`;
}

export function StopwatchPanel() {
  const [mode, setMode] = useState<'stopwatch' | 'countdown'>('stopwatch');
  const [now, setNow] = useState(() => Date.now());

  // Stopwatch state
  const [swAccumulatedMs, setSwAccumulatedMs] = useState(0);
  const [swRunningSince, setSwRunningSince] = useState<number | null>(null);
  const [laps, setLaps] = useState<number[]>([]);

  // Countdown state
  const [cdTotalSec, setCdTotalSec] = useState(60);
  const [cdRemainingMs, setCdRemainingMs] = useState(60_000);
  const [cdEndsAt, setCdEndsAt] = useState<number | null>(null);

  useEffect(() => {
    if (swRunningSince === null && cdEndsAt === null) return;
    const id = window.setInterval(() => setNow(Date.now()), 100);
    return () => window.clearInterval(id);
  }, [swRunningSince, cdEndsAt]);

  useEffect(() => {
    if (cdEndsAt !== null && now >= cdEndsAt) {
      setCdEndsAt(null);
      setCdRemainingMs(0);
      playRestChime();
    }
  }, [cdEndsAt, now]);

  const swElapsedMs =
    swRunningSince !== null
      ? swAccumulatedMs + (now - swRunningSince)
      : swAccumulatedMs;

  const cdLeftMs =
    cdEndsAt !== null ? Math.max(0, cdEndsAt - now) : cdRemainingMs;

  const toggleStopwatch = () => {
    const t = Date.now();
    setNow(t);
    if (swRunningSince !== null) {
      setSwAccumulatedMs((prev) => prev + (t - swRunningSince));
      setSwRunningSince(null);
    } else {
      setSwRunningSince(t);
    }
  };

  const resetStopwatch = () => {
    setSwRunningSince(null);
    setSwAccumulatedMs(0);
    setLaps([]);
  };

  const recordLap = () => {
    const t = Date.now();
    const current =
      swRunningSince !== null ? swAccumulatedMs + (t - swRunningSince) : swAccumulatedMs;
    if (current > 0) {
      setLaps((prev) => [current, ...prev]);
    }
  };

  const startCountdownPreset = (sec: number) => {
    const t = Date.now();
    setNow(t);
    setCdTotalSec(sec);
    setCdRemainingMs(sec * 1000);
    setCdEndsAt(t + sec * 1000);
  };

  const toggleCountdown = () => {
    const t = Date.now();
    setNow(t);
    if (cdEndsAt !== null) {
      setCdRemainingMs(Math.max(0, cdEndsAt - t));
      setCdEndsAt(null);
    } else {
      const base = cdRemainingMs > 0 ? cdRemainingMs : cdTotalSec * 1000;
      setCdRemainingMs(base);
      setCdEndsAt(t + base);
    }
  };

  const resetCountdown = () => {
    setCdEndsAt(null);
    setCdRemainingMs(cdTotalSec * 1000);
  };

  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="row-between">
        <div className="row-wrap">
          <Timer size={18} strokeWidth={1.5} color="var(--accent)" />
          <span className="section-title">Gym stopwatch & timer</span>
        </div>
        <div className="row-wrap" style={{ gap: 4 }}>
          <button
            type="button"
            className={`chip ${mode === 'stopwatch' ? 'is-selected' : ''}`}
            onClick={() => setMode('stopwatch')}
          >
            Stopwatch
          </button>
          <button
            type="button"
            className={`chip ${mode === 'countdown' ? 'is-selected' : ''}`}
            onClick={() => setMode('countdown')}
          >
            Countdown
          </button>
        </div>
      </div>

      {mode === 'stopwatch' ? (
        <>
          <div
            className="mono"
            style={{
              fontSize: 40,
              lineHeight: '48px',
              fontWeight: 500,
              color: swRunningSince !== null ? 'var(--accent)' : 'var(--text-primary)',
            }}
          >
            {formatTenthsClock(swElapsedMs)}
          </div>

          <div className="row-wrap">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={toggleStopwatch}
            >
              {swRunningSince !== null ? (
                <>
                  <Pause size={15} strokeWidth={1.5} />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play size={15} strokeWidth={1.5} />
                  <span>{swAccumulatedMs > 0 ? 'Resume' : 'Start'}</span>
                </>
              )}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={swElapsedMs === 0}
              onClick={recordLap}
            >
              <Flag size={15} strokeWidth={1.5} />
              <span>Lap</span>
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              disabled={swElapsedMs === 0 && laps.length === 0}
              onClick={resetStopwatch}
            >
              <RotateCcw size={15} strokeWidth={1.5} />
              <span>Reset</span>
            </button>
          </div>

          {laps.length > 0 && (
            <div className="list-stack" style={{ gap: 4, maxHeight: 160, overflowY: 'auto' }}>
              {laps.map((lapMs, idx) => (
                <div
                  key={`${lapMs}-${idx}`}
                  className="row-between mono"
                  style={{
                    padding: '6px 10px',
                    borderRadius: 'var(--radius-sm)',
                    backgroundColor: 'var(--bg-raised)',
                    fontSize: 13,
                  }}
                >
                  <span className="muted-text">Lap {laps.length - idx}</span>
                  <span>{formatTenthsClock(lapMs)}</span>
                </div>
              ))}
            </div>
          )}
        </>
      ) : (
        <>
          <div
            className="mono"
            style={{
              fontSize: 40,
              lineHeight: '48px',
              fontWeight: 500,
              color: cdEndsAt !== null ? 'var(--accent)' : 'var(--text-primary)',
            }}
          >
            {formatClock(cdLeftMs)}
          </div>

          <div className="chip-row" style={{ marginBottom: 0 }}>
            {PRESETS_SEC.map((sec) => (
              <button
                key={sec}
                type="button"
                className={`chip ${cdTotalSec === sec ? 'is-accent' : ''}`}
                onClick={() => startCountdownPreset(sec)}
              >
                {sec < 60 ? `${sec}s` : `${sec / 60}m`}
              </button>
            ))}
          </div>

          <div className="row-wrap">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={toggleCountdown}
            >
              {cdEndsAt !== null ? (
                <>
                  <Pause size={15} strokeWidth={1.5} />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play size={15} strokeWidth={1.5} />
                  <span>Start</span>
                </>
              )}
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={resetCountdown}
            >
              <RotateCcw size={15} strokeWidth={1.5} />
              <span>Reset</span>
            </button>
          </div>
        </>
      )}
    </div>
  );
}
