import { expect, type Page } from '@playwright/test';

export async function freshPreset(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'New from a preset…' }).click();
  await page.getByRole('button', { name: 'Create project' }).click();
  await expect(page.locator('.outliner')).toContainText('Screen wall');
}
export const count = async (page: Page, group: string) => Number((await page.locator('.outliner').innerText()).match(new RegExp(`${group}\\n(\\d+)`))?.[1] ?? 0);
export async function viewportCentre(page: Page) {
  const b = (await page.locator('.viewport canvas').boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}
