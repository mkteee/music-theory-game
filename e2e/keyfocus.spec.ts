import { expect, test, type Page } from '@playwright/test';
import { recordNotes } from './audio';

test.beforeEach(({ page }) => recordNotes(page));

async function openWith(page: Page, progress: object) {
  await page.goto('./');
  await page.evaluate((extra) => {
    const zero = { answered: 0, correct: 0, bestCombo: 0, dailyStreak: 0, bestDailyStreak: 0, lastPlayedDay: null };
    localStorage.setItem('technotheory.progress.v1', JSON.stringify({ version: 1, xp: 0, ...zero, topics: {}, ...extra }));
  }, progress);
  await page.reload();
}

test('key focus asks for keys once, then starts right away', async ({ page }) => {
  await openWith(page, { xp: 600 });
  const card = page.getByRole('button', { name: /^Key focus/ });
  await card.click();
  await expect(page.getByRole('button', { name: 'Start round' })).toBeDisabled();
  const minor = page.getByRole('group', { name: 'Minor', exact: true });
  await minor.getByRole('button', { name: 'F', exact: true }).click();
  await minor.getByRole('button', { name: 'E', exact: true }).click();
  await page.getByRole('button', { name: 'Start round' }).click();
  const quiz = page.locator('section.quiz');
  await expect(quiz).toContainText('1/10 · Key focus');
  await expect(quiz.locator('.scope')).toHaveText('E, F minor');
  await page.goBack();

  await page.reload();
  await expect(card).toContainText('E, F minor');
  await card.click();
  await expect(quiz.locator('.scope')).toHaveText('E, F minor');
});

test('key focus is locked on a fresh profile', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('button', { name: /^Key focus/ })).toBeDisabled();
});
