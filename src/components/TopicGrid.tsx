import { levelForXp, type Progress } from '../game/progress';
import { weakSpots } from '../game/repetition';
import { TOPICS, type TopicId } from '../theory/questions';

interface Props {
  progress: Progress;
  onStart: (topicId: TopicId) => void;
  onLesson: (topicId: TopicId) => void;
}

export function TopicGrid({ progress, onStart, onLesson }: Props) {
  const level = levelForXp(progress.xp);
  return (
    <section>
      <h2>Pick a track</h2>
      <div className="topic-grid">
        {TOPICS.map((topic) => {
          const locked = level < topic.unlockLevel;
          const stats = progress.topics[topic.id];
          const accuracy = stats?.answered ? Math.round((stats.correct / stats.answered) * 100) : null;
          const weak = weakSpots(progress.items[topic.id]).slice(0, 3);
          return (
            <div key={topic.id} className={locked ? 'topic locked' : 'topic'}>
              <button
                type="button"
                className="topic-start"
                disabled={locked}
                onClick={() => { onStart(topic.id); }}
              >
                <strong>
                  {topic.title} {topic.optional && <span className="tag">Optional</span>}
                </strong>
                <span className="muted">{topic.description}</span>
                <span className="topic-meta">
                  {locked
                    ? `🔒 Unlocks at level ${topic.unlockLevel}`
                    : stats
                      ? `${stats.correct}/${stats.answered} correct · ${accuracy ?? 0}%`
                      : 'New'}
                </span>
                {weak.length > 0 && <span className="weak">Needs work: {weak.join(', ')}</span>}
              </button>
              <button
                type="button"
                className="topic-lesson"
                aria-label={`Open lesson: ${topic.title}`}
                onClick={() => { onLesson(topic.id); }}
              >
                Lesson
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
