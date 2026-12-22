import { describe, expect, it } from 'vitest';
import { addDays, daysBetween, isRealDay } from './days';
import { decodeMemories, dueness, intervalOf, memoryAfter, type Memory } from './memory';
import { applyAnswer, emptyProgress, parseProgress } from './progress';

const TODAY = '2026-12-22';

/** Intervals in days if every review happens on time and goes well. */
function intervals(topicId: Parameters<typeof intervalOf>[0], item: string, reviews: number): number[] {
  let day = TODAY;
  let memory: Memory | undefined;
  return Array.from({ length: reviews }, () => {
    memory = memoryAfter(memory, true, day);
    const days = intervalOf(topicId, item, memory);
    day = addDays(day, days);
    return days;
  });
}

describe('spaced repetition', () => {
  it('waits longer after every review that goes well', () => {
    const days = intervals('minor-scales', 'F minor', 5);
    // The published FSRS-6 defaults give these, so a change means the model changed.
    expect(days).toMatchInlineSnapshot(`
      [
        2,
        11,
        46,
        163,
        497,
      ]
    `);
    for (let i = 1; i < days.length; i++) expect(days[i]).toBeGreaterThan((days[i - 1] ?? 0) * 2);
  });

  it('starts over after a mistake, sooner than before', () => {
    const known: Memory = { stability: 30, difficulty: 5, last: addDays(TODAY, -30) };
    const missed = memoryAfter(known, false, TODAY);
    expect(intervalOf('triads', 'F minor', missed)).toBeLessThan(5);
    expect(missed.difficulty).toBeGreaterThan(known.difficulty);
    expect(missed.last).toBe(TODAY);
  });

  it('counts only the first correct answer of a day, but every mistake', () => {
    const first = memoryAfter(undefined, true, TODAY);
    expect(memoryAfter(first, true, TODAY)).toBe(first);
    expect(memoryAfter(first, false, TODAY).stability).toBeLessThan(first.stability);
    const missed = memoryAfter(undefined, false, TODAY);
    expect(memoryAfter(missed, true, TODAY)).toBe(missed);
  });

  it('trains the ear regularly, however well it goes', () => {
    expect(Math.max(...intervals('ear-training', 'Note F', 8))).toBe(7);
    expect(Math.max(...intervals('progressions', 'i – VI – III – VII', 8))).toBe(7);
    expect(Math.max(...intervals('inversions', '1st inversion', 8))).toBe(14);
    expect(Math.max(...intervals('progressions', 'F minor', 8))).toBeGreaterThan(100);
  });

  it('survives a clock that goes backwards', () => {
    const memory: Memory = { stability: 3, difficulty: 5, last: '2027-06-01' };
    expect(dueness('triads', 'F minor', memory, TODAY)).toBe(0);
    expect(memoryAfter(memory, false, TODAY).last).toBe(TODAY);
  });
});

describe('progress without dates', () => {
  const roots = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'B♭', 'B'];
  const all = (strength: number) => Object.fromEntries(roots.flatMap((r) => [[`${r} minor`, strength], [`${r} major`, strength]]));
  const dueOn = (strength: number, day: string) =>
    Object.entries(decodeMemories(undefined, { triads: all(strength) }, TODAY).triads ?? {}).filter(([item, m]) => dueness('triads', item, m, day) >= 1).length;

  it('has only missed items due on the first day', () => {
    expect([0, 1, 2, 3, 4, 5].map((s) => dueOn(s, TODAY))).toEqual([24, 24, 0, 0, 0, 0]);
  });

  it('spreads the rest, stronger items later', () => {
    for (const strength of [4, 5]) {
      const perDay = Array.from({ length: 40 }, (_, i) => dueOn(strength, addDays(TODAY, i + 1)) - dueOn(strength, addDays(TODAY, i)));
      expect(perDay.reduce((a, b) => a + b, 0)).toBe(24);
      expect(Math.max(...perDay)).toBeLessThanOrEqual(8);
    }
    expect(dueOn(3, addDays(TODAY, 7))).toBe(24);
    expect(dueOn(5, addDays(TODAY, 7))).toBe(0);
  });

  it('keeps stored memories and estimates only the missing or broken ones', () => {
    const good: Memory = { stability: 12.5, difficulty: 4, last: '2026-12-01' };
    const broken = [
      null, 7, {}, { ...good, stability: 0 }, { ...good, stability: 1e9 }, { ...good, stability: '3' }, { ...good, difficulty: 11 },
      { ...good, last: '2026-02-30' }, { ...good, last: '2026-99-99' }, { ...good, last: 5 },
    ];
    const items = { modes: Object.fromEntries([['good', 5], ...broken.map((_, i) => [`broken ${i}`, 5])]) as Record<string, number> };
    const raw = { modes: { good, unknown: good, ...Object.fromEntries(broken.map((b, i) => [`broken ${i}`, b])) }, nope: 1 };
    const { modes = {} } = decodeMemories(raw, items, TODAY);
    expect(modes.good).toEqual(good);
    expect(Object.keys(modes).sort()).toEqual(Object.keys(items.modes).sort());
    for (let i = 0; i < broken.length; i++) expect(modes[`broken ${i}`]?.last, `${i}`).toBe('2026-12-21');
  });

  it('brings an item back that was answered in the future', () => {
    const raw = { modes: { a: { stability: 3, difficulty: 5, last: '2099-01-01' } } };
    expect(decodeMemories(raw, { modes: { a: 3 } }, TODAY).modes?.a?.last).toBe(TODAY);
  });

  it('is estimated once, then stored', () => {
    const answered = applyAnswer(emptyProgress(), { topicId: 'modes', item: 'D Dorian', correct: true, combo: 1, today: TODAY }).progress;
    const old = JSON.stringify({ ...answered, memory: undefined });
    const loaded = parseProgress(old, TODAY);
    expect(loaded.memory.modes?.['D Dorian']).toBeDefined();
    expect(parseProgress(JSON.stringify(loaded), addDays(TODAY, 30))).toEqual(loaded);
  });
});

describe('days', () => {
  it('counts across months, years and clock changes', () => {
    expect(addDays('2026-12-22', 14)).toBe('2027-01-05');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
    expect(daysBetween('2027-03-27', '2027-03-29')).toBe(2);
    expect(['2026-12-22', '2026-02-30', '2026-13-01', '22.12.2026', null].map(isRealDay)).toEqual([true, false, false, false, false]);
  });
});
