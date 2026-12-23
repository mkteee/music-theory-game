import { expect, test, type Page } from '@playwright/test';
import { expectHome, startTopic } from './app';
import { forgetNotes, notesOfQuestion, recordNotes } from './audio';
import { octaveFor, solve } from './solver';

// Randomised play-through: random topics, random right/wrong answers, and every way of
// answering and continuing (mouse, touch, number keys, Enter). Seeded, so a failure replays.
const KEY_LABELS = ['C', 'C♯ D♭', 'D', 'D♯ E♭', 'E', 'F', 'F♯ G♭', 'G', 'G♯ A♭', 'A', 'A♯ B♭', 'B'];
const TOPICS = ['Minor scales', 'Major scales', 'Intervals', 'Chord tones', 'Relative keys', 'Chords in a key', 'Techno modes', 'Ear training', 'Techno progressions', 'Chords by ear', 'Advanced chords', 'Inversions'];

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function press(locator: ReturnType<Page['locator']>, useTouch: boolean) {
  if (useTouch) await locator.tap();
  else await locator.click();
}

for (const seed of [1, 2, 3]) {
  test(`random play-through, seed ${seed}`, async ({ page, isMobile }) => {
    // 30 questions take a few seconds alone, but far longer when all tests share the machine.
    test.setTimeout(90_000);
    await recordNotes(page);
    const random = rng(seed);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });

    await page.goto('./');
    await page.evaluate(() => {
      localStorage.setItem(
        'technotheory.progress.v1',
        JSON.stringify({ version: 1, xp: 600, answered: 0, correct: 0, bestCombo: 0, dailyStreak: 0, bestDailyStreak: 0, lastPlayedDay: null, topics: {} }),
      );
    });
    await page.reload();

    const quiz = page.locator('section.quiz');
    for (let round = 0; round < 3; round++) {
      const topic = TOPICS[Math.floor(random() * TOPICS.length)] ?? 'Minor scales';
      await startTopic(page, topic);

      for (let i = 1; i <= 10; i++) {
        const step = `${topic} round ${round + 1}, question ${i}`;
        await expect(quiz.locator('.feedback'), step).toHaveCount(0);
        await expect(quiz.locator('.quiz-top .muted'), step).toHaveText(`${i - 1}/10`);
        const prompt = (await quiz.locator('.prompt').textContent()) ?? '';
        const choices = quiz.locator('.choice');
        const options = (await choices.allTextContents()).map((t) => t.replace(/^\d\s*/, '').trim());
        const answer = solve(prompt, options, await notesOfQuestion(page, prompt));
        const answerRight = random() < 0.7;
        const touch = isMobile && random() < 0.5;

        if (answer.kind === 'choice') {
          const value = answerRight ? answer.value : (options.find((o) => o !== answer.value) ?? '');
          const index = options.indexOf(value);
          if (!isMobile && random() < 0.5) await page.keyboard.press(String(index + 1));
          else await press(choices.nth(index), touch);
        } else {
          const notes = answerRight ? answer.chromas : answer.chromas.slice(1);
          for (const c of notes) {
            // Use any octave: checking is by pitch class, unless the lowest note matters.
            const octave = answer.bass !== undefined ? octaveFor(c, answer.bass) : Math.floor(random() * 3) + 1;
            await press(quiz.getByRole('button', { name: `${KEY_LABELS[c] ?? ''}, octave ${octave}`, exact: true }), touch);
          }
          if (!isMobile && random() < 0.5) await page.keyboard.press('Enter');
          else await press(quiz.getByRole('button', { name: /^Check/ }), touch);
        }

        await expect(quiz.locator(answerRight ? '.feedback.good' : '.feedback.bad'), `${step}: ${prompt}`).toBeVisible();
        await forgetNotes(page);

        if (!isMobile && random() < 0.5) await page.keyboard.press('Enter');
        else await press(quiz.getByRole('button', { name: /^(Next|Finish round)/ }), touch);
      }

      const summary = page.locator('section.summary');
      await expect(summary).toContainText('Round complete');
      await summary.getByRole('button', { name: 'Back to topics' }).click();
      await expectHome(page);
    }
    expect(errors).toEqual([]);
  });
}
