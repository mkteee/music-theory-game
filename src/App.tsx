import { useEffect, useState } from 'react';
import { releaseAudio, unlockAudio } from './audio/player';
import { Customize } from './components/Customize';
import { FocusCard } from './components/FocusCard';
import { Header } from './components/Header';
import { KeyOverview } from './components/KeyOverview';
import { KeyPicker } from './components/KeyPicker';
import { LevelBar } from './components/LevelBar';
import { Lesson } from './components/Lesson';
import { ProgressPanel } from './components/ProgressPanel';
import { Quiz } from './components/Quiz';
import { ReviewCard } from './components/ReviewCard';
import { Settings } from './components/Settings';
import { TopicGrid } from './components/TopicGrid';
import { localDay } from './game/days';
import { levelForXp, loadProgress, saveProgress, type Progress } from './game/progress';
import { protectStorage } from './game/protectStorage';
import { buildReview } from './game/review';
import type { Session } from './game/session';
import { mirrorTrainingState } from './reminder/trainingState';
import { getTopic, type TopicId } from './theory/questions';

/** Lesson, quiz and settings screens share one history entry above the topic list. */
const isInnerEntry = () => (window.history.state as { inner?: boolean } | null)?.inner === true;

type Screen =
  | { name: 'home' }
  | { name: 'settings' }
  | { name: 'lesson'; topicId: TopicId }
  | { name: 'customize'; topicId: TopicId }
  | { name: 'keys' }
  | { name: 'key-overview' }
  | { name: 'quiz'; session: Session; round: number };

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

  const openInner = (next: Screen) => {
    if (!isInnerEntry()) window.history.pushState({ inner: true }, '');
    setScreen(next);
  };

  const startSession = (session: Session) => {
    unlockAudio();
    openInner({ name: 'quiz', session, round: 0 });
  };

  // From the topic list a round is always mixed, whatever was customized before.
  const startQuiz = (topicId: TopicId) => { startSession({ kind: 'topic', topicId, filter: {} }); };

  const openLesson = (topicId: TopicId) => {
    unlockAudio();
    if (!progress.lessonsSeen.includes(topicId)) {
      setProgress({ ...progress, lessonsSeen: [...progress.lessonsSeen, topicId] });
    }
    openInner({ name: 'lesson', topicId });
  };

  // The lesson comes up by itself the first time only.
  const startTopic = (topicId: TopicId) => {
    if (progress.lessonsSeen.includes(topicId)) startQuiz(topicId);
    else openLesson(topicId);
  };

  const isUnlocked = (topicId: TopicId) => levelForXp(progress.xp) >= getTopic(topicId).unlockLevel;

  const openSettings = () => { openInner({ name: 'settings' }); };

  const goHome = () => {
    // Pop our own history entry if there is one; popstate then switches the screen.
    if (isInnerEntry()) window.history.back();
    else setScreen({ name: 'home' });
  };

  return (
    <div className="app">
      <Header onHome={goHome} onSettings={screen.name === 'home' ? openSettings : undefined} showSound={screen.name === 'quiz' || screen.name === 'lesson'} />
      {(screen.name === 'home' || screen.name === 'quiz') && <LevelBar progress={progress} />}
      <main>
        {screen.name === 'settings' && <Settings progress={progress} onImport={setProgress} onExit={goHome} />}
        {screen.name === 'home' && (
          <>
            <ReviewCard
              progress={progress}
              onStart={() => { startSession({ kind: 'review', questions: buildReview(progress, localDay(new Date())) }); }}
            />
            <FocusCard
              progress={progress}
              onStart={() => { startSession({ kind: 'focus', keys: progress.focusKeys }); }}
              onChoose={() => { openInner({ name: 'keys' }); }}
              onOverview={() => { openInner({ name: 'key-overview' }); }}
            />
            <TopicGrid
              progress={progress}
              onStart={startTopic}
              onLesson={openLesson}
              onCustomize={(topicId) => { openInner({ name: 'customize', topicId }); }}
            />
            <ProgressPanel progress={progress} />
          </>
        )}
        {screen.name === 'key-overview' && (
          // Training one key from here leaves the remembered keys alone.
          <KeyOverview progress={progress} onStart={(key) => { startSession({ kind: 'focus', keys: [key] }); }} onExit={goHome} />
        )}
        {screen.name === 'keys' && (
          <KeyPicker
            level={levelForXp(progress.xp)}
            initial={progress.focusKeys}
            onStart={(focusKeys) => {
              setProgress({ ...progress, focusKeys });
              startSession({ kind: 'focus', keys: focusKeys });
            }}
            onExit={goHome}
          />
        )}
        {screen.name === 'customize' && (
          <Customize
            topicId={screen.topicId}
            initial={progress.filters[screen.topicId] ?? {}}
            onStart={(filter) => {
              setProgress({ ...progress, filters: { ...progress.filters, [screen.topicId]: filter } });
              startSession({ kind: 'topic', topicId: screen.topicId, filter });
            }}
            onExit={goHome}
          />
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
            key={screen.round}
            session={screen.session}
            progress={progress}
            onProgress={setProgress}
            onAgain={() => {
              // A review is picked in advance, so another one needs new questions.
              const session: Session = screen.session.kind === 'review' ? { kind: 'review', questions: buildReview(progress, localDay(new Date())) } : screen.session;
              setScreen({ name: 'quiz', session, round: screen.round + 1 });
            }}
            onExit={goHome}
          />
        )}
      </main>
    </div>
  );
}
