import { badges, currentDailyStreak, levelForXp, localDay, xpForLevel, type Progress } from '../game/progress';

/** Level, streak and badges: kept small, below the topics. */
export function ProgressPanel({ progress }: { progress: Progress }) {
  const level = levelForXp(progress.xp);
  const floor = xpForLevel(level);
  const ceiling = xpForLevel(level + 1);
  const pct = ((progress.xp - floor) / (ceiling - floor)) * 100;
  const streak = currentDailyStreak(progress, localDay(new Date()));
  const accuracy = progress.answered ? Math.round((progress.correct / progress.answered) * 100) : 0;
  const list = badges(progress);

  return (
    <section className="progress">
      <h2>Your progress</h2>
      <p className="stats">
        <span>Level {level}</span>
        <span>
          {progress.xp - floor}/{ceiling - floor} XP
        </span>
        <span>
          {streak} day{streak === 1 ? '' : 's'} in a row
        </span>
        <span>{accuracy}% correct</span>
      </p>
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
      <details>
        <summary>
          Badges {list.filter((b) => b.earned).length}/{list.length}
        </summary>
        <ul className="badges">
          {list.map((b) => (
            <li key={b.id} className={b.earned ? 'badge earned' : 'badge'}>
              <strong>{b.title}</strong>
              <span>{b.description}</span>
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}
