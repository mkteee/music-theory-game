import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { expect, it } from 'vitest';

// public/sw.js is a plain script, so load it the way a worker would: with a `self`.
const context = { self: { addEventListener() {} }, Date, Number, String, Math };
runInNewContext(readFileSync('public/sw.js', 'utf8'), context);
const text = (lastPlayedDay, now, dailyStreak = 4) =>
  context.reminderText(lastPlayedDay && { lastPlayedDay, dailyStreak }, new Date(now));

it('praises when already trained today', () => {
  expect(text('2026-12-22', '2026-12-22T22:00')).toMatchObject({
    title: 'Already trained today, nice!',
    body: expect.stringContaining('4 days'),
  });
});

it('still counts the evening when the push arrives after midnight', () => {
  expect(text('2026-12-22', '2026-12-23T00:40').title).toContain('Already trained');
  expect(text('2026-12-21', '2026-12-23T00:40').title).toContain('Keep your 4-day streak');
});

it('nudges with the streak, or invites back after a gap', () => {
  expect(text('2026-12-21', '2026-12-22T22:00').title).toBe('Keep your 4-day streak alive');
  expect(text('2026-12-19', '2026-12-22T22:00').body).toContain('3 days ago');
});

it('has a generic text without any training state', () => {
  expect(text(null, '2026-12-22T22:00').title).toBe('Time to train');
});
