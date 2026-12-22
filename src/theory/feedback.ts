import { Chord, Midi, Note, Scale } from 'tonal';
import { chromaOf, chromaSet, pretty, role, sameChromas } from './notes';
import type { Question, UserResponse } from './questions';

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
  { symbol: 'm7', name: 'minor 7' },
  { symbol: 'm9', name: 'minor 9' },
  { symbol: 'm11', name: 'minor 11' },
  { symbol: 'maj7', name: 'major 7' },
  { symbol: '7', name: 'dominant 7' },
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

const semitones = (n: number) => `${n} semitone${n === 1 ? '' : 's'}`;

/** For two notes, only the distance matters: say how far off it was. */
function intervalFeedback(
  { root, name, correct }: Extract<Question['answer'], { kind: 'notes' }>,
  selected: ReadonlySet<number>,
): string[] {
  const rootChroma = chromaOf(root);
  const wanted = (chromaOf(correct[1] ?? root) - rootChroma + 12) % 12;
  if (!selected.has(rootChroma)) return [`Your selection has no ${pretty(root)}. Start there and count up ${semitones(wanted)} for ${name}.`];
  const others = [...selected].filter((c) => c !== rootChroma);
  const [played] = others;
  if (played === undefined) return [`The second note is missing. Count up ${semitones(wanted)} from ${pretty(root)}.`];
  if (others.length > 1) return [`Select exactly two notes: ${pretty(root)} and one more. Count up ${semitones(wanted)}.`];
  const distance = (played - rootChroma + 12) % 12;
  return [`You went up ${semitones(distance)} from ${pretty(root)}, but ${name} is ${wanted}. That's ${Math.abs(wanted - distance)} too ${distance > wanted ? 'many' : 'few'}.`];
}

function notesFeedback(
  answer: Extract<Question['answer'], { kind: 'notes' }>,
  selected: ReadonlySet<number>,
  lowest?: number,
): string[] {
  const { root, name, correct, family, bass } = answer;
  if (sameChromas(chromaSet(correct), selected)) {
    if (bass === undefined || lowest === undefined || lowest === chromaOf(bass)) return [];
    const played = correct.find((n) => chromaOf(n) === lowest) ?? '';
    return [`The notes are right, but your lowest one is ${pretty(played)}. Here it should be ${pretty(bass)}.`];
  }
  if (family === 'interval') return intervalFeedback(answer, selected);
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
    return notesFeedback(answer, response.chromas, response.bass);
  }
  return [];
}
