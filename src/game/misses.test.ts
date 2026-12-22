import { describe, expect, it } from 'vitest';
import { mistakeFeedback } from '../theory/feedback';
import { generateQuestion, TOPICS, type Question, type UserResponse } from '../theory/questions';
import { seededRng } from '../theory/random';
import { missOf } from './misses';

const miss = (q: Question, response: UserResponse) => missOf(q, response, mistakeFeedback(q, response));

describe('missOf', () => {
  it('names the scale, its notes and where to look', () => {
    const rng = seededRng(1);
    for (;;) {
      const q = generateQuestion('minor-scales', rng, { filter: { root: ['G#'], format: ['text'] } });
      const value = 'G♯ A B C♯ D♯ E F♯';
      if (q.answer.kind !== 'choice' || !q.answer.options.includes(value)) continue;
      expect(miss(q, { kind: 'choice', value })).toEqual({
        title: 'G♯ minor',
        answer: 'G♯ A♯ B C♯ D♯ E F♯',
        hint: 'You picked Phrygian: watch the 2nd',
      });
      return;
    }
  });

  it('says something for every kind of question', () => {
    for (const { id } of TOPICS) {
      const rng = seededRng(6);
      for (let i = 0; i < 100; i++) {
        const q = generateQuestion(id, rng);
        const { answer } = q;
        const response: UserResponse =
          answer.kind === 'choice'
            ? { kind: 'choice', value: answer.options.find((o) => o !== answer.correct) ?? '' }
            : { kind: 'notes', chromas: new Set([0]), bass: 0 };
        for (const text of Object.values(miss(q, response))) expect(text, q.prompt).toMatch(/\S/);
      }
    }
  });
});
