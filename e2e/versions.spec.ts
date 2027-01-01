// Snapshots made by hand in a project that is not in the shared folder: kept in the browser.
import { expect, test } from '@playwright/test';
import { freshPreset } from './helpers';

test('Add snapshot keeps the project under a name, through a reload; it opens as its own project and as an option', async ({ page }) => {
  await freshPreset(page);
  const wall = () => page.evaluate(() => (window as any).__pjx.app.store.project.value.surfaces[0].name), rename = (n: string) => page.evaluate((x) => (window as any).__pjx.app.store.commit('Rename', (d: any) => { d.surfaces[0].name = x; }), n);
  const versions = () => page.evaluate(() => { (window as any).__pjx.overlay.value = 'versions'; }), row = page.locator('.snapshots li', { hasText: 'Client meeting' });
  await rename('Then'); await versions(); await page.getByLabel('Name of the snapshot').fill('Client meeting'); await page.getByRole('button', { name: 'Add snapshot' }).click(); await expect(row).toBeVisible();
  const missing = await page.evaluate(() => { const { controlName, helpFor } = (window as any).__pjx; return [...document.querySelectorAll('.dialog :is(button,input)')].filter((e) => !helpFor(e)?.known).map((e) => controlName(e).name); }); expect(missing).toEqual([]);
  await page.getByRole('button', { name: 'Close' }).click(); await rename('Now'); await page.evaluate(() => (window as any).__pjx.app.flushAutosave());
  await page.reload(); await page.waitForFunction(() => !!(window as any).__pjx?.app); await expect.poll(wall).toBe('Now');
  await versions(); await row.getByRole('button', { name: 'Add as option' }).click(); await expect.poll(wall).toBe('Then');
  expect(await page.evaluate(() => { const p = (window as any).__pjx.app.store.project.value; return p.layers.find((l: any) => l.id === p.activeLayerId).name; })).toBe('Client meeting');
  const id = await page.evaluate(() => (window as any).__pjx.app.store.project.value.id);
  await versions(); await row.getByRole('button', { name: 'Open' }).click(); await expect.poll(() => page.evaluate(() => (window as any).__pjx.app.store.project.value.id)).not.toBe(id); expect(await wall()).toBe('Then');
});

test('a snapshot can be deleted: it asks first, and it stays gone', async ({ page }) => {
  await freshPreset(page);
  const versions = () => page.evaluate(() => { (window as any).__pjx.overlay.value = 'versions'; }), rows = page.locator('.snapshots li');
  await versions(); for (const n of ['One', 'Two']) { await page.getByLabel('Name of the snapshot').fill(n); await page.getByRole('button', { name: 'Add snapshot' }).click(); await expect(rows.filter({ hasText: n })).toBeVisible(); }
  await page.getByRole('button', { name: 'Delete One' }).click(); await expect(rows.getByRole('button', { name: 'Cancel' })).toBeFocused();
  const missing = await page.evaluate(() => { const { controlName, helpFor } = (window as any).__pjx; return [...document.querySelectorAll('.dialog :is(button,input)')].filter((e) => !helpFor(e)?.known).map((e) => controlName(e).name); }); expect(missing).toEqual([]);
  await rows.getByRole('button', { name: 'Cancel' }).click(); await expect(rows).toHaveCount(2);
  await page.getByRole('button', { name: 'Delete One' }).click(); await rows.getByRole('button', { name: 'Delete', exact: true }).click(); await expect(rows).toHaveCount(1); await expect(rows).toContainText('Two');
  await page.reload(); await page.waitForFunction(() => !!(window as any).__pjx?.app); await versions(); await expect(rows).toHaveCount(1); await expect(rows).toContainText('Two');
});
