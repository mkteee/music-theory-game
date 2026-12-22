import { describe, expect, it } from 'vitest';
import { mistakeFeedback } from './feedback';
import { chromaSet } from './notes';
import { checkAnswer, generateQuestion, TOPICS, type Question } from './questions';
import { seededRng } from './random';

function notesQuestion(root: string, name: string, correct: string[], family: 'scale' | 'chord' = 'scale'): Question {
  return {
    topicId: 'minor-scales',
    prompt: '',
    answer: { kind: 'notes', correct, root, name, family },
    explanation: '', item: '', sound: [],
  };
}

const dMinor = notesQuestion('D', 'D minor', ['D', 'E', 'F', 'G', 'A', 'Bb', 'C']);
const play = (q: Question, notes: string[]) => mistakeFeedback(q, { kind: 'notes', chromas: chromaSet(notes) });

describe('mistakeFeedback for notes', () => {
  it('is empty for a correct answer', () => {
    expect(play(dMinor, ['D', 'E', 'F', 'G', 'A', 'A#', 'C'])).toEqual([]);
  });

  it('recognises a whole other scale and names each wrong degree', () => {
    expect(play(dMinor, ['D', 'E', 'F#', 'G', 'A', 'B', 'C#'])).toEqual([
      'You played D major, but the question asks for D minor.',
      'C♯ instead of C: D minor has the ♭7 (minor 7th), you played the 7th (major 7th).',
      'F♯ instead of F: D minor has the ♭3 (minor 3rd), you played the 3rd (major 3rd).',
      'B instead of B♭: D minor has the ♭6 (minor 6th), you played the 6th (major 6th).',
    ]);
  });

  it('reports extra and missing notes', () => {
    expect(play(dMinor, ['D', 'E', 'F', 'G', 'A', 'C', 'Eb'].slice(0, 6))).toEqual(['Missing B♭, the ♭6 (minor 6th).']);
    expect(play(dMinor, ['D', 'E', 'F', 'G', 'G#', 'A', 'Bb', 'C'])).toEqual(['A♭ is not in D minor.']);
  });

  it('spells the wrong note on the missing note’s letter', () => {
    const cMinorTriad = notesQuestion('C', 'C minor', ['C', 'Eb', 'G'], 'chord');
    expect(play(cMinorTriad, ['C', 'E', 'G'])).toEqual([
      'You played C major, but the question asks for C minor.',
      'E instead of E♭: C minor has the ♭3 (minor 3rd), you played the 3rd (major 3rd).',
    ]);
  });
});

describe('mistakeFeedback for intervals', () => {
  const minorThird: Question = {
    ...dMinor,
    answer: { kind: 'notes', correct: ['A', 'C'], root: 'A', name: 'a minor 3rd', family: 'interval' },
  };

  it('says how far off the distance was', () => {
    expect(play(minorThird, ['A', 'C#'])).toEqual(["You went up 4 semitones from A, but a minor 3rd is 3. That's 1 too many."]);
    expect(play(minorThird, ['A', 'B'])).toEqual(["You went up 2 semitones from A, but a minor 3rd is 3. That's 1 too few."]);
    expect(play(minorThird, ['C'])).toEqual(['Your selection has no A. Start there and count up 3 semitones for a minor 3rd.']);
    expect(play(minorThird, ['A'])).toEqual(['The second note is missing. Count up 3 semitones from A.']);
    expect(play(minorThird, ['A', 'C', 'E'])).toEqual(['Select exactly two notes: A and one more. Count up 3 semitones.']);
    expect(play(minorThird, ['A', 'C'])).toEqual([]);
  });
});

describe('mistakeFeedback for multiple choice', () => {
  it('explains the picked option and gives the answer', () => {
    const q: Question = {
      topicId: 'modes',
      prompt: '',
      answer: { kind: 'choice', options: ['Dorian', 'Phrygian'], correct: 'Dorian', whyNot: { Phrygian: 'Phrygian is minor with a ♭2.' } },
      explanation: '', item: '', sound: [],
    };
    expect(mistakeFeedback(q, { kind: 'choice', value: 'Phrygian' })).toEqual([
      'Phrygian is minor with a ♭2.',
      'The answer is Dorian.',
    ]);
    expect(mistakeFeedback(q, { kind: 'choice', value: 'Dorian' })).toEqual([]);
  });

  it('has a reason for every wrong option of every generated question', () => {
    const rng = seededRng(11);
    for (const topic of TOPICS) {
      for (let i = 0; i < 300; i++) {
        const q = generateQuestion(topic.id, rng);
        if (q.answer.kind !== 'choice') continue;
        for (const option of q.answer.options) {
          if (option === q.answer.correct) continue;
          expect(q.answer.whyNot[option], `${q.prompt} → ${option}`).toBeTruthy();
        }
      }
    }
  });

  it('flags the classic relative-key traps', () => {
    const rng = seededRng(5);
    const reasons = new Set<string>();
    for (let i = 0; i < 300; i++) {
      const q = generateQuestion('relative-keys', rng);
      if (q.answer.kind === 'choice') Object.values(q.answer.whyNot).forEach((w) => reasons.add(w.split(':')[0] ?? ''));
    }
    expect(reasons).toContain('Wrong direction');
  });
});

describe('random wrong answers', () => {
  it('always produce at least one feedback line', () => {
    const rng = seededRng(99);
    for (const topic of TOPICS) {
      for (let i = 0; i < 200; i++) {
        const q = generateQuestion(topic.id, rng);
        const response =
          q.answer.kind === 'choice'
            ? ({ kind: 'choice', value: q.answer.options.find((o) => o !== (q.answer as { correct: string }).correct) ?? '' } as const)
            : ({ kind: 'notes', chromas: new Set([...Array(12).keys()].filter(() => rng() < 0.5)) } as const);
        if (checkAnswer(q, response)) continue;
        const lines = mistakeFeedback(q, response);
        expect(lines.length, q.prompt).toBeGreaterThan(0);
        for (const line of lines) expect(line).not.toMatch(/undefined|#|interval /);
      }
    }
  });
});
