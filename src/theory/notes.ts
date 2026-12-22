import { Interval, Note } from 'tonal';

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

export const KEYBOARD_OCTAVES = 3;
export const KEYBOARD_SIZE = 12 * KEYBOARD_OCTAVES;

/** Pitch classes covered by a set of selected physical keys. */
export function chromasOfKeys(keys: ReadonlySet<number>): Set<number> {
  return new Set([...keys].map((k) => k % 12));
}

/**
 * Where to show a pitch class the player missed: on the run going up from the root (so B♭ minor
 * reads B♭ C D♭ … A♭ left to right), in the octave where most of the selected keys are.
 */
export function displayKeyFor(chroma: number, rootChroma: number, selected: ReadonlySet<number> = new Set()): number {
  let start = rootChroma;
  let most = 0;
  for (let root = rootChroma; root + 12 <= KEYBOARD_SIZE; root += 12) {
    const count = [...selected].filter((k) => k >= root && k < root + 12).length;
    if (count > most) [start, most] = [root, count];
  }
  return start + ((chroma - rootChroma + 12) % 12);
}

/** What a note does relative to the root, by interval. */
const ROLES: Record<string, string> = {
  '1P': 'root',
  '2m': '♭2 (minor 2nd)',
  '2M': '2nd (major 2nd)',
  '2A': '♯2 (augmented 2nd)',
  '3m': '♭3 (minor 3rd)',
  '3M': '3rd (major 3rd)',
  '4P': '4th (perfect 4th)',
  '4A': '♯4 (tritone)',
  '5d': '♭5 (tritone)',
  '5P': '5th (perfect 5th)',
  '5A': '♯5 (augmented 5th)',
  '6m': '♭6 (minor 6th)',
  '6M': '6th (major 6th)',
  '7m': '♭7 (minor 7th)',
  '7M': '7th (major 7th)',
};

/** Fallback by semitone count, for spellings like a diminished 4th that read oddly. */
const ROLES_BY_SEMITONES = ['root', '♭2', '2nd', '♭3', '3rd', '4th', 'tritone', '5th', '♭6', '6th', '♭7', '7th'];

export function role(root: string, note: string): string {
  const named = ROLES[Interval.distance(root, note)];
  if (named) return named;
  return ROLES_BY_SEMITONES[(chromaOf(note) - chromaOf(root) + 12) % 12] ?? 'note';
}
