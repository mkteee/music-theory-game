import { describe, expect, it } from 'vitest';
import { TOPICS } from '../theory/questions';
import { seededRng } from '../theory/random';
import { nextQuestion, strengthAfter, weakSpots } from './repetition';

function countItems(strengths: Record<string, number>, rounds = 3000) {
  const rng = seededRng(11);
  const counts: Record<string, number> = {};
  for (let i = 0; i < rounds; i++) {
    const { item } = nextQuestion('minor-scales', strengths, undefined, rng);
    counts[item] = (counts[item] ?? 0) + 1;
  }
  return counts;
}

describe('nextQuestion', () => {
  it('asks missed items far more often and known ones less, but still asks everything', () => {
    const counts = countItems({ 'D minor': 0, 'A minor': 5 });
    const missed = counts['D minor'] ?? 0;
    const known = counts['A minor'] ?? 0;
    const fresh = counts['E minor'] ?? 0;
    expect(missed).toBeGreaterThan(fresh * 2.5);
    expect(fresh).toBeGreaterThan(known * 2.5);
    expect(known).toBeGreaterThan(0);
    expect(Object.keys(counts)).toHaveLength(12);
  });

  it('never repeats the previous question, however weak it is', () => {
    const rng = seededRng(12);
    for (const { id } of TOPICS) {
      let previous = nextQuestion(id, {}, undefined, rng);
      for (let i = 0; i < 200; i++) {
        const q = nextQuestion(id, { [previous.item]: 0 }, previous, rng);
        expect([q.item, q.sound]).not.toEqual([previous.item, previous.sound]);
        previous = q;
      }
    }
  });
});

describe('nextQuestion with a filter', () => {
  it('keeps favouring weak items', () => {
    const rng = seededRng(3);
    const counts: Record<string, number> = {};
    for (let i = 0; i < 1000; i++) {
      const { item } = nextQuestion('minor-scales', { 'F minor': 0, 'E minor': 5 }, undefined, rng, { root: ['E', 'F'] });
      counts[item] = (counts[item] ?? 0) + 1;
    }
    expect(Object.keys(counts).sort()).toEqual(['E minor', 'F minor']);
    expect(counts['F minor']).toBeGreaterThan((counts['E minor'] ?? 0) * 5);
  });

  it('alternates how a single item is asked', () => {
    const rng = seededRng(4);
    let previous = nextQuestion('minor-scales', {}, undefined, rng, { root: ['F'] });
    for (let i = 0; i < 10; i++) {
      const q = nextQuestion('minor-scales', {}, previous, rng, { root: ['F'] });
      expect(q.item).toBe('F minor');
      expect(q.prompt).not.toBe(previous.prompt);
      previous = q;
    }
  });
});

describe('strength', () => {
  it('drops to zero on a miss and recovers step by step', () => {
    expect(strengthAfter(undefined, true)).toBe(3);
    expect(strengthAfter(undefined, false)).toBe(0);
    expect(strengthAfter(4, false)).toBe(0);
    expect(strengthAfter(0, true)).toBe(1);
    expect(strengthAfter(5, true)).toBe(5);
  });

  it('lists weak spots, weakest first', () => {
    expect(weakSpots({ a: 1, b: 5, c: 0, d: 2 })).toEqual(['c', 'a']);
    expect(weakSpots()).toEqual([]);
  });
});
