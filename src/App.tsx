import { useEffect, useState } from 'react';
import { Badges } from './components/Badges';
import { Header } from './components/Header';
import { Quiz } from './components/Quiz';
import { TopicGrid } from './components/TopicGrid';
import { loadProgress, saveProgress, type Progress } from './game/progress';
import type { TopicId } from './theory/questions';

type Screen = { name: 'home' } | { name: 'quiz'; topicId: TopicId; round: number };

export function App() {
  const [progress, setProgress] = useState<Progress>(() => loadProgress(window.localStorage));
  const [screen, setScreen] = useState<Screen>({ name: 'home' });

  useEffect(() => {
    saveProgress(window.localStorage, progress);
  }, [progress]);

  return (
    <div className="app">
      <Header progress={progress} onHome={() => { setScreen({ name: 'home' }); }} />
      <main>
        {screen.name === 'home' ? (
          <>
            <TopicGrid
              progress={progress}
              onStart={(topicId) => { setScreen({ name: 'quiz', topicId, round: 0 }); }}
            />
            <Badges progress={progress} />
          </>
        ) : (
          <Quiz
            // A new key restarts the round with fresh state.
            key={`${screen.topicId}-${screen.round}`}
            topicId={screen.topicId}
            progress={progress}
            onProgress={setProgress}
            onAgain={() => { setScreen({ ...screen, round: screen.round + 1 }); }}
            onExit={() => { setScreen({ name: 'home' }); }}
          />
        )}
      </main>
    </div>
  );
}
