// Settings › Accent colour: red out of the box, changes the icons at once, is kept, and a dark pick stays visible.
import { test, expect, type Page } from '@playwright/test';
import { freshPreset, openSettings } from './helpers';

// What the tool strip's icons are really painted in.
const icon = async (page: Page) => { await page.locator('.actionbar button svg').first().waitFor({ state: 'attached' }); return page.evaluate(() => {
  const g = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
  g.fillStyle = getComputedStyle(document.querySelector('.actionbar button svg')!).color; g.fillRect(0, 0, 1, 1);
  return [...g.getImageData(0, 0, 1, 1).data].slice(0, 3);
}); };

test('accent colour', async ({ page }) => {
  await freshPreset(page);
  expect(await icon(page)).toEqual([255, 64, 64]);
  await openSettings(page, 'General');
  const group = page.getByRole('radiogroup', { name: 'Accent colour' });
  await expect(group.getByRole('radio', { name: 'Red' })).toHaveAttribute('aria-checked', 'true');
  await group.getByRole('radio', { name: 'Blue' }).click();
  const blue = await icon(page);
  expect(blue[2]).toBeGreaterThan(blue[0] + 100);
  await page.reload();
  expect(await icon(page)).toEqual(blue);
  await freshPreset(page); await openSettings(page, 'General');
  await page.getByLabel('Your own accent colour').fill('#000010');
  expect(Math.max(...await icon(page))).toBeGreaterThan(110);
  await group.getByRole('radio', { name: 'Red' }).click();
  expect(await icon(page)).toEqual([255, 64, 64]);
});

test('an icon moves when its button is pointed at, and comes back', async ({ page }) => {
  await freshPreset(page);
  const home = page.locator('.actionbar button svg').first(), rest = await home.innerHTML();
  await page.getByRole('button', { name: 'Home', exact: true }).hover();
  await expect.poll(() => home.innerHTML()).not.toBe(rest);
  await page.mouse.move(700, 500);
  await expect.poll(() => home.innerHTML()).toBe(rest);
});
