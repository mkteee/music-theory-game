import { describe, expect, it } from 'vitest';
import { generateQuestion, TOPICS } from '../theory/questions';
import { seededRng } from '../theory/random';
import { emptyProgress, xpForLevel, type Progress } from './progress';
import { decodeMemories, type Memory } from './memory';
import { buildReview, countDue, REVIEW_LENGTH } from './review';

const TODAY = '2026-12-22';
const progressWith = (items: Progress['items'], level = 5): Progress => ({
  ...emptyProgress(),
  xp: xpForLevel(level),
  items,
  memory: decodeMemories({}, items, TODAY),
});
const asked = (progress: Progress, seed = 1) => buildReview(progress, TODAY, seededRng(seed)).map((q) => `${q.topicId}: ${q.item}`);

describe('daily review', () => {
  it('asks every weak spot of all topics once, and fills up from those topics', () => {
    const p = progressWith({ 'minor-scales': { 'F minor': 0, 'A minor': 5 }, modes: { 'D Dorian': 1 }, triads: { 'D♯ diminished': 0 } });
    expect(countDue(p, TODAY)).toBe(3);
    const items = asked(p);
    expect(items).toHaveLength(REVIEW_LENGTH);
    expect(new Set(items).size).toBe(REVIEW_LENGTH);
    expect(items).toEqual(expect.arrayContaining(['minor-scales: F minor', 'modes: D Dorian', 'triads: D♯ diminished']));
    expect(items.every((i) => /^(minor-scales|modes|triads):/.test(i))).toBe(true);
  });

  it('takes the most overdue ones first, compared to their interval', () => {
    const roots = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'B♭', 'B'];
    // All were last seen 20 days ago, but the first two have only just become due.
    const scales = Object.fromEntries(roots.map((r): [string, number] => [`${r} minor`, 5]));
    const memory = Object.fromEntries(
      roots.map((r, i): [string, Memory] => [`${r} minor`, { stability: i < 2 ? 20 : 5, difficulty: 5, last: '2026-12-02' }]),
    );
    const p: Progress = { ...progressWith({ 'minor-scales': scales }), memory: { 'minor-scales': memory } };
    expect(countDue(p, TODAY)).toBe(12);
    expect(asked(p).sort()).toEqual(roots.slice(2).map((r) => `minor-scales: ${r} minor`).sort());
  });

  it('asks solid items once they are due, and tops up with weak ones that are not', () => {
    const p: Progress = {
      ...progressWith({ modes: { 'D Dorian': 5, 'E Phrygian': 0, 'G Mixolydian': 5 } }),
      memory: {
        modes: {
          'D Dorian': { stability: 10, difficulty: 5, last: '2026-12-12' },
          'E Phrygian': { stability: 1, difficulty: 5, last: TODAY },
          'G Mixolydian': { stability: 10, difficulty: 5, last: '2026-12-13' },
        },
      },
    };
    expect(countDue(p, TODAY)).toBe(1);
    expect(countDue(p, '2026-12-23')).toBe(3);
    expect(asked(p)).toEqual(expect.arrayContaining(['modes: D Dorian', 'modes: E Phrygian']));
  });

  it('fills up with just missed ones first when nothing is due', () => {
    const roots = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'B♭', 'B'];
    const scales = Object.fromEntries(roots.map((r, i) => [`${r} minor`, i < 8 ? 0 : 1]));
    const memory = Object.fromEntries(Object.keys(scales).map((item): [string, Memory] => [item, { stability: 1, difficulty: 5, last: TODAY }]));
    const items = asked({ ...progressWith({ 'minor-scales': scales }), memory: { 'minor-scales': memory } });
    expect(items).toHaveLength(REVIEW_LENGTH);
    for (const r of roots.slice(0, 8)) expect(items).toContain(`minor-scales: ${r} minor`);
  });

  it('leaves locked topics out, and skips items that are no longer asked', () => {
    const p = progressWith({ 'minor-scales': { 'F minor': 0, 'H minor': 0 }, modes: { 'D Dorian': 0 } }, 1);
    const items = asked(p);
    expect(items).toHaveLength(REVIEW_LENGTH);
    expect(items).toContain('minor-scales: F minor');
    expect(items.every((i) => i.startsWith('minor-scales:') && !i.includes('H minor'))).toBe(true);
  });

  it('has nothing to review before the first training', () => {
    expect(buildReview(emptyProgress(), TODAY)).toEqual([]);
  });

  it('repeats items if a topic has too few of them', () => {
    expect(asked(progressWith({ 'chords-by-ear': { Minor: 0, Major: 3 } }))).toHaveLength(REVIEW_LENGTH);
  });

  it('finds a question for every item of every topic, quickly', () => {
    for (const { id } of TOPICS) {
      const rng = seededRng(3);
      const items = [...new Set(Array.from({ length: 300 }, () => generateQuestion(id, rng).item))];
      for (let i = 0; i < items.length; i += REVIEW_LENGTH) {
        const batch = items.slice(i, i + REVIEW_LENGTH);
        const start = performance.now();
        const review = asked(progressWith({ [id]: Object.fromEntries(batch.map((item) => [item, 0])) }), i);
        expect(review).toEqual(expect.arrayContaining(batch.map((item) => `${id}: ${item}`)));
        expect(performance.now() - start, id).toBeLessThan(1000);
      }
    }
  });
});
