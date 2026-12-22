import { useState } from 'react';
import { FOCUS_UNLOCK_LEVEL } from '../game/keyFocus';
import { keysMastery, topicMastery } from '../game/mastery';
import { levelForXp, type Progress } from '../game/progress';
import { weakSpots } from '../game/repetition';
import { FILTER_GROUPS } from '../theory/filterGroups';
import { keyList } from '../theory/keys';
import { getTopic, TOPIC_GROUPS, type TopicId } from '../theory/questions';
import { ListRow } from './ListRow';
import { useToday } from './useToday';

interface Props {
  progress: Progress;
  onStart: (topicId: TopicId) => void;
  onLesson: (topicId: TopicId) => void;
  onCustomize: (topicId: TopicId) => void;
  onFocus: () => void;
  onChooseKeys: () => void;
  onKeyOverview: () => void;
}

/** Everything that can be trained, one line each. */
export function TopicList({ progress, onStart, onLesson, onCustomize, onFocus, onChooseKeys, onKeyOverview }: Props) {
  const today = useToday();
  const level = levelForXp(progress.xp);
  const [open, setOpen] = useState<TopicId | 'focus' | null>(null);
  const rowState = (id: TopicId | 'focus') => ({
    open: open === id,
    onToggle: () => { setOpen(open === id ? null : id); },
  });

  const topicStatus = (id: TopicId) => {
    // "Note F" is just "F" here: the title says what it is about.
    const weak = weakSpots(progress.items[id]).slice(0, 3).map((item) => item.replace(/^Note /, ''));
    if (weak.length > 0) {
      return (
        <>
          Needs work: <span className="weak">{weak.join(', ')}</span>
        </>
      );
    }
    return progress.topics[id] ? 'Going well' : 'New';
  };

  const focusLocked = level < FOCUS_UNLOCK_LEVEL;
  const chosen = progress.focusKeys.length > 0;
  return (
    <>
      <div className="list">
        <ListRow
          title="Key focus"
          status={chosen ? keyList(progress.focusKeys) : 'Pick your keys to start'}
          mastery={keysMastery(progress.focusKeys, progress, today)}
          unlockLevel={focusLocked ? FOCUS_UNLOCK_LEVEL : undefined}
          {...rowState('focus')}
          onStart={chosen ? onFocus : onChooseKeys}
        >
          <p>Scales, chords and progressions mixed, only in the keys you produce in.</p>
          <div className="row">
            {!focusLocked && (
              <button type="button" onClick={onChooseKeys}>
                Choose keys
              </button>
            )}
            <button type="button" onClick={onKeyOverview}>
              Progress per key
            </button>
          </div>
        </ListRow>
      </div>
      {TOPIC_GROUPS.map((group) => (
        <section key={group.title}>
          <h2 className="list-title">{group.title}</h2>
          <div className="list">
            {group.topics.map((id) => {
              const topic = getTopic(id);
              const locked = level < topic.unlockLevel;
              return (
                <ListRow
                  key={id}
                  title={topic.title}
                  status={topicStatus(id)}
                  mastery={topicMastery(id, progress, today)}
                  unlockLevel={locked ? topic.unlockLevel : undefined}
                  {...rowState(id)}
                  onStart={() => { onStart(id); }}
                >
                  <p>
                    {topic.description}
                    {topic.optional && ' Optional.'}
                  </p>
                  <div className="row">
                    <button type="button" aria-label={`Open lesson: ${topic.title}`} onClick={() => { onLesson(id); }}>
                      Lesson
                    </button>
                    {!locked && FILTER_GROUPS[id] && (
                      <button type="button" aria-label={`Customize: ${topic.title}`} onClick={() => { onCustomize(id); }}>
                        Customize
                      </button>
                    )}
                  </div>
                </ListRow>
              );
            })}
          </div>
        </section>
      ))}
    </>
  );
}
