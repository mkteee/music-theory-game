import { chromaOf, PIANO_KEYS } from './notes';
import type { Rng } from './random';

export type FilterId = 'format' | 'root' | 'type' | 'loop' | 'interval' | 'keys' | 'octave';

/** Chosen option ids per group. A missing or empty group means "everything". Saved with the progress, so keep ids stable. */
export type QuestionFilter = Partial<Record<FilterId, readonly string[]>>;

const ROOT_IDS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'] as const;

/** The same id for every spelling of a root, so picking F♯ also covers G♭. */
export const rootId = (root: string): string => ROOT_IDS[chromaOf(root)] ?? root;

export const ROOT_OPTIONS = ROOT_IDS.map((id, chroma) => ({ id, label: (PIANO_KEYS[chroma]?.label ?? id).replace(' ', '/') }));

/** The part of the pool that was chosen. Never empty: a choice that fits nothing counts as "everything". */
export function allowed<T>(pool: readonly T[], chosen: readonly string[] | undefined, idOf: (item: T) => string): readonly T[] {
  const hits = pool.filter((item) => chosen?.includes(idOf(item)));
  return hits.length > 0 ? hits : pool;
}

/** Picks a question format by weight. Weight 0 rules a format out, even if it was chosen. */
export function pickFormat<F extends string>(weights: Record<F, number>, filter: QuestionFilter, rng: Rng): F {
  const usable = (Object.keys(weights) as F[]).filter((f) => weights[f] > 0);
  const formats = allowed(usable, filter.format, (f) => f);
  let roll = rng() * formats.reduce((sum, f) => sum + weights[f], 0);
  for (const format of formats) {
    roll -= weights[format];
    if (roll < 0) return format;
  }
  const last = formats.at(-1);
  if (last === undefined) throw new Error('pickFormat() called without a usable format');
  return last;
}
