import { chromaOf } from './notes';

/** Something to play: steps in time, each with the MIDI notes that sound together. */
export type Phrase = readonly (readonly number[])[];

/** MIDI note of the first piano key (C4). High enough for a phone speaker. */
const FIRST_KEY_MIDI = 60;

export const midiOfKey = (key: number) => FIRST_KEY_MIDI + key;
export const keyOfMidi = (midi: number) => midi - FIRST_KEY_MIDI;

/** The notes as an ascending line, starting in the first octave of the piano. */
export function ascending(notes: readonly string[]): number[] {
  const line: number[] = [];
  for (const note of notes) {
    const previous = line.at(-1);
    const chroma = chromaOf(note);
    line.push(previous === undefined ? midiOfKey(chroma) : previous + ((chroma - (previous % 12) + 11) % 12) + 1);
  }
  return line;
}

/** Root to root: the closing octave makes clear which note is home. */
export function scalePhrase(notes: readonly string[]): Phrase {
  return ascending([...notes, ...notes.slice(0, 1)]).map((n) => [n]);
}

/** Each chord tone on its own, then all together. */
export function chordPhrase(notes: readonly string[]): Phrase {
  const line = ascending(notes);
  return [...line.map((n) => [n]), line];
}

/** Techno-style stabs: each chord twice, as a bass note with the chord close together above it. */
export function progressionPhrase(chords: readonly (readonly string[])[]): Phrase {
  return chords.flatMap((notes) => {
    const upper = notes.map((n) => midiOfKey(chromaOf(n))).sort((a, b) => a - b);
    const stab = [midiOfKey(chromaOf(notes[0] ?? '')) - 12, ...upper];
    return [stab, stab];
  });
}

export const transpose = (phrase: Phrase, semitones: number): Phrase =>
  phrase.map((step) => step.map((midi) => midi + semitones));

/** The notes with another one at the bottom: 0 = root position, 1 = 1st inversion … */
export const invert = (notes: readonly string[], inversion: number): string[] => [...notes.slice(inversion), ...notes.slice(0, inversion)];
