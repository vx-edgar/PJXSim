import { expect, test } from '@playwright/test';
import { freshPreset, openLib } from './helpers';

test('from the library: one line per row, every name in full, at any panel width', async ({ page }) => {
  await freshPreset(page);
  await openLib(page, 'People');
  for (const lw of [180, 264, 391, 560]) {
    await page.locator('.app').evaluate((el, w) => (el as HTMLElement).style.setProperty('--lw', `${w}px`), lw);
    const rows = await page.locator('.library .lib-row').evaluateAll((l) => l.map((e) => ({ cut: e.scrollWidth > e.clientWidth, h: Math.round(e.getBoundingClientRect().height) })));
    expect(rows).toHaveLength(7);
    expect(rows.some((r) => r.cut), `cut off at ${lw}px`).toBe(false);
    expect(new Set(rows.map((r) => r.h)).size, `one line each at ${lw}px`).toBe(1);
  }
});

test('projector series start folded; a click or a search opens them', async ({ page }) => {
  await freshPreset(page);
  await openLib(page, 'Projectors');
  const lib = page.locator('.library'), open = lib.locator('.series > details[open]'), series = lib.locator('.series');
  expect(await series.count()).toBeGreaterThan(10);
  await expect(open).toHaveCount(0);
  await series.first().locator('summary').first().click();
  await expect(open).toHaveCount(1);
  await expect(series.first().locator('.model-add').first()).toBeVisible();
  await lib.getByLabel('Search projectors').fill('RQ35K2');
  await expect(lib.locator('.model-add', { hasText: 'RQ35K2' }).first()).toBeVisible();
  const lenses = lib.locator('details.lenses').first(); // under Lenses: only each lens's name and throw ratio
  await lenses.locator('summary').click();
  expect(await lenses.innerText()).toMatch(/^Lenses(\s+\S.*\s+[\d.]+(–[\d.]+)?:1)+\s*$/);
  await expect(lenses.locator('details, a, p')).toHaveCount(0);
  await lib.getByLabel('Search projectors').fill('');
  await expect(open).toHaveCount(0);
});

test('your own projector shows in the list when saved and leaves it when deleted', async ({ page }) => {
  await freshPreset(page);
  await openLib(page, 'My projectors');
  const lib = page.locator('.library'), mine = lib.locator('.model', { hasText: 'New projector' });
  await lib.getByRole('button', { name: 'New', exact: true }).click();
  await page.getByRole('button', { name: 'Save projector' }).click();
  await expect(mine).toHaveCount(1);
  await mine.locator('summary').click();
  await mine.getByRole('button', { name: 'Delete' }).click();
  await expect(mine).toHaveCount(0);
});
