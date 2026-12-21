import { useEffect, useState } from 'react';
import { Badges } from './components/Badges';
import { Header } from './components/Header';
import { Quiz } from './components/Quiz';
import { TopicGrid } from './components/TopicGrid';
import { loadProgress, saveProgress, type Progress } from './game/progress';
import type { TopicId } from './theory/questions';

const isQuizEntry = () => (window.history.state as { quiz?: boolean } | null)?.quiz === true;

type Screen = { name: 'home' } | { name: 'quiz'; topicId: TopicId; round: number };

export function App() {
  const [progress, setProgress] = useState<Progress>(() => loadProgress(window.localStorage));
  const [screen, setScreen] = useState<Screen>({ name: 'home' });

  useEffect(() => {
    saveProgress(window.localStorage, progress);
  }, [progress]);

  // Each quiz gets a history entry, so the browser's back button and the iOS
  // swipe-back gesture return to the topic list instead of leaving the app.
  useEffect(() => {
    // After a reload mid-quiz the entry still says "quiz" but we start on the
    // topic list: clear it so goHome() doesn't navigate away from the app.
    if (isQuizEntry()) window.history.replaceState(null, '');
    const onPopState = () => {
      // Forward into an old quiz entry: we can't restore that round, so show topics.
      if (isQuizEntry()) window.history.replaceState(null, '');
      setScreen({ name: 'home' });
    };
    window.addEventListener('popstate', onPopState);
    return () => { window.removeEventListener('popstate', onPopState); };
  }, []);

  const startQuiz = (topicId: TopicId) => {
    window.history.pushState({ quiz: true }, '');
    setScreen({ name: 'quiz', topicId, round: 0 });
  };

  const goHome = () => {
    // Pop our own history entry if there is one; popstate then switches the screen.
    if (isQuizEntry()) window.history.back();
    else setScreen({ name: 'home' });
  };

  return (
    <div className="app">
      <Header progress={progress} onHome={goHome} />
      <main>
        {screen.name === 'home' ? (
          <>
            <TopicGrid
              progress={progress}
              onStart={startQuiz}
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
            onExit={goHome}
          />
        )}
      </main>
    </div>
  );
}
