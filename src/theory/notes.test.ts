import { describe, expect, it } from 'vitest';
import { chromaOf, chromasOfKeys, displayKeyFor, KEYBOARD_SIZE } from './notes';

describe('two-octave keyboard', () => {
  it('has 24 keys', () => {
    expect(KEYBOARD_SIZE).toBe(24);
  });

  it('maps keys in either octave to the same pitch class', () => {
    // B♭ (10) in octave 1 plus C (12), D♭ (13) in octave 2 = B♭, C, D♭
    expect(chromasOfKeys(new Set([10, 12, 13, 22]))).toEqual(new Set([10, 0, 1]));
  });

  it('places missed notes on the run going up from the root', () => {
    const bb = chromaOf('Bb');
    expect(displayKeyFor(bb, bb)).toBe(10);
    expect(displayKeyFor(chromaOf('C'), bb)).toBe(12);
    expect(displayKeyFor(chromaOf('Ab'), bb)).toBe(20);
    expect(displayKeyFor(chromaOf('E'), chromaOf('C'))).toBe(4);
    for (let root = 0; root < 12; root++) {
      for (let c = 0; c < 12; c++) {
        const key = displayKeyFor(c, root);
        expect(key).toBeGreaterThanOrEqual(root);
        expect(key).toBeLessThan(KEYBOARD_SIZE);
        expect(key % 12).toBe(c);
      }
    }
  });
});
