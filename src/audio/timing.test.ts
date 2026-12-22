import { describe, expect, it } from 'vitest';
import { chordPhrase, progressionPhrase, scalePhrase } from '../theory/phrases';
import { phraseTiming, type StepTiming } from './timing';

const lengthOf = (t: StepTiming | undefined) => (t ? t.hold + t.release : 0);
const endOf = (t: StepTiming | undefined) => (t ? t.at + lengthOf(t) : 0);

describe('phraseTiming', () => {
  it('keeps single notes quick, on the piano and in runs', () => {
    expect(phraseTiming([[60]])).toEqual([{ at: 0, hold: 0, release: 0.55 }]);
    for (const t of phraseTiming(scalePhrase(['C', 'D', 'E', 'F', 'G', 'A', 'B']))) expect(lengthOf(t)).toBe(0.55);
  });

  it('lets a chord ring after its notes, also when it is to be identified', () => {
    const phrase = chordPhrase(['A', 'C', 'E']);
    const timing = phraseTiming(phrase);
    expect(timing.slice(0, 3).map(lengthOf)).toEqual([0.55, 0.55, 0.55]);
    expect(lengthOf(timing[3])).toBeGreaterThan(2);
    expect(phraseTiming(phrase, true)).toEqual(timing);
  });

  it('lets lone notes and intervals ring when they are to be identified', () => {
    expect(lengthOf(phraseTiming([[60]], true)[0])).toBeGreaterThan(2);
    const [root, upper, both] = phraseTiming(chordPhrase(['C', 'G']), true);
    expect(lengthOf(root)).toBeGreaterThan(0.55);
    expect(lengthOf(upper)).toBeGreaterThan(0.55);
    expect(lengthOf(both)).toBeGreaterThan(2);
  });

  it('does not blur the chords of a progression, and rings at the end', () => {
    const timing = phraseTiming(progressionPhrase([['A', 'C', 'E'], ['F', 'A', 'C'], ['G', 'B', 'D']]), true);
    timing.slice(0, -1).forEach((t, i) => { expect(endOf(t) - (timing[i + 1]?.at ?? 0)).toBeLessThan(0.1); });
    expect(lengthOf(timing.at(-1))).toBeGreaterThan(2);
  });
});
