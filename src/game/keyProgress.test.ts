import { describe, expect, it } from 'vitest';
import { keysById, type MusicKey } from '../theory/keys';
import { seededRng } from '../theory/random';
import { nextFocusQuestion } from './keyFocus';
import { keyLevel } from './keyProgress';
import { applyAnswer, emptyProgress, xpForLevel, type Progress } from './progress';

const key = (id: string): MusicKey => {
  const [found] = keysById([id]);
  if (!found) throw new Error(`No key ${id}`);
  return found;
};

describe('progress per key', () => {
  it('counts training from before the overview existed, in its own key only', () => {
    const items = { 'minor-scales': { 'F minor': 0, 'E minor': 3 } };
    expect(keyLevel(key('F minor'), items)).toBe('weak');
    expect(keyLevel(key('E minor'), items)).toBe('growing');
    expect(keyLevel(key('F major'), items)).toBe('new');
    expect(keyLevel(key('A minor'), items)).toBe('new');
  });

  it('is not fooled by chords that several keys share', () => {
    // A♭ major is a chord of F minor, but also of C minor.
    const items = { triads: { 'A♭ major': 0 }, 'minor-scales': { 'F minor': 5 } };
    expect(keyLevel(key('C minor'), items)).toBe('new');
    expect(keyLevel(key('F minor'), items)).toBe('growing');
  });

  it('needs every topic of the key to call it solid', () => {
    const items: Progress['items'] = { 'minor-scales': { 'F minor': 5 }, triads: { 'F minor': 5 }, 'chords-in-key': { 'F minor': 5 } };
    expect(keyLevel(key('F minor'), items)).toBe('growing');
    expect(keyLevel(key('F minor'), { ...items, progressions: { 'F minor 9': 5 } })).toBe('solid');
  });

  it('reaches solid by answering its key focus questions', () => {
    // E♭ minor and F♯ major have the most unusual spellings.
    for (const k of keysById(['F minor', 'Eb minor', 'C major', 'F# major'])) {
      const rng = seededRng(2);
      let p: Progress = { ...emptyProgress(), xp: xpForLevel(4) };
      for (let i = 0; i < 150; i++) {
        const { topicId, item } = nextFocusQuestion([k.id], p, undefined, rng);
        p = applyAnswer(p, { topicId, item, correct: true, combo: 1, today: '2026-12-22' }).progress;
      }
      expect(keyLevel(k, p.items), k.id).toBe('solid');
    }
  });
});
