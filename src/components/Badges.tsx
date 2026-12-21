import { badges, type Progress } from '../game/progress';

export function Badges({ progress }: { progress: Progress }) {
  const list = badges(progress);
  return (
    <section>
      <h2>
        Badges <span className="muted">{list.filter((b) => b.earned).length}/{list.length}</span>
      </h2>
      <ul className="badges">
        {list.map((b) => (
          <li key={b.id} className={b.earned ? 'badge earned' : 'badge'} title={b.description}>
            <strong>{b.earned ? '★' : '☆'} {b.title}</strong>
            <span className="muted">{b.description}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
