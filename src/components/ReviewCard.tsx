import type { Progress } from '../game/progress';
import { countDue, REVIEW_LENGTH, reviewTopics } from '../game/review';
import { useToday } from './useToday';

function describe(due: number, done: boolean): string {
  if (done) return due > 0 ? `✓ Done for today · ${due} more due` : '✓ Done for today';
  if (due >= REVIEW_LENGTH) return `${REVIEW_LENGTH} questions you are about to forget`;
  if (due > 0) return `${due} question${due === 1 ? '' : 's'} you are about to forget, and some practice`;
  return `Nothing is due today, so ${REVIEW_LENGTH} questions of practice`;
}

/** The main thing to do each day: what is about to be forgotten, from everywhere. */
export function ReviewCard({ progress, onStart }: { progress: Progress; onStart: () => void }) {
  const today = useToday();
  const done = progress.lastReviewDay === today;
  const empty = reviewTopics(progress).length === 0;
  return (
    <section className={done || empty ? 'review' : 'review open'} aria-label="Daily review">
      <h2>Daily review</h2>
      <p className={done ? 'done' : undefined}>{empty ? 'Train any topic first, then review it here.' : describe(countDue(progress, today), done)}</p>
      {!empty && (
        <button type="button" className={done ? undefined : 'primary'} onClick={onStart}>
          {done ? 'Review more' : 'Start review'}
        </button>
      )}
    </section>
  );
}
