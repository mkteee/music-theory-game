import { Chord, Key, Scale } from 'tonal';
import { describe, expect, it } from 'vitest';
import { chromaOf, chromaSet, pretty } from './notes';
import { checkAnswer, generateQuestion, TOPICS, type Question } from './questions';
import { pick, seededRng } from './random';

describe('generateQuestion', () => {
  for (const topic of TOPICS) {
    it(`produces well-formed questions for ${topic.id}`, () => {
      const rng = seededRng(42);
      for (let i = 0; i < 500; i++) {
        const q = generateQuestion(topic.id, rng);
        expect(q.topicId).toBe(topic.id);
        expect(q.prompt).not.toBe('');
        expect(q.explanation).not.toBe('');
        if (q.answer.kind === 'choice') {
          expect(q.answer.options).toHaveLength(4);
          expect(new Set(q.answer.options).size).toBe(4);
          expect(q.answer.options).toContain(q.answer.correct);
        } else {
          expect(q.answer.correct.length).toBeGreaterThanOrEqual(3);
          // No duplicate pitch classes and no double sharps/flats in the answer key.
          expect(chromaSet(q.answer.correct).size).toBe(q.answer.correct.length);
          for (const note of q.answer.correct) expect(note).not.toMatch(/##|bb/);
        }
        // Prompts must render pretty accidentals, never ASCII "#".
        expect(q.prompt).not.toContain('#');
      }
    });
  }

  it('never offers enharmonic duplicates as relative-key options', () => {
    const rng = seededRng(7);
    for (let i = 0; i < 500; i++) {
      const q = generateQuestion('relative-keys', rng);
      if (q.answer.kind !== 'choice') throw new Error('expected choice');
      const roots = q.answer.options.map((o) => chromaOf((o.split(' ')[0] ?? '').replace('♯', '#').replace('♭', 'b')));
      expect(new Set(roots).size).toBe(4);
    }
  });

  it('"not in key" answers really are outside the key', () => {
    const rng = seededRng(3);
    let checked = 0;
    for (let i = 0; i < 500; i++) {
      const q = generateQuestion('chords-in-key', rng);
      const match = /^Which chord is NOT in (\S+) (major|minor)\?$/.exec(q.prompt);
      if (!match || q.answer.kind !== 'choice') continue;
      const root = (match[1] ?? '').replace('♯', '#').replace('♭', 'b');
      const triads = match[2] === 'minor' ? Key.minorKey(root).natural.triads : Key.majorKey(root).triads;
      const keyChromas = new Set(triads.flatMap((t) => Chord.get(t).notes.map(chromaOf)));
      const outsider = q.answer.correct.replace('♯', '#').replace('♭', 'b');
      expect(Chord.get(outsider).notes.every((n) => keyChromas.has(chromaOf(n)))).toBe(false);
      checked++;
    }
    expect(checked).toBeGreaterThan(50);
  });
});

describe('checkAnswer', () => {
  const cMinor: Question = {
    topicId: 'minor-scales',
    prompt: 'Select all notes of C minor.',
    answer: { kind: 'notes', correct: ['C', 'D', 'Eb', 'F', 'G', 'Ab', 'Bb'], root: 'C', name: 'C minor', family: 'scale' },
    explanation: '',
  };

  it('accepts the exact pitch classes, regardless of spelling', () => {
    // D# = Eb, G# = Ab, A# = Bb
    const chromas = chromaSet(['C', 'D', 'D#', 'F', 'G', 'G#', 'A#']);
    expect(checkAnswer(cMinor, { kind: 'notes', chromas })).toBe(true);
  });

  it('rejects missing or extra notes', () => {
    expect(checkAnswer(cMinor, { kind: 'notes', chromas: chromaSet(['C', 'D', 'Eb', 'F', 'G', 'Ab']) })).toBe(false);
    expect(checkAnswer(cMinor, { kind: 'notes', chromas: chromaSet(['C', 'D', 'Eb', 'E', 'F', 'G', 'Ab', 'Bb']) })).toBe(
      false,
    );
  });

  it('checks multiple-choice answers by value', () => {
    const q: Question = {
      topicId: 'relative-keys',
      prompt: '',
      answer: { kind: 'choice', options: ['C major', 'D major', 'E major', 'F major'], correct: 'C major', whyNot: {} },
      explanation: '',
    };
    expect(checkAnswer(q, { kind: 'choice', value: 'C major' })).toBe(true);
    expect(checkAnswer(q, { kind: 'choice', value: 'F major' })).toBe(false);
    expect(checkAnswer(q, { kind: 'notes', chromas: new Set([0]) })).toBe(false);
  });
});

describe('scale topics mix answer formats', () => {
  for (const topicId of ['major-scales', 'minor-scales', 'modes'] as const) {
    it(`${topicId} asks both on the keyboard and as multiple choice`, () => {
      const rng = seededRng(21);
      const prompts = new Set<string>();
      for (let i = 0; i < 400; i++) prompts.add(generateQuestion(topicId, rng).prompt.split(' ').slice(0, 3).join(' '));
      expect(prompts).toContain('Select all notes');
      expect(prompts).toContain('Which of these');
      expect(prompts).toContain('Which note is');
      expect([...prompts].some((p) => /^What is the$/.test(p))).toBe(true);
    });
  }

  it('note options never contain enharmonic twins', () => {
    const rng = seededRng(8);
    for (let i = 0; i < 1000; i++) {
      const q = generateQuestion(pick(['major-scales', 'minor-scales', 'modes'] as const, rng), rng);
      if (q.answer.kind !== 'choice' || !/^(What is the|Which note is NOT)/.test(q.prompt)) continue;
      const chromas = q.answer.options.map((o) => chromaOf(o.replace('♯', '#').replace('♭', 'b')));
      expect(new Set(chromas).size, q.prompt).toBe(4);
    }
  });

  it('the "which of these" answer is the real scale spelling', () => {
    const rng = seededRng(4);
    for (let i = 0; i < 500; i++) {
      const q = generateQuestion('minor-scales', rng);
      const match = /^Which of these is (\S+) minor\?$/.exec(q.prompt);
      if (!match || q.answer.kind !== 'choice') continue;
      const root = (match[1] ?? '').replace('♯', '#').replace('♭', 'b');
      expect(q.answer.correct).toBe(Scale.get(`${root} minor`).notes.map(pretty).join(' '));
    }
  });
});
