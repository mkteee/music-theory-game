import { expect, test, type Page } from '@playwright/test';
import { startTopic } from './app';
import { recordNotes } from './audio';

test.beforeEach(({ page }) => recordNotes(page));

const quiz = (page: Page) => page.locator('section.quiz');
const chip = (page: Page, name: string) => page.locator('.customize').getByRole('button', { name, exact: true });

/** Answers anything and moves on, returning the prompt. */
async function skipQuestion(page: Page) {
  const prompt = (await quiz(page).locator('.prompt').textContent()) ?? '';
  if ((await quiz(page).locator('.piano').count()) > 0) {
    await quiz(page).getByRole('button', { name: 'C, octave 1', exact: true }).click();
    await quiz(page).getByRole('button', { name: /^Check/ }).click();
  } else await quiz(page).locator('.choice').first().click();
  await quiz(page).getByRole('button', { name: /^(Next|Finish round)/ }).click();
  return prompt;
}

test('a customized round only asks what was picked, and the pick is remembered', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Customize: Minor scales' }).click();
  await chip(page, 'Piano').click();
  await chip(page, 'F').click();
  await expect(page.locator('.customize')).toContainText('Only 1 different question fits');
  await chip(page, 'E').click();
  await chip(page, 'F♯/G♭').click();
  await page.getByRole('button', { name: 'Start round' }).click();

  await expect(quiz(page).locator('.scope')).toHaveText('Custom: Piano · E, F, F♯/G♭');
  for (let i = 0; i < 10; i++) expect(await skipQuestion(page)).toMatch(/^Select all notes of (E|F|F♯) minor\.$/);
  // "Play again" keeps the choice.
  await page.getByRole('button', { name: /^Play again/ }).click();
  await expect(quiz(page).locator('.scope')).toBeVisible();
  await page.goBack();

  await page.reload();
  await page.getByRole('button', { name: 'Customize: Minor scales' }).click();
  await expect(chip(page, 'F')).toHaveAttribute('aria-pressed', 'true');
  await expect(chip(page, 'G')).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', { name: 'Reset' }).click();
  await expect(chip(page, 'F')).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', { name: '← Topics' }).click();

  // The card itself always starts a mixed round.
  await startTopic(page, 'Minor scales');
  await expect(quiz(page).locator('.scope')).toHaveCount(0);
});

test('one sound alone cannot be trained by ear, and locked topics cannot be customized', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('button', { name: 'Customize: Chords by ear' })).toHaveCount(0);
  await page.evaluate(() => {
    const zero = { answered: 0, correct: 0, bestCombo: 0, dailyStreak: 0, bestDailyStreak: 0, lastPlayedDay: null };
    localStorage.setItem('technotheory.progress.v1', JSON.stringify({ version: 1, xp: 600, ...zero, topics: {} }));
  });
  await page.reload();
  await page.getByRole('button', { name: 'Customize: Chords by ear' }).click();
  await chip(page, 'Minor 9').click();
  await expect(page.getByRole('button', { name: 'Start round' })).toBeDisabled();
  await chip(page, 'Minor 7').click();
  await page.getByRole('button', { name: 'Start round' }).click();
  await expect(quiz(page).locator('.choice')).toHaveText([/Minor 7/, /Minor 9/]);
});
