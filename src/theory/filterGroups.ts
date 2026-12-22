import { ROOT_OPTIONS, type FilterId, type QuestionFilter } from './filter';
import { ADVANCED_CHORDS, EAR_CHORDS, EAR_OCTAVES, generateQuestion, INTERVALS, numeralsOf, PROGRESSIONS, TRIAD_TYPES, type TopicId } from './questions';
import { seededRng } from './random';

export interface FilterGroup {
  id: FilterId;
  label: string;
  options: readonly { id: string; label: string }[];
}

const ROOT: FilterGroup = { id: 'root', label: 'Key', options: ROOT_OPTIONS };
const PIANO_OR_TEXT: FilterGroup = {
  id: 'format',
  label: 'Question type',
  options: [
    { id: 'piano', label: 'Piano' },
    { id: 'text', label: 'Text' },
  ],
};
const capitalised = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** What can be customized per topic. Topics that aren't listed are too small to split. */
export const FILTER_GROUPS: Partial<Record<TopicId, readonly FilterGroup[]>> = {
  'minor-scales': [PIANO_OR_TEXT, ROOT],
  'major-scales': [PIANO_OR_TEXT, ROOT],
  modes: [
    PIANO_OR_TEXT,
    {
      id: 'type',
      label: 'Scale',
      options: [
        { id: 'Dorian', label: 'Dorian' },
        { id: 'Phrygian', label: 'Phrygian' },
      ],
    },
    ROOT,
  ],
  triads: [
    { id: 'type', label: 'Chord type', options: TRIAD_TYPES.map((t) => ({ id: t.name, label: capitalised(t.name) })) },
    { ...ROOT, label: 'Root' },
  ],
  'chords-in-key': [
    {
      id: 'type',
      label: 'Major or minor',
      options: [
        { id: 'minor', label: 'Minor keys' },
        { id: 'major', label: 'Major keys' },
      ],
    },
    ROOT,
  ],
  progressions: [
    {
      id: 'format',
      label: 'Question type',
      options: [
        { id: 'piano', label: 'Build a chord' },
        { id: 'text', label: 'Name the chords' },
        { id: 'ear', label: 'By ear' },
        { id: 'stab', label: 'Dub stabs' },
      ],
    },
    { id: 'loop', label: 'Loop', options: PROGRESSIONS.map((p) => ({ id: numeralsOf(p), label: numeralsOf(p) })) },
    { ...ROOT, label: 'Minor key' },
  ],
  intervals: [
    {
      id: 'format',
      label: 'Question type',
      options: [
        { id: 'text', label: 'Name' },
        { id: 'piano', label: 'Build' },
        { id: 'ear', label: 'By ear' },
      ],
    },
    { id: 'interval', label: 'Interval', options: INTERVALS.map((i) => ({ id: i.name, label: capitalised(i.label) })) },
  ],
  'ear-training': [
    {
      id: 'keys',
      label: 'Notes',
      options: [
        { id: 'white', label: 'White keys' },
        { id: 'black', label: 'Black keys' },
      ],
    },
    { id: 'octave', label: 'Octave', options: EAR_OCTAVES.map(({ id, label }) => ({ id, label })) },
  ],
  'chords-by-ear': [{ id: 'type', label: 'Chord type', options: EAR_CHORDS.map((c) => ({ id: c.label, label: c.label })) }],
  inversions: [
    {
      id: 'format',
      label: 'Question type',
      options: [
        { id: 'piano', label: 'Build' },
        { id: 'text', label: 'Read' },
        { id: 'ear', label: 'By ear' },
        { id: 'lead', label: 'Voice leading' },
      ],
    },
    { id: 'type', label: 'Chord type', options: TRIAD_TYPES.slice(0, 2).map((t) => ({ id: t.name, label: capitalised(t.name) })) },
    { ...ROOT, label: 'Root, or key for voice leading' },
  ],
  'advanced-chords': [
    {
      id: 'format',
      label: 'Question type',
      options: [
        { id: 'piano', label: 'Build' },
        { id: 'ear', label: 'By ear' },
      ],
    },
    { id: 'type', label: 'Chord type', options: ADVANCED_CHORDS.map((c) => ({ id: c.label, label: c.label })) },
    { ...ROOT, label: 'Root' },
  ],
};

/** The group whose options are told apart in by-ear questions. */
const TOLD_APART: Partial<Record<TopicId, FilterId>> = {
  intervals: 'interval',
  progressions: 'loop',
  'chords-by-ear': 'type',
  'advanced-chords': 'type',
};

/** Keeps only groups and options that exist, in their display order. For stored and imported filters. */
export function cleanFilter(topicId: TopicId, raw: unknown): QuestionFilter {
  if (typeof raw !== 'object' || raw === null) return {};
  const filter: QuestionFilter = {};
  for (const { id, options } of FILTER_GROUPS[topicId] ?? []) {
    const chosen: unknown = (raw as Record<string, unknown>)[id];
    if (!Array.isArray(chosen)) continue;
    const valid = options.filter((o) => chosen.includes(o.id)).map((o) => o.id);
    if (valid.length > 0) filter[id] = valid;
  }
  return filter;
}

export const isFiltered = (filter: QuestionFilter) => Object.values(filter).some((chosen) => chosen.length > 0);

/** The choices as text, e.g. "Piano · F, F♯/G♭". */
export function filterSummary(topicId: TopicId, filter: QuestionFilter): string {
  return (FILTER_GROUPS[topicId] ?? [])
    .map(({ id, options }) => options.filter((o) => filter[id]?.includes(o.id)).map((o) => o.label).join(', '))
    .filter((part) => part !== '')
    .join(' · ');
}

/** Why no sensible round can be made from this choice, or null if it's fine. */
export function filterProblem(topicId: TopicId, filter: QuestionFilter): string | null {
  const groups = FILTER_GROUPS[topicId] ?? [];
  const group = groups.find((g) => g.id === TOLD_APART[topicId]);
  if (!group || filter[group.id]?.length !== 1) return null;
  const hasFormats = groups.some((g) => g.id === 'format');
  const earOnly = !hasFormats || (filter.format?.length === 1 && filter.format[0] === 'ear');
  return earOnly ? `Pick at least two under “${group.label}”, so there is something to tell apart by ear.` : null;
}

/** How many different questions a choice leaves, found by sampling. Only exact for small numbers. */
export function countQuestions(topicId: TopicId, filter: QuestionFilter): number {
  const rng = seededRng(1);
  const seen = new Set<string>();
  for (let i = 0; i < 100; i++) {
    const q = generateQuestion(topicId, rng, { filter });
    seen.add(q.listen ? JSON.stringify(q.sound) : q.prompt);
  }
  return seen.size;
}
