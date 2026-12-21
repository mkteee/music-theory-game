import { Note } from 'tonal';

/** One key of a single-octave piano, identified by its pitch class (0 = C … 11 = B). */
export interface PianoKey {
  chroma: number;
  label: string;
  black: boolean;
}

export const PIANO_KEYS: readonly PianoKey[] = [
  { chroma: 0, label: 'C', black: false },
  { chroma: 1, label: 'C♯ D♭', black: true },
  { chroma: 2, label: 'D', black: false },
  { chroma: 3, label: 'D♯ E♭', black: true },
  { chroma: 4, label: 'E', black: false },
  { chroma: 5, label: 'F', black: false },
  { chroma: 6, label: 'F♯ G♭', black: true },
  { chroma: 7, label: 'G', black: false },
  { chroma: 8, label: 'G♯ A♭', black: true },
  { chroma: 9, label: 'A', black: false },
  { chroma: 10, label: 'A♯ B♭', black: true },
  { chroma: 11, label: 'B', black: false },
];

/** Pitch class number of a note name (enharmonics map to the same number: C# and Db → 1). */
export function chromaOf(note: string): number {
  const chroma = Note.chroma(note);
  if (Number.isNaN(chroma)) {
    throw new Error(`Unknown note: ${note}`);
  }
  return chroma;
}

export function chromaSet(notes: readonly string[]): Set<number> {
  return new Set(notes.map(chromaOf));
}

export function sameChromas(a: ReadonlySet<number>, b: ReadonlySet<number>): boolean {
  return a.size === b.size && [...a].every((c) => b.has(c));
}

/** "Bb" → "B♭", "F#m" → "F♯m", "Bbdim" → "B♭dim". Only the accidentals right after the root change. */
export function pretty(name: string): string {
  const match = /^([A-G])([#b]*)(.*)$/.exec(name);
  if (!match) return name;
  const [, letter = '', accidentals = '', rest = ''] = match;
  return letter + accidentals.replaceAll('#', '♯').replaceAll('b', '♭') + rest;
}

export function prettyList(notes: readonly string[]): string {
  return notes.map(pretty).join(' – ');
}

// ---------------------------------------------------------------------------
// Multi-octave keyboard. A physical key is an index 0…(12·octaves − 1); its
// pitch class is index % 12. Answers are still checked by pitch class.
// ---------------------------------------------------------------------------

export const KEYBOARD_OCTAVES = 2;
export const KEYBOARD_SIZE = 12 * KEYBOARD_OCTAVES;

/** Pitch classes covered by a set of selected physical keys. */
export function chromasOfKeys(keys: ReadonlySet<number>): Set<number> {
  return new Set([...keys].map((k) => k % 12));
}

/**
 * Where to show a pitch class the player missed: on the run going up from the root
 * in the first octave (so B♭ minor reads B♭ C D♭ … A♭ left to right).
 */
export function displayKeyFor(chroma: number, rootChroma: number): number {
  return rootChroma + ((chroma - rootChroma + 12) % 12);
}
