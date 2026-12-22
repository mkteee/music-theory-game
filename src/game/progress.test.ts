import { describe, expect, it } from 'vitest';
import { TOPICS, type TopicId } from '../theory/questions';
import type { Memory } from './memory';
import {
  applyAnswer,
  badges,
  currentDailyStreak,
  emptyProgress,
  levelForXp,
  parseProgress,
  xpForAnswer,
  xpForLevel,
} from './progress';

describe('levels', () => {
  it('uses a growing XP curve', () => {
    expect([1, 2, 3, 4, 5].map(xpForLevel)).toEqual([0, 50, 150, 300, 500]);
    expect(levelForXp(0)).toBe(1);
    expect(levelForXp(49)).toBe(1);
    expect(levelForXp(50)).toBe(2);
    expect(levelForXp(499)).toBe(4);
    expect(levelForXp(500)).toBe(5);
  });

  it('rewards combos, capped', () => {
    expect(xpForAnswer(false, 0)).toBe(0);
    expect(xpForAnswer(true, 1)).toBe(10);
    expect(xpForAnswer(true, 3)).toBe(14);
    expect(xpForAnswer(true, 50)).toBe(30);
  });
});

describe('applyAnswer', () => {
  it('tracks totals, topic stats and level-ups', () => {
    let p = emptyProgress();
    let leveled = false;
    for (let combo = 1; combo <= 5; combo++) {
      const r = applyAnswer(p, { topicId: 'intervals', item: 'D minor', correct: true, combo, today: '2026-12-21' });
      p = r.progress;
      leveled ||= r.leveledUp;
    }
    expect(p.xp).toBe(10 + 12 + 14 + 16 + 18);
    expect(p.topics.intervals).toEqual({ answered: 5, correct: 5 });
    expect(p.bestCombo).toBe(5);
    expect(leveled).toBe(true);

    p = applyAnswer(p, { topicId: 'intervals', item: 'D minor', correct: false, combo: 0, today: '2026-12-21' }).progress;
    expect(p.topics.intervals).toEqual({ answered: 6, correct: 5 });
    expect(p.answered).toBe(6);
  });

  it('counts consecutive days and resets after a gap', () => {
    const answer = (p: ReturnType<typeof emptyProgress>, today: string) =>
      applyAnswer(p, { topicId: 'triads', item: 'D minor', correct: true, combo: 1, today }).progress;
    let p = answer(emptyProgress(), '2026-12-30');
    p = answer(p, '2026-12-30');
    expect(p.dailyStreak).toBe(1);
    p = answer(p, '2026-12-31');
    p = answer(p, '2027-01-01'); // across a year boundary
    expect(p.dailyStreak).toBe(3);
    expect(currentDailyStreak(p, '2027-01-02')).toBe(3);
    expect(currentDailyStreak(p, '2027-01-03')).toBe(0);
    p = answer(p, '2027-01-05');
    expect(p.dailyStreak).toBe(1);
    expect(p.bestDailyStreak).toBe(3);
  });
});

describe('parseProgress', () => {
  it('round-trips valid data', () => {
    const p = applyAnswer(emptyProgress(), { topicId: 'modes', item: 'D minor', correct: true, combo: 1, today: '2026-12-21' }).progress;
    expect(parseProgress(JSON.stringify(p))).toEqual(p);
  });

  it.each([
    ['missing', null],
    ['not JSON', '{oops'],
    ['wrong version', JSON.stringify({ ...emptyProgress(), version: 2 })],
    ['negative xp', JSON.stringify({ ...emptyProgress(), xp: -5 })],
    ['string xp', JSON.stringify({ ...emptyProgress(), xp: '9999' })],
    ['bad day', JSON.stringify({ ...emptyProgress(), lastPlayedDay: '<script>' })],
    ['array', '[]'],
  ])('falls back to empty progress when %s', (_label, raw) => {
    expect(parseProgress(raw)).toEqual(emptyProgress());
  });

  it('drops unknown or invalid topic entries', () => {
    const raw = JSON.stringify({
      ...emptyProgress(),
      topics: { intervals: { answered: 3, correct: 2 }, triads: { answered: 1, correct: 5 }, __proto__x: { answered: 1, correct: 1 } },
    });
    expect(parseProgress(raw).topics).toEqual({ intervals: { answered: 3, correct: 2 } });
  });
});

describe('item strengths', () => {
  const answer = (correct: boolean, item: string, p = emptyProgress()) =>
    applyAnswer(p, { topicId: 'modes', item, correct, combo: 0, today: '2026-12-21' }).progress;

  it('are tracked per topic and item, and survive saving', () => {
    const p = answer(true, 'D Dorian', answer(false, 'E Phrygian'));
    expect(p.items).toEqual({ modes: { 'E Phrygian': 0, 'D Dorian': 3 } });
    expect(parseProgress(JSON.stringify(p))).toEqual(p);
  });

  it('remembers which lessons were seen, and ignores unknown ones', () => {
    const raw = JSON.stringify({ ...emptyProgress(), lessonsSeen: ['modes', 'nope', 7] });
    expect(parseProgress(raw).lessonsSeen).toEqual(['modes']);
  });

  it('remembers valid focus keys only', () => {
    const raw = JSON.stringify({ ...emptyProgress(), focusKeys: ['F# minor', 'H minor', 'F minor', 1] });
    expect(parseProgress(raw).focusKeys).toEqual(['F minor', 'F# minor']);
  });

  it('remembers valid filters only', () => {
    const filters = { 'minor-scales': { root: ['F', 'H'] }, modes: { root: ['H'] }, nope: { root: ['F'] } };
    expect(parseProgress(JSON.stringify({ ...emptyProgress(), filters })).filters).toEqual({ 'minor-scales': { root: ['F'] } });
  });

  it('keeps all progress saved before items, lessons, filters, focus keys and reviews existed', () => {
    const p = answer(true, 'D Dorian');
    expect(parseProgress(JSON.stringify({ ...p, items: undefined, lessonsSeen: undefined, filters: undefined, focusKeys: undefined, lastReviewDay: undefined }))).toEqual({ ...p, items: {}, memory: {} });
  });

  it('forgets items that are no longer asked, in their own topic only', () => {
    const items = { 'ear-training': { Dorian: 0, 'Note D': 0 }, modes: { Dorian: 1 } };
    expect(parseProgress(JSON.stringify({ ...emptyProgress(), items })).items).toEqual({
      'ear-training': { 'Note D': 0 },
      modes: { Dorian: 1 },
    });
  });

  it('drops invalid entries only', () => {
    const items = { modes: { 'D Dorian': 2, a: 9, b: -1, c: 'x' }, unknown: { a: 1 }, triads: null };
    expect(parseProgress(JSON.stringify({ ...emptyProgress(), xp: 70, items }))).toEqual({
      ...emptyProgress(),
      xp: 70,
      items: { modes: { 'D Dorian': 2 } },
      memory: { modes: { 'D Dorian': expect.anything() as Memory } },
    });
  });
});

describe('optional topics', () => {
  const scoredIn = (ids: TopicId[]) => {
    let p = emptyProgress();
    for (const topicId of ids) p = applyAnswer(p, { topicId, item: 'D minor', correct: true, combo: 1, today: '2026-12-21' }).progress;
    return p;
  };
  const fullRig = (ids: TopicId[]) => badges(scoredIn(ids)).find((b) => b.id === 'full-rig')?.earned;
  const core = TOPICS.filter((t) => !t.optional).map((t) => t.id);

  it('relative keys is the only optional topic', () => {
    expect(TOPICS.filter((t) => t.optional).map((t) => t.id)).toEqual(['relative-keys']);
  });

  it('are not needed for the "Full rig" badge, but core topics are', () => {
    expect(fullRig(core)).toBe(true);
    expect(fullRig(core.slice(1))).toBe(false);
  });

  it('keep previously saved progress', () => {
    const p = scoredIn(['relative-keys', 'intervals']);
    expect(parseProgress(JSON.stringify(p))).toEqual(p);
  });
});
