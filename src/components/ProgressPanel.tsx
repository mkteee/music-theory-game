import { badges, type Progress } from '../game/progress';

/** Badges and accuracy: kept small, below the topics. */
export function ProgressPanel({ progress }: { progress: Progress }) {
  const accuracy = progress.answered ? Math.round((progress.correct / progress.answered) * 100) : 0;
  const list = badges(progress);

  return (
    <section className="progress">
      <details>
        <summary>
          Badges {list.filter((b) => b.earned).length}/{list.length} · {accuracy}% of all answers correct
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
