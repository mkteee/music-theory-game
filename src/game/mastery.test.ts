import { describe, expect, it } from 'vitest';
import { generateQuestion, TOPIC_GROUPS, TOPICS } from '../theory/questions';
import { seededRng } from '../theory/random';
import { addDays } from './days';
import { keysMastery, topicMastery } from './mastery';
import { decodeMemories, type Known } from './memory';
import type { Progress } from './progress';

const TODAY = '2026-12-22';
const known = (items: Progress['items']): Known => ({ items, memory: decodeMemories({}, items, TODAY) });

describe('mastery', () => {
  it('counts what was never asked, so a single right answer is not half a topic', () => {
    expect(topicMastery('minor-scales', known({}), TODAY)).toBe(0);
    expect(topicMastery('minor-scales', known({ 'minor-scales': { 'F minor': 5 } }), TODAY)).toBeCloseTo(1 / 12);
    const roots = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'B♭', 'B'];
    const all = known({ 'minor-scales': Object.fromEntries(roots.map((r) => [`${r} minor`, 5])) });
    expect(topicMastery('minor-scales', all, TODAY)).toBe(1);
    expect(topicMastery('minor-scales', all, addDays(TODAY, 90))).toBeLessThan(0.7);
  });

  it('averages the chosen keys over their topics', () => {
    const five = { 'F minor': 5 };
    const items = { 'minor-scales': five, triads: five, 'chords-in-key': five };
    expect(keysMastery([], known(items), TODAY)).toBe(0);
    expect(keysMastery(['F minor'], known(items), TODAY)).toBeCloseTo(3 / 4);
  });
});

describe('topics', () => {
  it('are each listed once on the home screen', () => {
    expect(TOPIC_GROUPS.flatMap((g) => g.topics).sort()).toEqual(TOPICS.map((t) => t.id).sort());
  });

  it('ask about as many items as they say', () => {
    // Everything known, so topics that grow over time ask about all they have.
    const strengths = new Proxy<Record<string, number>>({}, { get: () => 5, has: () => true });
    for (const { id, itemCount } of TOPICS) {
      const rng = seededRng(5);
      const items = new Set(Array.from({ length: 1500 }, () => generateQuestion(id, rng, { strengths }).item));
      expect(items.size, id).toBe(itemCount);
    }
  }, 20_000);
});
