import { Chord, Key, Scale } from 'tonal';
import { describe, expect, it } from 'vitest';
import { chromaOf, chromaSet, pretty } from './notes';
import { checkAnswer, generateQuestion, TOPICS, type Question } from './questions';
import { seededRng } from './random';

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
          const { options, whyNot } = q.answer;
          expect(options).toHaveLength(q.prompt === 'Which scale do you hear?' ? 3 : 4);
          expect(new Set(options).size).toBe(options.length);
          expect(q.listen?.options.map((o) => o.label) ?? options).toEqual(options);
          if (q.listen) expect(Object.keys(whyNot).sort()).toEqual(options.filter((o) => o !== (q.answer.kind === 'choice' && q.answer.correct)).sort());
          expect(q.answer.options).toContain(q.answer.correct);
        } else {
          expect(q.answer.correct.length).toBeGreaterThanOrEqual(3);
          // No duplicate pitch classes and no double sharps/flats in the answer key.
          expect(chromaSet(q.answer.correct).size).toBe(q.answer.correct.length);
          for (const note of q.answer.correct) expect(note).not.toMatch(/##|bb/);
        }
        // The sound stays in a comfortable range and rises, except for a closing chord.
        const line = q.sound.filter((step) => step.length === 1).flat();
        const all = q.sound.flat();
        expect(all.length).toBeGreaterThanOrEqual(1);
        expect(line).toEqual([...line].sort((a, b) => a - b));
        expect(Math.min(...all)).toBeGreaterThanOrEqual(48);
        expect(Math.max(...all)).toBeLessThan(96);
        if (q.answer.kind === 'notes') {
          // A progression plays more than the one chord that was asked for.
          const heard = new Set(all.map((n) => n % 12));
          const asked = chromaSet(q.answer.correct);
          if (q.prompt.includes('–')) expect([...asked].filter((c) => !heard.has(c))).toEqual([]);
          else expect(heard).toEqual(asked);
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
    explanation: '', item: '', sound: [],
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
      explanation: '', item: '', sound: [],
    };
    expect(checkAnswer(q, { kind: 'choice', value: 'C major' })).toBe(true);
    expect(checkAnswer(q, { kind: 'choice', value: 'F major' })).toBe(false);
    expect(checkAnswer(q, { kind: 'notes', chromas: new Set([0]) })).toBe(false);
  });
});

describe('scale topics ask about whole scales only', () => {
  const formats = {
    'major-scales': ['Select all notes', 'Which of these'],
    'minor-scales': ['Select all notes', 'Which of these'],
    modes: ['Select all notes', 'Which of these', 'Which mode is'],
  } as const;

  for (const topicId of ['major-scales', 'minor-scales', 'modes'] as const) {
    it(`${topicId} uses exactly the keyboard and text formats, no single-note questions`, () => {
      const rng = seededRng(21);
      const seen = new Set<string>();
      for (let i = 0; i < 400; i++) seen.add(generateQuestion(topicId, rng).prompt.split(' ').slice(0, 3).join(' '));
      expect([...seen].sort()).toEqual([...formats[topicId]].sort());
    });
  }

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

describe('ear training', () => {
  it('asks for single notes and for scales, and the options sound different', () => {
    const rng = seededRng(5);
    const prompts = new Set<string>();
    const octaves = new Set<number>();
    for (let i = 0; i < 300; i++) {
      const q = generateQuestion('ear-training', rng);
      prompts.add(q.prompt);
      octaves.add(Math.floor((q.sound[0]?.[0] ?? 0) / 12));
      const sounds = q.listen?.options ?? [];
      expect(new Set(sounds.map((o) => JSON.stringify(o.sound))).size).toBe(sounds.length);
      expect(sounds.find((o) => q.answer.kind === 'choice' && o.label === q.answer.correct)?.sound).toEqual(q.sound);
    }
    expect(prompts.size).toBe(2);
    expect(octaves.size).toBe(3);
  });

  it('explains a wrong scale by the notes that differ', () => {
    const rng = seededRng(6);
    for (;;) {
      const q = generateQuestion('ear-training', rng);
      if (!q.explanation.startsWith('This was D natural minor') || q.answer.kind !== 'choice') continue;
      const first = q.sound[0]?.[0] ?? 0;
      expect(first % 12).toBe(2);
      expect(q.sound.map(([n = 0]) => n - first)).toEqual([0, 2, 3, 5, 7, 8, 10, 12]);
      expect(q.answer.whyNot).toEqual({
        Dorian: 'D Dorian would have B as its 6th note, but you heard B♭.',
        Phrygian: 'D Phrygian would have E♭ as its 2nd note, but you heard E.',
      });
      break;
    }
  });
});

describe('progressions', () => {
  it('uses all formats, with chords that match the numerals', () => {
    const rng = seededRng(8);
    const formats = new Set<string>();
    for (let i = 0; i < 400; i++) {
      const q = generateQuestion('progressions', rng);
      formats.add(/^(Dub stab|Which chords|Which progression)/.exec(q.prompt)?.[0] ?? 'build');
      if (q.prompt === 'Which chords are i – VI – VII – i in A minor?' && q.answer.kind === 'choice') {
        expect(q.answer.correct).toBe('Am – F – G – Am');
        // Each chord twice, bass note first.
        expect(q.sound[2]).toEqual([53, 60, 65, 69]);
        expect(q.sound).toHaveLength(8);
      }
    }
    expect([...formats].sort()).toEqual(['Dub stab', 'Which chords', 'Which progression', 'build']);
  });
});
