// Settings › Accent colour: red out of the box, changes the buttons that are on at once, is kept, and a dark pick stays visible.
import { test, expect, type Page } from '@playwright/test';
import { freshPreset, openSettings } from './helpers';

// What a tool that is on (Move) is really painted in, once its colour has faded in.
const icon = async (page: Page) => { await page.locator('.toolbar button.on svg').first().waitFor({ state: 'attached' }); await page.waitForTimeout(300); return page.evaluate(() => {
  const g = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
  g.fillStyle = getComputedStyle(document.querySelector('.toolbar button.on svg')!).color; g.fillRect(0, 0, 1, 1);
  return [...g.getImageData(0, 0, 1, 1).data].slice(0, 3);
}); };

test('accent colour', async ({ page }) => {
  await freshPreset(page);
  expect(await icon(page)).toEqual([232, 112, 112]);
  await openSettings(page, 'Accent colour');
  const group = page.getByRole('radiogroup', { name: 'Accent colour' });
  await expect(group.getByRole('radio', { name: 'Red' })).toHaveAttribute('aria-checked', 'true');
  await group.getByRole('radio', { name: 'Blue' }).click();
  const blue = await icon(page);
  expect(blue[2]).toBeGreaterThan(blue[0] + 80);
  await page.reload();
  expect(await icon(page)).toEqual(blue);
  await freshPreset(page); await openSettings(page, 'Accent colour');
  await page.getByLabel('Your own accent colour').fill('#000010');
  expect(Math.max(...await icon(page))).toBeGreaterThan(110);
  await group.getByRole('radio', { name: 'Red' }).click();
  expect(await icon(page)).toEqual([232, 112, 112]);
});
