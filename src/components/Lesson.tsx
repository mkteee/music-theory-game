import { useEffect, useRef, useState } from 'react';
import { play, setMuted, STEP_SECONDS } from '../audio/player';
import { useMuted } from '../audio/useMuted';
import { LESSONS, type Example } from '../theory/lessons';
import { keyOfMidi, midiOfKey } from '../theory/phrases';
import { getTopic, type TopicId } from '../theory/questions';
import { Piano } from './Piano';

interface Props {
  topicId: TopicId;
  /** Where the last step leads, e.g. "Start the quiz". */
  doneLabel: string;
  onDone: () => void;
  /** Leaves the lesson early. */
  exitLabel: string;
  onExit: () => void;
}

export function Lesson({ topicId, doneLabel, onDone, exitLabel, onExit }: Props) {
  const [index, setIndex] = useState(0);
  const steps = LESSONS[topicId];
  const step = steps[index];
  const last = index === steps.length - 1;

  useEffect(() => { window.scrollTo(0, 0); }, [index]);

  if (!step) return null;
  return (
    <section className="card lesson">
      <div className="quiz-top">
        <button type="button" className="back" onClick={onExit}>
          ← {exitLabel}
        </button>
        <span className="muted">
          Lesson {index + 1}/{steps.length} · {getTopic(topicId).title}
        </span>
        {!last && doneLabel !== exitLabel && (
          <button type="button" className="skip" onClick={onDone}>
            Skip
          </button>
        )}
      </div>
      <h2 className="prompt">{step.title}</h2>
      <p className="lesson-text">{step.text}</p>
      <Examples key={index} examples={step.examples} />
      <div className="row lesson-nav">
        {index > 0 && (
          <button type="button" onClick={() => { setIndex(index - 1); }}>
            Back
          </button>
        )}
        <button type="button" className="primary" onClick={last ? onDone : () => { setIndex(index + 1); }}>
          {last ? doneLabel : 'Continue'}
        </button>
      </div>
    </section>
  );
}

function Examples({ examples }: { examples: readonly Example[] }) {
  const muted = useMuted();
  const [current, setCurrent] = useState(examples[0]);
  /** Keys sounding right now, so you can follow along on the piano. */
  const [sounding, setSounding] = useState<ReadonlySet<number>>(new Set());
  const timers = useRef<number[]>([]);

  const stopFollowing = () => {
    timers.current.forEach((t) => { window.clearTimeout(t); });
    timers.current = [];
    setSounding(new Set());
  };
  useEffect(() => () => { timers.current.forEach((t) => { window.clearTimeout(t); }); }, []);

  const hear = (example: Example) => {
    if (muted) setMuted(false);
    setCurrent(example);
    stopFollowing();
    play(example.sound);
    timers.current = [...example.sound, []].map((notes, i) =>
      window.setTimeout(() => { setSounding(new Set(notes.map(keyOfMidi))); }, i * STEP_SECONDS * 1000),
    );
  };

  if (!current) return null;
  const [root] = current.keys;
  return (
    <>
      <div className="row sounds">
        {examples.map((example) => (
          <button
            type="button"
            key={example.label}
            className={example === current ? 'example current' : 'example'}
            onClick={() => { hear(example); }}
          >
            {/* The variation selector keeps iOS from drawing the triangle as an emoji. */}
            {'▶\uFE0E'} {example.label}
          </button>
        ))}
      </div>
      <Piano
        label="Piano, two octaves: tap to play"
        focusKey={root}
        keyClass={({ index }) =>
          [current.keys.includes(index) && 'lit', index === root && 'root', sounding.has(index) && 'sounding']
            .filter(Boolean)
            .join(' ')
        }
        onPress={(key) => {
          stopFollowing();
          play([[midiOfKey(key)]]);
        }}
      />
      <p className="caption">{current.caption}</p>
      {muted && <p className="muted">Sound is off. Playing an example turns it on.</p>}
    </>
  );
}
