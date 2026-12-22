import { useEffect, useRef, useState } from 'react';
import { play, setMuted } from '../audio/player';
import { phraseTiming } from '../audio/timing';
import { useMuted } from '../audio/useMuted';
import { LESSONS, type Example } from '../theory/lessons';
import { keyOfMidi, midiOfKey, type Phrase } from '../theory/phrases';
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
          Lesson {index + 1}/{steps.length}
        </span>
        {!last && doneLabel !== exitLabel && (
          <button type="button" className="skip" onClick={onDone}>
            Skip
          </button>
        )}
      </div>
      <p className="scope muted">{getTopic(topicId).title}</p>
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
  /** Position in a progression. */
  const [chordIndex, setChordIndex] = useState(0);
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
    setChordIndex(0);
    follow(example.sound, (step) => {
      if (example.chords) setChordIndex(Math.floor((step * example.chords.length) / example.sound.length));
    });
  };

  /** Plays the sound and marks the keys in time with it. */
  const follow = (sound: Phrase, onStep?: (step: number) => void) => {
    stopFollowing();
    play(sound);
    const timing = phraseTiming(sound);
    const last = timing.at(-1);
    // The tail is barely audible towards its end: let go of the keys halfway through.
    const end = last ? last.at + last.hold + last.release / 2 : 0;
    timers.current = [...sound, []].map((notes, i) =>
      window.setTimeout(() => {
        setSounding(new Set(notes.map(keyOfMidi)));
        if (i < sound.length) onStep?.(i);
      }, (timing[i]?.at ?? end) * 1000),
    );
  };

  if (!current) return null;
  const chord = current.chords?.[chordIndex];
  const { keys } = chord ?? current;
  const root = chord?.root ?? keys[0];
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
        label="Piano, three octaves: tap to play"
        focusKeys={current.keys}
        keyClass={({ index }) =>
          [keys.includes(index) && 'lit', index === root && 'root', sounding.has(index) && 'sounding']
            .filter(Boolean)
            .join(' ')
        }
        onPress={(key) => {
          stopFollowing();
          play([[midiOfKey(key)]]);
        }}
      />
      {current.chords && (
        <div className="row sounds" role="group" aria-label="Chords of this progression">
          {current.chords.map(({ name, sound }, i) => (
            <button
              type="button"
              // The same chord can come up twice.
              key={i}
              className={i === chordIndex ? 'example current' : 'example'}
              aria-pressed={i === chordIndex}
              onClick={() => {
                if (muted) setMuted(false);
                setChordIndex(i);
                follow(sound);
              }}
            >
              {name}
            </button>
          ))}
        </div>
      )}
      <p className="caption">{chord ? `${chord.name}: ${chord.caption}` : current.caption}</p>
      {chord && (
        <p className="muted">
          The dark mark is the root. The chords are arranged to lie close together, so it isn&apos;t always the lowest key.
        </p>
      )}
      {muted && <p className="muted">Sound is off. Playing an example turns it on.</p>}
    </>
  );
}
