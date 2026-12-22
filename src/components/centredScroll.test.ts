import { expect, it } from 'vitest';
import { centredScroll } from './centredScroll';

const key = (left: number) => ({ left, right: left + 10 });

it('centres keys that fit', () => {
  expect(centredScroll([key(100), key(140)], 90)).toBe(80); // 100…150 with 20 on each side
});

it('does not scroll before the start', () => {
  expect(centredScroll([key(0), key(10)], 90)).toBe(0);
  expect(centredScroll([], 90)).toBe(0);
});

it('shows as many as possible when they do not all fit', () => {
  expect(centredScroll([key(0), key(200), key(220), key(240)], 90)).toBe(180); // the last three
});
