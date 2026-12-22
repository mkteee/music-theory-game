import { expect, type Page } from '@playwright/test';

/** Starts a topic's quiz from the topic list, skipping the lesson if it opens (first visit). */
export async function startTopic(page: Page, title: string) {
  await page.getByRole('button', { name: new RegExp(`^${title}`) }).click();
  const skip = page.getByRole('button', { name: 'Skip', exact: true });
  await expect(page.locator('section.quiz').or(skip)).toBeVisible();
  if (await skip.isVisible()) await skip.click();
  await expect(page.locator('section.quiz')).toBeVisible();
}

/** Opens the details of a line on the home screen, where Lesson, Customize etc. are. */
export async function openDetails(page: Page, title: string) {
  const row = page.locator('.topic').filter({ has: page.getByText(title, { exact: true }) });
  await row.locator('[aria-expanded]').click();
  await expect(row.locator('.topic-details')).toBeVisible();
}

export async function openLesson(page: Page, title: string) {
  await openDetails(page, title);
  await page.getByRole('button', { name: `Open lesson: ${title}` }).click();
}

export async function openCustomize(page: Page, title: string) {
  await openDetails(page, title);
  await page.getByRole('button', { name: `Customize: ${title}` }).click();
}

export const expectHome = (page: Page) => expect(page.getByRole('heading', { name: 'Scales and keys' })).toBeVisible();
