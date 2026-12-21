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
