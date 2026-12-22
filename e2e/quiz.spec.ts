import { expect, test, type Page } from '@playwright/test';
import { startTopic } from './app';
import { forgetNotes, heardNotes, notesOfQuestion, recordNotes } from './audio';
import { octaveFor, solve } from './solver';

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
  'Ear training',
  'Techno progressions',
  'Chords by ear',
  'Advanced chords',
  'Inversions',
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

test.beforeEach(({ page }) => recordNotes(page));

const quiz = (page: Page) => page.locator('section.quiz');
const counter = (page: Page) => quiz(page).locator('.quiz-top .muted');

/** Answer the current question correctly, using the independent solver. */
async function answerCorrectly(page: Page) {
  const prompt = (await quiz(page).locator('.prompt').textContent()) ?? '';
  const choices = quiz(page).locator('.choice');
  const options = (await choices.allTextContents()).map((t) => t.replace(/^\d\s*/, '').trim());
  const answer = solve(prompt, options, await notesOfQuestion(page, prompt));

  if (answer.kind === 'choice') {
    await choices.nth(options.indexOf(answer.value)).click();
  } else {
    for (const c of answer.chromas) {
      await quiz(page).getByRole('button', { name: `${KEY_LABELS[c] ?? ''}, octave ${octaveFor(c, answer.bass)}`, exact: true }).click();
    }
    await quiz(page).getByRole('button', { name: /^Check/ }).click();
  }
  await expect(quiz(page).locator('.feedback.good'), `expected "Correct" for: ${prompt}`).toBeVisible();
  await forgetNotes(page);
  return prompt;
}

for (const topic of TOPICS) {
  test(`${topic}: ${ROUND} correct answers in a row, continuing by click and by Enter`, async ({ page }) => {
    const errors = watchForErrors(page);
    await openWithAllTopicsUnlocked(page);
    await startTopic(page, topic);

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
    await expect(page.getByRole('heading', { name: 'Topics' })).toBeVisible();

    expect(errors).toEqual([]);
  });
}

test('wrong answers explain the mistake and still continue', async ({ page }) => {
  const errors = watchForErrors(page);
  await openWithAllTopicsUnlocked(page);
  await startTopic(page, 'Relative keys');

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

test('progress shows at the top, grows during a round and survives a reload', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('.level-bar')).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: /^Daily review/ })).toBeInViewport({ ratio: 1 });
  await startTopic(page, 'Minor scales');
  await expect(page.locator('.level-bar')).toContainText('0/50 XP');
  await answerCorrectly(page);
  await expect(page.locator('.level-bar')).toContainText('10/50 XP');
  await page.reload();
  await expect(page.locator('.level-bar')).toContainText('10/50 XP');
  await expect(page.locator('.level-bar')).toContainText('1 day');
});

test('locked topics cannot be started on a fresh profile', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('button', { name: /^Intervals/ })).toBeDisabled();
  await expect(page.getByRole('button', { name: /^Minor scales/ })).toBeEnabled();
});

test('relative keys is marked optional and stays playable', async ({ page }) => {
  await openWithAllTopicsUnlocked(page);
  await expect(page.locator('.topic', { hasText: 'Optional' })).toHaveCount(1);
  await startTopic(page, 'Relative keys Optional');
  await answerCorrectly(page);
});

test('browser back returns from a quiz to the topic list', async ({ page }) => {
  await page.goto('./');
  await startTopic(page, 'Minor scales');
  await expect(quiz(page)).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Topics' })).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
});

test('piano keys and answers make sound, and mute is remembered', async ({ page }) => {
  await page.goto('./');
  const start = () => startTopic(page, 'Minor scales');
  const sound = page.getByRole('button', { name: 'Sound' });
  await start();
  // Questions alternate at random between keyboard and text: go on until a keyboard one.
  while ((await quiz(page).locator('.piano').count()) === 0) {
    await quiz(page).locator('.choice').first().click();
    await quiz(page).getByRole('button', { name: /^Next/ }).click();
  }
  await forgetNotes(page);
  await quiz(page).getByRole('button', { name: 'E, octave 2', exact: true }).click();
  expect(await heardNotes(page)).toEqual([76]);

  await forgetNotes(page);
  await quiz(page).getByRole('button', { name: /^Check/ }).click();
  expect(await heardNotes(page)).toHaveLength(8);
  await forgetNotes(page);
  await quiz(page).getByRole('button', { name: 'Hear it again' }).click();
  expect(await heardNotes(page)).toHaveLength(8);

  await sound.click();
  await page.reload();
  await start();
  await expect(sound).toHaveAttribute('aria-pressed', 'false');
  if ((await quiz(page).locator('.piano').count()) > 0) {
    await quiz(page).getByRole('button', { name: 'E, octave 2', exact: true }).click();
  } else {
    await quiz(page).locator('.choice').first().click();
  }
  expect(await heardNotes(page)).toEqual([]);
});

test('ear training offers to turn the sound on when muted, and to compare the options', async ({ page }) => {
  await page.addInitScript(() => { localStorage.setItem('technotheory.sound.v1', 'off'); });
  await page.goto('./');
  await startTopic(page, 'Ear training');
  await expect(quiz(page).getByRole('button', { name: /Turn sound on/ })).toBeVisible();
  expect(await heardNotes(page)).toEqual([]);
  await quiz(page).getByRole('button', { name: /Turn sound on/ }).click();
  expect((await heardNotes(page)).length).toBeGreaterThan(0);
  await expect(quiz(page).getByRole('button', { name: /Listen again/ })).toBeVisible();

  await quiz(page).locator('.choice').first().click();
  await expect(quiz(page).getByRole('button', { name: /^Hear / })).toHaveCount(await quiz(page).locator('.choice').count());
});

test('a missed question shows up as needing work and comes back', async ({ page }) => {
  await page.goto('./');
  const card = page.getByRole('button', { name: /^Minor scales/ });
  await startTopic(page, 'Minor scales');
  const answerWrong = async () => {
    // One key is never a whole scale; for text questions pick any wrong option.
    if ((await quiz(page).locator('.piano').count()) > 0) {
      await quiz(page).getByRole('button', { name: 'C, octave 1', exact: true }).click();
      await quiz(page).getByRole('button', { name: /^Check/ }).click();
    } else {
      const prompt = (await quiz(page).locator('.prompt').textContent()) ?? '';
      const options = (await quiz(page).locator('.choice').allTextContents()).map((t) => t.replace(/^\d\s*/, '').trim());
      const right = solve(prompt, options);
      await quiz(page).locator('.choice').nth(options.findIndex((o) => right.kind === 'choice' && o !== right.value)).click();
    }
  };
  const scaleName = async () => /(\S+ minor)/.exec((await quiz(page).locator('.prompt').textContent()) ?? '')?.[1] ?? '';

  const missed = await scaleName();
  await answerWrong();
  await quiz(page).getByRole('button', { name: '← Topics' }).click();
  await expect(card).toContainText(`Needs work: ${missed}`);

  // Weighted at random, so allow plenty of questions. Missing it by chance is below 1 in 10^5.
  await startTopic(page, 'Minor scales');
  for (let i = 0; i < 60; i++) {
    if ((await scaleName()) === missed) return;
    await answerCorrectly(page);
    await quiz(page).getByRole('button', { name: /^(Next|Finish round)/ }).click();
    const again = page.getByRole('button', { name: /^Play again/ });
    if (await again.isVisible()) await again.click();
  }
  throw new Error(`${missed} never came back`);
});

test('a lesson opens on the first visit only, and can be reopened any time', async ({ page }) => {
  const errors = watchForErrors(page);
  await page.goto('./');
  const lesson = page.locator('section.lesson');
  await page.getByRole('button', { name: /^Minor scales/ }).click();
  await expect(lesson).toContainText('Lesson 1/4');

  await forgetNotes(page);
  await lesson.getByRole('button', { name: /^▶.* A minor$/ }).click();
  expect(await heardNotes(page)).toEqual([69, 71, 72, 74, 76, 77, 79, 81]);
  await expect(lesson.locator('.key.lit')).toHaveCount(8);
  await expect(lesson.locator('.key.sounding')).toHaveCount(1);
  await expect(lesson.locator('.key.sounding')).toHaveCount(0);
  await forgetNotes(page);
  await lesson.getByRole('button', { name: 'C, octave 2', exact: true }).click();
  expect(await heardNotes(page)).toEqual([72]);

  for (let i = 2; i <= 4; i++) {
    await lesson.getByRole('button', { name: 'Continue' }).click();
    await expect(lesson).toContainText(`Lesson ${i}/4`);
  }
  await lesson.getByRole('button', { name: 'Start the quiz' }).click();
  await expect(counter(page)).toContainText('1/10');
  await page.goBack();

  // Second visit, also after a restart: straight to the quiz.
  await page.reload();
  await page.getByRole('button', { name: /^Minor scales/ }).click();
  await expect(quiz(page)).toBeVisible();
  await quiz(page).getByRole('button', { name: '← Topics' }).click();

  await page.getByRole('button', { name: 'Open lesson: Minor scales' }).click();
  await expect(lesson).toContainText('Lesson 1/4');
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Topics' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('the lesson of a locked topic can be read, but does not start its quiz', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Open lesson: Techno modes' }).click();
  const lesson = page.locator('section.lesson');
  await expect(lesson.getByRole('button', { name: 'Skip' })).toHaveCount(0);
  await lesson.getByRole('button', { name: 'Continue' }).click();
  await lesson.getByRole('button', { name: 'Continue' }).click();
  await lesson.getByRole('button', { name: 'Topics', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Topics' })).toBeVisible();
});

test('rereading the lesson after a mistake keeps the round', async ({ page }) => {
  await openWithAllTopicsUnlocked(page);
  await startTopic(page, 'Relative keys');
  const prompt = (await quiz(page).locator('.prompt').textContent()) ?? '';
  const options = (await quiz(page).locator('.choice').allTextContents()).map((t) => t.replace(/^\d\s*/, '').trim());
  const right = solve(prompt, options);
  await quiz(page).locator('.choice').nth(options.findIndex((o) => right.kind === 'choice' && o !== right.value)).click();
  await quiz(page).getByRole('button', { name: 'Reread the lesson' }).click();
  await expect(page.locator('section.lesson')).toContainText('Same notes, different home');
  await page.getByRole('button', { name: '← Question' }).click();
  await expect(quiz(page).locator('.prompt')).toHaveText(prompt);
  await expect(quiz(page).locator('.feedback.bad')).toBeVisible();
  await quiz(page).getByRole('button', { name: /^Next/ }).click();
  await expect(counter(page)).toContainText('2/10');
});
