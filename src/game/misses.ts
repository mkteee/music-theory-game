import { pretty } from '../theory/notes';
import type { Question, UserResponse } from '../theory/questions';

/** A missed question, as the summary of a round lists it. */
export interface Miss {
  title: string;
  /** The right answer. */
  answer: string;
  /** What went wrong, in one line. */
  hint: string;
}

export function missOf(question: Question, response: UserResponse, mistakes: readonly string[]): Miss {
  const { answer } = question;
  const short = answer.kind === 'choice' && response.kind === 'choice' ? answer.hints?.[response.value] : undefined;
  return {
    title: question.title ?? question.prompt,
    answer: answer.kind === 'choice' ? answer.correct : answer.correct.map(pretty).join(' '),
    hint: short ?? mistakes[0] ?? '',
  };
}
