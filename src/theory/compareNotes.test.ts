import { describe, expect, it } from 'vitest';
import { compareNotes } from './compareNotes';

const marked = (a: string, b: string) => compareNotes(a, b)?.flatMap((p) => (p.differs ? [p.text] : [])) ?? null;

describe('compareNotes', () => {
  it('marks the notes, chords and numerals that differ', () => {
    expect(marked('G♯ A B C♯ D♯ E F♯', 'G♯ A♯ B C♯ D♯ E F♯')).toEqual(['A']);
    expect(marked('G♯ A♯ B C♯ D♯ E F♯', 'G♯ A B C♯ D♯ E F♯')).toEqual(['A♯']);
    expect(marked('Bm – D – A – Em', 'Bm – A – G – A')).toEqual(['D', 'A', 'Em']);
    expect(marked('i – VI – III – VII', 'i – VII – VI – VII')).toEqual(['VI', 'III']);
  });

  it('keeps the text as it is', () => {
    const text = 'Bm – D – A – Em';
    expect(compareNotes(text, 'Bm – A – G – A')?.map((p) => p.text).join('')).toBe(text);
  });

  it('leaves names and lists without anything in common alone', () => {
    expect(compareNotes('1st inversion', '2nd inversion')).toBeNull();
    expect(compareNotes('F♯ harmonic minor', 'F♯ natural minor')).toBeNull();
    expect(compareNotes('E♭ – G – B♭', 'B♭ – E♭ – G')).toBeNull();
    expect(compareNotes('A', 'B')).toBeNull();
  });
});
