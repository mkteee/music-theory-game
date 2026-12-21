import { describe, expect, it } from 'vitest';
import { TOPICS, type TopicId } from '../theory/questions';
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
      const r = applyAnswer(p, { topicId: 'intervals', correct: true, combo, today: '2026-12-21' });
      p = r.progress;
      leveled ||= r.leveledUp;
    }
    expect(p.xp).toBe(10 + 12 + 14 + 16 + 18);
    expect(p.topics.intervals).toEqual({ answered: 5, correct: 5 });
    expect(p.bestCombo).toBe(5);
    expect(leveled).toBe(true);

    p = applyAnswer(p, { topicId: 'intervals', correct: false, combo: 0, today: '2026-12-21' }).progress;
    expect(p.topics.intervals).toEqual({ answered: 6, correct: 5 });
    expect(p.answered).toBe(6);
  });

  it('counts consecutive days and resets after a gap', () => {
    const answer = (p: ReturnType<typeof emptyProgress>, today: string) =>
      applyAnswer(p, { topicId: 'triads', correct: true, combo: 1, today }).progress;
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
    const p = applyAnswer(emptyProgress(), { topicId: 'modes', correct: true, combo: 1, today: '2026-12-21' }).progress;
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

describe('optional topics', () => {
  const scoredIn = (ids: TopicId[]) => {
    let p = emptyProgress();
    for (const topicId of ids) p = applyAnswer(p, { topicId, correct: true, combo: 1, today: '2026-12-21' }).progress;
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
