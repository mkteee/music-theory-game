import { setMuted } from '../audio/player';
import { useMuted } from '../audio/useMuted';
import { currentDailyStreak, levelForXp, localDay, xpForLevel, type Progress } from '../game/progress';

interface Props {
  progress: Progress;
  onHome: () => void;
  /** Only offered on the topic list, so a round isn't lost to a stray tap. */
  onSettings?: (() => void) | undefined;
  showSound: boolean;
}

export function Header({ progress, onHome, onSettings, showSound }: Props) {
  const muted = useMuted();
  const level = levelForXp(progress.xp);
  const floor = xpForLevel(level);
  const ceiling = xpForLevel(level + 1);
  const pct = ((progress.xp - floor) / (ceiling - floor)) * 100;
  const streak = currentDailyStreak(progress, localDay(new Date()));
  const accuracy = progress.answered ? Math.round((progress.correct / progress.answered) * 100) : 0;

  return (
    <header className="header">
      <div className="header-top">
        <button type="button" className="logo" onClick={onHome}>
          TECHNO<span>THEORY</span>
        </button>
        {onSettings && (
          <button type="button" className="settings-button" onClick={onSettings}>
            Settings
          </button>
        )}
        {showSound && (
          <button
            type="button"
            className="settings-button"
            aria-label="Sound"
            aria-pressed={!muted}
            onClick={() => { setMuted(!muted); }}
          >
            {muted ? '🔇 Off' : '🔊 On'}
          </button>
        )}
      </div>
      <div className="stats">
        <div className="level" title={`${progress.xp} XP total`}>
          <span className="level-badge">LV {level}</span>
          <div className="xp-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}>
            <div className="xp-fill" style={{ width: `${pct}%` }} />
          </div>
          <span className="muted">
            {progress.xp - floor}/{ceiling - floor} XP
          </span>
        </div>
        <span className={streak > 0 ? 'streak on' : 'streak'} title="Days in a row with at least one answer">
          🔥 {streak} day{streak === 1 ? '' : 's'}
        </span>
        <span className="muted" title="All-time accuracy">
          🎯 {accuracy}%
        </span>
      </div>
    </header>
  );
}
