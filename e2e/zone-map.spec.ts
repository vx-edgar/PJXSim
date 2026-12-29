// The project map: a row for each zone with its options; a click opens one (src/ui/ZoneMap.tsx).
import { test, expect, type Page } from '@playwright/test';
import { count, freshPreset } from './helpers';

const map = (page: Page) => page.getByRole('dialog', { name: 'Project map' });
const open = async (page: Page) => { await page.locator('.topbar').getByRole('button', { name: 'Map', exact: true }).click(); await expect(map(page)).toBeVisible(); };
const bar = (page: Page) => page.locator('.topbar');

test('grows with the project, opens any option of any zone, and its report', async ({ page }) => {
  await freshPreset(page); await open(page);
  await expect(map(page).locator('.map-option')).toHaveCount(1); await expect(map(page).locator('.map-option')).toBeFocused();
  await expect(map(page).locator('.plan .wall')).not.toHaveCount(0); await expect(map(page).locator('.plan .beam')).not.toHaveCount(0);
  const low = (await map(page).locator('.dialog').boundingBox())!.height;
  await page.keyboard.press('Escape'); await expect(map(page)).toHaveCount(0);
  const projectors = await count(page, 'Projectors');
  await bar(page).getByRole('button', { name: /^Option/ }).click(); await page.getByRole('menuitem', { name: 'New empty option' }).click();
  await bar(page).getByRole('button', { name: /^Zone/ }).click(); await page.getByRole('menuitem', { name: 'New empty zone' }).click();
  await open(page);
  await expect(map(page).locator('.map-option')).toHaveCount(3); expect((await map(page).locator('.dialog').boundingBox())!.height).toBeGreaterThan(low + 100);
  await expect(map(page).getByRole('button', { name: 'Zone 2, Option A', exact: true })).toContainText('Open now');
  await map(page).getByRole('button', { name: 'Zone 1, Option A', exact: true }).click(); // not the option that zone was left on
  await expect(map(page)).toHaveCount(0); await expect(bar(page)).toContainText('Zone: Zone 1'); await expect(bar(page)).toContainText('Option: Option A'); expect(await count(page, 'Projectors')).toBe(projectors);
  await open(page); await map(page).getByRole('button', { name: 'Zone Zone 2' }).click(); await expect(bar(page)).toContainText('Zone: Zone 2');
  await page.getByRole('button', { name: 'Undo', exact: true }).click(); await expect(bar(page)).toContainText('Zone: Zone 1');
  await open(page); await map(page).getByRole('button', { name: 'Report of Zone 1, Option B' }).click();
  await expect(map(page)).toHaveCount(0); await expect(bar(page)).toContainText('Option: Option B'); await expect(page.locator('aside.right.for-report')).toBeVisible();
});

test('stays inside an upright tablet, however many options there are', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 }); await freshPreset(page);
  await page.evaluate(() => (window as any).__pjx.app.store.commit('Many', (d: any) => { for (let i = 0; i < 20; i++) d.layers.push({ id: `l${i}`, name: `A long name for option number ${i}` }); }));
  await open(page); const b = (await map(page).locator('.dialog').boundingBox())!;
  expect(b.x).toBeGreaterThanOrEqual(0); expect(b.x + b.width).toBeLessThanOrEqual(820); expect(await map(page).locator('.map-rows').evaluate((e) => e.scrollWidth - e.clientWidth)).toBe(0); expect(b.y + b.height).toBeLessThanOrEqual(1180);
  await map(page).getByRole('button', { name: 'A long name for option number 19', exact: true }).click(); await expect(bar(page)).toContainText('number 19');
});
