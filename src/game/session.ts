import { filterSummary, isFiltered } from '../theory/filterGroups';
import type { QuestionFilter } from '../theory/filter';
import { keyList } from '../theory/keys';
import { getTopic, type Question, type TopicId } from '../theory/questions';
import { nextFocusQuestion } from './keyFocus';
import type { Progress } from './progress';
import { nextQuestion } from './repetition';

/** What a quiz round draws its questions from. */
export type Session =
  | { kind: 'topic'; topicId: TopicId; filter: QuestionFilter }
  /** Several topics, but only in these keys. */
  | { kind: 'focus'; keys: readonly string[] }
  /** Questions picked in advance (see review.ts). */
  | { kind: 'review'; questions: readonly Question[] };

export function sessionTitle(session: Session): string {
  if (session.kind === 'review') return 'Daily review';
  return session.kind === 'focus' ? 'Key focus' : getTopic(session.topicId).title;
}

/** What the round was narrowed down to, or null for a mixed round. */
export function sessionScope(session: Session): string | null {
  if (session.kind === 'review') return null;
  if (session.kind === 'focus') return keyList(session.keys);
  return isFiltered(session.filter) ? `Custom: ${filterSummary(session.topicId, session.filter)}` : null;
}

/** Question number `index` of the round. */
export function nextInSession(session: Session, index: number, progress: Progress, previous?: Question): Question {
  if (session.kind === 'review') {
    const question = session.questions[index];
    if (!question) throw new Error(`The review has no question ${index + 1}`);
    return question;
  }
  if (session.kind === 'focus') return nextFocusQuestion(session.keys, progress, previous);
  return nextQuestion(session.topicId, progress.items[session.topicId], previous, Math.random, session.filter);
}
