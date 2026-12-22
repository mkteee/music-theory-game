// Independent answer key for the E2E tests: reads a question's prompt (and options) the way a
// player would and works out the answer with Tonal. It shares no code with the app's question
// generators, so it also checks that the app asks correct questions.
import { Chord, Key, Note, Scale } from 'tonal';

export type Answer = { kind: 'choice'; value: string } | { kind: 'notes'; chromas: number[]; bass?: number };

/** The octave to press a note in, so that the bass note ends up lowest. */
export const octaveFor = (chroma: number, bass?: number) => (bass !== undefined && chroma < bass ? 2 : 1);

const ascii = (s: string) => s.replace(/♯/g, '#').replace(/♭/g, 'b');
const pretty = (s: string) => s.replace(/^([A-G])#/, '$1♯').replace(/^([A-G])b/, '$1♭');
const chroma = (n: string) => Note.chroma(ascii(n));
const chromas = (notes: string[]) => [...new Set(notes.map(chroma))];

const SCALE_TYPES: Record<string, string> = { major: 'major', minor: 'minor', Dorian: 'dorian', Phrygian: 'phrygian' };
const TRIAD_SYMBOLS: Record<string, string> = { major: '', minor: 'm', diminished: 'dim' };
const INTERVALS: Record<string, string> = {
  'minor 2nd': '2m',
  'major 2nd': '2M',
  'minor 3rd': '3m',
  'major 3rd': '3M',
  'perfect 4th': '4P',
  'tritone (dim 5th)': '5d',
  'perfect 5th': '5P',
  'minor 6th': '6m',
  'major 6th': '6M',
  'minor 7th': '7m',
  'major 7th': '7M',
};
const NUMERALS = ['i', 'ii°', 'III', 'iv', 'v', 'VI', 'VII'];
const MODES: Record<string, string> = {
  'natural minor, nothing changed': 'Aeolian',
  'natural minor with a raised 6th': 'Dorian',
  'natural minor with a flat 2nd': 'Phrygian',
  'major with a flat 7th': 'Mixolydian',
  'major with a raised 4th': 'Lydian',
};

const scaleNotes = (root: string, type: string) => {
  const t = SCALE_TYPES[type];
  if (!t) throw new Error(`Unknown scale type ${type}`);
  return Scale.get(`${ascii(root)} ${t}`).notes;
};
const keyTriads = (root: string, quality: string) =>
  quality === 'minor' ? Key.minorKey(ascii(root)).natural.triads : Key.majorKey(ascii(root)).triads;

/** `heard`: MIDI notes the question played, needed for ear training only. */
export function solve(prompt: string, options: string[], heard: number[] = []): Answer {
  let m: RegExpExecArray | null;
  const choice = (value: string): Answer => {
    if (!options.includes(value)) throw new Error(`Solver answer "${value}" not among options [${options.join(' | ')}] for: ${prompt}`);
    return { kind: 'choice', value };
  };
  const pickOption = (predicate: (o: string) => boolean): Answer => {
    const hits = options.filter(predicate);
    if (hits.length !== 1) throw new Error(`Expected exactly one matching option, got [${hits.join(' | ')}] for: ${prompt}`);
    return { kind: 'choice', value: hits[0] ?? '' };
  };

  if ((m = /^Select all notes of (\S+) (\w+)\.$/.exec(prompt))) {
    return { kind: 'notes', chromas: chromas(scaleNotes(m[1] ?? '', m[2] ?? '')) };
  }
  if ((m = /^Select the notes of (\S+) (major|minor|diminished) \(/.exec(prompt))) {
    return { kind: 'notes', chromas: chromas(Chord.get(ascii(m[1] ?? '') + (TRIAD_SYMBOLS[m[2] ?? ''] ?? '')).notes) };
  }
  if ((m = /^Select the notes of \S+ (?:sus2|sus4|major 7|minor 11|dominant 7) \((\S+)\)\.$/.exec(prompt))) {
    return { kind: 'notes', chromas: chromas(Chord.get(ascii(m[1] ?? '')).notes) };
  }
  if ((m = /^Which of these is (\S+) (\w+)\?$/.exec(prompt))) {
    return choice(scaleNotes(m[1] ?? '', m[2] ?? '').map(pretty).join(' '));
  }
  if ((m = /^Which note is a (.+) above (\S+)\?$/.exec(prompt))) {
    return choice(pretty(Note.transpose(ascii(m[2] ?? ''), INTERVALS[m[1] ?? ''] ?? '')));
  }
  if ((m = /^What is the interval from (\S+) up to (\S+)\?$/.exec(prompt))) {
    const semis = (chroma(m[2] ?? '') - chroma(m[1] ?? '') + 12) % 12;
    return pickOption((o) => {
      const ivl = INTERVALS[o];
      return ivl !== undefined && (chroma(Note.transpose('C', ivl)) + 12) % 12 === semis;
    });
  }
  if ((m = /^Build a (.+): select (\S+) and the note above it\.$/.exec(prompt))) {
    const root = ascii(m[2] ?? '');
    return { kind: 'notes', chromas: chromas([root, Note.transpose(root, INTERVALS[m[1] ?? ''] ?? '')]) };
  }
  const INVERSIONS = ['Root position', '1st inversion', '2nd inversion'];
  if ((m = /^Build (\S+) (major|minor) in (.+)\. The lowest key counts\.$/.exec(prompt))) {
    const notes = Chord.get(ascii(m[1] ?? '') + (TRIAD_SYMBOLS[m[2] ?? ''] ?? '')).notes;
    const index = INVERSIONS.findIndex((i) => i.toLowerCase() === m?.[3]);
    return { kind: 'notes', chromas: chromas(notes), bass: chroma(notes[index] ?? '') };
  }
  if ((m = /^Which inversion of (\S+) (major|minor) is (\S+) – /.exec(prompt))) {
    const notes = Chord.get(ascii(m[1] ?? '') + (TRIAD_SYMBOLS[m[2] ?? ''] ?? '')).notes;
    return choice(INVERSIONS[notes.indexOf(ascii(m[3] ?? ''))] ?? '');
  }
  if (prompt === 'Which inversion do you hear?') {
    const shape = heard.slice(0, 3).map((n) => n - (heard[0] ?? 0)).join(' ');
    const shapes = [['0 3 7', '0 4 7'], ['0 4 9', '0 3 8'], ['0 5 8', '0 5 9']];
    return choice(INVERSIONS[shapes.findIndex((s) => s.includes(shape))] ?? shape);
  }
  if ((m = /^From \S+ \w+ \((.+)\) to (\S+) (major|minor): (build|which)/.exec(prompt))) {
    // Try every stack of the three notes and keep the one with the least movement.
    const stack = (notes: string[], from: number) => {
      const midi: number[] = [];
      for (const n of notes) {
        let next = from;
        while (next % 12 !== chroma(n) || next <= (midi.at(-1) ?? -1)) next++;
        midi.push(next);
      }
      return midi;
    };
    const start = stack((m[1] ?? '').split(' – '), 60);
    const [a = '', b = '', c = ''] = Chord.get(ascii(m[2] ?? '') + (TRIAD_SYMBOLS[m[3] ?? ''] ?? '')).notes;
    const ranked = [[a, b, c], [b, c, a], [c, a, b]]
      .flatMap((notes) => [48, 54, 60, 66].map((from) => ({ notes, moved: stack(notes, from).reduce((sum, n, i) => sum + Math.abs(n - (start[i] ?? 0)), 0) })))
      .sort((x, y) => x.moved - y.moved);
    const best = ranked[0]?.notes ?? [];
    return m[4] === 'which' ? choice(best.map(pretty).join(' – ')) : { kind: 'notes', chromas: chromas(best), bass: chroma(best[0] ?? '') };
  }
  if (prompt === 'Which chord do you hear?') {
    // The chord is struck twice.
    const struck = heard.slice(0, heard.length / 2);
    const shape = struck.map((n) => n - (struck[0] ?? 0)).join(' ');
    const names: Record<string, string> = {
      '0 3 7': 'Minor',
      '0 4 7': 'Major',
      '0 3 7 10': 'Minor 7',
      '0 3 7 10 14': 'Minor 9',
      '0 2 7': 'Sus2',
      '0 5 7': 'Sus4',
      '0 3 6': 'Diminished',
      '0 4 7 11': 'Major 7',
      '0 3 7 10 14 17': 'Minor 11',
      '0 4 7 10': 'Dominant 7',
    };
    return choice(names[shape] ?? shape);
  }
  if (prompt === 'Which interval do you hear?') {
    const semis = (heard[1] ?? 0) - (heard[0] ?? 0);
    return pickOption((o) => chroma(Note.transpose('C', INTERVALS[o] ?? '')) === semis);
  }
  if ((m = /^What is the relative major of (\S+) minor\?$/.exec(prompt))) {
    return choice(`${pretty(Key.minorKey(ascii(m[1] ?? '')).relativeMajor)} major`);
  }
  if ((m = /^What is the relative minor of (\S+) major\?$/.exec(prompt))) {
    return choice(`${pretty(Key.majorKey(ascii(m[1] ?? '')).minorRelative)} minor`);
  }
  if ((m = /^In (\S+) (major|minor), which triad is built on the (\d)\w\w degree/.exec(prompt))) {
    return choice(pretty(keyTriads(m[1] ?? '', m[2] ?? '')[Number(m[3]) - 1] ?? ''));
  }
  if ((m = /^Which chord is NOT in (\S+) (major|minor)\?$/.exec(prompt))) {
    const inKey = new Set(keyTriads(m[1] ?? '', m[2] ?? '').flatMap((t) => chromas(Chord.get(t).notes)));
    return pickOption((o) => !Chord.get(ascii(o)).notes.every((n) => inKey.has(chroma(n))));
  }
  if ((m = /^Which mode is (.+)\?$/.exec(prompt))) {
    return choice(MODES[m[1] ?? ''] ?? '');
  }
  if (prompt === 'Which note do you hear?') {
    return choice(['C', 'C♯/D♭', 'D', 'D♯/E♭', 'E', 'F', 'F♯/G♭', 'G', 'G♯/A♭', 'A', 'A♯/B♭', 'B'][(heard[0] ?? 0) % 12] ?? '');
  }
  if ((m = /^Dub stab: select the notes of \S+ minor \d \((\S+)\)\.$/.exec(prompt))) {
    return { kind: 'notes', chromas: chromas(Chord.get(ascii(m[1] ?? '')).notes) };
  }
  if ((m = /^.+ in (\S+) minor: select the notes of the (\S+) chord\.$/.exec(prompt))) {
    const triad = keyTriads(m[1] ?? '', 'minor')[NUMERALS.indexOf(m[2] ?? '')] ?? '';
    return { kind: 'notes', chromas: chromas(Chord.get(triad).notes) };
  }
  if ((m = /^Which chords are (.+) in (\S+) minor\?$/.exec(prompt))) {
    const triads = keyTriads(m[2] ?? '', 'minor');
    return choice((m[1] ?? '').split(' – ').map((n) => pretty(triads[NUMERALS.indexOf(n)] ?? '')).join(' – '));
  }
  if (prompt === 'Which progression do you hear?') {
    // Follow the bass, the first note of every other stab. It starts on the root of the key.
    const bass = [0, 8, 16, 24].map((i) => heard[i] ?? 0);
    const byDistance: Record<number, string> = { 0: 'i', 3: 'III', 5: 'iv', 7: 'v', 8: 'VI', 10: 'VII' };
    return choice(bass.map((n) => byDistance[(n - (bass[0] ?? 0) + 12) % 12] ?? '?').join(' – '));
  }
  throw new Error(`Solver doesn't know this question: ${prompt}`);
}
