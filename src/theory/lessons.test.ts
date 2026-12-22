import { describe, expect, it } from 'vitest';
import { LESSONS } from './lessons';
import { KEYBOARD_SIZE } from './notes';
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
