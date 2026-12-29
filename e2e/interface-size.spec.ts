// Settings › Interface size: everything grows by the same factor, a bigger size behaves like a smaller window, and what is placed at the mouse stays at the mouse.
import { test, expect, type Page } from '@playwright/test';
import { closeSettings, freshPreset, openSettings, viewportCentre } from './helpers';

const pick = async (page: Page, name: string) => { await openSettings(page, 'Interface size'); await page.getByRole('radiogroup', { name: 'Interface size' }).getByRole('radio', { name }).click(); await closeSettings(page); };
const boxes = (page: Page, by = 1) => page.evaluate((by) => Object.fromEntries(['.topbar', '.actionbar', 'aside.left', 'aside.right', '.viewbar', '.toolbar', '.outliner .row', '.outliner .row svg', '.viewcube', '.legend', '.mid-tools .act']
  .map((s) => { const r = document.querySelector(s)!.getBoundingClientRect(); return [s, [r.width / by, r.height / by]]; })), by);

test('interface size: bigger at once, kept, and like a smaller window', async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 600 });
  await freshPreset(page);
  const tight = await boxes(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await pick(page, 'Comfy');
  const same = async () => { const comfy = await boxes(page, 1.5); for (const k in tight) for (const i of [0, 1]) expect(Math.abs(comfy[k][i] - tight[k][i]), `${k} ${i ? 'height' : 'width'}`).toBeLessThan(5); };
  await expect(same).toPass({ timeout: 5000 });
  await page.reload();
  await expect(page.locator('.home-frame')).toBeVisible();
  await expect(same).toPass({ timeout: 30_000 }); // the narrow-window layout too, right after a start
  await freshPreset(page);
  await openSettings(page, 'Reset');
  await page.getByRole('button', { name: 'Reset all settings' }).click();
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe('12.5px');
});

test('interface size: menus, panels and views stay where they belong', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await freshPreset(page);
  await pick(page, 'Comfy');
  // a pane follows the mouse
  const edge = (await page.locator('.splitter.right').boundingBox())!, x = edge.x + edge.width / 2, wide = () => page.locator('aside.right').evaluate((e) => e.getBoundingClientRect().width), before = await wide();
  await page.mouse.move(x, 700); await page.mouse.down(); await page.mouse.move(x - 40, 700); await page.mouse.move(x - 80, 700); await page.mouse.up();
  expect(Math.abs(await wide() - before - 80)).toBeLessThan(3);
  // the scene list's menu opens at the mouse
  const row = (await page.locator('.outliner .row').first().boundingBox())!;
  await page.mouse.click(row.x + 60, row.y + 10, { button: 'right' });
  const menu = (await page.locator('.menu-list.context').boundingBox())!;
  expect(Math.abs(menu.x - row.x - 60)).toBeLessThan(3); expect(Math.abs(menu.y - row.y - 10)).toBeLessThan(3);
  await page.keyboard.press('Escape');
  // the ring opens around the mouse, and stays on screen
  const c = await viewportCentre(page);
  await page.mouse.click(c.x, c.y, { button: 'right' });
  const ring = await page.locator('.ring-btn').evaluateAll((l) => l.map((e) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }));
  expect(Math.abs(ring.reduce((s, r) => s + r[0], 0) / ring.length - c.x)).toBeLessThan(6);
  await page.keyboard.press('Escape');
  // split view: each view's strip of buttons is as high as the room left for it
  await page.evaluate(() => { (window as any).__pjx.app.vp.setLayout('four'); });
  await expect(page.locator('.pane-look')).toHaveCount(4);
  // polled: the view bar drops buttons (and here a row) in split view, and the strips follow the new height a moment later
  await expect.poll(() => page.evaluate(() => Math.abs(Math.max(...[...document.querySelectorAll('.pane-look')].map((e) => e.getBoundingClientRect().bottom)) - document.querySelector('.viewport-wrap')!.getBoundingClientRect().bottom))).toBeLessThan(3);
  await page.screenshot({ path: test.info().outputPath('split.png') });
});
