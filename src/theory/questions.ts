import { Chord, Key, Note, Scale } from 'tonal';
import { chromaOf, chromaSet, PIANO_KEYS, pretty, prettyList, role, sameChromas } from './notes';
import { chordPhrase, midiOfKey, progressionPhrase, scalePhrase, transpose, type Phrase } from './phrases';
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
  | 'chords-by-ear';

export interface Topic {
  id: TopicId;
  title: string;
  description: string;
  unlockLevel: number;
  /** Nice to know: never required for badges or for progressing. */
  optional?: boolean;
}

export const TOPICS: readonly Topic[] = [
  {
    id: 'minor-scales',
    title: 'Minor scales',
    description: 'Natural minor: the home of most techno basslines and pads.',
    unlockLevel: 1,
  },
  {
    id: 'major-scales',
    title: 'Major scales',
    description: 'The reference point every other scale is described against.',
    unlockLevel: 1,
  },
  {
    id: 'ear-training',
    title: 'Ear training',
    description: 'Hear a single note and name it, without a reference.',
    unlockLevel: 1,
  },
  {
    id: 'intervals',
    title: 'Intervals',
    description: 'Name, build and hear distances: the building blocks of chords and hooks.',
    unlockLevel: 2,
  },
  {
    id: 'triads',
    title: 'Chord tones',
    description: 'Spell major, minor and diminished triads.',
    unlockLevel: 3,
  },
  {
    id: 'chords-in-key',
    title: 'Chords in a key',
    description: 'Which chords fit your track’s key, and their roman numerals.',
    unlockLevel: 4,
  },
  {
    id: 'progressions',
    title: 'Techno progressions',
    description: 'Build, name and hear minor chord progressions and dub stabs.',
    unlockLevel: 4,
  },
  {
    id: 'chords-by-ear',
    title: 'Chords by ear',
    description: 'Tell minor from major by ear, later also minor 7 and minor 9.',
    unlockLevel: 4,
  },
  {
    id: 'modes',
    title: 'Techno modes',
    description: 'Dorian and Phrygian: darker and deeper flavours of minor.',
    unlockLevel: 5,
  },
  {
    id: 'relative-keys',
    title: 'Relative keys',
    description: 'Major and minor keys that share the same notes.',
    unlockLevel: 3,
    optional: true,
  },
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
    }
  | {
      kind: 'notes';
      correct: string[];
      /** Root and display name of the scale, chord or interval, used to explain wrong notes. */
      root: string;
      name: string;
      family: 'scale' | 'chord' | 'interval';
    };

export interface Question {
  topicId: TopicId;
  /** What this question practises, e.g. "D minor". Saved with the progress, so keep the names stable. */
  item: string;
  prompt: string;
  answer: QuestionAnswer;
  /** Shown after answering, right or wrong. */
  explanation: string;
  /** What the answer sounds like, played after answering. */
  sound: Phrase;
  /** Set for ear training: the sound is the question, so it plays right away. */
  listen?: {
    /** Played as the question, if it should sound different from the answer. */
    prompt?: Phrase;
    /** Every option's sound, to compare them after answering. */
    options: { label: string; sound: Phrase }[];
  };
}

export type UserResponse = { kind: 'choice'; value: string } | { kind: 'notes'; chromas: ReadonlySet<number> };

export function checkAnswer(question: Question, response: UserResponse): boolean {
  const { answer } = question;
  if (answer.kind === 'choice' && response.kind === 'choice') {
    return response.value === answer.correct;
  }
  if (answer.kind === 'notes' && response.kind === 'notes') {
    // Compare pitch classes, so D# counts for Eb: we test theory, not spelling.
    return sameChromas(chromaSet(answer.correct), response.chromas);
  }
  return false;
}

// ---------------------------------------------------------------------------
// Root pools. Chosen so every scale/chord is spelled without double accidentals.
// ---------------------------------------------------------------------------

const MAJOR_ROOTS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'] as const;
const MINOR_ROOTS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'] as const;
const DIM_ROOTS = ['C', 'C#', 'D', 'E', 'F', 'F#', 'G', 'G#', 'A', 'B'] as const;
const DORIAN_ROOTS = ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'Eb', 'Bb', 'F#', 'C#'] as const;
const PHRYGIAN_ROOTS = ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'F#', 'C#', 'G#'] as const;
const INTERVAL_ROOTS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const;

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
function scaleQuestion(spec: ScaleSpec, rng: Rng): Question {
  const { topicId, root, type, name, rule } = spec;
  const notes = Scale.get(`${root} ${type}`).notes;
  const explanation = `${name}: ${prettyList(notes)}. ${rule}`;
  const sound = scalePhrase(notes);
  const spelled = (ns: readonly string[]) => ns.map(pretty).join(' ');

  if (rng() < 0.5) {
    return {
      topicId,
      item: name,
      prompt: `Select all notes of ${name}.`,
      answer: { kind: 'notes', correct: notes, root, name, family: 'scale' },
      explanation,
      sound,
    };
  }

  // Which spelling is right? Wrong options are other scales on the same root.
  const correct = spelled(notes);
  const whyNot: Record<string, string> = {};
  for (const alt of shuffle(SCALE_ALTERNATIVES, rng)) {
    const altNotes = Scale.get(`${root} ${alt.type}`).notes;
    const option = spelled(altNotes);
    if (option === correct || altNotes.some(hasDoubleAccidental) || option in whyNot) continue;
    // Name the notes that give it away: "E instead of E♭ (the ♭6)".
    const differences = altNotes.flatMap((note, i) => {
      const wanted = notes[i] ?? '';
      return note === wanted ? [] : [`${pretty(note)} instead of ${pretty(wanted)} (the ${role(root, wanted).replace(/ \(.*/, '')})`];
    });
    whyNot[option] = `That's ${pretty(root)} ${alt.label}, ${alt.clue}. It has ${differences.join(', ')}.`;
    if (Object.keys(whyNot).length === 3) break;
  }
  return {
    topicId,
    item: name,
    prompt: `Which of these is ${name}?`,
    answer: { kind: 'choice', options: shuffle([correct, ...Object.keys(whyNot)], rng), correct, whyNot },
    explanation,
    sound,
  };
}

function majorScaleQuestion(rng: Rng): Question {
  const root = pick(MAJOR_ROOTS, rng);
  return scaleQuestion(
    {
      topicId: 'major-scales',
      root,
      type: 'major',
      name: `${pretty(root)} major`,
      rule: 'Step pattern W-W-H-W-W-W-H (W = whole step, H = half step).',
    },
    rng,
  );
}

function minorScaleQuestion(rng: Rng): Question {
  const root = pick(MINOR_ROOTS, rng);
  return scaleQuestion(
    {
      topicId: 'minor-scales',
      root,
      type: 'minor',
      name: `${pretty(root)} minor`,
      rule: 'Natural minor, step pattern W-H-W-W-H-W-W. Compared to major: ♭3, ♭6 and ♭7.',
    },
    rng,
  );
}

const INTERVALS = [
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

function intervalQuestion(rng: Rng): Question {
  const root = pick(INTERVAL_ROOTS, rng);
  const usable = INTERVALS.filter((i) => !hasDoubleAccidental(Note.transpose(root, i.name)));
  const interval = pick(usable, rng);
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
  const labels = INTERVALS.map((i) => i.label);
  const roll = rng();

  // Name it from the notes.
  if (roll < 0.2) {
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
  if (roll < 0.4) {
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
  if (roll < 0.7) {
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

const TRIAD_TYPES = [
  { symbol: '', name: 'major', roots: MAJOR_ROOTS, recipe: 'root + major 3rd (4 semitones) + perfect 5th (7)', weight: 2 },
  { symbol: 'm', name: 'minor', roots: MINOR_ROOTS, recipe: 'root + minor 3rd (3 semitones) + perfect 5th (7)', weight: 2 },
  { symbol: 'dim', name: 'diminished', roots: DIM_ROOTS, recipe: 'root + minor 3rd (3) + diminished 5th (6)', weight: 1 },
] as const;

function triadQuestion(rng: Rng): Question {
  const weighted = TRIAD_TYPES.flatMap((t) => Array<typeof t>(t.weight).fill(t));
  const type = pick(weighted, rng);
  const root = pick(type.roots, rng);
  const notes = Chord.get(`${root}${type.symbol}`).notes;
  return {
    topicId: 'triads',
    item: `${pretty(root)} ${type.name}`,
    prompt: `Select the notes of ${pretty(root)} ${type.name} (${pretty(root)}${type.symbol}).`,
    answer: { kind: 'notes', correct: notes, root, name: `${pretty(root)} ${type.name}`, family: 'chord' },
    explanation: `${pretty(root)}${type.symbol} = ${prettyList(notes)}. A ${type.name} triad is ${type.recipe}.`,
    sound: chordPhrase(notes),
  };
}

const MINOR_NUMERALS = ['i', 'ii°', 'III', 'iv', 'v', 'VI', 'VII'] as const;
const MAJOR_NUMERALS = ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'] as const;
const DEGREE_NAMES = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th'] as const;

function keyTriads(rng: Rng): { keyName: string; triads: string[]; numerals: readonly string[] } {
  // Minor keys twice as often: that's where most techno lives.
  if (rng() < 2 / 3) {
    const root = pick(MINOR_ROOTS, rng);
    return { keyName: `${pretty(root)} minor`, triads: [...Key.minorKey(root).natural.triads], numerals: MINOR_NUMERALS };
  }
  const root = pick(MAJOR_ROOTS, rng);
  return { keyName: `${pretty(root)} major`, triads: [...Key.majorKey(root).triads], numerals: MAJOR_NUMERALS };
}

function chordsInKeyQuestion(rng: Rng): Question {
  const { keyName, triads, numerals } = keyTriads(rng);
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

function modeQuestion(rng: Rng): Question {
  const roll = rng();
  if (roll < 0.4) {
    const root = pick(DORIAN_ROOTS, rng);
    return scaleQuestion(
      {
        topicId: 'modes',
        root,
        type: 'dorian',
        name: `${pretty(root)} Dorian`,
        rule: 'Minor with a raised 6th: brighter, groovy minor (think deep/dub techno chords).',
      },
      rng,
    );
  }
  if (roll < 0.8) {
    const root = pick(PHRYGIAN_ROOTS, rng);
    return scaleQuestion(
      {
        topicId: 'modes',
        root,
        type: 'phrygian',
        name: `${pretty(root)} Phrygian`,
        rule: 'Minor with a flat 2nd: the dark, tense half-step above the root heard in a lot of hard and industrial techno.',
      },
      rng,
    );
  }
  const fact = pick(MODE_FACTS, rng);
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
const EAR_OCTAVES = [-12, 0, 12] as const;
/** All 12 keys. Black ones carry both names, as nothing tells them apart by ear. */
const EAR_NOTES = PIANO_KEYS.map((key) => key.label.replace(' ', '/'));

/** One note without any reference; its octave doesn't matter for the answer. */
function noteByEarQuestion(rng: Rng): Question {
  const note = pick(EAR_NOTES, rng);
  const octave = pick(EAR_OCTAVES, rng);
  const keyOf = (n: string) => EAR_NOTES.indexOf(n);
  const soundOf = (n: string): Phrase => [[midiOfKey(keyOf(n)) + octave]];
  const options = buildOptions(note, EAR_NOTES, rng).sort((a, b) => keyOf(a) - keyOf(b));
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
const PROGRESSIONS = [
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

const numeralsOf = (p: Progression) => p.map((degree) => MINOR_NUMERALS[degree]).join(' – ');

function stabQuestion(rng: Rng): Question {
  const root = pick(MINOR_ROOTS, rng);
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

function progressionQuestion(rng: Rng): Question {
  const roll = rng();
  if (roll < 0.2) return stabQuestion(rng);

  const root = pick(MINOR_ROOTS, rng);
  const keyName = `${pretty(root)} minor`;
  const triads = Key.minorKey(root).natural.triads;
  const chordAt = (degree: number) => triads[degree] ?? '';
  const chordsOf = (p: Progression) => p.map((degree) => pretty(chordAt(degree))).join(' – ');
  const soundOf = (p: Progression) => progressionPhrase(p.map((degree) => Chord.get(chordAt(degree)).notes));

  const played = pick(PROGRESSIONS, rng);
  const numerals = numeralsOf(played);
  const sound = soundOf(played);
  const summary = `${numerals} in ${keyName}: ${chordsOf(played)}.`;

  if (roll < 0.55) {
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

  const others = shuffle(PROGRESSIONS.filter((p) => p !== played), rng).slice(0, 3);
  if (roll < 0.75) {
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
const EAR_CHORDS = [
  { label: 'Minor', symbol: 'm', recipe: 'root, ♭3 and 5th', hint: 'dark, because of the minor 3rd in the middle' },
  { label: 'Major', symbol: '', recipe: 'root, 3rd and 5th', hint: 'bright, because of the major 3rd in the middle' },
  { label: 'Minor 7', symbol: 'm7', recipe: 'root, ♭3, 5th and ♭7', hint: 'still dark, but softer than plain minor' },
  { label: 'Minor 9', symbol: 'm9', recipe: 'root, ♭3, 5th, ♭7 and 9th', hint: 'the widest and dreamiest one, with the 9th on top' },
] as const;

/** Minor and major first. Each further chord joins once all before it are solid, and then stays. */
function chordsHeardSoFar(strengths: Strengths) {
  let count = 2;
  while (count < EAR_CHORDS.length) {
    const introduced = EAR_CHORDS.slice(count).some((c) => c.label in strengths);
    if (!introduced && !EAR_CHORDS.slice(0, count).every((c) => strengths[c.label] === MAX_STRENGTH)) break;
    count++;
  }
  return EAR_CHORDS.slice(0, count);
}

function chordByEarQuestion(rng: Rng, strengths: Strengths): Question {
  const chords = chordsHeardSoFar(strengths);
  const played = pick(chords, rng);
  const root = pick(played.symbol === '' ? MAJOR_ROOTS : MINOR_ROOTS, rng);
  const octave = pick([-12, 0], rng);
  const notesOf = (symbol: string) => Chord.get(`${root}${symbol}`).notes;
  // One note at a time, then together: shows what is inside the chord.
  const soundOf = (symbol: string) => transpose(chordPhrase(notesOf(symbol)), octave);
  const sound = soundOf(played.symbol);
  const together = sound.at(-1) ?? [];
  return {
    topicId: 'chords-by-ear',
    item: played.label,
    prompt: 'Which chord do you hear?',
    answer: {
      kind: 'choice',
      options: chords.map((c) => c.label),
      correct: played.label,
      whyNot: Object.fromEntries(
        chords
          .filter((c) => c !== played)
          .map((c) => [c.label, `${c.label} would be ${c.recipe}. You heard ${played.recipe}.`]),
      ),
    },
    explanation: `This was ${pretty(root)} ${played.label.toLowerCase()}: ${prettyList(notesOf(played.symbol))}. Listen for this: ${played.hint}.`,
    sound,
    listen: {
      prompt: [together, together],
      options: chords.map((c) => ({ label: c.label, sound: soundOf(c.symbol) })),
    },
  };
}

const GENERATORS: Record<TopicId, (rng: Rng, strengths: Strengths) => Question> = {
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
};

/** `strengths`: what is known so far, for topics that get harder over time. */
export function generateQuestion(topicId: TopicId, rng: Rng = Math.random, strengths: Strengths = {}): Question {
  return GENERATORS[topicId](rng, strengths);
}
