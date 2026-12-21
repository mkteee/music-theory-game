import { Chord, Interval, Midi, Note, Scale } from 'tonal';
import { chromaOf, chromaSet, pretty, sameChromas } from './notes';
import type { Question, UserResponse } from './questions';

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

function role(root: string, note: string): string {
  const named = ROLES[Interval.distance(root, note)];
  if (named) return named;
  return ROLES_BY_SEMITONES[(chromaOf(note) - chromaOf(root) + 12) % 12] ?? 'note';
}

/** Structures to recognise when the selection is a complete "other" scale/chord on the same root. */
const SCALE_TYPES = ['major', 'minor', 'dorian', 'phrygian', 'lydian', 'mixolydian', 'harmonic minor', 'melodic minor'];
const SCALE_NAMES: Record<string, string> = {
  major: 'major',
  minor: 'natural minor',
  dorian: 'Dorian',
  phrygian: 'Phrygian',
  lydian: 'Lydian',
  mixolydian: 'Mixolydian',
  'harmonic minor': 'harmonic minor',
  'melodic minor': 'melodic minor',
};
const CHORD_TYPES = [
  { symbol: '', name: 'major' },
  { symbol: 'm', name: 'minor' },
  { symbol: 'dim', name: 'diminished' },
  { symbol: 'aug', name: 'augmented' },
  { symbol: 'sus2', name: 'sus2' },
  { symbol: 'sus4', name: 'sus4' },
];

function recognise(root: string, family: 'scale' | 'chord', selected: ReadonlySet<number>): string | null {
  if (family === 'scale') {
    const type = SCALE_TYPES.find((t) => sameChromas(chromaSet(Scale.get(`${root} ${t}`).notes), selected));
    return type ? `${pretty(root)} ${SCALE_NAMES[type] ?? type}` : null;
  }
  const type = CHORD_TYPES.find((t) => sameChromas(chromaSet(Chord.get(`${root}${t.symbol}`).notes), selected));
  return type ? `${pretty(root)} ${type.name}` : null;
}

const isAwkward = (note: string) => /##|bb|^(Fb|Cb|E#|B#)$/.test(note);

/** Spell a pitch class the way the answer does: flats if the answer uses flats, else sharps. */
function spell(chroma: number, answer: readonly string[]): string {
  const sharps = !answer.some((n) => n.length > 1 && n.endsWith('b'));
  return Midi.midiToNoteName(60 + chroma, { pitchClass: true, sharps });
}

/** Signed distance from pitch class a to b, in -6..5. */
function semitoneOffset(a: number, b: number): number {
  return ((b - a + 18) % 12) - 6;
}

function notesFeedback(
  answer: Extract<Question['answer'], { kind: 'notes' }>,
  selected: ReadonlySet<number>,
): string[] {
  const { root, name, correct, family } = answer;
  if (sameChromas(chromaSet(correct), selected)) return [];
  const lines: string[] = [];

  const recognised = recognise(root, family, selected);
  if (recognised) lines.push(`You played ${recognised}, but the question asks for ${name}.`);

  const wanted = new Map(correct.map((n) => [chromaOf(n), n]));
  const wrong = [...selected].filter((c) => !wanted.has(c)).sort((a, b) => a - b);
  const missing = new Map([...wanted].filter(([c]) => !selected.has(c)));

  for (const w of wrong) {
    // A wrong note one semitone from a missing one is almost always "right degree, wrong accidental".
    const neighbour = [...missing.entries()].find(([m]) => Math.abs(semitoneOffset(m, w)) === 1);
    if (neighbour) {
      const [m, target] = neighbour;
      missing.delete(m);
      // Spell the wrong note on the same letter (E vs E♭) so its role reads naturally.
      const sameLetter = Note.transpose(target, semitoneOffset(m, w) > 0 ? '1A' : '-1A');
      const played = isAwkward(sameLetter) ? spell(w, correct) : sameLetter;
      lines.push(
        `${pretty(played)} instead of ${pretty(target)}: ${name} has the ${role(root, target)}, you played the ${role(root, played)}.`,
      );
    } else {
      lines.push(`${pretty(spell(w, correct))} is not in ${name}.`);
    }
  }
  for (const target of missing.values()) {
    lines.push(`Missing ${pretty(target)}, the ${role(root, target)}.`);
  }
  return lines;
}

/**
 * Specific feedback for a wrong answer: what was picked and why it doesn't fit.
 * Returns an empty list for a correct answer.
 */
export function mistakeFeedback(question: Question, response: UserResponse): string[] {
  const { answer } = question;
  if (answer.kind === 'choice' && response.kind === 'choice') {
    if (response.value === answer.correct) return [];
    const why = answer.whyNot[response.value];
    return [why ?? `${response.value} is not it.`, `The answer is ${answer.correct}.`];
  }
  if (answer.kind === 'notes' && response.kind === 'notes') {
    return notesFeedback(answer, response.chromas);
  }
  return [];
}
