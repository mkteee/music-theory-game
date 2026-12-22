import { useEffect, useState } from 'react';
import { releaseAudio, unlockAudio } from './audio/player';
import { Header } from './components/Header';
import { Lesson } from './components/Lesson';
import { ProgressPanel } from './components/ProgressPanel';
import { Quiz } from './components/Quiz';
import { Settings } from './components/Settings';
import { TopicGrid } from './components/TopicGrid';
import { levelForXp, loadProgress, saveProgress, type Progress } from './game/progress';
import { protectStorage } from './game/protectStorage';
import { mirrorTrainingState } from './reminder/trainingState';
import { getTopic, type TopicId } from './theory/questions';

/** Lesson, quiz and settings screens share one history entry above the topic list. */
const isInnerEntry = () => (window.history.state as { inner?: boolean } | null)?.inner === true;

type Screen = { name: 'home' } | { name: 'settings' } | { name: 'lesson'; topicId: TopicId } | { name: 'quiz'; topicId: TopicId; round: number };

export function App() {
  const [progress, setProgress] = useState<Progress>(() => loadProgress(window.localStorage));
  const [screen, setScreen] = useState<Screen>({ name: 'home' });

  useEffect(() => {
    saveProgress(window.localStorage, progress);
    void mirrorTrainingState(progress);
  }, [progress]);

  useEffect(() => { void protectStorage(); }, []);

  useEffect(() => {
    if (screen.name !== 'quiz' && screen.name !== 'lesson') releaseAudio();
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
    if (!isInnerEntry()) window.history.pushState({ inner: true }, '');
    setScreen({ name: 'quiz', topicId, round: 0 });
  };

  const openLesson = (topicId: TopicId) => {
    unlockAudio();
    if (!isInnerEntry()) window.history.pushState({ inner: true }, '');
    if (!progress.lessonsSeen.includes(topicId)) {
      setProgress({ ...progress, lessonsSeen: [...progress.lessonsSeen, topicId] });
    }
    setScreen({ name: 'lesson', topicId });
  };

  // The lesson comes up by itself the first time only.
  const startTopic = (topicId: TopicId) => {
    if (progress.lessonsSeen.includes(topicId)) startQuiz(topicId);
    else openLesson(topicId);
  };

  const isUnlocked = (topicId: TopicId) => levelForXp(progress.xp) >= getTopic(topicId).unlockLevel;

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
      <Header onHome={goHome} onSettings={screen.name === 'home' ? openSettings : undefined} showSound={screen.name === 'quiz' || screen.name === 'lesson'} />
      <main>
        {screen.name === 'settings' && <Settings progress={progress} onImport={setProgress} onExit={goHome} />}
        {screen.name === 'home' && (
          <>
            <TopicGrid
              progress={progress}
              onStart={startTopic}
              onLesson={openLesson}
            />
            <ProgressPanel progress={progress} />
          </>
        )}
        {screen.name === 'lesson' && (
          <Lesson
            topicId={screen.topicId}
            // Lessons can be read before their quiz is unlocked.
            {...(isUnlocked(screen.topicId)
              ? { doneLabel: 'Start the quiz', onDone: () => { startQuiz(screen.topicId); } }
              : { doneLabel: 'Topics', onDone: goHome })}
            exitLabel="Topics"
            onExit={goHome}
          />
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
