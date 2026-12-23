import { useCallback, useEffect, useState } from 'react';
import { play, setMuted } from '../audio/player';
import { useMuted } from '../audio/useMuted';
import { localDay } from '../game/days';
import { applyAnswer, levelForXp, type Progress } from '../game/progress';
import { missOf, type Miss } from '../game/misses';
import { REVIEW_LENGTH } from '../game/review';
import { nextInSession, sessionScope, sessionTitle, type Session } from '../game/session';
import { mistakeFeedback } from '../theory/feedback';
import { chromaOf, chromaSet, chromasOfKeys } from '../theory/notes';
import { midiOfKey } from '../theory/phrases';
import { checkAnswer, type UserResponse } from '../theory/questions';
import { ChoiceList } from './ChoiceList';
import { Header } from './Header';
import { Lesson } from './Lesson';
import { LevelBar } from './LevelBar';
import { NotePicker } from './NotePicker';
import { Piano } from './Piano';
import { SoundButton } from './SoundButton';
import { Summary } from './Summary';

const ROUND_LENGTH = REVIEW_LENGTH;

interface Props {
  session: Session;
  progress: Progress;
  onProgress: (progress: Progress) => void;
  onAgain: () => void;
  onExit: () => void;
}

const notesResponse = (selected: ReadonlySet<number>): UserResponse => ({
  kind: 'notes',
  chromas: chromasOfKeys(selected),
  bass: Math.min(...selected) % 12,
});

interface Feedback {
  correct: boolean;
  xpGained: number;
  leveledUp: boolean;
  /** Specific explanation of what went wrong (empty when correct). */
  mistakes: string[];
}

export function Quiz({ session, progress, onProgress, onAgain, onExit }: Props) {
  const [question, setQuestion] = useState(() => nextInSession(session, 0, progress));
  const scope = sessionScope(session);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());
  const [picked, setPicked] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [combo, setCombo] = useState(0);
  const [xp, setXp] = useState(0);
  const [misses, setMisses] = useState<readonly Miss[]>([]);
  const [done, setDone] = useState(false);
  const [lessonOpen, setLessonOpen] = useState(false);
  const muted = useMuted();

  // The topic list or a long explanation may have been scrolled down.
  useEffect(() => { window.scrollTo(0, 0); }, [question, done]);

  useEffect(() => {
    if (question.listen) play(question.listen.prompt ?? question.sound, true);
  }, [question]);

  const submit = useCallback(
    (response: UserResponse) => {
      if (feedback) return;
      const correct = checkAnswer(question, response);
      play(question.sound, question.listen !== undefined);
      const newCombo = correct ? combo + 1 : 0;
      const today = localDay(new Date());
      const result = applyAnswer(progress, { topicId: question.topicId, item: question.item, correct, combo: newCombo, today });
      const reviewDone = session.kind === 'review' && index + 1 === ROUND_LENGTH;
      onProgress(reviewDone ? { ...result.progress, lastReviewDay: today } : result.progress);
      setCombo(newCombo);
      const mistakes = mistakeFeedback(question, response);
      setFeedback({ correct, xpGained: result.xpGained, leveledUp: result.leveledUp, mistakes });
      setXp((sum) => sum + result.xpGained);
      if (!correct) setMisses((list) => [...list, missOf(question, response, mistakes)]);
    },
    [feedback, question, combo, progress, onProgress, session, index],
  );

  const next = useCallback(() => {
    if (index + 1 >= ROUND_LENGTH) {
      setDone(true);
      return;
    }
    setIndex(index + 1);
    setQuestion(nextInSession(session, index + 1, progress, question));
    setSelected(new Set());
    setPicked(null);
    setFeedback(null);
  }, [index, session, question, progress]);

  const pick = useCallback(
    (option: string) => {
      setPicked(option);
      submit({ kind: 'choice', value: option });
    },
    [submit],
  );

  // Keyboard: Enter checks/continues, 1–4 picks an option.
  useEffect(() => {
    if (done || lessonOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (feedback) next();
        else if (question.answer.kind === 'notes' && selected.size > 0) submit(notesResponse(selected));
        return;
      }
      if (!feedback && question.answer.kind === 'choice') {
        const option = question.answer.options[Number(e.key) - 1];
        if (option !== undefined) pick(option);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); };
  }, [done, lessonOpen, feedback, question, selected, next, submit, pick]);

  if (done) {
    return (
      <>
        <Header onHome={onExit} showSound />
        <LevelBar progress={progress} />
        <Summary
          title={sessionTitle(session)}
          correct={ROUND_LENGTH - misses.length}
          total={ROUND_LENGTH}
          xp={xp}
          misses={misses}
          onAgain={onAgain}
          onExit={onExit}
        />
      </>
    );
  }

  if (lessonOpen) {
    const close = () => { setLessonOpen(false); };
    return (
      <>
        <Header onHome={onExit} showSound />
        <Lesson topicId={question.topicId} doneLabel="Question" onDone={close} exitLabel="Question" onExit={close} />
      </>
    );
  }

  const { answer } = question;
  const noteCount = chromasOfKeys(selected).size;
  // The open question only counts once it is answered.
  const answered = feedback ? index + 1 : index;
  return (
    <section className="quiz screen" aria-label={sessionTitle(session)}>
      <div className="quiz-top">
        <button type="button" className="quiet close" aria-label="Back to topics" onClick={onExit}>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M2.5 2.5l11 11m0-11l-11 11" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </button>
        <div
          className="round-bar"
          role="progressbar"
          aria-label="Questions answered"
          aria-valuemin={0}
          aria-valuemax={ROUND_LENGTH}
          aria-valuenow={answered}
        >
          <div style={{ width: `${(answered / ROUND_LENGTH) * 100}%` }} />
        </div>
        <span className="muted">
          {answered}/{ROUND_LENGTH}
        </span>
        <SoundButton />
      </div>
      <LevelBar progress={progress} />

      {scope && <p className="scope muted">{scope}</p>}
      <h2 className="prompt">{question.prompt}</h2>

      {question.listen && !feedback && (
        <button
          type="button"
          className="listen"
          onClick={() => {
            if (muted) setMuted(false);
            play(question.listen?.prompt ?? question.sound, true);
          }}
        >
          {muted ? 'Turn sound on and listen' : 'Listen again'}
        </button>
      )}

      {answer.kind === 'choice' ? (
        <>
          {question.show && (
            <Piano
              key={index}
              label="Piano, three octaves: tap to play"
              focusKeys={question.show}
              keyClass={({ index }) => (question.show?.includes(index) ? 'lit' : '')}
              onPress={(key) => { play([[midiOfKey(key)]]); }}
            />
          )}
          <ChoiceList options={answer.options} picked={picked} correct={feedback ? answer.correct : undefined} onPick={pick} />
        </>
      ) : (
        <>
          <NotePicker
            // A new piano for each question, so it opens on the left again and not where the last one was scrolled to.
            key={index}
            selected={selected}
            shown={question.show}
            solution={
              feedback
                ? {
                    chromas: chromaSet(answer.correct),
                    root: chromaOf(answer.root),
                    bass: answer.bass === undefined ? undefined : chromaOf(answer.bass),
                  }
                : undefined
            }
            onToggle={(key) => {
              play([[midiOfKey(key)]]);
              setSelected((prev) => {
                const s = new Set(prev);
                if (s.has(key)) s.delete(key);
                else s.add(key);
                return s;
              });
            }}
          />
          {!feedback && (
            <div className="row check">
              <button
                type="button"
                className="primary"
                disabled={selected.size === 0}
                onClick={() => { submit(notesResponse(selected)); }}
              >
                Check <kbd>Enter</kbd>
              </button>
              <span className="muted">
                {noteCount} {noteCount === 1 ? 'note' : 'notes'} selected
              </span>
              <button
                type="button"
                className="clear"
                aria-label="Clear selected notes"
                disabled={selected.size === 0}
                onClick={() => { setSelected(new Set()); }}
                // Enter on this button clears, instead of checking the answer.
                onKeyDown={(e) => { if (e.key === 'Enter') e.stopPropagation(); }}
              >
                Clear
              </button>
            </div>
          )}
        </>
      )}

      {feedback && (
        <div className={feedback.correct ? 'panel feedback good' : 'panel feedback bad'}>
          <div className="panel-text">
            <div role="status">
              <strong>{feedback.correct ? 'Correct' : 'Not quite'}</strong>
              {feedback.correct && (
                <span className="muted xp">
                  +{feedback.xpGained} XP{combo > 1 && ` · ${combo}× combo`}
                </span>
              )}
              {feedback.leveledUp && <span className="muted xp">Level {levelForXp(progress.xp)} reached</span>}
              {feedback.mistakes.length > 0 && (
                <div className="mistakes">
                  {feedback.mistakes.map((line) => (
                    <p key={line}>{line}</p>
                  ))}
                </div>
              )}
              <p className={feedback.correct ? undefined : 'muted'}>{question.rule ?? question.explanation}</p>
            </div>
            <div className="panel-more">
              {!muted &&
                (question.listen?.options ?? question.compare ?? [{ label: 'it again', sound: question.sound }]).map(({ label, sound }) => (
                  <button type="button" key={label} onClick={() => { play(sound, question.listen !== undefined); }}>
                    Hear {label}
                  </button>
                ))}
              {!feedback.correct && (
                <button type="button" onClick={() => { setLessonOpen(true); }}>
                  Reread the lesson
                </button>
              )}
            </div>
          </div>
          <button type="button" className="primary" onClick={next} autoFocus>
            {index + 1 >= ROUND_LENGTH ? 'Finish round' : 'Next'} <kbd>Enter</kbd>
          </button>
        </div>
      )}
    </section>
  );
}
