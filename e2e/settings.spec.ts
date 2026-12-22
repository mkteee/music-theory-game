import { expect, test, type Page } from '@playwright/test';

const STORAGE_KEY = 'technotheory.progress.v1';
const localDay = (offsetDays = 0) => {
  const d = new Date();
  d.setHours(d.getHours() - 4); // same day boundary as the reminder
  d.setDate(d.getDate() + offsetDays);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
};
const progress = (lastPlayedDay: string) =>
  JSON.stringify({
    version: 1, xp: 320, answered: 30, correct: 25, bestCombo: 9, dailyStreak: 5, bestDailyStreak: 6, lastPlayedDay,
    topics: { intervals: { answered: 30, correct: 25 } },
  });

async function openSettings(page: Page) {
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('heading', { name: 'Daily reminder' })).toBeVisible();
}

test('progress can be exported and imported into a fresh install', async ({ page, browser, baseURL }) => {
  await page.goto('./');
  await page.evaluate(([key, value]) => { localStorage.setItem(key ?? '', value ?? ''); }, [STORAGE_KEY, progress(localDay())]);
  await page.reload();
  await openSettings(page);
  const exported = await page.getByRole('textbox', { name: 'Progress', exact: true }).inputValue();

  const context = await browser.newContext({ baseURL: baseURL ?? '' });
  const fresh = await context.newPage();
  await fresh.goto('./');
  await openSettings(fresh);
  const input = fresh.getByRole('textbox', { name: 'Progress to import' });

  await input.fill(exported.slice(0, -5));
  await expect(fresh.getByRole('alert')).toContainText('not a valid export');
  await input.fill(exported);
  await expect(fresh.getByText('replaces your current 0 XP with 320 XP')).toBeVisible();
  await fresh.getByRole('button', { name: 'Replace progress' }).click();
  await expect(fresh.getByText('Progress imported.')).toBeVisible();

  await fresh.reload();
  await expect(fresh.locator('.level-bar')).toContainText('Level 4');
  await expect(fresh.locator('.level-bar')).toContainText('5 days');
  await context.close();
});

test('turning on reminders shows the subscription to copy', async ({ page }) => {
  // Test browsers have no push service, so the browser's answer is simulated.
  await page.addInitScript(() => {
    PushManager.prototype.subscribe = (options) => {
      const key = options?.applicationServerKey as Uint8Array;
      return Promise.resolve({ toJSON: () => ({ endpoint: 'https://push.example/abc', keyLength: key.length }) } as unknown as PushSubscription);
    };
  });
  await page.goto('./');
  await openSettings(page);
  await page.getByRole('button', { name: 'Turn on reminders' }).click();
  await expect(page.getByRole('textbox', { name: 'Subscription' })).toHaveValue(
    '{"endpoint":"https://push.example/abc","keyLength":65}',
  );
});

test('browser back leaves the settings', async ({ page }) => {
  await page.goto('./');
  await openSettings(page);
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Topics' })).toBeVisible();
});

for (const [when, day, title] of [
  ['trained today', localDay(), 'Already trained today, nice!'],
  ['not trained today', localDay(-1), 'Keep your 5-day streak alive'],
] as const) {
  test(`a push shows the right notification: ${when}`, async ({ page, context }) => {
    await context.grantPermissions(['notifications']);
    await page.goto('./');
    await page.evaluate(([key, value]) => { localStorage.setItem(key ?? '', value ?? ''); }, [STORAGE_KEY, progress(day)]);
    await page.reload();

    const cdp = await context.newCDPSession(page);
    const registered = new Promise<string>((resolve) => {
      cdp.on('ServiceWorker.workerRegistrationUpdated', ({ registrations }) => {
        if (registrations[0]) resolve(registrations[0].registrationId);
      });
    });
    await cdp.send('ServiceWorker.enable');
    await openSettings(page);
    await expect(page.getByRole('button', { name: 'Turn on reminders' })).toBeEnabled();
    // The headless browser can't display notifications, so record the worker's call instead.
    const worker = context.serviceWorkers()[0];
    if (!worker) throw new Error('service worker not running');
    await worker.evaluate(() => {
      const scope = globalThis as unknown as { registration: ServiceWorkerRegistration; shown: string[] };
      scope.shown = [];
      scope.registration.showNotification = (text) => {
        scope.shown.push(text);
        return Promise.resolve();
      };
    });
    await cdp.send('ServiceWorker.deliverPushMessage', {
      origin: new URL(page.url()).origin,
      registrationId: await registered,
      data: '',
    });
    await expect.poll(() => worker.evaluate(() => (globalThis as unknown as { shown: string[] }).shown)).toEqual([title]);
  });
}

test('only the installed app asks to protect the saved progress', async ({ page }) => {
  await page.addInitScript(() => {
    let granted = false;
    const scope = globalThis as typeof globalThis & { __asked: number };
    scope.__asked = 0;
    StorageManager.prototype.persisted = () => Promise.resolve(granted);
    StorageManager.prototype.persist = () => {
      scope.__asked++;
      granted = true;
      return Promise.resolve(true);
    };
    if (location.hash !== '#installed') return;
    const original = window.matchMedia.bind(window);
    window.matchMedia = (query) =>
      query.includes('standalone') ? ({ matches: true } as MediaQueryList) : original(query);
  });
  const asked = () => page.evaluate(() => (globalThis as typeof globalThis & { __asked: number }).__asked);

  await page.goto('./');
  await openSettings(page);
  await expect(page.getByText('not protected')).toBeVisible();
  expect(await asked()).toBe(0);

  await page.goto('./#installed');
  await page.reload();
  await openSettings(page);
  await expect(page.getByText('has agreed to keep your progress')).toBeVisible();
  expect(await asked()).toBe(1);
});
