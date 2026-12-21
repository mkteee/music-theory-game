import { expect, test, type Page } from '@playwright/test';
import { solve } from './solver';

const STORAGE_KEY = 'technotheory.progress.v1';
const ROUND = 10;

const TOPICS = [
  'Minor scales',
  'Major scales',
  'Intervals',
  'Chord tones',
  'Relative keys',
  'Chords in a key',
  'Techno modes',
] as const;

// Piano key labels per pitch class, as rendered by the app.
const KEY_LABELS = ['C', 'C♯ D♭', 'D', 'D♯ E♭', 'E', 'F', 'F♯ G♭', 'G', 'G♯ A♭', 'A', 'A♯ B♭', 'B'];

/** Fails the test on any uncaught exception or console error in the page. */
function watchForErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`);
  });
  return errors;
}

/** Start with enough XP that every topic is unlocked. */
async function openWithAllTopicsUnlocked(page: Page) {
  await page.goto('./');
  await page.evaluate((key) => {
    localStorage.setItem(
      key,
      JSON.stringify({
        version: 1,
        xp: 600,
        answered: 0,
        correct: 0,
        bestCombo: 0,
        dailyStreak: 0,
        bestDailyStreak: 0,
        lastPlayedDay: null,
        topics: {},
      }),
    );
  }, STORAGE_KEY);
  await page.reload();
}

const quiz = (page: Page) => page.locator('section.quiz');
const counter = (page: Page) => quiz(page).locator('.quiz-top .muted');

/** Answer the current question correctly, using the independent solver. */
async function answerCorrectly(page: Page) {
  const prompt = (await quiz(page).locator('.prompt').textContent()) ?? '';
  const choices = quiz(page).locator('.choice');
  const options = (await choices.allTextContents()).map((t) => t.replace(/^\d\s*/, '').trim());
  const answer = solve(prompt, options);

  if (answer.kind === 'choice') {
    await choices.nth(options.indexOf(answer.value)).click();
  } else {
    for (const c of answer.chromas) {
      await quiz(page).getByRole('button', { name: `${KEY_LABELS[c] ?? ''}, octave 1`, exact: true }).click();
    }
    await quiz(page).getByRole('button', { name: /^Check/ }).click();
  }
  await expect(quiz(page).locator('.feedback.good'), `expected "Correct!" for: ${prompt}`).toBeVisible();
  return prompt;
}

for (const topic of TOPICS) {
  test(`${topic}: ${ROUND} correct answers in a row, continuing by click and by Enter`, async ({ page }) => {
    const errors = watchForErrors(page);
    await openWithAllTopicsUnlocked(page);
    await page.getByRole('button', { name: new RegExp(`^${topic}`) }).click();

    for (let i = 1; i <= ROUND; i++) {
      await expect(counter(page)).toContainText(`${i}/${ROUND}`);
      await answerCorrectly(page);
      await expect(quiz(page).locator('.combo')).toHaveText(`${i}× combo`);

      // Alternate how the player continues: the reported bug was "continue does nothing after a correct answer".
      if (i % 2 === 1) await quiz(page).getByRole('button', { name: /^(Next|Finish round)/ }).click();
      else await page.keyboard.press('Enter');

      if (i < ROUND) {
        await expect(counter(page), `continue after correct answer #${i} did nothing`).toContainText(`${i + 1}/${ROUND}`);
        await expect(quiz(page).locator('.feedback')).toHaveCount(0);
      }
    }

    const summary = page.locator('section.summary');
    await expect(summary).toContainText('Round complete');
    await expect(summary.locator('.big')).toHaveText(`${ROUND}/${ROUND}`);

    // Enter continues on the summary as well ("Play again" is focused).
    await page.keyboard.press('Enter');
    await expect(counter(page)).toContainText(`1/${ROUND}`);
    await quiz(page).getByRole('button', { name: '← Topics' }).click();
    await expect(page.getByRole('heading', { name: 'Pick a track' })).toBeVisible();

    expect(errors).toEqual([]);
  });
}

test('wrong answers explain the mistake and still continue', async ({ page }) => {
  const errors = watchForErrors(page);
  await openWithAllTopicsUnlocked(page);
  await page.getByRole('button', { name: /^Relative keys/ }).click();

  for (let i = 1; i <= 3; i++) {
    const prompt = (await quiz(page).locator('.prompt').textContent()) ?? '';
    const options = (await quiz(page).locator('.choice').allTextContents()).map((t) => t.replace(/^\d\s*/, '').trim());
    const right = solve(prompt, options);
    const wrong = options.find((o) => right.kind === 'choice' && o !== right.value) ?? '';
    await quiz(page).locator('.choice', { hasText: wrong }).click();

    const feedback = quiz(page).locator('.feedback.bad');
    await expect(feedback).toContainText('Not quite');
    await expect(feedback.locator('.mistakes li').first()).not.toBeEmpty();
    await expect(feedback.locator('.rule-label')).toHaveText('Rule');
    await expect(quiz(page).locator('.combo')).toHaveText('0× combo');

    await page.keyboard.press('Enter');
    await expect(counter(page)).toContainText(`${i + 1}/${ROUND}`);
  }
  expect(errors).toEqual([]);
});

test('progress survives a reload', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: /^Minor scales/ }).click();
  await answerCorrectly(page);
  await page.reload();
  await expect(page.locator('.header')).toContainText('10/50 XP');
  await expect(page.locator('.header')).toContainText('1 day');
});

test('locked topics cannot be started on a fresh profile', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('button', { name: /^Intervals/ })).toBeDisabled();
  await expect(page.getByRole('button', { name: /^Minor scales/ })).toBeEnabled();
});

test('relative keys is marked optional and stays playable', async ({ page }) => {
  await openWithAllTopicsUnlocked(page);
  await expect(page.locator('.topic', { hasText: 'Optional' })).toHaveCount(1);
  await page.getByRole('button', { name: /^Relative keys Optional/ }).click();
  await answerCorrectly(page);
});

test('browser back returns from a quiz to the topic list', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: /^Minor scales/ }).click();
  await expect(quiz(page)).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Pick a track' })).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
});
