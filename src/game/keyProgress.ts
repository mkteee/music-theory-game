import type { MusicKey } from '../theory/keys';
import { pretty } from '../theory/notes';
import { triadItem, triadsOf, type TopicId } from '../theory/questions';
import { MAX_STRENGTH, type Strengths } from '../theory/strength';
import { topicsInKey } from './keyFocus';
import type { Progress } from './progress';

export type KeyLevel = 'new' | 'weak' | 'growing' | 'solid';

/** What a topic has to say about a key. Worked out from the saved strengths, so earlier training counts too. */
function itemsOfKey(topicId: TopicId, { root, mode }: MusicKey): string[] {
  const name = `${pretty(root)} ${mode}`;
  if (topicId === 'triads') return triadsOf(root, mode).triads.map(triadItem);
  if (topicId === 'progressions') return [name, `${name} 7`, `${name} 9`];
  return [name];
}

function averageStrength(strengths: Strengths, items: readonly string[]): number | null {
  const known = items.flatMap((item) => strengths[item] ?? []);
  return known.length > 0 ? known.reduce((a, b) => a + b, 0) / known.length : null;
}

/** How well a key is known: the average over its topics. Solid takes every topic, not just the scale. */
export function keyLevel(key: MusicKey, items: Progress['items']): KeyLevel {
  const topics = topicsInKey(key.mode).map((id) => ({ id, strength: averageStrength(items[id] ?? {}, itemsOfKey(id, key)) }));
  // Triads are shared between keys, so knowing some of them doesn't mean this key was trained.
  if (topics.every(({ id, strength }) => id === 'triads' || strength === null)) return 'new';
  const trained = topics.flatMap(({ strength }) => strength ?? []);
  const average = trained.reduce((a, b) => a + b, 0) / trained.length;
  if (average < 2) return 'weak';
  return average >= MAX_STRENGTH - 1 && trained.length === topics.length ? 'solid' : 'growing';
}
