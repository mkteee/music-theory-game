import { Key } from 'tonal';
import { describe, expect, it } from 'vitest';
import { keyList, MAJOR_KEYS, MINOR_KEYS } from '../theory/keys';
import { chromaOf } from '../theory/notes';
import type { Question } from '../theory/questions';
import { seededRng } from '../theory/random';
import { nextFocusQuestion } from './keyFocus';
import { emptyProgress, xpForLevel } from './progress';

function round(keys: string[], level: number, count = 200): Question[] {
  const rng = seededRng(6);
  const progress = { ...emptyProgress(), xp: xpForLevel(level) };
  const questions: Question[] = [];
  for (let i = 0; i < count; i++) questions.push(nextFocusQuestion(keys, progress, questions.at(-1), rng));
  return questions;
}
const topicsOf = (questions: Question[]) => [...new Set(questions.map((q) => q.topicId))].sort();

describe('key focus', () => {
  it('mixes scales, chords and progressions, and leaves locked topics out', () => {
    expect(topicsOf(round(['F minor'], 4))).toEqual(['chords-in-key', 'minor-scales', 'progressions', 'triads']);
    expect(topicsOf(round(['F minor'], 3))).toEqual(['minor-scales', 'triads']);
    expect(topicsOf(round(['Db major'], 4))).toEqual(['chords-in-key', 'major-scales', 'triads']);
  });

  it('stays in the key, in all 24 of them', () => {
    for (const { id, root, mode } of [...MINOR_KEYS, ...MAJOR_KEYS]) {
      const triads = mode === 'minor' ? Key.minorKey(root).natural.triads : Key.majorKey(root).triads;
      const scale = new Set((mode === 'minor' ? Key.minorKey(root).natural.scale : Key.majorKey(root).scale).map(chromaOf));
      for (const q of round([id], 4, 60)) {
        // Everything heard belongs to the key, except the odd one out of "Which chord is NOT in …?".
        if (!q.prompt.includes('NOT')) expect(q.sound.flat().every((n) => scale.has(n % 12)), `${id}: ${q.prompt}`).toBe(true);
        if (q.topicId === 'triads' && q.answer.kind === 'notes') {
          expect(triads.some((t) => t.startsWith(q.answer.kind === 'notes' ? q.answer.root : '?'))).toBe(true);
          expect(q.explanation).toMatch(/In \S+ (minor|major), it is the/);
          for (const note of q.answer.correct) expect(note).not.toMatch(/##|bb/);
        }
      }
    }
  });

  it('covers every chosen key and names them', () => {
    const scales = round(['E minor', 'F minor'], 4).filter((q) => q.topicId === 'minor-scales');
    expect([...new Set(scales.map((q) => q.item))].sort()).toEqual(['E minor', 'F minor']);
    expect(keyList(['F# minor', 'Ab major', 'E minor'])).toBe('E, F♯ minor · A♭ major');
  });
});
