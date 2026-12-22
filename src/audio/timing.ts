import type { Phrase } from '../theory/phrases';

/** When one step of a phrase sounds, in seconds: held first, then it fades out. */
export interface StepTiming {
  at: number;
  hold: number;
  release: number;
}

/** A quick pluck: single notes in a run, and piano keys. */
const PLUCK = { gap: 0.32, hold: 0, release: 0.55 };
/** The end of a phrase, or a note to identify: rings out with a long tail. */
const RING = { hold: 0.8, release: 1.4 };
/** Seconds until the next step … */
const RESTRIKE_GAP = 0.4; // … the same chord again, within a progression
const CHORD_GAP = 0.8; // … another chord
const REPEAT_GAP = 1.1; // … the same chord again, on its own
const IDENTIFY_GAP = 0.7; // … after a single note of an interval to identify

const isSame = (a: readonly number[], b: readonly number[]) => a.join() === b.join();

/**
 * Chords ring longer than single notes. Before another step they are faded out just after it
 * starts, so that a progression doesn't blur.
 *
 * `identify`: the phrase is to be recognised by ear, so lone notes and intervals ring as well.
 * Longer runs, such as a chord spelled out note by note, stay quick.
 */
export function phraseTiming(phrase: Phrase, identify = false): StepTiming[] {
  const chords = phrase.filter((step) => step.length > 1);
  const isProgression = chords.some((chord) => !isSame(chord, chords[0] ?? []));
  const slowNotes = identify && phrase.length - chords.length <= 2;

  let at = 0;
  return phrase.map((step, i) => {
    const next = phrase[i + 1];
    const start = at;
    if (step.length === 1 && !slowNotes) {
      at += PLUCK.gap;
      return { at: start, hold: PLUCK.hold, release: PLUCK.release };
    }
    if (!next) return { at: start, ...RING };
    const gap = step.length === 1 ? IDENTIFY_GAP : !isSame(step, next) ? CHORD_GAP : isProgression ? RESTRIKE_GAP : REPEAT_GAP;
    at += gap;
    return { at: start, hold: gap - 0.2, release: 0.25 };
  });
}
