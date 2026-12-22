import { describe, expect, it } from 'vitest';
import type { QuestionFilter } from './filter';
import { cleanFilter, countQuestions, FILTER_GROUPS, filterProblem, filterSummary } from './filterGroups';
import { generateQuestion, TOPICS, type Question, type TopicId } from './questions';
import { seededRng } from './random';

const sample = (topicId: TopicId, filter: QuestionFilter, count = 150): Question[] => {
  const rng = seededRng(5);
  return Array.from({ length: count }, () => generateQuestion(topicId, rng, { filter }));
};
const items = (questions: Question[]) => [...new Set(questions.map((q) => q.item))].sort();
const kinds = (questions: Question[]) => [...new Set(questions.map((q) => (q.listen ? 'ear' : q.answer.kind)))].sort();

describe('filters', () => {
  it('offer every topic but the smallest', () => {
    expect(TOPICS.filter((t) => !FILTER_GROUPS[t.id]).map((t) => t.id)).toEqual(['relative-keys']);
  });

  // Every single option has to do something, and still give well-formed questions.
  for (const { id: topicId } of TOPICS) {
    for (const group of FILTER_GROUPS[topicId] ?? []) {
      it(`${topicId}: each ${group.id} option narrows the questions down`, () => {
        const everything = new Set(sample(topicId, {}, 600).map((q) => q.prompt + q.item + JSON.stringify(q.sound)));
        for (const option of group.options) {
          const filter = { [group.id]: [option.id] };
          if (filterProblem(topicId, filter)) continue;
          const questions = sample(topicId, filter);
          const different = new Set(questions.map((q) => q.prompt + q.item + JSON.stringify(q.sound)));
          expect(different.size, option.id).toBeLessThan(everything.size);
          for (const { answer } of questions) {
            if (answer.kind !== 'choice') continue;
            expect(answer.options.length).toBeGreaterThanOrEqual(2);
            expect(new Set(answer.options).size).toBe(answer.options.length);
            expect(answer.options).toContain(answer.correct);
          }
        }
      });
    }
  }

  it('narrow scales down to a key and a format', () => {
    const questions = sample('minor-scales', { root: ['F', 'F#'], format: ['piano'] });
    expect(items(questions)).toEqual(['F minor', 'F♯ minor']);
    expect(kinds(questions)).toEqual(['notes']);
    expect(items(sample('modes', { root: ['Eb'], type: ['Phrygian'] }))).toEqual(['E♭ Phrygian']);
    expect(items(sample('triads', { root: ['Eb'], type: ['diminished'] }))).toEqual(['D♯ diminished']);
    expect(items(sample('chords-in-key', { root: ['C#'], type: ['major'] }))).toEqual(['D♭ major']);
  });

  it('match a root under both of its names', () => {
    expect(items(sample('major-scales', { root: ['G#'] }))).toEqual(['A♭ major']);
  });

  it('keep a chosen loop, and leave dub stabs out unless they were chosen too', () => {
    const loop = 'i – VI – VII – i';
    const questions = sample('progressions', { loop: [loop], root: ['F'] });
    expect(questions.every((q) => q.prompt.includes(`${loop} in F minor`))).toBe(true);
    // One loop leaves nothing to tell apart by ear.
    expect(kinds(questions)).toEqual(['choice', 'notes']);
    expect(sample('progressions', { loop: [loop], format: ['stab'] }).every((q) => q.prompt.startsWith('Dub stab'))).toBe(true);
  });

  it('only offer chosen options by ear', () => {
    const chords = sample('chords-by-ear', { type: ['Minor', 'Minor 9'] });
    expect(items(chords)).toEqual(['Minor', 'Minor 9']);
    for (const q of chords) expect(q.listen?.options.map((o) => o.label)).toEqual(['Minor', 'Minor 9']);
    const notes = sample('ear-training', { keys: ['white'], octave: ['low'] });
    expect(items(notes)).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((n) => `Note ${n}`));
    for (const q of notes) {
      expect(q.sound[0]?.[0]).toBeLessThan(60);
      expect(q.listen?.options.every((o) => o.label.length === 1)).toBe(true);
    }
  });

  it('refuse a by-ear round with only one possible answer', () => {
    expect(filterProblem('chords-by-ear', { type: ['Minor'] })).not.toBeNull();
    expect(filterProblem('chords-by-ear', { type: ['Minor', 'Major'] })).toBeNull();
    expect(filterProblem('intervals', { interval: ['3m'], format: ['ear'] })).not.toBeNull();
    expect(filterProblem('intervals', { interval: ['3m'], format: ['ear', 'piano'] })).toBeNull();
    expect(filterProblem('minor-scales', { root: ['F'] })).toBeNull();
  });

  it('know when hardly any questions are left', () => {
    expect(countQuestions('minor-scales', { root: ['F'], format: ['piano'] })).toBe(1);
    expect(countQuestions('minor-scales', { root: ['F'] })).toBe(2);
    expect(countQuestions('chords-by-ear', { type: ['Minor', 'Major'] })).toBeGreaterThan(20);
  });

  it('are cleaned when loaded, and summarised in words', () => {
    const raw = { root: ['F#', 'F', 'H', 3], format: 'piano', nope: ['x'], type: [] };
    expect(cleanFilter('minor-scales', raw)).toEqual({ root: ['F', 'F#'] });
    expect(cleanFilter('relative-keys', raw)).toEqual({});
    expect(cleanFilter('minor-scales', null)).toEqual({});
    expect(filterSummary('minor-scales', { root: ['F', 'F#'], format: ['piano'] })).toBe('Piano · F, F♯/G♭');
  });
});
