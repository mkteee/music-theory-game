import { Chord } from 'tonal';
import { describe, expect, it } from 'vitest';
import { LESSONS } from './lessons';
import { chromaOf, KEYBOARD_SIZE } from './notes';
import { TOPICS } from './questions';

describe('lessons', () => {
  for (const { id } of TOPICS) {
    it(`${id}: short steps, each with something to see and hear`, () => {
      const steps = LESSONS[id];
      expect(steps.length).toBeGreaterThanOrEqual(3);
      expect(steps.length).toBeLessThanOrEqual(4);
      for (const { title, text, examples } of steps) {
        expect(text.length, title).toBeLessThan(330);
        expect(title + text).not.toContain('#');
        expect(new Set(examples.map((e) => e.label)).size).toBe(examples.length);
        expect(examples.length).toBeGreaterThan(0);
        for (const { label, caption, keys, sound } of examples) {
          expect(label + caption).not.toMatch(/#|undefined/);
          expect(caption).not.toBe('');
          expect(sound.length).toBeGreaterThan(0);
          expect(keys.length).toBeGreaterThan(0);
          for (const key of keys) {
            expect(key, `${title}: ${label}`).toBeGreaterThanOrEqual(0);
            expect(key, `${title}: ${label}`).toBeLessThan(KEYBOARD_SIZE);
          }
        }
      }
    });
  }

  it('lights up exactly the notes that are heard', () => {
    const visible = (step: readonly number[]) => step.map((midi) => midi - 60).filter((key) => key >= 0);
    const sorted = (keys: Iterable<number>) => [...new Set(keys)].sort((a, b) => a - b);
    for (const { keys, sound, chords, label } of Object.values(LESSONS).flat().flatMap((s) => s.examples)) {
      expect(sorted(keys), label).toEqual(sorted(sound.flatMap(visible)));
      chords?.forEach((chord, i) => {
        // Each chord sounds twice.
        for (const step of [sound[2 * i], sound[2 * i + 1]]) expect(sorted(visible(step ?? []))).toEqual(sorted(chord.keys));
        const symbol = chord.name.replace('♯', '#').replace('♭', 'b');
        expect(sorted(chord.keys.map((k) => k % 12)), symbol).toEqual(sorted(Chord.get(symbol).notes.map(chromaOf)));
        expect(chord.root % 12).toBe(chromaOf(Chord.get(symbol).tonic ?? ''));
        expect(chord.keys).toContain(chord.root);
      });
    }
  });

  it('shows the notes the texts talk about', () => {
    const captions = Object.fromEntries(
      Object.values(LESSONS).flatMap((steps) => steps.flatMap((s) => s.examples.map((e) => [e.label, e.caption]))),
    );
    expect(captions).toMatchObject({
      'G minor': 'G – A – B♭ – C – D – E♭ – F',
      'F major': 'F – G – A – B♭ – C – D – E',
      'D Dorian': 'D – E – F – G – A – B – C',
      'E Phrygian': 'E – F – G – A – B – C – D',
      'A minor 9': 'A – C – E – G – B',
      'B diminished': 'B – D – F',
      Tritone: 'A – E♭',
    });
  });
});
