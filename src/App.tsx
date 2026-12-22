import { useEffect, useState } from 'react';
import { releaseAudio, unlockAudio } from './audio/player';
import { Badges } from './components/Badges';
import { Header } from './components/Header';
import { Quiz } from './components/Quiz';
import { Settings } from './components/Settings';
import { TopicGrid } from './components/TopicGrid';
import { loadProgress, saveProgress, type Progress } from './game/progress';
import { mirrorTrainingState } from './reminder/trainingState';
import type { TopicId } from './theory/questions';

/** Quiz and settings screens sit on their own history entry above the topic list. */
const isInnerEntry = () => (window.history.state as { inner?: boolean } | null)?.inner === true;

type Screen = { name: 'home' } | { name: 'settings' } | { name: 'quiz'; topicId: TopicId; round: number };

export function App() {
  const [progress, setProgress] = useState<Progress>(() => loadProgress(window.localStorage));
  const [screen, setScreen] = useState<Screen>({ name: 'home' });

  useEffect(() => {
    saveProgress(window.localStorage, progress);
    void mirrorTrainingState(progress);
  }, [progress]);

  useEffect(() => {
    if (screen.name !== 'quiz') releaseAudio();
  }, [screen.name]);

  // Each inner screen gets a history entry, so the browser's back button and the iOS
  // swipe-back gesture return to the topic list instead of leaving the app.
  useEffect(() => {
    // After a reload mid-quiz the entry is still marked but we start on the
    // topic list: clear it so goHome() doesn't navigate away from the app.
    if (isInnerEntry()) window.history.replaceState(null, '');
    const onPopState = () => {
      // Forward into an old entry: we can't restore that screen, so show topics.
      if (isInnerEntry()) window.history.replaceState(null, '');
      setScreen({ name: 'home' });
    };
    window.addEventListener('popstate', onPopState);
    return () => { window.removeEventListener('popstate', onPopState); };
  }, []);

  const startQuiz = (topicId: TopicId) => {
    unlockAudio();
    window.history.pushState({ inner: true }, '');
    setScreen({ name: 'quiz', topicId, round: 0 });
  };

  const openSettings = () => {
    window.history.pushState({ inner: true }, '');
    setScreen({ name: 'settings' });
  };

  const goHome = () => {
    // Pop our own history entry if there is one; popstate then switches the screen.
    if (isInnerEntry()) window.history.back();
    else setScreen({ name: 'home' });
  };

  return (
    <div className="app">
      <Header progress={progress} onHome={goHome} onSettings={screen.name === 'home' ? openSettings : undefined} showSound={screen.name === 'quiz'} />
      <main>
        {screen.name === 'settings' && <Settings progress={progress} onImport={setProgress} onExit={goHome} />}
        {screen.name === 'home' && (
          <>
            <TopicGrid
              progress={progress}
              onStart={startQuiz}
            />
            <Badges progress={progress} />
          </>
        )}
        {screen.name === 'quiz' && (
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
