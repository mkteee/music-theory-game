import { rootId } from '../theory/filter';
import { keysById, type MusicKey } from '../theory/keys';
import { generateQuestion, getTopic, type Question, type TopicId } from '../theory/questions';
import { pick, type Rng } from '../theory/random';
import { levelForXp, type Progress } from './progress';
import { chooseQuestion } from './repetition';

/** Topics that ask about a key. Scales have the fewest different questions, so they come up less. */
const TOPICS_IN_KEY: Record<MusicKey['mode'], readonly { topicId: TopicId; weight: number }[]> = {
  minor: [
    { topicId: 'minor-scales', weight: 1 },
    { topicId: 'triads', weight: 2 },
    { topicId: 'chords-in-key', weight: 2 },
    { topicId: 'progressions', weight: 2 },
  ],
  major: [
    { topicId: 'major-scales', weight: 1 },
    { topicId: 'triads', weight: 2 },
    { topicId: 'chords-in-key', weight: 2 },
  ],
};

/** With scales alone, a single key would be one question over and over. */
export const FOCUS_UNLOCK_LEVEL = getTopic('triads').unlockLevel;

export const topicsInKey = (mode: MusicKey['mode']): TopicId[] => TOPICS_IN_KEY[mode].map((t) => t.topicId);

/** Topics that join a focus round later, with their level. */
export const lockedInFocus = (level: number) =>
  topicsInKey('minor').map(getTopic).filter((t) => t.unlockLevel > level);

/** A question from any unlocked topic in one of the keys. Weak items come up more often, as everywhere. */
export function nextFocusQuestion(keyIds: readonly string[], progress: Progress, previous?: Question, rng: Rng = Math.random): Question {
  const keys = keysById(keyIds);
  const level = levelForXp(progress.xp);
  const draw = () => {
    const key = pick(keys, rng);
    const unlocked = TOPICS_IN_KEY[key.mode].filter((t) => getTopic(t.topicId).unlockLevel <= level);
    const topicId = pick(unlocked.flatMap((t) => Array<TopicId>(t.weight).fill(t.topicId)), rng);
    // Chord tones: any chord of the key, not just the ones on its root.
    if (topicId === 'triads') return generateQuestion(topicId, rng, { inKey: key });
    return generateQuestion(topicId, rng, {
      filter: { root: [rootId(key.root)], ...(topicId === 'chords-in-key' && { type: [key.mode] }) },
    });
  };
  return chooseQuestion(draw, progress.items, previous, rng);
}
