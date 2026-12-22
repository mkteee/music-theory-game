import { keysById } from '../theory/keys';
import { getTopic, type TopicId } from '../theory/questions';
import { MAX_STRENGTH } from '../theory/strength';
import { keyStrengths } from './keyProgress';
import { strengthToday, type Known } from './memory';

/** How much of a topic is known, 0 to 1: every item at full strength is 1, items never asked count as 0. */
export function topicMastery(topicId: TopicId, progress: Known, today: string): number {
  const sum = Object.keys(progress.items[topicId] ?? {}).reduce((s, item) => s + (strengthToday(topicId, item, progress, today) ?? 0), 0);
  return Math.min(sum / (getTopic(topicId).itemCount * MAX_STRENGTH), 1);
}

/** The same for keys: the average over their topics. */
export function keysMastery(keyIds: readonly string[], progress: Known, today: string): number {
  const strengths = keysById(keyIds).flatMap((key) => keyStrengths(key, progress, today).map(({ strength }) => strength ?? 0));
  return strengths.length > 0 ? strengths.reduce((a, b) => a + b, 0) / strengths.length / MAX_STRENGTH : 0;
}
