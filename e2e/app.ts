import { expect, type Page } from '@playwright/test';

/** Starts a topic's quiz from the topic list, skipping the lesson if it opens (first visit). */
export async function startTopic(page: Page, title: string) {
  await page.getByRole('button', { name: new RegExp(`^${title}`) }).click();
  const skip = page.getByRole('button', { name: 'Skip', exact: true });
  await expect(page.locator('section.quiz').or(skip)).toBeVisible();
  if (await skip.isVisible()) await skip.click();
  await expect(page.locator('section.quiz')).toBeVisible();
}
