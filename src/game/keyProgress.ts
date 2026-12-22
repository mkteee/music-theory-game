import type { MusicKey } from '../theory/keys';
import { pretty } from '../theory/notes';
import { triadItem, triadsOf, type TopicId } from '../theory/questions';
import { MAX_STRENGTH } from '../theory/strength';
import { topicsInKey } from './keyFocus';
import { fading } from './memory';
import type { Progress } from './progress';

export type KeyLevel = 'new' | 'weak' | 'growing' | 'solid';

/** What a topic has to say about a key. Worked out from the saved strengths, so earlier training counts too. */
function itemsOfKey(topicId: TopicId, { root, mode }: MusicKey): string[] {
  const name = `${pretty(root)} ${mode}`;
  if (topicId === 'triads') return triadsOf(root, mode).triads.map(triadItem);
  if (topicId === 'progressions') return [name, `${name} 7`, `${name} 9`];
  return [name];
}

type Known = Pick<Progress, 'items' | 'memory'>;

/** The strength, less what faded since the item was due. Down to 1 at most: 0 is for mistakes. */
function strengthToday(topicId: TopicId, item: string, { items, memory }: Known, today: string): number | undefined {
  const strength = items[topicId]?.[item];
  const remembered = memory[topicId]?.[item];
  if (strength === undefined || !remembered) return strength;
  return Math.max(strength - fading(topicId, item, remembered, today), Math.min(strength, 1));
}

function averageStrength(topicId: TopicId, key: MusicKey, progress: Known, today: string): number | null {
  const known = itemsOfKey(topicId, key).flatMap((item) => strengthToday(topicId, item, progress, today) ?? []);
  return known.length > 0 ? known.reduce((a, b) => a + b, 0) / known.length : null;
}

/** How well a key is known: the average over its topics. Solid takes every topic, not just the scale. */
export function keyLevel(key: MusicKey, progress: Known, today: string): KeyLevel {
  const topics = topicsInKey(key.mode).map((id) => ({ id, strength: averageStrength(id, key, progress, today) }));
  // Triads are shared between keys, so knowing some of them doesn't mean this key was trained.
  if (topics.every(({ id, strength }) => id === 'triads' || strength === null)) return 'new';
  const trained = topics.flatMap(({ strength }) => strength ?? []);
  const average = trained.reduce((a, b) => a + b, 0) / trained.length;
  if (average < 2) return 'weak';
  return average >= MAX_STRENGTH - 1 && trained.length === topics.length ? 'solid' : 'growing';
}
