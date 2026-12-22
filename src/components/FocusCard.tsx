import { FOCUS_UNLOCK_LEVEL } from '../game/keyFocus';
import { levelForXp, type Progress } from '../game/progress';
import { keyList } from '../theory/keys';

interface Props {
  progress: Progress;
  onStart: () => void;
  onChoose: () => void;
  onOverview: () => void;
}

/** Entry above the topics: one round across topics, in the keys you produce in. */
export function FocusCard({ progress, onStart, onChoose, onOverview }: Props) {
  const locked = levelForXp(progress.xp) < FOCUS_UNLOCK_LEVEL;
  const chosen = progress.focusKeys.length > 0;
  return (
    <section className={locked ? 'topic focus locked' : 'topic focus'}>
      <button type="button" className="topic-start" disabled={locked} onClick={chosen ? onStart : onChoose}>
        <strong>Key focus</strong>
        <span className="muted">Scales, chords and progressions mixed, only in the keys you produce in.</span>
        <span className="topic-meta">
          {locked ? `Unlocks at level ${FOCUS_UNLOCK_LEVEL}` : chosen ? keyList(progress.focusKeys) : 'Pick your keys to start'}
        </span>
      </button>
      <div className="topic-actions">
        {!locked && (
          <button type="button" onClick={onChoose}>
            Choose keys
          </button>
        )}
        <button type="button" onClick={onOverview}>
          Progress per key
        </button>
      </div>
    </section>
  );
}
