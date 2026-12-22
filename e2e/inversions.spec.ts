import { expect, test } from '@playwright/test';
import { openCustomize } from './app';
import { octaveFor, solve } from './solver';

const KEY_LABELS = ['C', 'C♯ D♭', 'D', 'D♯ E♭', 'E', 'F', 'F♯ G♭', 'G', 'G♯ A♭', 'A', 'A♯ B♭', 'B'];

test('voice leading: shows the first chord, checks the lowest key and lets you compare', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => {
    const zero = { answered: 0, correct: 0, bestCombo: 0, dailyStreak: 0, bestDailyStreak: 0, lastPlayedDay: null };
    localStorage.setItem('technotheory.progress.v1', JSON.stringify({ version: 1, xp: 600, ...zero, topics: {} }));
  });
  await page.reload();
  await openCustomize(page, 'Inversions');
  await page.getByRole('button', { name: 'Voice leading', exact: true }).click();
  await page.getByRole('button', { name: 'F', exact: true }).click();
  await page.getByRole('button', { name: 'Start round' }).click();

  const quiz = page.locator('section.quiz');
  const seen = new Set<string>();
  // Both formats are equally likely, so 10 questions of one kind are a 1 in 500 case: play two rounds.
  for (let i = 0; i < 20; i++) {
    await expect(quiz.locator('.key.lit')).toHaveCount(3);
    const prompt = (await quiz.locator('.prompt').textContent()) ?? '';
    const options = (await quiz.locator('.choice').allTextContents()).map((t) => t.replace(/^\d\s*/, '').trim());
    const answer = solve(prompt, options);
    if (answer.kind === 'choice') {
      await quiz.locator('.choice').nth(options.indexOf(answer.value)).click();
      await expect(quiz.locator('.feedback.good')).toBeVisible();
    } else {
      // The right notes in the wrong order: move the bass note to the top.
      for (const c of answer.chromas) {
        const octave = c === answer.bass ? 2 : 1;
        const usable = c === answer.bass ? octave : octaveFor(c, undefined);
        await quiz.getByRole('button', { name: `${KEY_LABELS[c] ?? ''}, octave ${usable}`, exact: true }).click();
      }
      await quiz.getByRole('button', { name: /^Check/ }).click();
      await expect(quiz.locator('.feedback.bad .mistakes')).toContainText('The notes are right, but your lowest one is');
      await expect(quiz.locator('.key.wrong')).toHaveCount(1);
    }
    await expect(quiz.getByRole('button', { name: /^Hear / })).toHaveCount(3);
    seen.add(answer.kind);
    await quiz.getByRole('button', { name: /^(Next|Finish round)/ }).click();
    const again = page.getByRole('button', { name: /^Play again/ });
    if (await again.isVisible()) await again.click();
  }
  expect(seen.size).toBe(2);
});
