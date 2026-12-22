import { currentDailyStreak, levelForXp, xpForLevel, type Progress } from '../game/progress';
import { useToday } from './useToday';

/** Level, XP and streak in one row at the top. */
export function LevelBar({ progress }: { progress: Progress }) {
  const level = levelForXp(progress.xp);
  const floor = xpForLevel(level);
  const ceiling = xpForLevel(level + 1);
  const pct = ((progress.xp - floor) / (ceiling - floor)) * 100;
  const streak = currentDailyStreak(progress, useToday());
  const days = `${streak} day${streak === 1 ? '' : 's'}`;

  return (
    <div className="level-bar">
      <strong className="level-badge">Level {level}</strong>
      <div
        className="xp-bar"
        role="progressbar"
        aria-label="Progress to the next level"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(pct)}
      >
        <div style={{ width: `${pct}%` }} />
      </div>
      <span className="muted">
        {progress.xp - floor}/{ceiling - floor} XP
      </span>
      <span className={streak > 0 ? 'streak on' : 'streak'} title="Days in a row with at least one answer">
        <span aria-hidden="true">🔥</span> {days}
      </span>
    </div>
  );
}
