import { expect, type Page } from '@playwright/test';

type Recorder = typeof globalThis & { __heard: number[] };

/** Records every note the app plays, as MIDI numbers. Call before opening the page. */
export async function recordNotes(page: Page) {
  await page.addInitScript(() => {
    const scope = globalThis as Recorder;
    scope.__heard = [];
    // eslint-disable-next-line @typescript-eslint/unbound-method -- called with the right `this` below
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (this: OscillatorNode, when?: number) {
      scope.__heard.push(Math.round(69 + 12 * Math.log2(this.frequency.value / 440)));
      start.call(this, when);
    };
  });
}

export const heardNotes = (page: Page) => page.evaluate(() => (globalThis as Recorder).__heard);
export const forgetNotes = (page: Page) => page.evaluate(() => { (globalThis as Recorder).__heard = []; });

/** For ear training: wait until the question's notes were played, then return them. */
export async function notesOfQuestion(page: Page, prompt: string): Promise<number[]> {
  // Progressions: 4 chords, played twice each, with a bass note and 3 chord tones.
  const counts: Record<string, number> = {
    'Which note do you hear?': 1,
    'Which interval do you hear?': 4,
    'Which progression do you hear?': 32,
  };
  const count = counts[prompt] ?? 0;
  if (count === 0) return [];
  await expect.poll(async () => (await heardNotes(page)).length, `no sound for: ${prompt}`).toBe(count);
  return heardNotes(page);
}
