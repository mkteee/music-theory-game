import { generateQuestion, TOPICS, type Question, type TopicId } from '../theory/questions';
import { pick, shuffle, type Rng } from '../theory/random';
import { dueness } from './memory';
import { levelForXp, type Progress } from './progress';
import { nextQuestion, weakSpots } from './repetition';

export const REVIEW_LENGTH = 10;

/** Topics a review can draw on: unlocked and trained before, as there is nothing to review in the others. */
export function reviewTopics(progress: Progress): TopicId[] {
  const level = levelForXp(progress.xp);
  return TOPICS.filter((t) => t.unlockLevel <= level && Object.keys(progress.items[t.id] ?? {}).length > 0).map((t) => t.id);
}

interface ReviewItem {
  topicId: TopicId;
  item: string;
}

/** Everything due by today, the most overdue (compared to its interval) first. */
function dueItems(progress: Progress, today: string): ReviewItem[] {
  return reviewTopics(progress)
    .flatMap((topicId) =>
      Object.entries(progress.memory[topicId] ?? {}).map(([item, memory]) => ({ topicId, item, due: dueness(topicId, item, memory, today) })),
    )
    .filter(({ due }) => due >= 1)
    .sort((a, b) => b.due - a.due);
}

export const countDue = (progress: Progress, today: string) => dueItems(progress, today).length;

/** A question about one item, or null if the topic doesn't ask about it (any more). */
function questionAbout(topicId: TopicId, item: string, progress: Progress, rng: Rng): Question | null {
  for (let i = 0; i < 1500; i++) {
    const q = generateQuestion(topicId, rng, { strengths: progress.items[topicId] ?? {} });
    if (q.item === item) return q;
  }
  return null;
}

/**
 * The questions of a review: what is due today. If that is too little, weak spots that aren't due
 * yet and then anything from the same topics fill it up. Empty if nothing was trained yet.
 */
export function buildReview(progress: Progress, today: string, rng: Rng = Math.random): Question[] {
  const topics = reviewTopics(progress);
  if (topics.length === 0) return [];

  const weak = topics.flatMap((topicId) =>
    weakSpots(progress.items[topicId]).map((item) => ({ topicId, item, strength: progress.items[topicId]?.[item] ?? 0 })),
  );
  const questions: Question[] = [];
  const asked = (q: ReviewItem) => questions.some((o) => o.topicId === q.topicId && o.item === q.item);
  // The sort is stable, so equally weak ones stay shuffled.
  for (const { topicId, item } of [...dueItems(progress, today), ...shuffle(weak, rng).sort((a, b) => a.strength - b.strength)]) {
    if (questions.length === REVIEW_LENGTH) break;
    if (asked({ topicId, item })) continue;
    const q = questionAbout(topicId, item, progress, rng);
    if (q) questions.push(q);
  }

  for (let tries = 0; questions.length < REVIEW_LENGTH; tries++) {
    const topicId = pick(topics, rng);
    const q = nextQuestion(topicId, progress.items[topicId], questions.at(-1), rng);
    // A topic can have fewer items than there are gaps to fill: then repeat some.
    if (!asked(q) || tries > 100) questions.push(q);
  }
  return shuffle(questions, rng);
}
