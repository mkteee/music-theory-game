import { ascending, invert } from './phrases';

export interface Voicing {
  /** From low to high. */
  notes: string[];
  midi: number[];
  /** Semitones all voices move in total to get here. */
  distance: number;
}

/** Every inversion of a chord, in the octave closest to `from`, sorted by how far the voices move. */
export function voicingsFrom(from: readonly number[], chord: readonly string[]): Voicing[] {
  return chord
    .map((_, inversion) => {
      const notes = invert(chord, inversion);
      const [closest] = [-12, 0, 12]
        .map((shift) => {
          const midi = ascending(notes).map((n) => n + shift);
          return { notes, midi, distance: midi.reduce((sum, n, i) => sum + Math.abs(n - (from[i] ?? n)), 0) };
        })
        .sort((a, b) => a.distance - b.distance);
      if (!closest) throw new Error('unreachable');
      return closest;
    })
    .sort((a, b) => a.distance - b.distance);
}
