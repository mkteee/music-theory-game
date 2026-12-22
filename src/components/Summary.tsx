import type { Miss } from '../game/misses';
import { Ring } from './Ring';

interface Props {
  title: string;
  correct: number;
  total: number;
  xp: number;
  misses: readonly Miss[];
  onAgain: () => void;
  onExit: () => void;
}

/** The end of a round: the score, and what to look at again. */
export function Summary({ title, correct, total, xp, misses, onAgain, onExit }: Props) {
  return (
    <section className="summary screen">
      <div className="score">
        <div className="score-ring">
          <Ring value={correct / total} size={104} line={6} />
          <span className="big">
            {correct}/{total}
          </span>
        </div>
        <div>
          <h2>Round complete</h2>
          <p className="muted">
            {title} · +{xp} XP
          </p>
        </div>
      </div>
      {misses.length > 0 ? (
        <>
          <h3 className="list-title">Worth another look</h3>
          <ul className="list misses">
            {misses.map((miss, i) => (
              // The same question can be missed twice.
              <li key={i}>
                <strong>{miss.title}</strong>
                <span>{miss.answer}</span>
                <span className="muted">{miss.hint}</span>
              </li>
            ))}
          </ul>
          <p className="muted">These come up again sooner in your next rounds.</p>
        </>
      ) : (
        <p className="muted">Flawless set.</p>
      )}
      <div className="panel">
        {/* Focused so Enter keeps working as "continue" on the summary too. */}
        <button type="button" className="primary" onClick={onAgain} autoFocus>
          Play again <kbd>Enter</kbd>
        </button>
        <button type="button" onClick={onExit}>
          Back to topics
        </button>
      </div>
    </section>
  );
}
