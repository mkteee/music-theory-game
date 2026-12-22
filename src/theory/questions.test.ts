import { Chord, Key, Scale } from 'tonal';
import { describe, expect, it } from 'vitest';
import { chromaOf, chromaSet, pretty } from './notes';
import { checkAnswer, generateQuestion, TOPICS, type Question, type Scope } from './questions';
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
          expect(options).toHaveLength(topic.id === 'inversions' ? 3 : ['chords-by-ear', 'advanced-chords'].includes(topic.id) ? 2 : 4);
          expect(new Set(options).size).toBe(options.length);
          expect(q.listen?.options.map((o) => o.label) ?? options).toEqual(options);
          if (q.listen) expect(Object.keys(whyNot).sort()).toEqual(options.filter((o) => o !== (q.answer.kind === 'choice' && q.answer.correct)).sort());
          expect(q.answer.options).toContain(q.answer.correct);
        } else {
          expect(q.answer.correct.length).toBeGreaterThanOrEqual(q.answer.family === 'interval' ? 2 : 3);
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
  it('asks for all 12 notes in several octaves, and the options sound different', () => {
    const rng = seededRng(5);
    const prompts = new Set<string>();
    const octaves = new Set<number>();
    const items = new Set<string>();
    for (let i = 0; i < 300; i++) {
      const q = generateQuestion('ear-training', rng);
      prompts.add(q.prompt);
      items.add(q.item);
      octaves.add(Math.floor((q.sound[0]?.[0] ?? 0) / 12));
      const sounds = q.listen?.options ?? [];
      expect(new Set(sounds.map((o) => JSON.stringify(o.sound))).size).toBe(sounds.length);
      expect(sounds.find((o) => q.answer.kind === 'choice' && o.label === q.answer.correct)?.sound).toEqual(q.sound);
    }
    expect([...prompts]).toEqual(['Which note do you hear?']);
    expect(octaves.size).toBe(3);
    expect(items.size).toBe(12);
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

describe('intervals', () => {
  it('are named, spelled, built and heard, and every interval comes up', () => {
    const rng = seededRng(9);
    const formats = new Set<string>();
    const items = new Set<string>();
    for (let i = 0; i < 500; i++) {
      const q = generateQuestion('intervals', rng);
      formats.add(q.prompt.split(' ').slice(0, 2).join(' '));
      items.add(q.item);
      // Root, upper note, both together.
      expect(q.sound).toHaveLength(3);
      expect(q.sound[2]).toEqual([q.sound[0]?.[0], q.sound[1]?.[0]]);
    }
    expect([...formats].sort()).toEqual(['Build a', 'What is', 'Which interval', 'Which note']);
    expect(items.size).toBe(11);
  });
});

describe('chords by ear', () => {
  const optionsWith = (strengths: Record<string, number>) => {
    const q = generateQuestion('chords-by-ear', seededRng(1), { strengths });
    return q.answer.kind === 'choice' ? q.answer.options : [];
  };

  it('adds minor 7 and minor 9 once the chords before them are solid', () => {
    expect(optionsWith({})).toEqual(['Minor', 'Major']);
    expect(optionsWith({ Minor: 5, Major: 4 })).toEqual(['Minor', 'Major']);
    expect(optionsWith({ Minor: 5, Major: 5 })).toEqual(['Minor', 'Major', 'Minor 7']);
    expect(optionsWith({ Minor: 5, Major: 5, 'Minor 7': 5 })).toEqual(['Minor', 'Major', 'Minor 7', 'Minor 9']);
  });

  it('keeps a chord that was introduced, even after a mistake', () => {
    expect(optionsWith({ Minor: 0, Major: 5, 'Minor 7': 0 })).toEqual(['Minor', 'Major', 'Minor 7']);
    // Met through the Customize screen: doesn't drag in minor 7, which wasn't.
    expect(optionsWith({ Minor: 0, 'Minor 9': 1 })).toEqual(['Minor', 'Major', 'Minor 9']);
  });

  it('plays the chord that is the answer, all notes at once', () => {
    const rng = seededRng(2);
    const shapes: Record<string, number[]> = { Minor: [0, 3, 7], Major: [0, 4, 7], 'Minor 7': [0, 3, 7, 10], 'Minor 9': [0, 3, 7, 10, 14] };
    const all = { Minor: 5, Major: 5, 'Minor 7': 5, 'Minor 9': 5 };
    for (let i = 0; i < 300; i++) {
      const q = generateQuestion('chords-by-ear', rng, { strengths: all });
      const [chord = []] = q.listen?.prompt ?? [];
      expect(chord.map((n) => n - (chord[0] ?? 0))).toEqual(shapes[q.item]);
      expect(q.sound.at(-1)).toEqual(chord);
      expect(q.explanation).not.toMatch(/#|bb|𝄫/);
    }
  });
});

describe('advanced chords', () => {
  const shapes: Record<string, number[]> = {
    Sus2: [0, 2, 7],
    Sus4: [0, 5, 7],
    Diminished: [0, 3, 6],
    'Major 7': [0, 4, 7, 11],
    'Minor 11': [0, 3, 7, 10, 14, 17],
    'Dominant 7': [0, 4, 7, 10],
  };
  const all = Object.fromEntries(Object.keys(shapes).map((label) => [label, 5]));

  it('builds and plays all six, spelled without double accidentals', () => {
    const rng = seededRng(13);
    const seen = new Set<string>();
    for (let i = 0; i < 800; i++) {
      const q = generateQuestion('advanced-chords', rng, { strengths: all });
      const chord = q.sound.at(-1) ?? [];
      expect(chord.map((n) => n - (chord[0] ?? 0))).toEqual(shapes[q.item]);
      expect(q.explanation).not.toMatch(/#|♯♯|♭♭/);
      if (q.answer.kind === 'choice') expect(q.answer.options).toHaveLength(4);
      seen.add(`${q.item} ${q.answer.kind}`);
    }
    expect(seen.size).toBe(12);
  });

  it('starts with the sus chords and adds the others one at a time', () => {
    const itemsWith = (strengths: Record<string, number>) => {
      const rng = seededRng(1);
      return [...new Set(Array.from({ length: 100 }, () => generateQuestion('advanced-chords', rng, { strengths }).item))].sort();
    };
    expect(itemsWith({})).toEqual(['Sus2', 'Sus4']);
    expect(itemsWith({ Sus2: 5, Sus4: 5 })).toEqual(['Diminished', 'Sus2', 'Sus4']);
    expect(itemsWith({ Sus2: 5, Sus4: 5, Diminished: 5 })).toEqual(['Diminished', 'Major 7', 'Sus2', 'Sus4']);
  });
});

describe('inversions', () => {
  const sample = (scope: Scope, count = 400) => {
    const rng = seededRng(17);
    return Array.from({ length: count }, () => generateQuestion('inversions', rng, scope));
  };
  const solid = { 'Root position': 5, '1st inversion': 5, '2nd inversion': 5 };

  it('adds voice leading once all three inversions are solid, or when it is chosen', () => {
    const items = (scope: Scope) => new Set(sample(scope).map((q) => q.item));
    expect(items({}).has('Voice leading')).toBe(false);
    expect(items({ strengths: { ...solid, '1st inversion': 4 } }).has('Voice leading')).toBe(false);
    expect(items({ strengths: solid }).size).toBe(4);
    expect(items({ strengths: { 'Root position': 0, 'Voice leading': 0 } }).size).toBe(4);
    expect([...items({ filter: { format: ['lead'] } })]).toEqual(['Voice leading']);
  });

  it('needs the right note at the bottom', () => {
    for (const q of sample({ strengths: solid })) {
      if (q.answer.kind !== 'notes') continue;
      const chromas = chromaSet(q.answer.correct);
      const bass = chromaOf(q.answer.bass ?? '');
      expect(checkAnswer(q, { kind: 'notes', chromas, bass })).toBe(true);
      for (const other of chromas) if (other !== bass) expect(checkAnswer(q, { kind: 'notes', chromas, bass: other })).toBe(false);
    }
  });

  it('finds the closest voicing', () => {
    const rng = seededRng(2);
    let checked = 0;
    for (let i = 0; i < 2000; i++) {
      const q = generateQuestion('inversions', rng, { filter: { format: ['lead'], root: ['F'] } });
      const [from = [], to = []] = q.sound;
      const movement = (midi: readonly number[]) => midi.reduce((sum, n, voice) => sum + Math.abs(n - (from[voice] ?? 0)), 0);
      for (const { label, sound } of q.compare ?? []) {
        if (q.answer.kind === 'choice' && label === q.answer.correct) expect(sound).toEqual(q.sound);
        else expect(movement(sound[1] ?? [])).toBeGreaterThanOrEqual(movement(to));
      }
      for (const key of q.show ?? []) expect(key).toBeLessThan(24);
      if (q.prompt.startsWith('From F minor (F – A♭ – C) to D♭ major')) {
        checked++;
        expect(q.explanation).toContain('F – A♭ – D♭ is closest: F stays, A♭ stays, C moves up 1 to D♭. That\'s 1 semitone in total');
      }
    }
    expect(checked).toBeGreaterThan(0);
  });
});
