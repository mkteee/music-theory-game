import type { Progress } from '../game/progress';
import { countWeakSpots, REVIEW_LENGTH, reviewTopics } from '../game/review';
import { useToday } from './useToday';

/** Entry above the topics: what needs work, from everywhere. */
export function ReviewCard({ progress, onStart }: { progress: Progress; onStart: () => void }) {
  const done = progress.lastReviewDay === useToday();
  const empty = reviewTopics(progress).length === 0;
  const weak = countWeakSpots(progress);
  const spots = weak === 0 ? 'no weak spots right now' : `${weak} weak spot${weak === 1 ? '' : 's'}`;
  return (
    <section className={empty ? 'topic focus locked' : 'topic focus'}>
      <button type="button" className="topic-start" disabled={empty} onClick={onStart}>
        <strong>Daily review</strong>
        <span className="muted">{REVIEW_LENGTH} questions a day across all your topics, weak spots first.</span>
        <span className={done ? 'topic-meta done' : 'topic-meta'}>
          {empty ? 'Train any topic first' : done ? `✓ Done for today · ${spots}` : `Not done today · ${spots}`}
        </span>
      </button>
    </section>
  );
}
