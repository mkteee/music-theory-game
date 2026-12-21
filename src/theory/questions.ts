import { Chord, Key, Note, Scale } from 'tonal';
import { chromaOf, chromaSet, pretty, prettyList, sameChromas } from './notes';
import { pick, shuffle, type Rng } from './random';

export type TopicId =
  | 'major-scales'
  | 'minor-scales'
  | 'intervals'
  | 'relative-keys'
  | 'triads'
  | 'chords-in-key'
  | 'modes';

export interface Topic {
  id: TopicId;
  title: string;
  description: string;
  unlockLevel: number;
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
    id: 'intervals',
    title: 'Intervals',
    description: 'Distances between notes: the building blocks of chords and hooks.',
    unlockLevel: 2,
  },
  {
    id: 'triads',
    title: 'Chord tones',
    description: 'Spell major, minor and diminished triads.',
    unlockLevel: 3,
  },
  {
    id: 'relative-keys',
    title: 'Relative keys',
    description: 'Major and minor keys that share the same notes.',
    unlockLevel: 3,
  },
  {
    id: 'chords-in-key',
    title: 'Chords in a key',
    description: 'Which chords fit your track’s key, and their roman numerals.',
    unlockLevel: 4,
  },
  {
    id: 'modes',
    title: 'Techno modes',
    description: 'Dorian and Phrygian: darker and deeper flavours of minor.',
    unlockLevel: 5,
  },
];

export function getTopic(id: TopicId): Topic {
  const topic = TOPICS.find((t) => t.id === id);
  if (!topic) throw new Error(`Unknown topic: ${id}`);
  return topic;
}

export type QuestionAnswer =
  | { kind: 'choice'; options: string[]; correct: string }
  | { kind: 'notes'; correct: string[] };

export interface Question {
  topicId: TopicId;
  prompt: string;
  answer: QuestionAnswer;
  /** Shown after answering, right or wrong. */
  explanation: string;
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

/** Key/root options where no distractor is an enharmonic twin of the correct root (D# minor vs Eb minor). */
function rootOptions(correctRoot: string, pool: readonly string[], suffix: string, rng: Rng): string[] {
  const correctChroma = chromaOf(correctRoot);
  const seen = new Set([correctChroma]);
  const distractors: string[] = [];
  for (const root of shuffle(pool, rng)) {
    const chroma = chromaOf(root);
    if (seen.has(chroma)) continue;
    seen.add(chroma);
    distractors.push(`${pretty(root)}${suffix}`);
    if (distractors.length === 3) break;
  }
  return shuffle([`${pretty(correctRoot)}${suffix}`, ...distractors], rng);
}

// ---------------------------------------------------------------------------
// Generators, one per topic
// ---------------------------------------------------------------------------

function majorScaleQuestion(rng: Rng): Question {
  const root = pick(MAJOR_ROOTS, rng);
  const notes = Scale.get(`${root} major`).notes;
  return {
    topicId: 'major-scales',
    prompt: `Select all notes of ${pretty(root)} major.`,
    answer: { kind: 'notes', correct: notes },
    explanation: `${pretty(root)} major: ${prettyList(notes)}. Step pattern W-W-H-W-W-W-H (W = whole step, H = half step).`,
  };
}

function minorScaleQuestion(rng: Rng): Question {
  const root = pick(MINOR_ROOTS, rng);
  const notes = Scale.get(`${root} minor`).notes;
  return {
    topicId: 'minor-scales',
    prompt: `Select all notes of ${pretty(root)} minor.`,
    answer: { kind: 'notes', correct: notes },
    explanation: `${pretty(root)} natural minor: ${prettyList(notes)}. Step pattern W-H-W-W-H-W-W. Compared to major: ♭3, ♭6 and ♭7.`,
  };
}

const INTERVALS = [
  { name: '2m', label: 'minor 2nd', semitones: 1 },
  { name: '2M', label: 'major 2nd', semitones: 2 },
  { name: '3m', label: 'minor 3rd', semitones: 3 },
  { name: '3M', label: 'major 3rd', semitones: 4 },
  { name: '4P', label: 'perfect 4th', semitones: 5 },
  { name: '5d', label: 'tritone (dim 5th)', semitones: 6 },
  { name: '5P', label: 'perfect 5th', semitones: 7 },
  { name: '6m', label: 'minor 6th', semitones: 8 },
  { name: '6M', label: 'major 6th', semitones: 9 },
  { name: '7m', label: 'minor 7th', semitones: 10 },
  { name: '7M', label: 'major 7th', semitones: 11 },
] as const;

const hasDoubleAccidental = (note: string) => note.includes('##') || note.includes('bb');

function intervalQuestion(rng: Rng): Question {
  for (;;) {
    const root = pick(INTERVAL_ROOTS, rng);
    const interval = pick(INTERVALS, rng);
    const target = Note.transpose(root, interval.name);
    if (hasDoubleAccidental(target)) continue;

    const explanation = `A ${interval.label} is ${interval.semitones} semitone${interval.semitones === 1 ? '' : 's'}: ${pretty(root)} → ${pretty(target)}.`;

    if (rng() < 0.5) {
      // "What note is a minor 3rd above A?" Distractors are the other intervals from the same root,
      // all with distinct semitone counts, so no distractor can be enharmonic to the answer.
      const pool = INTERVALS.map((i) => Note.transpose(root, i.name)).filter((n) => !hasDoubleAccidental(n));
      return {
        topicId: 'intervals',
        prompt: `Which note is a ${interval.label} above ${pretty(root)}?`,
        answer: { kind: 'choice', options: buildOptions(pretty(target), pool.map(pretty), rng), correct: pretty(target) },
        explanation,
      };
    }
    return {
      topicId: 'intervals',
      prompt: `What is the interval from ${pretty(root)} up to ${pretty(target)}?`,
      answer: {
        kind: 'choice',
        options: buildOptions(
          interval.label,
          INTERVALS.map((i) => i.label),
          rng,
        ),
        correct: interval.label,
      },
      explanation,
    };
  }
}

function relativeKeyQuestion(rng: Rng): Question {
  if (rng() < 0.5) {
    const minorRoot = pick(MINOR_ROOTS, rng);
    const majorRoot = Key.minorKey(minorRoot).relativeMajor;
    return {
      topicId: 'relative-keys',
      prompt: `What is the relative major of ${pretty(minorRoot)} minor?`,
      answer: {
        kind: 'choice',
        options: rootOptions(majorRoot, MAJOR_ROOTS, ' major', rng),
        correct: `${pretty(majorRoot)} major`,
      },
      explanation: `${pretty(minorRoot)} minor and ${pretty(majorRoot)} major share the same 7 notes. The relative major is a minor 3rd (3 semitones) above the minor root.`,
    };
  }
  const majorRoot = pick(MAJOR_ROOTS, rng);
  const minorRoot = Key.majorKey(majorRoot).minorRelative;
  return {
    topicId: 'relative-keys',
    prompt: `What is the relative minor of ${pretty(majorRoot)} major?`,
    answer: {
      kind: 'choice',
      options: rootOptions(minorRoot, MINOR_ROOTS, ' minor', rng),
      correct: `${pretty(minorRoot)} minor`,
    },
    explanation: `${pretty(majorRoot)} major and ${pretty(minorRoot)} minor share the same 7 notes. The relative minor is a minor 3rd (3 semitones) below the major root, i.e. its 6th degree.`,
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
    prompt: `Select the notes of ${pretty(root)} ${type.name} (${pretty(root)}${type.symbol}).`,
    answer: { kind: 'notes', correct: notes },
    explanation: `${pretty(root)}${type.symbol} = ${prettyList(notes)}. A ${type.name} triad is ${type.recipe}.`,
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
      prompt: `In ${keyName}, which triad is built on the ${DEGREE_NAMES[degree] ?? ''} degree (${numerals[degree] ?? ''})?`,
      answer: { kind: 'choice', options: buildOptions(correct, triads.map(pretty), rng), correct },
      explanation: `${keyName}: ${overview}. Upper-case numerals are major chords, lower-case minor, ° diminished.`,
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
    prompt: `Which chord is NOT in ${keyName}?`,
    answer: { kind: 'choice', options: shuffle([correct, ...insiders.map(pretty)], rng), correct },
    explanation: `${correct} (${prettyList(Chord.get(outsider).notes)}) uses notes outside the key. ${keyName}: ${overview}.`,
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
  if (roll < 0.35) {
    const root = pick(DORIAN_ROOTS, rng);
    const notes = Scale.get(`${root} dorian`).notes;
    return {
      topicId: 'modes',
      prompt: `Select all notes of ${pretty(root)} Dorian.`,
      answer: { kind: 'notes', correct: notes },
      explanation: `${pretty(root)} Dorian: ${prettyList(notes)}. Minor with a raised 6th: brighter, groovy minor (think deep/dub techno chords).`,
    };
  }
  if (roll < 0.7) {
    const root = pick(PHRYGIAN_ROOTS, rng);
    const notes = Scale.get(`${root} phrygian`).notes;
    return {
      topicId: 'modes',
      prompt: `Select all notes of ${pretty(root)} Phrygian.`,
      answer: { kind: 'notes', correct: notes },
      explanation: `${pretty(root)} Phrygian: ${prettyList(notes)}. Minor with a flat 2nd: the dark, tense half-step above the root heard in a lot of hard and industrial techno.`,
    };
  }
  const fact = pick(MODE_FACTS, rng);
  return {
    topicId: 'modes',
    prompt: `Which mode is ${fact.clue}?`,
    answer: {
      kind: 'choice',
      options: buildOptions(
        fact.mode,
        MODE_FACTS.map((f) => f.mode),
        rng,
      ),
      correct: fact.mode,
    },
    explanation: MODE_FACTS.map((f) => `${f.mode}: ${f.clue}`).join('. ') + '.',
  };
}

const GENERATORS: Record<TopicId, (rng: Rng) => Question> = {
  'major-scales': majorScaleQuestion,
  'minor-scales': minorScaleQuestion,
  intervals: intervalQuestion,
  'relative-keys': relativeKeyQuestion,
  triads: triadQuestion,
  'chords-in-key': chordsInKeyQuestion,
  modes: modeQuestion,
};

export function generateQuestion(topicId: TopicId, rng: Rng = Math.random): Question {
  return GENERATORS[topicId](rng);
}
