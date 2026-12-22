import { Chord, Key, Note, Scale } from 'tonal';
import { allowed, pickFormat, rootId, type QuestionFilter } from './filter';
import { chromaOf, chromaSet, PIANO_KEYS, pretty, prettyList, role, sameChromas } from './notes';
import { ascending, chordPhrase, invert, keyOfMidi, midiOfKey, progressionPhrase, scalePhrase, transpose, type Phrase } from './phrases';
import { voicingsFrom } from './voiceLeading';
import { MAX_STRENGTH, type Strengths } from './strength';
import { pick, shuffle, type Rng } from './random';

export type TopicId =
  | 'major-scales'
  | 'minor-scales'
  | 'intervals'
  | 'relative-keys'
  | 'triads'
  | 'chords-in-key'
  | 'modes'
  | 'ear-training'
  | 'progressions'
  | 'chords-by-ear'
  | 'advanced-chords'
  | 'inversions';

export interface Topic {
  id: TopicId;
  title: string;
  description: string;
  unlockLevel: number;
  /** Number of different items it asks about, to tell how much of it is known. */
  itemCount: number;
  /** Nice to know: never required for badges or for progressing. */
  optional?: boolean;
}

export const TOPICS: readonly Topic[] = [
  {
    id: 'minor-scales',
    title: 'Minor scales',
    description: 'Natural minor: the home of most techno basslines and pads.',
    unlockLevel: 1,
    itemCount: 12,
  },
  {
    id: 'major-scales',
    title: 'Major scales',
    description: 'The reference point every other scale is described against.',
    unlockLevel: 1,
    itemCount: 12,
  },
  {
    id: 'ear-training',
    title: 'Ear training',
    description: 'Hear a single note and name it, without a reference.',
    unlockLevel: 1,
    itemCount: 12,
  },
  {
    id: 'intervals',
    title: 'Intervals',
    description: 'Name, build and hear distances: the building blocks of chords and hooks.',
    unlockLevel: 2,
    itemCount: 11,
  },
  {
    id: 'triads',
    title: 'Chord tones',
    description: 'Spell major, minor and diminished triads.',
    unlockLevel: 3,
    itemCount: 36,
  },
  {
    id: 'chords-in-key',
    title: 'Chords in a key',
    description: 'Which chords fit your track’s key, and their roman numerals.',
    unlockLevel: 4,
    itemCount: 24,
  },
  {
    id: 'progressions',
    title: 'Techno progressions',
    description: 'Build, name and hear minor chord progressions and dub stabs.',
    unlockLevel: 4,
    itemCount: 42,
  },
  {
    id: 'chords-by-ear',
    title: 'Chords by ear',
    description: 'Tell minor from major by ear, later also minor 7 and minor 9.',
    unlockLevel: 4,
    itemCount: 4,
  },
  {
    id: 'modes',
    title: 'Techno modes',
    description: 'Dorian and Phrygian: darker and deeper flavours of minor.',
    unlockLevel: 5,
    itemCount: 29,
  },
  {
    id: 'advanced-chords',
    title: 'Advanced chords',
    description: 'Sus, diminished, major 7, minor 11 and dominant 7: build and hear them.',
    unlockLevel: 5,
    itemCount: 6,
  },
  {
    id: 'inversions',
    title: 'Inversions',
    description: 'The same chord with another note at the bottom, and later smooth voice leading.',
    unlockLevel: 5,
    itemCount: 4,
  },
  {
    id: 'relative-keys',
    title: 'Relative keys',
    description: 'Major and minor keys that share the same notes.',
    unlockLevel: 3,
    itemCount: 24,
    optional: true,
  },
];

/** How the home screen lists them. */
export const TOPIC_GROUPS: readonly { title: string; topics: readonly TopicId[] }[] = [
  { title: 'Scales and keys', topics: ['minor-scales', 'major-scales', 'relative-keys', 'modes'] },
  { title: 'Chords', topics: ['intervals', 'triads', 'chords-in-key', 'progressions', 'advanced-chords', 'inversions'] },
  { title: 'By ear', topics: ['ear-training', 'chords-by-ear'] },
];

export function getTopic(id: TopicId): Topic {
  const topic = TOPICS.find((t) => t.id === id);
  if (!topic) throw new Error(`Unknown topic: ${id}`);
  return topic;
}

export type QuestionAnswer =
  | {
      kind: 'choice';
      options: string[];
      correct: string;
      /** What each wrong option actually is, shown when it gets picked. */
      whyNot: Record<string, string>;
      /** The same in a few words, for the summary. */
      hints?: Record<string, string>;
    }
  | {
      kind: 'notes';
      correct: string[];
      /** Root and display name of the scale, chord or interval, used to explain wrong notes. */
      root: string;
      name: string;
      family: 'scale' | 'chord' | 'interval';
      /** Set if it matters which note is the lowest. */
      bass?: string;
    };

export interface Question {
  topicId: TopicId;
  /** What this question practises, e.g. "D minor". Saved with the progress, so keep the names stable. */
  item: string;
  prompt: string;
  /** Short name for the summary, if there is a better one than the prompt. */
  title?: string;
  answer: QuestionAnswer;
  /** Shown after answering, right or wrong. */
  explanation: string;
  /** Replaces the explanation where the options already show the rest of it. */
  rule?: string;
  /** What the answer sounds like, played after answering. */
  sound: Phrase;
  /** Piano keys lit up as part of the question. */
  show?: readonly number[];
  /** Every option's sound, if the options are worth comparing but the question isn't about hearing. */
  compare?: { label: string; sound: Phrase }[];
  /** Set for ear training: the sound is the question, so it plays right away. */
  listen?: {
    /** Played as the question, if it should sound different from the answer. */
    prompt?: Phrase;
    /** Every option's sound, to compare them after answering. */
    options: { label: string; sound: Phrase }[];
  };
}

export type UserResponse =
  | { kind: 'choice'; value: string }
  /** `bass`: pitch class of the lowest key. */
  | { kind: 'notes'; chromas: ReadonlySet<number>; bass?: number };

export function checkAnswer(question: Question, response: UserResponse): boolean {
  const { answer } = question;
  if (answer.kind === 'choice' && response.kind === 'choice') {
    return response.value === answer.correct;
  }
  if (answer.kind === 'notes' && response.kind === 'notes') {
    // Compare pitch classes, so D# counts for Eb: we test theory, not spelling.
    if (answer.bass !== undefined && response.bass !== chromaOf(answer.bass)) return false;
    return sameChromas(chromaSet(answer.correct), response.chromas);
  }
  return false;
}

// ---------------------------------------------------------------------------
// Root pools: all 12 pitch classes each, spelled so that no scale or chord needs double accidentals.
// ---------------------------------------------------------------------------

export const MAJOR_ROOTS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'] as const;
export const MINOR_ROOTS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'] as const;
const DIM_ROOTS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;
const DORIAN_ROOTS = ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'Eb', 'Bb', 'F#', 'C#', 'G#'] as const;
const PHRYGIAN_ROOTS = ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'F#', 'C#', 'G#', 'Eb', 'Bb'] as const;
const INTERVAL_ROOTS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const;

/** What a question may draw on. */
export interface Scope {
  /** What is known so far, for topics that get harder over time. */
  strengths?: Strengths;
  filter?: QuestionFilter;
  /** Chord tones only: ask for the triads of this key. */
  inKey?: { root: string; mode: 'minor' | 'major' };
}

const pickRoot = (pool: readonly string[], filter: QuestionFilter, rng: Rng) => pick(allowed(pool, filter.root, rootId), rng);

/** `count` options: the correct one plus distractors, deduplicated, in random order. */
function buildOptions(correct: string, pool: readonly string[], rng: Rng, count = 4): string[] {
  const distractors = shuffle(
    [...new Set(pool)].filter((o) => o !== correct),
    rng,
  ).slice(0, count - 1);
  return shuffle([correct, ...distractors], rng);
}

/** The pool's spelling of a pitch class (so a computed A# becomes the pool's Bb). */
function spellFromPool(root: string, pool: readonly string[]): string {
  const chroma = chromaOf(root);
  return pool.find((r) => chromaOf(r) === chroma) ?? root;
}

/**
 * Key options for a relative-key question. Typical mistakes come first (`traps`), then random
 * keys; no option is an enharmonic twin of another (D# minor vs Eb minor).
 */
function keyOptions(
  correctRoot: string,
  traps: readonly { root: string; why: string }[],
  pool: readonly string[],
  suffix: string,
  describe: (root: string) => string,
  rng: Rng,
): { options: string[]; whyNot: Record<string, string> } {
  const seen = new Set([chromaOf(correctRoot)]);
  const whyNot: Record<string, string> = {};
  const candidates = [...traps, ...shuffle(pool, rng).map((root) => ({ root, why: describe(root) }))];
  for (const { root, why } of candidates) {
    const chroma = chromaOf(root);
    if (seen.has(chroma)) continue;
    seen.add(chroma);
    whyNot[`${pretty(spellFromPool(root, pool))}${suffix}`] = why;
    if (seen.size === 4) break;
  }
  return { options: shuffle([`${pretty(correctRoot)}${suffix}`, ...Object.keys(whyNot)], rng), whyNot };
}

/** Number of pitch classes two scales have in common. */
function sharedNotes(a: string, b: string): number {
  const other = chromaSet(Scale.get(b).notes);
  return Scale.get(a).notes.filter((n) => other.has(chromaOf(n))).length;
}

// ---------------------------------------------------------------------------
// Generators, one per topic
// ---------------------------------------------------------------------------

/** Same-root scales offered as wrong answers when asking for a scale's spelling. */
const SCALE_ALTERNATIVES = [
  { type: 'major', label: 'major', clue: 'the bright reference scale' },
  { type: 'minor', label: 'natural minor', clue: 'with a flat 3rd, 6th and 7th' },
  { type: 'dorian', label: 'Dorian', clue: 'minor with a raised 6th' },
  { type: 'phrygian', label: 'Phrygian', clue: 'minor with a flat 2nd' },
  { type: 'harmonic minor', label: 'harmonic minor', clue: 'minor with a raised 7th' },
  { type: 'mixolydian', label: 'Mixolydian', clue: 'major with a flat 7th' },
  { type: 'lydian', label: 'Lydian', clue: 'major with a raised 4th' },
] as const;

const DEGREES = ['root', '2nd', '3rd', '4th', '5th', '6th', '7th'] as const;

interface ScaleSpec {
  topicId: TopicId;
  root: string;
  /** Tonal scale type, e.g. "minor" or "dorian". */
  type: string;
  /** Display name, e.g. "D minor". */
  name: string;
  /** The rule shown after answering, without the notes. */
  rule: string;
}

/**
 * A scale question in one of two formats, always about the whole scale: play it on the
 * keyboard, or recognise its spelling in text form (no keyboard needed).
 */
function scaleQuestion(spec: ScaleSpec, rng: Rng, filter: QuestionFilter): Question {
  const { topicId, root, type, name, rule } = spec;
  const notes = Scale.get(`${root} ${type}`).notes;
  const explanation = `${name}: ${prettyList(notes)}. ${rule}`;
  const sound = scalePhrase(notes);
  const spelled = (ns: readonly string[]) => ns.map(pretty).join(' ');

  if (pickFormat({ piano: 1, text: 1 }, filter, rng) === 'piano') {
    return {
      topicId,
      item: name,
      title: name,
      prompt: `Select all notes of ${name}.`,
      answer: { kind: 'notes', correct: notes, root, name, family: 'scale' },
      explanation,
      sound,
    };
  }

  // Which spelling is right? Wrong options are other scales on the same root.
  const correct = spelled(notes);
  const whyNot: Record<string, string> = {};
  const hints: Record<string, string> = {};
  for (const alt of shuffle(SCALE_ALTERNATIVES, rng)) {
    const altNotes = Scale.get(`${root} ${alt.type}`).notes;
    const option = spelled(altNotes);
    if (option === correct || altNotes.some(hasDoubleAccidental) || option in whyNot) continue;
    // Name the notes that give it away: "E instead of E♭ (the ♭6)".
    const differences = altNotes.flatMap((note, i) => {
      const wanted = notes[i] ?? '';
      return note === wanted ? [] : [`${pretty(note)} instead of ${pretty(wanted)} (the ${role(root, wanted).replace(/ \(.*/, '')})`];
    });
    const degrees = altNotes.flatMap((note, i) => (note === notes[i] ? [] : [DEGREES[i] ?? '']));
    hints[option] = `You picked ${alt.label}: watch the ${new Intl.ListFormat('en-GB').format(degrees)}`;
    whyNot[option] = `That's ${pretty(root)} ${alt.label}, ${alt.clue}. It has ${differences.join(', ')}.`;
    if (Object.keys(whyNot).length === 3) break;
  }
  return {
    topicId,
    item: name,
    title: name,
    prompt: `Which of these is ${name}?`,
    answer: { kind: 'choice', options: shuffle([correct, ...Object.keys(whyNot)], rng), correct, whyNot, hints },
    explanation,
    rule,
    sound,
  };
}

function majorScaleQuestion(rng: Rng, { filter = {} }: Scope): Question {
  const root = pickRoot(MAJOR_ROOTS, filter, rng);
  return scaleQuestion(
    {
      topicId: 'major-scales',
      root,
      type: 'major',
      name: `${pretty(root)} major`,
      rule: 'Step pattern W-W-H-W-W-W-H (W = whole step, H = half step).',
    },
    rng,
    filter,
  );
}

function minorScaleQuestion(rng: Rng, { filter = {} }: Scope): Question {
  const root = pickRoot(MINOR_ROOTS, filter, rng);
  return scaleQuestion(
    {
      topicId: 'minor-scales',
      root,
      type: 'minor',
      name: `${pretty(root)} minor`,
      rule: 'Natural minor, step pattern W-H-W-W-H-W-W. Compared to major: ♭3, ♭6 and ♭7.',
    },
    rng,
    filter,
  );
}

export const INTERVALS = [
  { name: '2m', label: 'minor 2nd', semitones: 1, character: 'It rubs: this is the tense half step of Phrygian.' },
  { name: '2M', label: 'major 2nd', semitones: 2, character: 'A plain step, as in most scale runs.' },
  { name: '3m', label: 'minor 3rd', semitones: 3, character: 'Dark: it makes a chord minor.' },
  { name: '3M', label: 'major 3rd', semitones: 4, character: 'Bright: it makes a chord major.' },
  { name: '4P', label: 'perfect 4th', semitones: 5, character: 'Open and steady: a perfect 5th turned upside down.' },
  { name: '5d', label: 'tritone (dim 5th)', semitones: 6, character: 'Unstable: exactly half an octave, and it wants to move on.' },
  { name: '5P', label: 'perfect 5th', semitones: 7, character: 'Hollow and stable: it is in every minor and major chord.' },
  { name: '6m', label: 'minor 6th', semitones: 8, character: 'Dark and yearning: the ♭6 of natural minor.' },
  { name: '6M', label: 'major 6th', semitones: 9, character: 'Warm: the note that sets Dorian apart from minor.' },
  { name: '7m', label: 'minor 7th', semitones: 10, character: 'Soft tension: the top note of a minor 7 stab.' },
  { name: '7M', label: 'major 7th', semitones: 11, character: 'Sharp tension: only a half step below the octave.' },
] as const;

const hasDoubleAccidental = (note: string) => note.includes('##') || note.includes('bb');
const inSemitones = (n: number) => `${n} semitone${n === 1 ? '' : 's'}`;

function intervalQuestion(rng: Rng, { filter = {} }: Scope): Question {
  const chosen = allowed(INTERVALS, filter.interval, (i) => i.name);
  const interval = pick(chosen, rng);
  const root = pick(INTERVAL_ROOTS.filter((r) => !hasDoubleAccidental(Note.transpose(r, interval.name))), rng);
  const usable = INTERVALS.filter((i) => !hasDoubleAccidental(Note.transpose(root, i.name)));
  const noteOf = (i: (typeof INTERVALS)[number]) => pretty(Note.transpose(root, i.name));
  // Both notes one after the other, then together.
  const soundOf = (i: (typeof INTERVALS)[number]) => chordPhrase([root, Note.transpose(root, i.name)]);
  const target = noteOf(interval);
  const base = {
    topicId: 'intervals' as const,
    item: interval.label,
    explanation: `A ${interval.label} is ${inSemitones(interval.semitones)}: ${root} → ${target}. ${interval.character}`,
    sound: soundOf(interval),
  };
  // Only the chosen ones: others could be ruled out right away.
  const labels = chosen.map((i) => i.label);
  const several = chosen.length > 1;
  const format = pickFormat({ text: 0.4, piano: 0.3, ear: several ? 0.3 : 0 }, filter, rng);

  // Name it from the notes.
  if (format === 'text' && several && rng() < 0.5) {
    return {
      ...base,
      prompt: `What is the interval from ${root} up to ${target}?`,
      answer: {
        kind: 'choice',
        options: buildOptions(interval.label, labels, rng),
        correct: interval.label,
        whyNot: Object.fromEntries(
          INTERVALS.filter((i) => i !== interval).map((i) => [
            i.label,
            `A ${i.label} is ${inSemitones(i.semitones)}, but ${root} → ${target} is ${interval.semitones}.`,
          ]),
        ),
      },
    };
  }

  // Name the upper note. All options have distinct semitone counts, so none is an enharmonic twin of the answer.
  if (format === 'text') {
    const whyNot = Object.fromEntries(
      usable
        .filter((i) => i !== interval)
        .map((i) => [
          noteOf(i),
          `${noteOf(i)} is a ${i.label} above ${root} (${inSemitones(i.semitones)}), not a ${interval.label} (${interval.semitones}).`,
        ]),
    );
    return {
      ...base,
      prompt: `Which note is a ${interval.label} above ${root}?`,
      answer: { kind: 'choice', options: buildOptions(target, Object.keys(whyNot), rng), correct: target, whyNot },
    };
  }

  // Build it on the piano.
  if (format === 'piano') {
    return {
      ...base,
      prompt: `Build a ${interval.label}: select ${root} and the note above it.`,
      answer: {
        kind: 'notes',
        correct: [root, Note.transpose(root, interval.name)],
        root,
        name: `a ${interval.label}`,
        family: 'interval',
      },
    };
  }

  // Recognise it by ear.
  const options = buildOptions(interval.label, labels, rng).flatMap((label) => INTERVALS.filter((i) => i.label === label));
  options.sort((a, b) => a.semitones - b.semitones);
  return {
    ...base,
    prompt: 'Which interval do you hear?',
    answer: {
      kind: 'choice',
      options: options.map((i) => i.label),
      correct: interval.label,
      whyNot: Object.fromEntries(
        options
          .filter((i) => i !== interval)
          .map((i) => [
            i.label,
            `A ${i.label} is ${i.semitones < interval.semitones ? 'smaller' : 'bigger'}: ${inSemitones(i.semitones)}, but you heard ${interval.semitones}.`,
          ]),
      ),
    },
    listen: { options: options.map((i) => ({ label: i.label, sound: soundOf(i) })) },
  };
}

function relativeKeyQuestion(rng: Rng): Question {
  if (rng() < 0.5) {
    const minorRoot = pick(MINOR_ROOTS, rng);
    const majorRoot = Key.minorKey(minorRoot).relativeMajor;
    const minorName = `${pretty(minorRoot)} minor`;
    const { options, whyNot } = keyOptions(
      majorRoot,
      [
        { root: minorRoot, why: `That's the parallel major: same root as ${minorName}, but 3 different notes.` },
        {
          root: Note.transpose(minorRoot, '-3m'),
          why: `Wrong direction: the relative major is a minor 3rd above the minor root, not below.`,
        },
      ],
      MAJOR_ROOTS,
      ' major',
      (root) => `${pretty(root)} major shares only ${sharedNotes(`${root} major`, `${minorRoot} minor`)} of 7 notes with ${minorName}.`,
      rng,
    );
    return {
      topicId: 'relative-keys',
      item: minorName,
      prompt: `What is the relative major of ${minorName}?`,
      answer: { kind: 'choice', options, correct: `${pretty(majorRoot)} major`, whyNot },
      explanation: `${pretty(minorRoot)} minor and ${pretty(majorRoot)} major share the same 7 notes. The relative major is a minor 3rd (3 semitones) above the minor root.`,
      sound: scalePhrase(Scale.get(`${majorRoot} major`).notes),
    };
  }
  const majorRoot = pick(MAJOR_ROOTS, rng);
  const minorRoot = Key.majorKey(majorRoot).minorRelative;
  const majorName = `${pretty(majorRoot)} major`;
  const { options, whyNot } = keyOptions(
    minorRoot,
    [
      { root: majorRoot, why: `That's the parallel minor: same root as ${majorName}, but 3 different notes.` },
      {
        root: Note.transpose(majorRoot, '3m'),
        why: `Wrong direction: the relative minor is a minor 3rd below the major root, not above.`,
      },
    ],
    MINOR_ROOTS,
    ' minor',
    (root) => `${pretty(root)} minor shares only ${sharedNotes(`${root} minor`, `${majorRoot} major`)} of 7 notes with ${majorName}.`,
    rng,
  );
  return {
    topicId: 'relative-keys',
    item: majorName,
    prompt: `What is the relative minor of ${majorName}?`,
    answer: { kind: 'choice', options, correct: `${pretty(minorRoot)} minor`, whyNot },
    explanation: `${pretty(majorRoot)} major and ${pretty(minorRoot)} minor share the same 7 notes. The relative minor is a minor 3rd (3 semitones) below the major root, i.e. its 6th degree.`,
    sound: scalePhrase(Scale.get(`${minorRoot} minor`).notes),
  };
}

export const TRIAD_TYPES = [
  { symbol: '', name: 'major', roots: MAJOR_ROOTS, recipe: 'root + major 3rd (4 semitones) + perfect 5th (7)', weight: 2 },
  { symbol: 'm', name: 'minor', roots: MINOR_ROOTS, recipe: 'root + minor 3rd (3 semitones) + perfect 5th (7)', weight: 2 },
  { symbol: 'dim', name: 'diminished', roots: DIM_ROOTS, recipe: 'root + minor 3rd (3) + diminished 5th (6)', weight: 1 },
] as const;

/** "Gbm" → its root and triad type. */
function parseTriad(chord: string) {
  const [, root = '', symbol = ''] = /^([A-G][#b]*)(.*)$/.exec(chord) ?? [];
  return { root, type: TRIAD_TYPES.find((t) => t.symbol === symbol) ?? TRIAD_TYPES[0] };
}

/** One item per chord, however a key spells it (G♭ major counts as F♯ major). */
export function triadItem(chord: string): string {
  const { root, type } = parseTriad(chord);
  return `${pretty(spellFromPool(root, type.roots))} ${type.name}`;
}

function triadOf(root: string, type: (typeof TRIAD_TYPES)[number], context = ''): Question {
  const notes = Chord.get(`${root}${type.symbol}`).notes;
  const name = `${pretty(root)} ${type.name}`;
  return {
    topicId: 'triads',
    item: triadItem(root + type.symbol),
    prompt: `Select the notes of ${name} (${pretty(root)}${type.symbol}).`,
    answer: { kind: 'notes', correct: notes, root, name, family: 'chord' },
    explanation: `${pretty(root)}${type.symbol} = ${prettyList(notes)}. A ${type.name} triad is ${type.recipe}.${context}`,
    sound: chordPhrase(notes),
  };
}

function triadQuestion(rng: Rng, { filter = {}, inKey }: Scope): Question {
  if (inKey) {
    const { keyName, triads, numerals } = triadsOf(inKey.root, inKey.mode);
    const degree = Math.floor(rng() * triads.length);
    const { root, type } = parseTriad(triads[degree] ?? '');
    return triadOf(root, type, ` In ${keyName}, it is the ${numerals[degree] ?? ''} chord.`);
  }
  const weighted = allowed(TRIAD_TYPES, filter.type, (t) => t.name).flatMap((t) => Array<typeof t>(t.weight).fill(t));
  const type = pick(weighted, rng);
  const root = pickRoot(type.roots, filter, rng);
  return triadOf(root, type);
}

const MINOR_NUMERALS = ['i', 'ii°', 'III', 'iv', 'v', 'VI', 'VII'] as const;
const MAJOR_NUMERALS = ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'] as const;
const DEGREE_NAMES = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th'] as const;

export function triadsOf(root: string, mode: 'minor' | 'major'): { keyName: string; triads: string[]; numerals: readonly string[] } {
  const keyName = `${pretty(root)} ${mode}`;
  if (mode === 'minor') return { keyName, triads: [...Key.minorKey(root).natural.triads], numerals: MINOR_NUMERALS };
  return { keyName, triads: [...Key.majorKey(root).triads], numerals: MAJOR_NUMERALS };
}

function keyTriads(rng: Rng, filter: QuestionFilter) {
  // Minor keys twice as often: that's where most techno lives.
  const mode = pick(allowed(['minor', 'minor', 'major'] as const, filter.type, (m) => m), rng);
  return triadsOf(pickRoot(mode === 'minor' ? MINOR_ROOTS : MAJOR_ROOTS, filter, rng), mode);
}

function chordsInKeyQuestion(rng: Rng, { filter = {} }: Scope): Question {
  const { keyName, triads, numerals } = keyTriads(rng, filter);
  const overview = triads.map((t, i) => `${numerals[i] ?? ''} ${pretty(t)}`).join(' · ');

  if (rng() < 0.6) {
    const degree = Math.floor(rng() * 7);
    const correct = pretty(triads[degree] ?? '');
    return {
      topicId: 'chords-in-key',
      item: keyName,
      prompt: `In ${keyName}, which triad is built on the ${DEGREE_NAMES[degree] ?? ''} degree (${numerals[degree] ?? ''})?`,
      answer: {
        kind: 'choice',
        options: buildOptions(correct, triads.map(pretty), rng),
        correct,
        whyNot: Object.fromEntries(
          triads.map((t, i) => [
            pretty(t),
            `${pretty(t)} is the ${numerals[i] ?? ''} chord, built on the ${DEGREE_NAMES[i] ?? ''} degree.`,
          ]),
        ),
      },
      explanation: `${keyName}: ${overview}. Upper-case numerals are major chords, lower-case minor, ° diminished.`,
      sound: chordPhrase(Chord.get(triads[degree] ?? '').notes),
    };
  }

  // "Which chord does NOT belong?" Build an outsider whose notes are not all in the key.
  const keyChromas = new Set(triads.flatMap((t) => Chord.get(t).notes.map(chromaOf)));
  let outsider = '';
  while (!outsider) {
    const type = pick(TRIAD_TYPES.slice(0, 2), rng);
    const candidate = `${pick(type.roots, rng)}${type.symbol}`;
    if (!Chord.get(candidate).notes.every((n) => keyChromas.has(chromaOf(n)))) outsider = candidate;
  }
  const insiders = shuffle(triads.filter((t) => !t.endsWith('dim')), rng).slice(0, 3);
  const correct = pretty(outsider);
  return {
    topicId: 'chords-in-key',
    item: keyName,
    prompt: `Which chord is NOT in ${keyName}?`,
    answer: {
      kind: 'choice',
      options: shuffle([correct, ...insiders.map(pretty)], rng),
      correct,
      whyNot: Object.fromEntries(
        insiders.map((t) => [
          pretty(t),
          `${pretty(t)} is the ${numerals[triads.indexOf(t)] ?? ''} chord of ${keyName}, so it belongs.`,
        ]),
      ),
    },
    explanation: `${correct} (${prettyList(Chord.get(outsider).notes)}) uses notes outside the key. ${keyName}: ${overview}.`,
    sound: chordPhrase(Chord.get(outsider).notes),
  };
}

const MODE_FACTS = [
  { mode: 'Aeolian', clue: 'natural minor, nothing changed' },
  { mode: 'Dorian', clue: 'natural minor with a raised 6th' },
  { mode: 'Phrygian', clue: 'natural minor with a flat 2nd' },
  { mode: 'Mixolydian', clue: 'major with a flat 7th' },
  { mode: 'Lydian', clue: 'major with a raised 4th' },
] as const;

function modeQuestion(rng: Rng, { filter = {} }: Scope): Question {
  // Facts about modes are text and belong to no key.
  const facts = !filter.root?.length && pickFormat({ piano: 0.4, text: 0.6 }, filter, rng) === 'text' && rng() < 1 / 3;
  const type = pick(allowed(['Dorian', 'Phrygian'], filter.type, (t) => t), rng);
  if (!facts && type === 'Dorian') {
    const root = pickRoot(DORIAN_ROOTS, filter, rng);
    return scaleQuestion(
      {
        topicId: 'modes',
        root,
        type: 'dorian',
        name: `${pretty(root)} Dorian`,
        rule: 'Minor with a raised 6th: brighter, groovy minor (think deep/dub techno chords).',
      },
      rng,
      filter,
    );
  }
  if (!facts) {
    const root = pickRoot(PHRYGIAN_ROOTS, filter, rng);
    return scaleQuestion(
      {
        topicId: 'modes',
        root,
        type: 'phrygian',
        name: `${pretty(root)} Phrygian`,
        rule: 'Minor with a flat 2nd: the dark, tense half-step above the root heard in a lot of hard and industrial techno.',
      },
      rng,
      filter,
    );
  }
  const fact = pick(allowed(MODE_FACTS, filter.type, (f) => f.mode), rng);
  return {
    topicId: 'modes',
    item: fact.mode,
    prompt: `Which mode is ${fact.clue}?`,
    answer: {
      kind: 'choice',
      options: buildOptions(
        fact.mode,
        MODE_FACTS.map((f) => f.mode),
        rng,
      ),
      correct: fact.mode,
      whyNot: Object.fromEntries(MODE_FACTS.map((f) => [f.mode, `${f.mode} is ${f.clue}.`])),
    },
    explanation: MODE_FACTS.map((f) => `${f.mode}: ${f.clue}`).join('. ') + '.',
    sound: scalePhrase(Scale.get(`D ${fact.mode.toLowerCase()}`).notes),
  };
}

/** Octave shifts from the middle one: the same note should be recognised high and low. */
export const EAR_OCTAVES = [
  { id: 'low', label: 'Low', shift: -12 },
  { id: 'middle', label: 'Middle', shift: 0 },
  { id: 'high', label: 'High', shift: 12 },
] as const;
/** All 12 keys. Black ones carry both names, as nothing tells them apart by ear. */
const EAR_NOTES = PIANO_KEYS.map((key) => key.label.replace(' ', '/'));

/** One note without any reference; its octave doesn't matter for the answer. */
function noteByEarQuestion(rng: Rng, { filter = {} }: Scope): Question {
  const pool = allowed(EAR_NOTES, filter.keys, (n) => (n.length > 1 ? 'black' : 'white'));
  const note = pick(pool, rng);
  const octave = pick(allowed(EAR_OCTAVES, filter.octave, (o) => o.id), rng).shift;
  const keyOf = (n: string) => EAR_NOTES.indexOf(n);
  const soundOf = (n: string): Phrase => [[midiOfKey(keyOf(n)) + octave]];
  const options = buildOptions(note, pool, rng).sort((a, b) => keyOf(a) - keyOf(b));
  const compare = (option: string) => {
    const distance = keyOf(option) - keyOf(note);
    const semitones = Math.abs(distance);
    return `You heard ${note}. ${option} is ${semitones} semitone${semitones === 1 ? '' : 's'} ${distance > 0 ? 'higher' : 'lower'}.`;
  };
  return {
    topicId: 'ear-training',
    item: `Note ${note}`,
    prompt: 'Which note do you hear?',
    answer: {
      kind: 'choice',
      options,
      correct: note,
      whyNot: Object.fromEntries(options.filter((o) => o !== note).map((o) => [o, compare(o)])),
    },
    explanation: `This was ${note} in octave ${4 + octave / 12}. Compare it with the other options to get its sound into your ear.`,
    sound: soundOf(note),
    listen: { options: options.map((o) => ({ label: o, sound: soundOf(o) })) },
  };
}

// Typical minor-key loops, as degrees (0 = i). All have four chords, so the length gives nothing away.
export const PROGRESSIONS = [
  [0, 5, 6, 0],
  [0, 6, 5, 6],
  [0, 5, 2, 6],
  [0, 3, 0, 4],
  [0, 3, 5, 4],
  [0, 2, 6, 3],
] as const;
type Progression = (typeof PROGRESSIONS)[number];

const STAB_TYPES = [
  { symbol: 'm7', name: 'minor 7', recipe: 'a minor triad plus the ♭7' },
  { symbol: 'm9', name: 'minor 9', recipe: 'a minor triad plus the ♭7 and the 9th (the 2nd, an octave up)' },
] as const;

export const numeralsOf = (p: Progression) => p.map((degree) => MINOR_NUMERALS[degree]).join(' – ');

function stabQuestion(rng: Rng, filter: QuestionFilter): Question {
  const root = pickRoot(MINOR_ROOTS, filter, rng);
  const type = pick(STAB_TYPES, rng);
  const notes = Chord.get(`${root}${type.symbol}`).notes;
  const name = `${pretty(root)} ${type.name}`;
  return {
    topicId: 'progressions',
    item: name,
    prompt: `Dub stab: select the notes of ${name} (${pretty(root)}${type.symbol}).`,
    answer: { kind: 'notes', correct: notes, root, name, family: 'chord' },
    explanation: `${pretty(root)}${type.symbol} = ${prettyList(notes)}: ${type.recipe}. Dub techno often plays one such chord as a stab through a long delay.`,
    sound: progressionPhrase([notes]),
  };
}

function progressionQuestion(rng: Rng, { filter = {} }: Scope): Question {
  const loops = allowed(PROGRESSIONS, filter.loop, numeralsOf);
  // Stabs belong to no loop: once loops are chosen, stabs have to be chosen as well.
  const stabs = !filter.loop?.length || filter.format?.includes('stab');
  const format = pickFormat({ piano: 0.35, text: 0.2, ear: loops.length > 1 ? 0.25 : 0, stab: stabs ? 0.2 : 0 }, filter, rng);
  if (format === 'stab') return stabQuestion(rng, filter);

  const root = pickRoot(MINOR_ROOTS, filter, rng);
  const keyName = `${pretty(root)} minor`;
  const triads = Key.minorKey(root).natural.triads;
  const chordAt = (degree: number) => triads[degree] ?? '';
  const chordsOf = (p: Progression) => p.map((degree) => pretty(chordAt(degree))).join(' – ');
  const soundOf = (p: Progression) => progressionPhrase(p.map((degree) => Chord.get(chordAt(degree)).notes));

  const played = pick(loops, rng);
  const numerals = numeralsOf(played);
  const sound = soundOf(played);
  const summary = `${numerals} in ${keyName}: ${chordsOf(played)}.`;

  if (format === 'piano') {
    const degree = pick(played, rng);
    const chord = chordAt(degree);
    const notes = Chord.get(chord).notes;
    const numeral = MINOR_NUMERALS[degree];
    const quality = chord.endsWith('m') ? 'minor' : 'major';
    return {
      topicId: 'progressions',
      item: keyName,
      prompt: `${numerals} in ${keyName}: select the notes of the ${numeral} chord.`,
      answer: { kind: 'notes', correct: notes, root: notes[0] ?? '', name: `${pretty(notes[0] ?? '')} ${quality}`, family: 'chord' },
      explanation: `${numeral} is built on the ${DEGREE_NAMES[degree]} degree: ${pretty(chord)} = ${prettyList(notes)}. ${summary}`,
      sound,
    };
  }

  // By ear, only the chosen loops are options: others could be ruled out right away.
  const others = shuffle((format === 'ear' ? loops : PROGRESSIONS).filter((p) => p !== played), rng).slice(0, 3);
  if (format === 'text') {
    return {
      topicId: 'progressions',
      item: keyName,
      prompt: `Which chords are ${numerals} in ${keyName}?`,
      answer: {
        kind: 'choice',
        options: shuffle([played, ...others].map(chordsOf), rng),
        correct: chordsOf(played),
        whyNot: Object.fromEntries(others.map((p) => [chordsOf(p), `${chordsOf(p)} is ${numeralsOf(p)}.`])),
      },
      explanation: `${summary} Upper-case numerals are major chords, lower-case minor.`,
      sound,
    };
  }

  const options = shuffle([played, ...others], rng);
  const firstDifference = (p: Progression) => {
    const i = p.findIndex((degree, at) => degree !== played[at]);
    return `In ${numeralsOf(p)}, chord ${i + 1} would be ${pretty(chordAt(p[i] ?? 0))}, but you heard ${pretty(chordAt(played[i] ?? 0))}.`;
  };
  return {
    topicId: 'progressions',
    item: numerals,
    prompt: 'Which progression do you hear?',
    answer: {
      kind: 'choice',
      options: options.map(numeralsOf),
      correct: numerals,
      whyNot: Object.fromEntries(others.map((p) => [numeralsOf(p), firstDifference(p)])),
    },
    explanation: `This was ${summary} Follow the bass: it plays the root of each chord.`,
    sound,
    listen: { options: options.map((p) => ({ label: numeralsOf(p), sound: soundOf(p) })) },
  };
}

// In the order they are introduced.
export const EAR_CHORDS = [
  { label: 'Minor', symbol: 'm', recipe: 'root, ♭3 and 5th', hint: 'dark, because of the minor 3rd in the middle' },
  { label: 'Major', symbol: '', recipe: 'root, 3rd and 5th', hint: 'bright, because of the major 3rd in the middle' },
  { label: 'Minor 7', symbol: 'm7', recipe: 'root, ♭3, 5th and ♭7', hint: 'still dark, but softer than plain minor' },
  { label: 'Minor 9', symbol: 'm9', recipe: 'root, ♭3, 5th, ♭7 and 9th', hint: 'the widest and dreamiest one, with the 9th on top' },
] as const;

/** The first two, plus every chord trained before. Once all of those are solid, the next one joins. */
function chordsIntroduced<T extends { label: string }>(chords: readonly T[], strengths: Strengths): readonly T[] {
  const known = chords.filter((c, i) => i < 2 || c.label in strengths);
  const next = known.every((c) => strengths[c.label] === MAX_STRENGTH) ? chords.find((c) => !known.includes(c)) : undefined;
  return chords.filter((c) => known.includes(c) || c === next);
}

interface HeardChord {
  label: string;
  symbol: string;
  recipe: string;
  hint: string;
}

/** Hear a chord and tell it from the others in `chords`, all on the same root. */
function hearChordQuestion(topicId: TopicId, chords: readonly HeardChord[], played: HeardChord, root: string, rng: Rng): Question {
  const octave = pick([-12, 0], rng);
  const notesOf = (symbol: string) => Chord.get(`${root}${symbol}`).notes;
  // One note at a time, then together: shows what is inside the chord.
  const soundOf = (symbol: string) => transpose(chordPhrase(notesOf(symbol)), octave);
  const sound = soundOf(played.symbol);
  const together = sound.at(-1) ?? [];
  const labels = buildOptions(played.label, chords.map((c) => c.label), rng);
  const options = chords.filter((c) => labels.includes(c.label));
  return {
    topicId,
    item: played.label,
    prompt: 'Which chord do you hear?',
    answer: {
      kind: 'choice',
      options: options.map((c) => c.label),
      correct: played.label,
      whyNot: Object.fromEntries(
        options
          .filter((c) => c !== played)
          .map((c) => [c.label, `${c.label} would be ${c.recipe}. You heard ${played.recipe}.`]),
      ),
    },
    explanation: `This was ${pretty(root)} ${played.label.toLowerCase()}: ${prettyList(notesOf(played.symbol))}. Listen for this: ${played.hint}.`,
    sound,
    listen: {
      prompt: [together, together],
      options: options.map((c) => ({ label: c.label, sound: soundOf(c.symbol) })),
    },
  };
}

/** Chosen chords, or the ones introduced so far. */
const chordsToAsk = <T extends HeardChord>(all: readonly T[], { strengths = {}, filter = {} }: Scope) =>
  filter.type?.length ? allowed(all, filter.type, (c) => c.label) : chordsIntroduced(all, strengths);

function chordByEarQuestion(rng: Rng, scope: Scope): Question {
  const chords = chordsToAsk(EAR_CHORDS, scope);
  const played = pick(chords, rng);
  return hearChordQuestion('chords-by-ear', chords, played, pick(played.symbol === '' ? MAJOR_ROOTS : MINOR_ROOTS, rng), rng);
}

// In the order they are introduced.
export const ADVANCED_CHORDS = [
  { label: 'Sus2', symbol: 'sus2', roots: MINOR_ROOTS, recipe: 'root, 2nd and 5th', hint: 'open and airy, neither dark nor bright, because the 3rd is missing' },
  { label: 'Sus4', symbol: 'sus4', roots: MINOR_ROOTS, recipe: 'root, 4th and 5th', hint: 'open like sus2, but tense, as the 4th rubs against the 5th' },
  { label: 'Diminished', symbol: 'dim', roots: DIM_ROOTS, recipe: 'root, ♭3 and ♭5', hint: 'dark and unstable, because of the tritone from root to ♭5' },
  { label: 'Major 7', symbol: 'maj7', roots: MAJOR_ROOTS, recipe: 'root, 3rd, 5th and 7th', hint: 'bright and dreamy, with the 7th just below the octave' },
  { label: 'Minor 11', symbol: 'm11', roots: MINOR_ROOTS, recipe: 'root, ♭3, 5th, ♭7, 9th and 11th', hint: 'wide and deep, a minor 9 with one more note on top' },
  { label: 'Dominant 7', symbol: '7', roots: MAJOR_ROOTS, recipe: 'root, 3rd, 5th and ♭7', hint: 'bright but bluesy, a major chord with a ♭7 that wants to move on' },
] as const;

function advancedChordQuestion(rng: Rng, scope: Scope): Question {
  const { filter = {} } = scope;
  const chords = chordsToAsk(ADVANCED_CHORDS, scope);
  const chord = pick(chords, rng);
  const root = pickRoot(chord.roots, filter, rng);
  if (pickFormat({ piano: 1, ear: chords.length > 1 ? 1 : 0 }, filter, rng) === 'ear') {
    return hearChordQuestion('advanced-chords', chords, chord, root, rng);
  }
  const notes = Chord.get(`${root}${chord.symbol}`).notes;
  const name = `${pretty(root)} ${chord.label.toLowerCase()}`;
  return {
    topicId: 'advanced-chords',
    item: chord.label,
    prompt: `Select the notes of ${name} (${pretty(root)}${chord.symbol}).`,
    answer: { kind: 'notes', correct: notes, root, name, family: 'chord' },
    explanation: `${pretty(root)}${chord.symbol} = ${prettyList(notes)}: ${chord.recipe}. It sounds ${chord.hint}.`,
    sound: chordPhrase(notes),
  };
}

const INVERSIONS = [
  { label: 'Root position', degree: 'root', hint: 'stable and grounded, with the root at the bottom' },
  { label: '1st inversion', degree: '3rd', hint: 'lighter and leaning forward, with a 4th between the two upper notes' },
  { label: '2nd inversion', degree: '5th', hint: 'open and floating, with a 4th between the two lower notes' },
] as const;
const VOICE_LEADING = 'Voice leading';

function inversionQuestion(rng: Rng, { strengths = {}, filter = {} }: Scope): Question {
  // Voice leading joins once all inversions are solid, and then stays. It has no chord type to choose.
  const joined = VOICE_LEADING in strengths || INVERSIONS.every((i) => strengths[i.label] === MAX_STRENGTH);
  const lead = filter.format?.includes('lead') ?? (joined && !filter.type?.length);
  const format = pickFormat({ piano: 0.35, text: 0.2, ear: 0.3, lead: lead ? 0.35 : 0 }, filter, rng);
  if (format === 'lead') return voiceLeadingQuestion(rng, filter);

  const type = pick(allowed(TRIAD_TYPES.slice(0, 2), filter.type, (t) => t.name), rng);
  const root = pickRoot(type.roots, filter, rng);
  const chord = Chord.get(`${root}${type.symbol}`).notes;
  const chordName = `${pretty(root)} ${type.name}`;
  const index = Math.floor(rng() * INVERSIONS.length);
  const inversion = INVERSIONS[index] ?? INVERSIONS[0];
  const notes = invert(chord, index);
  const midi = ascending(notes);
  const bassOf = (i: number) => pretty(chord[i] ?? '');
  const base = {
    topicId: 'inversions' as const,
    item: inversion.label,
    explanation: `${chordName} in ${inversion.label.toLowerCase()} is ${prettyList(notes)}: the ${inversion.degree} is at the bottom. It sounds ${inversion.hint}.`,
    sound: chordPhrase(notes),
  };
  if (format === 'piano') {
    return {
      ...base,
      prompt: `Build ${chordName} in ${inversion.label.toLowerCase()}. The lowest key counts.`,
      answer: { kind: 'notes', correct: notes, root, name: chordName, family: 'chord', bass: notes[0] ?? root },
    };
  }
  const answer: QuestionAnswer = {
    kind: 'choice',
    options: INVERSIONS.map((i) => i.label),
    correct: inversion.label,
    whyNot: Object.fromEntries(
      INVERSIONS.flatMap((other, i) =>
        other === inversion
          ? []
          : [[other.label, `${other.label} has the ${other.degree} (${bassOf(i)}) at the bottom. Here it is the ${inversion.degree} (${bassOf(index)}).`]],
      ),
    ),
  };
  if (format === 'text') {
    return { ...base, prompt: `Which inversion of ${chordName} is ${prettyList(notes)}?`, answer, show: midi.map(keyOfMidi) };
  }
  return {
    ...base,
    prompt: 'Which inversion do you hear?',
    answer,
    listen: { prompt: [midi, midi], options: INVERSIONS.map((other, i) => ({ label: other.label, sound: chordPhrase(invert(chord, i)) })) },
  };
}

/** How each voice gets from one voicing to the next, e.g. "F stays, C moves up 1 to D♭". */
function describeMoves(from: { notes: readonly string[]; midi: readonly number[] }, to: { notes: readonly string[]; midi: readonly number[] }): string {
  return from.notes
    .map((note, i) => {
      const distance = (to.midi[i] ?? 0) - (from.midi[i] ?? 0);
      if (distance === 0) return `${pretty(note)} stays`;
      return `${pretty(note)} moves ${distance > 0 ? 'up' : 'down'} ${Math.abs(distance)} to ${pretty(to.notes[i] ?? '')}`;
    })
    .join(', ');
}

/** From one chord of a techno loop to the next, with as little movement as possible. */
function voiceLeadingQuestion(rng: Rng, filter: QuestionFilter): Question {
  for (;;) {
    const keyRoot = pickRoot(MINOR_ROOTS, filter, rng);
    const { keyName, triads } = triadsOf(keyRoot, 'minor');
    const loop = pick(PROGRESSIONS, rng);
    const at = Math.floor(rng() * (loop.length - 1));
    const [first, second] = [parseTriad(triads[loop[at] ?? 0] ?? ''), parseTriad(triads[loop[at + 1] ?? 0] ?? '')];
    const chordNotes = ({ root, type }: typeof first) => Chord.get(`${root}${type.symbol}`).notes;
    const nameOf = ({ root, type }: typeof first) => `${pretty(root)} ${type.name}`;

    const fromNotes = invert(chordNotes(first), Math.floor(rng() * 3));
    const from = { notes: fromNotes, midi: ascending(fromNotes) };
    const voicings = voicingsFrom(from.midi, chordNotes(second));
    const [best, runnerUp] = voicings;
    // Only clear cases that fit on the piano.
    if (!best || best.distance === runnerUp?.distance || (best.midi[0] ?? 0) < midiOfKey(0)) continue;

    const base = {
      topicId: 'inversions' as const,
      item: VOICE_LEADING,
      explanation: `${prettyList(best.notes)} is closest: ${describeMoves(from, best)}. That's ${inSemitones(best.distance)} in total, in a loop in ${keyName}.`,
      sound: [from.midi, best.midi],
      show: from.midi.map(keyOfMidi),
      compare: shuffle(voicings, rng).map((v) => ({ label: prettyList(v.notes), sound: [from.midi, v.midi] })),
    };
    const task = `From ${nameOf(first)} (${prettyList(from.notes)}) to ${nameOf(second)}`;
    if (rng() < 0.5) {
      return {
        ...base,
        prompt: `${task}: build it so that the notes move as little as possible. The lowest key counts.`,
        answer: { kind: 'notes', correct: best.notes, root: second.root, name: nameOf(second), family: 'chord', bass: best.notes[0] ?? '' },
      };
    }
    return {
      ...base,
      prompt: `${task}: which voicing moves the least?`,
      answer: {
        kind: 'choice',
        options: base.compare.map((o) => o.label),
        correct: prettyList(best.notes),
        whyNot: Object.fromEntries(
          voicings.slice(1).map((v) => [prettyList(v.notes), `Here ${describeMoves(from, v)}. That's ${v.distance} semitones in total, the closest needs only ${best.distance}.`]),
        ),
      },
    };
  }
}

const GENERATORS: Record<TopicId, (rng: Rng, scope: Scope) => Question> = {
  'major-scales': majorScaleQuestion,
  'minor-scales': minorScaleQuestion,
  intervals: intervalQuestion,
  'relative-keys': relativeKeyQuestion,
  triads: triadQuestion,
  'chords-in-key': chordsInKeyQuestion,
  modes: modeQuestion,
  'ear-training': noteByEarQuestion,
  progressions: progressionQuestion,
  'chords-by-ear': chordByEarQuestion,
  'advanced-chords': advancedChordQuestion,
  inversions: inversionQuestion,
};

export function generateQuestion(topicId: TopicId, rng: Rng = Math.random, scope: Scope = {}): Question {
  return GENERATORS[topicId](rng, scope);
}
