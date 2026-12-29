// Small things found by walking through the app (2026-12-29).
import { test, expect, type Page } from '@playwright/test';
import { freshPreset } from './helpers';

// How far the surfaces reach to the side: 1 = the edge of the view.
const reach = (page: Page) => page.evaluate(() => {
  const { vp } = (window as any).__pjx.app, c = vp.orbit.object, b = vp.sceneBox(); let most = 0; c.updateMatrixWorld();
  for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) most = Math.max(most, Math.abs(b.min.clone().set(x, y, z).project(c).x));
  return most;
});
for (const [name, size] of [['an upright tablet', { width: 820, height: 1180 }], ['a wide window', { width: 1440, height: 900 }]] as const) test(`a new project and Fit all show the whole stage in ${name}`, async ({ page }) => {
  await page.setViewportSize(size); await freshPreset(page);
  await expect.poll(() => reach(page)).toBeLessThan(1); expect(await reach(page)).toBeGreaterThan(0.4);
  for (const v of ['persp', 'front', 'iso']) {
    await page.evaluate((k) => { const { vp } = (window as any).__pjx.app; vp.setView(k); vp.frame(); }, v);
    expect(await reach(page), v).toBeLessThan(1);
  }
});

test('the project map draws a wall that has no thickness', async ({ page }) => {
  await freshPreset(page); await page.getByRole('button', { name: 'Map', exact: true }).click();
  const [line, ground] = await page.locator('.plan .wall').first().evaluate((e) => [getComputedStyle(e).stroke, getComputedStyle(e.closest('.plan')!).backgroundColor]);
  expect(line).not.toBe(ground);
});

test('the 3D view has no tooltip over the tool bar, and still tells the Info panel', async ({ page }) => {
  await freshPreset(page); await page.mouse.move(700, 500); await page.waitForTimeout(800);
  await expect(page.locator('.tip')).toBeHidden(); await expect(page.locator('body')).toContainText(/Info\s*3D view/);
});

for (const bad of ['{broken', '5', '"x"', '[1]', '{"a":1}']) test(`the app opens with unreadable panel state: ${bad}`, async ({ page }) => {
  await page.addInitScript((v) => { for (const k of ['pjx:panes', 'pjx:folded', 'pjx:sceneClosed']) localStorage.setItem(k, v); }, bad);
  await freshPreset(page);
});
