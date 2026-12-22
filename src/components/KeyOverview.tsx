import { FOCUS_UNLOCK_LEVEL } from '../game/keyFocus';
import { keyLevel, type KeyLevel } from '../game/keyProgress';
import { levelForXp, type Progress } from '../game/progress';
import { MAJOR_KEYS, MINOR_KEYS, type MusicKey } from '../theory/keys';
import { useToday } from './useToday';

interface Props {
  progress: Progress;
  onStart: (key: string) => void;
  onExit: () => void;
}

const LEVEL_LABELS: Record<KeyLevel, string> = {
  new: 'Not trained',
  weak: 'Weak',
  growing: 'Getting there',
  solid: 'Solid',
};

export function KeyOverview({ progress, onStart, onExit }: Props) {
  const today = useToday();
  const locked = levelForXp(progress.xp) < FOCUS_UNLOCK_LEVEL;
  const grid = (title: string, keys: readonly MusicKey[]) => (
    <div role="group" aria-label={title}>
      <h3>{title}</h3>
      <div className="key-grid">
        {keys.map((key) => {
          const level = keyLevel(key, progress, today);
          return (
            <button type="button" key={key.id} className={`key-tile level-${level}`} disabled={locked} onClick={() => { onStart(key.id); }}>
              <strong>{key.label}</strong>
              <span>{LEVEL_LABELS[level]}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
  return (
    <section className="card">
      <button type="button" className="back" onClick={onExit}>
        ← Topics
      </button>
      <h2 className="prompt">Progress per key</h2>
      <p className="muted">
        {locked
          ? `How well you know each key. From level ${FOCUS_UNLOCK_LEVEL}, tapping a key trains it.`
          : 'How well you know each key. Tap one to train it.'}{' '}
        A key is solid once its scale, chords and progressions all are, and slowly fades if you leave it alone.
      </p>
      {grid('Minor', MINOR_KEYS)}
      {grid('Major', MAJOR_KEYS)}
    </section>
  );
}
