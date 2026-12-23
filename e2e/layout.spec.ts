import { expect, test, type Page } from '@playwright/test';
import { openCustomize, startTopic } from './app';
import { solve } from './solver';

async function open(page: Page) {
  await page.goto('./');
  await page.evaluate(() => {
    const zero = { answered: 0, correct: 0, bestCombo: 0, dailyStreak: 0, bestDailyStreak: 0, lastPlayedDay: null };
    localStorage.setItem('technotheory.progress.v1', JSON.stringify({ version: 1, xp: 600, ...zero, topics: {} }));
  });
  await page.reload();
}

/** Answers every question wrong and returns the vertical position of "Next" each time. */
async function missRound(page: Page) {
  const quiz = page.locator('section.quiz');
  const bottoms: number[] = [];
  for (let i = 1; i <= 10; i++) {
    if ((await quiz.locator('.piano').count()) > 0 && (await quiz.locator('.choice').count()) === 0) {
      await quiz.getByRole('button', { name: 'C, octave 1', exact: true }).click();
      await quiz.getByRole('button', { name: /^Check/ }).click();
    } else {
      const prompt = (await quiz.locator('.prompt').textContent()) ?? '';
      const options = (await quiz.locator('.choice').allTextContents()).map((t) => t.replace(/^\d\s*/, '').trim());
      const right = solve(prompt, options);
      await quiz.locator('.choice').nth(options.findIndex((o) => right.kind === 'choice' && o !== right.value)).click();
      await expect(quiz.locator('.choice.wrong mark').first()).toBeVisible();
      await expect(quiz.locator('.choice.hit mark').first()).toBeVisible();
    }
    const next = quiz.getByRole('button', { name: /^(Next|Finish round)/ });
    await expect(next).toBeInViewport({ ratio: 1 });
    const box = await next.boundingBox();
    bottoms.push(Math.round((box?.y ?? 0) + (box?.height ?? 0)));
    await next.click();
  }
  return bottoms;
}

test('"Next" stays in the same place, and the summary lists what was missed', async ({ page }) => {
  await open(page);
  await startTopic(page, 'Minor scales');
  const bottoms = await missRound(page);
  expect(new Set(bottoms).size, bottoms.join()).toBe(1);

  const summary = page.locator('section.summary');
  await expect(summary.locator('.big')).toHaveText('0/10');
  await expect(summary.locator('.misses li')).toHaveCount(10);
  await expect(summary.locator('.misses li').first()).toContainText(/^\S+ minor/);
  await expect(summary.getByRole('button', { name: /^Play again/ })).toBeInViewport({ ratio: 1 });
  // The end of the list isn't hidden behind the buttons.
  await page.evaluate(() => { window.scrollTo(0, document.body.scrollHeight); });
  const note = await summary.getByText('These come up again sooner').boundingBox();
  const panel = await summary.locator('.panel').boundingBox();
  expect((note?.y ?? 0) + (note?.height ?? 0)).toBeLessThanOrEqual(panel?.y ?? 0);
});

test('a deselected chip looks like one that was never selected', async ({ page, isMobile }) => {
  await open(page);
  await openCustomize(page, 'Minor scales');
  const chip = page.locator('.customize').getByRole('button', { name: 'F', exact: true });
  const other = page.locator('.customize').getByRole('button', { name: 'G', exact: true });
  const press = () => (isMobile ? chip.tap() : chip.click());
  await press();
  await expect(chip).toHaveAttribute('aria-pressed', 'true');
  await press();
  await expect(chip).toHaveAttribute('aria-pressed', 'false');
  if (!isMobile) await page.mouse.move(0, 0);
  const border = await other.evaluate((e) => getComputedStyle(e).borderColor);
  await expect(chip).toHaveCSS('border-color', border);
});

test('nothing on the home screen is wider than the screen', async ({ page }) => {
  await open(page);
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 700 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
});

test('"Clear" deselects all notes without scrolling the piano back', async ({ page }) => {
  await open(page);
  await openCustomize(page, 'Minor scales');
  await page.getByRole('button', { name: 'Piano', exact: true }).click();
  await page.getByRole('button', { name: 'Start round' }).click();
  // The lesson opens first on the first visit.
  const skip = page.getByRole('button', { name: 'Skip' });
  const quiz = page.locator('section.quiz');
  await expect(skip.or(quiz)).toBeVisible();
  if (await skip.isVisible()) await skip.click();

  const clear = quiz.getByRole('button', { name: 'Clear selected notes' });
  const selected = quiz.locator('.piano .selected');
  await expect(clear).toBeDisabled();

  await quiz.getByRole('button', { name: 'C, octave 1', exact: true }).click();
  await quiz.getByRole('button', { name: 'B, octave 3', exact: true }).click();
  await expect(selected).toHaveCount(2);
  await expect(clear).toBeInViewport({ ratio: 1 });
  const scroll = () => quiz.locator('.piano-scroll').evaluate((e) => e.scrollLeft);
  const before = await scroll();
  await clear.click();
  await expect(selected).toHaveCount(0);
  await expect(clear).toBeDisabled();
  expect(await scroll()).toBe(before);

  // By keyboard, Enter must not check the answer.
  await quiz.getByRole('button', { name: 'B, octave 3', exact: true }).click();
  await clear.press('Enter');
  await expect(selected).toHaveCount(0);
  await expect(quiz.locator('.feedback')).toHaveCount(0);
});

test('each question opens the piano at the left, and shows missed notes where you played', async ({ page }) => {
  await open(page);
  await openCustomize(page, 'Minor scales');
  await page.getByRole('button', { name: 'Piano', exact: true }).click();
  await page.getByRole('button', { name: 'Start round' }).click();
  const skip = page.getByRole('button', { name: 'Skip' });
  const quiz = page.locator('section.quiz');
  await expect(skip.or(quiz)).toBeVisible();
  if (await skip.isVisible()) await skip.click();

  const scroll = () => quiz.locator('.piano-scroll').evaluate((e) => e.scrollLeft);
  for (let i = 0; i < 3; i++) {
    expect(await scroll()).toBe(0);
    const root = /of (\S+) minor/.exec((await quiz.locator('.prompt').textContent()) ?? '')?.[1] ?? '';
    await quiz.locator('.key').filter({ hasText: root }).nth(1).click();
    await quiz.getByRole('button', { name: /^Check/ }).click();
    const [hit, ...missed] = await quiz
      .locator('.key.hit, .key.missed')
      .evaluateAll((keys) => keys.map((k) => Number(k.getAttribute('data-key'))).sort((a, b) => a - b));
    expect(missed).toHaveLength(6);
    expect(hit).toBeGreaterThanOrEqual(12);
    expect(Math.max(...missed)).toBeLessThan((hit ?? 0) + 12);
    await quiz.getByRole('button', { name: /^Next/ }).click();
  }
});

test('the round bar and its number count answered questions, so 10/10 only shows after the last answer', async ({ page }) => {
  await open(page);
  await startTopic(page, 'Relative keys');
  const quiz = page.locator('section.quiz');
  const bar = quiz.getByRole('progressbar', { name: 'Questions answered' });
  const expectAnswered = async (n: number) => {
    await expect(quiz.locator('.quiz-top .muted')).toHaveText(`${n}/10`);
    await expect(bar).toHaveAttribute('aria-valuenow', String(n));
    await expect(bar.locator('div')).toHaveAttribute('style', `width: ${n * 10}%;`);
  };
  for (let answered = 0; answered < 10; answered++) {
    await expect(quiz.locator('.feedback')).toHaveCount(0);
    await expectAnswered(answered);
    await quiz.locator('.choice').first().click();
    await expectAnswered(answered + 1);
    await quiz.getByRole('button', { name: /^(Next|Finish round)/ }).click();
  }
  await expect(page.locator('section.summary')).toBeVisible();
});
