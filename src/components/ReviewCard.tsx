import type { Progress } from '../game/progress';
import { countDue, REVIEW_LENGTH, reviewTopics } from '../game/review';
import { useToday } from './useToday';

/** Entry above the topics: what is about to be forgotten, from everywhere. */
export function ReviewCard({ progress, onStart }: { progress: Progress; onStart: () => void }) {
  const today = useToday();
  const done = progress.lastReviewDay === today;
  const empty = reviewTopics(progress).length === 0;
  const due = countDue(progress, today);
  return (
    <section className={empty ? 'topic focus locked' : 'topic focus'}>
      <button type="button" className="topic-start" disabled={empty} onClick={onStart}>
        <strong>Daily review</strong>
        <span className="muted">{REVIEW_LENGTH} questions a day from all your topics, just before you would forget them.</span>
        <span className={done ? 'topic-meta done' : 'topic-meta'}>
          {empty ? 'Train any topic first' : done ? `✓ Done for today · ${due || 'nothing'} more due` : `Not done today · ${due || 'nothing'} due`}
        </span>
      </button>
    </section>
  );
}
