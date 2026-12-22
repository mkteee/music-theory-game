import { expect, test, type Page } from '@playwright/test';

const TOPICS = [
  'Minor scales', 'Major scales', 'Ear training', 'Intervals', 'Chord tones',
  'Chords in a key', 'Techno progressions', 'Chords by ear', 'Advanced chords', 'Inversions', 'Techno modes', 'Relative keys',
];

/** How the lit keys sit in the visible part of the piano. */
const measure = (page: Page) =>
  page.locator('.lesson .piano-scroll').evaluate((view) => {
    const box = view.getBoundingClientRect();
    const keys = [...view.querySelectorAll('.key.lit')].map((k) => k.getBoundingClientRect());
    const left = Math.min(...keys.map((k) => k.left)) - box.left;
    const right = box.left + view.clientWidth - Math.max(...keys.map((k) => k.right));
    const maxScroll = view.scrollWidth - view.clientWidth;
    return { lit: keys.length, left, right, atEdge: view.scrollLeft < 1 || view.scrollLeft > maxScroll - 1 };
  });

for (const topic of TOPICS) {
  test(`${topic}: every lesson example is fully visible and centred`, async ({ page }) => {
    await page.goto('./');
    await page.getByRole('button', { name: `Open lesson: ${topic}` }).click();
    const lesson = page.locator('section.lesson');
    for (;;) {
      const examples = lesson.locator('.example', { hasText: '▶' });
      for (let i = 0; i < (await examples.count()); i++) {
        const name = `${topic}, ${(await examples.nth(i).textContent()) ?? ''}`;
        await examples.nth(i).click();
        const { lit, left, right, atEdge } = await measure(page);
        expect(lit, name).toBeGreaterThan(0);
        expect(left, `${name}: cut off on the left`).toBeGreaterThanOrEqual(-1);
        expect(right, `${name}: cut off on the right`).toBeGreaterThanOrEqual(-1);
        // A progression is centred as a whole, not again for each chord.
        const progression = (await lesson.getByRole('group', { name: 'Chords of this progression' }).count()) > 0;
        if (!atEdge && !progression) expect(Math.abs(left - right), `${name}: not centred`).toBeLessThanOrEqual(2);
      }
      const next = lesson.getByRole('button', { name: 'Continue' });
      if ((await next.count()) === 0) break;
      await next.click();
    }
  });
}

test('a progression lights up one chord at a time, and each chord can be tapped', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Open lesson: Techno progressions' }).click();
  const lesson = page.locator('section.lesson');
  const lit = () => lesson.locator('.key.lit').evaluateAll((keys) => keys.map((k) => k.getAttribute('aria-label')?.split(',')[0]).sort());

  await lesson.locator('.example', { hasText: '▶' }).click();
  for (const [name, notes] of [['Am', ['A', 'C', 'E']], ['F', ['A', 'C', 'F']], ['G', ['B', 'D', 'G']]] as const) {
    await expect(lesson.locator('.caption')).toContainText(`${name}:`);
    expect(await lit()).toEqual(notes);
  }
  await lesson.getByRole('button', { name: 'F', exact: true }).click();
  await expect(lesson.locator('.caption')).toHaveText('F: F – A – C');
  expect(await lit()).toEqual(['A', 'C', 'F']);
});
