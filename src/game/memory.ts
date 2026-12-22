import { FSRS6_DEFAULT_WEIGHTS, FSRS6_MODEL_BOUNDS, FSRS6Model } from 'ts-fsrs/models/fsrs-6';
import type { TopicId } from '../theory/questions';
import type { Strengths } from '../theory/strength';
import { addDays, daysBetween, isRealDay } from './days';

// Spaced repetition: when should an item come back in the daily review? FSRS models how fast each
// item is forgotten, and schedules it for the day the chance of still knowing it drops to 90%.
//
// This uses FSRS-6 rather than 7: it works in whole days, and it can start from a rough estimate,
// which progress from before this existed needs. FSRS-7 wants the full history of answers.

export interface Memory {
  /** Days until the chance of remembering drops to 90%. */
  readonly stability: number;
  /** 1 (easy) to 10 (hard). */
  readonly difficulty: number;
  /** Local calendar day of the last answer that counted. */
  readonly last: string;
}

export type Memories = Partial<Record<TopicId, Readonly<Record<string, Memory>>>>;

const RETENTION = 0.9;
const AGAIN = 1;
const GOOD = 3;

const model = FSRS6Model.create({
  config: { weights: [...FSRS6_DEFAULT_WEIGHTS], enableShortTerm: true, numRelearningSteps: 0 },
});

/** Four decimals are plenty, and keep the export short. */
const rounded = (n: number) => Math.round(n * 10_000) / 10_000;

const elapsedDays = (memory: Memory, today: string) => Math.max(daysBetween(memory.last, today), 0);

export function memoryAfter(memory: Memory | undefined, correct: boolean, today: string): Memory {
  // Getting it right again on the same day says little about next week, so only the first one counts.
  if (memory && correct && elapsedDays(memory, today) === 0) return memory;
  const { stability, difficulty } = model.step({
    memoryState: memory ? { stability: memory.stability, difficulty: memory.difficulty } : null,
    rating: correct ? GOOD : AGAIN,
    elapsedDays: memory ? elapsedDays(memory, today) : 0,
  });
  return { stability: rounded(stability), difficulty: rounded(difficulty), last: today };
}

/** Hearing is a skill rather than a fact, so it is trained regularly however well it goes. */
const EAR_DAYS = 7;
const PARTLY_EAR_DAYS = 14;

function longestInterval(topicId: TopicId, item: string): number {
  switch (topicId) {
    case 'ear-training':
    case 'chords-by-ear':
      return EAR_DAYS;
    case 'progressions':
      // Items named after a key are about its chords, those named after numerals are heard.
      return item.includes(' – ') ? EAR_DAYS : Infinity;
    case 'intervals':
    case 'advanced-chords':
    case 'inversions':
      return PARTLY_EAR_DAYS;
    default:
      return Infinity;
  }
}

/** Days from the last answer until the item is due. */
export const intervalOf = (topicId: TopicId, item: string, memory: Memory): number =>
  Math.min(model.nextInterval(memory, RETENTION), longestInterval(topicId, item));

/** Elapsed time in intervals: due from 1, and at 2 it has waited twice as long as planned. */
export const dueness = (topicId: TopicId, item: string, memory: Memory, today: string): number =>
  elapsedDays(memory, today) / intervalOf(topicId, item, memory);

/** Strength points lost by waiting: none until the item is due, then one per two intervals. */
const fading = (topicId: TopicId, item: string, memory: Memory, today: string): number =>
  Math.max(dueness(topicId, item, memory, today) - 1, 0) / 2;

/** The parts of the progress that say how well items are known. */
export interface Known {
  items: Partial<Record<TopicId, Strengths>>;
  memory: Memories;
}

/** The strength, less what faded since the item was due. Down to 1 at most: 0 is for mistakes. */
export function strengthToday(topicId: TopicId, item: string, { items, memory }: Known, today: string): number | undefined {
  const strength = items[topicId]?.[item];
  const remembered = memory[topicId]?.[item];
  if (strength === undefined || !remembered) return strength;
  return Math.max(strength - fading(topicId, item, remembered, today), Math.min(strength, 1));
}

// ---------------------------------------------------------------------------
// Progress from before this existed: strengths, but no dates.
// ---------------------------------------------------------------------------

/** Rough stability in days by strength. */
const ESTIMATES = [1, 1, 2, 3, 7, 14] as const;

/** 0 to 1, always the same for the same text. */
function scatter(text: string): number {
  let hash = 2166136261;
  for (const char of text) hash = Math.imul(hash ^ (char.codePointAt(0) ?? 0), 16777619);
  return (hash >>> 0) / 2 ** 32;
}

/**
 * Assumes the answer was given yesterday. Missed items are due right away, the others spread over
 * the next days and weeks: with equal estimates, everything would be due on the same day.
 */
function estimate(topicId: TopicId, item: string, strength: number, today: string): Memory {
  const days = ESTIMATES[strength] ?? 1;
  const missed = strength <= 1;
  const { difficulty } = model.step({ memoryState: null, rating: missed ? AGAIN : GOOD, elapsedDays: 0 });
  return {
    stability: missed ? days : rounded(days * (1 + scatter(`${topicId} ${item}`))),
    difficulty: rounded(difficulty),
    last: addDays(today, -1),
  };
}

function decodeMemory(value: unknown, today: string): Memory | null {
  if (typeof value !== 'object' || value === null) return null;
  const { stability, difficulty, last } = value as Record<string, unknown>;
  const { sMin, sMax, dMin, dMax } = FSRS6_MODEL_BOUNDS;
  if (typeof stability !== 'number' || !(stability >= sMin && stability <= sMax)) return null;
  if (typeof difficulty !== 'number' || !(difficulty >= dMin && difficulty <= dMax)) return null;
  if (!isRealDay(last)) return null;
  // From a clock that was wrong: without this the item might not come back for years.
  return { stability, difficulty, last: last > today ? today : last };
}

/** Stored memories, validated. Every item with a strength gets one, estimated if it is missing. */
export function decodeMemories(raw: unknown, items: Partial<Record<TopicId, Strengths>>, today: string): Memories {
  const stored = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const memories: Memories = {};
  for (const [id, strengths] of Object.entries(items) as [TopicId, Strengths][]) {
    const topic = new Map(Object.entries(stored[id] ?? {}));
    memories[id] = Object.fromEntries(
      Object.entries(strengths).map(([item, strength]) => [
        item,
        decodeMemory(topic.get(item), today) ?? estimate(id, item, strength, today),
      ]),
    );
  }
  return memories;
}
