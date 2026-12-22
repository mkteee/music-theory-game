import { pretty } from './notes';
import { MAJOR_ROOTS, MINOR_ROOTS } from './questions';

/** A key to train in. */
export interface MusicKey {
  /** E.g. "F# minor". Saved with the progress, so keep it stable. */
  id: string;
  root: string;
  mode: 'minor' | 'major';
  /** Root for display, e.g. "F♯". */
  label: string;
}

const keysOf = (roots: readonly string[], mode: MusicKey['mode']): MusicKey[] =>
  roots.map((root) => ({ id: `${root} ${mode}`, root, mode, label: pretty(root) }));

export const MINOR_KEYS = keysOf(MINOR_ROOTS, 'minor');
export const MAJOR_KEYS = keysOf(MAJOR_ROOTS, 'major');
const ALL_KEYS = [...MINOR_KEYS, ...MAJOR_KEYS];

/** The keys with these ids, in display order. Unknown ids are ignored. */
export const keysById = (ids: readonly unknown[]): MusicKey[] => ALL_KEYS.filter((k) => ids.includes(k.id));

/** E.g. "E, F, F♯ minor · A♭ major". */
export function keyList(ids: readonly string[]): string {
  const keys = keysById(ids);
  return (['minor', 'major'] as const)
    .map((mode) => ({ mode, labels: keys.filter((k) => k.mode === mode).map((k) => k.label) }))
    .filter(({ labels }) => labels.length > 0)
    .map(({ mode, labels }) => `${labels.join(', ')} ${mode}`)
    .join(' · ');
}
