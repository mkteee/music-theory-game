import { generateQuestion, type Question, type TopicId } from '../theory/questions';
import type { Rng } from '../theory/random';

// Smart repetition: every question practises an "item" (one scale, chord, interval …). Each item
// has a strength; weak items are asked more often, strong ones less, but never not at all.

export const MAX_STRENGTH = 5;

/** Item name → strength (0 = just missed … MAX_STRENGTH = solid). Items never asked are absent. */
export type Strengths = Readonly<Record<string, number>>;

export function strengthAfter(strength: number | undefined, correct: boolean): number {
  if (!correct) return 0;
  // Right the first time: it was probably known already, so start in the middle.
  return strength === undefined ? 3 : Math.min(strength + 1, MAX_STRENGTH);
}

const NEW_WEIGHT = 2;
/** By strength. A missed item is asked 16 times as often as a solid one. */
const WEIGHTS = [8, 4, 2, 1.5, 1, 0.5] as const;
const MAX_WEIGHT = WEIGHTS[0];

const weightOf = (strength: number | undefined) =>
  strength === undefined ? NEW_WEIGHT : (WEIGHTS[strength] ?? NEW_WEIGHT);

const sameSound = (a: Question, b: Question) => JSON.stringify(a.sound) === JSON.stringify(b.sound);

function repeats(q: Question, previous: Question | undefined): boolean {
  if (q.item !== previous?.item) return false;
  // By ear, the same scale or note may follow itself at another pitch: ruling it out would be a hint.
  return !q.listen || sameSound(q, previous);
}

/** A question for the topic, favouring weak items and avoiding the same one twice in a row. */
export function nextQuestion(topicId: TopicId, strengths: Strengths = {}, previous?: Question, rng: Rng = Math.random): Question {
  // Draw at random and accept in proportion to the weight, so generators need no knowledge of this.
  for (let i = 0; i < 200; i++) {
    const q = generateQuestion(topicId, rng);
    if (!repeats(q, previous) && rng() * MAX_WEIGHT < weightOf(strengths[q.item])) return q;
  }
  return generateQuestion(topicId, rng);
}

/** Items that were missed and not yet answered correctly twice since, weakest first. */
export function weakSpots(strengths: Strengths = {}): string[] {
  return Object.entries(strengths)
    .filter(([, strength]) => strength <= 1)
    .sort(([, a], [, b]) => a - b)
    .map(([item]) => item);
}
