import { expect, test, type Page } from '@playwright/test';
import { recordNotes } from './audio';

test.beforeEach(({ page }) => recordNotes(page));

const quiz = (page: Page) => page.locator('section.quiz');

async function answerAnything(page: Page) {
  if ((await quiz(page).locator('.piano').count()) > 0) {
    await quiz(page).getByRole('button', { name: 'C, octave 1', exact: true }).click();
    await quiz(page).getByRole('button', { name: /^Check/ }).click();
  } else await quiz(page).locator('.choice').first().click();
}

test('the daily review asks what is due across topics and is done once a day', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-22T20:00:00') });
  await page.goto('./');
  const card = page.getByRole('region', { name: 'Daily review' });
  await expect(card).toContainText('Train any topic first');
  await expect(card.getByRole('button')).toHaveCount(0);
  await page.evaluate(() => {
    const zero = { answered: 0, correct: 0, bestCombo: 0, dailyStreak: 0, bestDailyStreak: 0, lastPlayedDay: null };
    const items = { 'minor-scales': { 'F minor': 0, 'A minor': 5 }, 'major-scales': { 'D major': 0 } };
    localStorage.setItem('technotheory.progress.v1', JSON.stringify({ version: 1, xp: 0, ...zero, topics: {}, items }));
  });
  await page.reload();
  // Saved before items had dates: only the missed ones are due right away.
  await expect(card).toContainText('2 questions you are about to forget');

  // Leaving halfway doesn't count. (Both stay weak even if the first guess happens to be right.)
  await card.getByRole('button', { name: 'Start review' }).click();
  await answerAnything(page);
  await page.goBack();
  await expect(card).toContainText('you are about to forget');

  await card.getByRole('button', { name: 'Start review' }).click();
  const prompts: string[] = [];
  for (let i = 1; i <= 10; i++) {
    await expect(quiz(page)).toHaveAccessibleName('Daily review');
    await expect(quiz(page).locator('.quiz-top')).toContainText(`${i - 1}/10`);
    prompts.push((await quiz(page).locator('.prompt').textContent()) ?? '');
    await answerAnything(page);
    await quiz(page).getByRole('button', { name: /^(Next|Finish round)/ }).click();
  }
  expect(prompts.some((p) => p.includes('F minor'))).toBe(true);
  expect(prompts.some((p) => p.includes('D major'))).toBe(true);

  // Another one is possible right away.
  await page.getByRole('button', { name: /^Play again/ }).click();
  await expect(quiz(page).locator('.quiz-top')).toContainText('0/10');
  await page.goBack();
  await expect(card).toContainText('✓ Done for today');
  await page.reload();
  await expect(card).toContainText('✓ Done for today');

  // The app stays in memory overnight and is reopened the next day.
  await page.clock.setSystemTime(new Date('2026-12-23T08:00:00'));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(card.getByRole('button', { name: 'Start review' })).toBeVisible();
});

test('known items come back when they are due', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-22T20:00:00') });
  await page.goto('./');
  await page.evaluate(() => {
    const zero = { answered: 0, correct: 0, bestCombo: 0, dailyStreak: 0, bestDailyStreak: 0, lastPlayedDay: null };
    const items = { 'minor-scales': { 'F minor': 5, 'A minor': 5 } };
    const memory = {
      'minor-scales': {
        'F minor': { stability: 10, difficulty: 5, last: '2026-12-14' },
        'A minor': { stability: 60, difficulty: 5, last: '2026-12-14' },
      },
    };
    localStorage.setItem('technotheory.progress.v1', JSON.stringify({ version: 1, xp: 0, ...zero, topics: {}, items, memory }));
  });
  await page.reload();
  const card = page.getByRole('region', { name: 'Daily review' });
  await expect(card).toContainText('Nothing is due today');
  await page.clock.setSystemTime(new Date('2026-12-24T08:00:00'));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(card).toContainText('1 question you are about to forget');
});
