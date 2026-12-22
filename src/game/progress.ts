import { MAX_STRENGTH, type Strengths } from '../theory/strength';
import { daysBetween, localDay } from './days';
import { decodeMemories, memoryAfter, type Memories } from './memory';
import { strengthAfter } from './repetition';
import type { QuestionFilter } from '../theory/filter';
import { cleanFilter, isFiltered } from '../theory/filterGroups';
import { keysById } from '../theory/keys';
import { TOPICS, type TopicId } from '../theory/questions';

export const STORAGE_KEY = 'technotheory.progress.v1';

export interface TopicStats {
  answered: number;
  correct: number;
}

export interface Progress {
  version: 1;
  xp: number;
  answered: number;
  correct: number;
  bestCombo: number;
  dailyStreak: number;
  bestDailyStreak: number;
  /** Local calendar day (YYYY-MM-DD) of the last answer. */
  lastPlayedDay: string | null;
  topics: Partial<Record<TopicId, TopicStats>>;
  /** Per topic, how well each scale, chord … is known (see repetition.ts). */
  items: Partial<Record<TopicId, Strengths>>;
  /** For the same items, how long they will be remembered (see memory.ts). */
  memory: Memories;
  /** Topics whose lesson was opened; it only opens by itself the first time. */
  lessonsSeen: readonly TopicId[];
  /** Per topic, the last choice on its Customize screen. */
  filters: Partial<Record<TopicId, QuestionFilter>>;
  /** Ids of the keys chosen for key focus. */
  focusKeys: readonly string[];
  /** Local calendar day of the last finished daily review. */
  lastReviewDay: string | null;
}

export function emptyProgress(): Progress {
  return {
    version: 1,
    xp: 0,
    answered: 0,
    correct: 0,
    bestCombo: 0,
    dailyStreak: 0,
    bestDailyStreak: 0,
    lastPlayedDay: null,
    topics: {},
    items: {},
    memory: {},
    lessonsSeen: [],
    filters: {},
    focusKeys: [],
    lastReviewDay: null,
  };
}

// ---------------------------------------------------------------------------
// Levels and XP
// ---------------------------------------------------------------------------

/** Total XP needed to reach `level`: 0, 50, 150, 300, 500, 750, … */
export function xpForLevel(level: number): number {
  return 25 * level * (level - 1);
}

export function levelForXp(xp: number): number {
  let level = 1;
  while (xp >= xpForLevel(level + 1)) level++;
  return level;
}

/** 10 XP per correct answer, plus 2 XP per combo step (capped at +20). */
export function xpForAnswer(correct: boolean, combo: number): number {
  if (!correct) return 0;
  return 10 + Math.min(Math.max(combo - 1, 0), 10) * 2;
}

// ---------------------------------------------------------------------------
// Days and streaks
// ---------------------------------------------------------------------------

/** The streak as it stands today: it is lost once a full day was skipped. */
export function currentDailyStreak(progress: Progress, today: string): number {
  if (progress.lastPlayedDay === null) return 0;
  return daysBetween(progress.lastPlayedDay, today) <= 1 ? progress.dailyStreak : 0;
}

// ---------------------------------------------------------------------------
// Applying an answer (pure: returns a new Progress)
// ---------------------------------------------------------------------------

export interface AnswerEvent {
  topicId: TopicId;
  item: string;
  correct: boolean;
  /** Consecutive correct answers including this one (0 if wrong). */
  combo: number;
  today: string;
}

export interface AnswerResult {
  progress: Progress;
  xpGained: number;
  leveledUp: boolean;
}

export function applyAnswer(progress: Progress, event: AnswerEvent): AnswerResult {
  const xpGained = xpForAnswer(event.correct, event.combo);
  const topic = progress.topics[event.topicId] ?? { answered: 0, correct: 0 };
  const items = progress.items[event.topicId] ?? {};
  const memory = progress.memory[event.topicId] ?? {};

  let dailyStreak: number;
  if (progress.lastPlayedDay === null) dailyStreak = 1;
  else {
    const gap = daysBetween(progress.lastPlayedDay, event.today);
    dailyStreak = gap === 0 ? Math.max(progress.dailyStreak, 1) : gap === 1 ? progress.dailyStreak + 1 : 1;
  }

  const next: Progress = {
    ...progress,
    xp: progress.xp + xpGained,
    answered: progress.answered + 1,
    correct: progress.correct + (event.correct ? 1 : 0),
    bestCombo: Math.max(progress.bestCombo, event.combo),
    dailyStreak,
    bestDailyStreak: Math.max(progress.bestDailyStreak, dailyStreak),
    lastPlayedDay: event.today,
    topics: {
      ...progress.topics,
      [event.topicId]: {
        answered: topic.answered + 1,
        correct: topic.correct + (event.correct ? 1 : 0),
      },
    },
    items: {
      ...progress.items,
      [event.topicId]: { ...items, [event.item]: strengthAfter(items[event.item], event.correct) },
    },
    memory: {
      ...progress.memory,
      [event.topicId]: { ...memory, [event.item]: memoryAfter(memory[event.item], event.correct, event.today) },
    },
  };
  return { progress: next, xpGained, leveledUp: levelForXp(next.xp) > levelForXp(progress.xp) };
}

// ---------------------------------------------------------------------------
// Badges
// ---------------------------------------------------------------------------

export interface Badge {
  id: string;
  title: string;
  description: string;
  earned: boolean;
}

export function badges(p: Progress): Badge[] {
  const allTopics = TOPICS.filter((t) => !t.optional).every((t) => (p.topics[t.id]?.correct ?? 0) > 0);
  return [
    { id: 'first-hit', title: 'First hit', description: 'Answer a question correctly', earned: p.correct >= 1 },
    { id: 'groove', title: 'In the groove', description: 'Reach a 10× combo', earned: p.bestCombo >= 10 },
    { id: 'peak-time', title: 'Peak time', description: 'Reach a 25× combo', earned: p.bestCombo >= 25 },
    { id: 'century', title: 'Century', description: '100 correct answers', earned: p.correct >= 100 },
    { id: 'level-5', title: 'Headliner', description: 'Reach level 5', earned: levelForXp(p.xp) >= 5 },
    { id: 'week', title: 'Residency', description: 'Practice 7 days in a row', earned: p.bestDailyStreak >= 7 },
    { id: 'full-rig', title: 'Full rig', description: 'Score in every core topic', earned: allTopics },
  ];
}

// ---------------------------------------------------------------------------
// Persistence. localStorage is user-editable, so everything read back is validated.
// ---------------------------------------------------------------------------

const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** Items that are no longer asked: without this they would stay listed as "needs work" forever. */
const RETIRED_ITEMS: Partial<Record<TopicId, readonly string[]>> = {
  'ear-training': ['Natural minor', 'Dorian', 'Phrygian'],
};

/** Validates exported or stored progress. Returns null if it isn't usable. */
export function decodeProgress(raw: string, today = localDay(new Date())): Progress | null {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof data !== 'object' || data === null) return null;
  const d = data as Record<string, unknown>;
  const counts = ['xp', 'answered', 'correct', 'bestCombo', 'dailyStreak', 'bestDailyStreak'] as const;
  if (d.version !== 1 || !counts.every((k) => isCount(d[k]))) return null;
  if (d.lastPlayedDay !== null && !isDay(d.lastPlayedDay)) return null;

  const topics: Partial<Record<TopicId, TopicStats>> = {};
  const rawTopics = d.topics;
  if (typeof rawTopics === 'object' && rawTopics !== null) {
    for (const { id } of TOPICS) {
      const t: unknown = (rawTopics as Record<string, unknown>)[id];
      if (typeof t !== 'object' || t === null) continue;
      const { answered, correct } = t as Record<string, unknown>;
      if (isCount(answered) && isCount(correct) && correct <= answered) topics[id] = { answered, correct };
    }
  }

  // Added later: progress saved or exported before that simply has no items yet.
  const items: Partial<Record<TopicId, Strengths>> = {};
  const rawItems = d.items;
  if (typeof rawItems === 'object' && rawItems !== null) {
    for (const { id } of TOPICS) {
      const strengths: unknown = (rawItems as Record<string, unknown>)[id];
      if (typeof strengths !== 'object' || strengths === null) continue;
      const valid = Object.entries(strengths).filter(
        (entry): entry is [string, number] =>
          entry[0].length <= 40 && isCount(entry[1]) && entry[1] <= MAX_STRENGTH && !RETIRED_ITEMS[id]?.includes(entry[0]),
      );
      if (valid.length > 0) items[id] = Object.fromEntries(valid.slice(0, 200));
    }
  }

  const seen: unknown = d.lessonsSeen;
  const lessonsSeen = Array.isArray(seen) ? TOPICS.map((t) => t.id).filter((id) => seen.includes(id)) : [];

  const filters: Progress['filters'] = {};
  const rawFilters = d.filters;
  if (typeof rawFilters === 'object' && rawFilters !== null) {
    for (const { id } of TOPICS) {
      const filter = cleanFilter(id, (rawFilters as Record<string, unknown>)[id]);
      if (isFiltered(filter)) filters[id] = filter;
    }
  }

  return {
    version: 1,
    xp: d.xp as number,
    answered: d.answered as number,
    correct: d.correct as number,
    bestCombo: d.bestCombo as number,
    dailyStreak: d.dailyStreak as number,
    bestDailyStreak: d.bestDailyStreak as number,
    lastPlayedDay: d.lastPlayedDay,
    topics,
    items,
    memory: decodeMemories(d.memory, items, today),
    lessonsSeen,
    filters,
    focusKeys: Array.isArray(d.focusKeys) ? keysById(d.focusKeys).map((k) => k.id) : [],
    lastReviewDay: isDay(d.lastReviewDay) ? d.lastReviewDay : null,
  };
}

export function parseProgress(raw: string | null, today?: string): Progress {
  return (raw === null ? null : decodeProgress(raw, today)) ?? emptyProgress();
}

export function loadProgress(storage: Pick<Storage, 'getItem'>): Progress {
  try {
    return parseProgress(storage.getItem(STORAGE_KEY));
  } catch {
    // Storage can throw (privacy mode, disabled cookies). Play without persistence.
    return emptyProgress();
  }
}

export function saveProgress(storage: Pick<Storage, 'setItem'>, progress: Progress): void {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Quota exceeded or storage disabled: progress stays in memory for this session.
  }
}
