import { useCallback, useEffect, useState } from 'react';
import { play, setMuted } from '../audio/player';
import { useMuted } from '../audio/useMuted';
import { localDay } from '../game/days';
import { applyAnswer, levelForXp, type Progress } from '../game/progress';
import { REVIEW_LENGTH } from '../game/review';
import { nextInSession, sessionScope, sessionTitle, type Session } from '../game/session';
import { mistakeFeedback } from '../theory/feedback';
import { chromaOf, chromaSet, chromasOfKeys } from '../theory/notes';
import { midiOfKey } from '../theory/phrases';
import { checkAnswer, type UserResponse } from '../theory/questions';
import { ChoiceList } from './ChoiceList';
import { Lesson } from './Lesson';
import { NotePicker } from './NotePicker';
import { Piano } from './Piano';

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
  const [round, setRound] = useState({ correct: 0, xp: 0, bestCombo: 0 });
  const [done, setDone] = useState(false);
  const [lessonOpen, setLessonOpen] = useState(false);
  const muted = useMuted();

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
      setFeedback({
        correct,
        xpGained: result.xpGained,
        leveledUp: result.leveledUp,
        mistakes: mistakeFeedback(question, response),
      });
      setRound((r) => ({
        correct: r.correct + (correct ? 1 : 0),
        xp: r.xp + result.xpGained,
        bestCombo: Math.max(r.bestCombo, newCombo),
      }));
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
      <section className="card summary">
        <h2>Round complete</h2>
        <p className="big">
          {round.correct}/{ROUND_LENGTH}
        </p>
        <p>
          +{round.xp} XP · best combo {round.bestCombo}× · level {levelForXp(progress.xp)}
        </p>
        <p className="muted">{round.correct === ROUND_LENGTH ? 'Flawless set.' : round.correct >= 7 ? 'Solid set.' : 'Keep digging, it sticks with repetition.'}</p>
        <div className="row">
          {/* Focused so Enter keeps working as "continue" on the summary too. */}
          <button type="button" className="primary" onClick={onAgain} autoFocus>
            Play again <kbd>Enter</kbd>
          </button>
          <button type="button" onClick={onExit}>
            Back to topics
          </button>
        </div>
      </section>
    );
  }

  if (lessonOpen) {
    const close = () => { setLessonOpen(false); };
    return <Lesson topicId={question.topicId} doneLabel="Question" onDone={close} exitLabel="Question" onExit={close} />;
  }

  const { answer } = question;
  return (
    <section className="card quiz">
      <div className="quiz-top">
        <button type="button" className="back" onClick={onExit}>
          ← Topics
        </button>
        <span className="muted">
          {index + 1}/{ROUND_LENGTH} · {sessionTitle(session)}
        </span>
        <span className={combo >= 3 ? 'combo on' : 'combo'}>{combo}× combo</span>
      </div>
      <div className="round-bar">
        <div style={{ width: `${(index / ROUND_LENGTH) * 100}%` }} />
      </div>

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
              label="Piano, two octaves: tap to play"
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
            <div className="row">
              <button
                type="button"
                className="primary"
                disabled={selected.size === 0}
                onClick={() => { submit(notesResponse(selected)); }}
              >
                Check <kbd>Enter</kbd>
              </button>
              <span className="muted">{chromasOfKeys(selected).size} notes selected</span>
            </div>
          )}
        </>
      )}

      {feedback && (
        <div className={feedback.correct ? 'feedback good' : 'feedback bad'} role="status">
          <strong>{feedback.correct ? 'Correct' : 'Not quite'}</strong>
          {feedback.correct && <span className="muted xp">+{feedback.xpGained} XP</span>}
          {feedback.leveledUp && <span className="muted xp">Level {levelForXp(progress.xp)} reached</span>}
          {feedback.mistakes.length > 0 && (
            <ul className="mistakes">
              {feedback.mistakes.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          )}
          <p className={feedback.correct ? undefined : 'rule'}>
            {!feedback.correct && <span className="rule-label">Rule</span>}
            {question.explanation}
          </p>
          {!muted && (
            <div className="row sounds">
              {(question.listen?.options ?? question.compare ?? [{ label: 'it again', sound: question.sound }]).map(({ label, sound }) => (
                <button type="button" key={label} onClick={() => { play(sound, question.listen !== undefined); }}>
                  Hear {label}
                </button>
              ))}
            </div>
          )}
          <button type="button" className="primary" onClick={next} autoFocus>
            {index + 1 >= ROUND_LENGTH ? 'Finish round' : 'Next'} <kbd>Enter</kbd>
          </button>
          {!feedback.correct && (
            <button type="button" className="open-lesson" onClick={() => { setLessonOpen(true); }}>
              Reread the lesson
            </button>
          )}
        </div>
      )}
    </section>
  );
}
