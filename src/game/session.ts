import { filterSummary, isFiltered } from '../theory/filterGroups';
import type { QuestionFilter } from '../theory/filter';
import { getTopic, type Question, type TopicId } from '../theory/questions';
import type { Progress } from './progress';
import { nextQuestion } from './repetition';

/** What a quiz round draws its questions from. */
export interface Session {
  kind: 'topic';
  topicId: TopicId;
  filter: QuestionFilter;
}

export const sessionTitle = (session: Session) => getTopic(session.topicId).title;

/** What the round was narrowed down to, or null for a mixed round. */
export const sessionScope = (session: Session): string | null =>
  isFiltered(session.filter) ? filterSummary(session.topicId, session.filter) : null;

export function nextInSession(session: Session, progress: Progress, previous?: Question): Question {
  return nextQuestion(session.topicId, progress.items[session.topicId], previous, Math.random, session.filter);
}
