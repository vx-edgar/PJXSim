import { expect, test } from '@playwright/test';
import { freshPreset, toolBtn } from './helpers';

test('library tabs: neat rows with every name in full, at any panel width', async ({ page }) => {
  await freshPreset(page);
  await toolBtn(page, 'Library').click();
  for (const [lw, columns] of [[180, 2], [264, 3], [391, 3], [560, 6]]) {
    await page.locator('.app').evaluate((el, w) => (el as HTMLElement).style.setProperty('--lw', `${w}px`), lw);
    const cells = await page.locator('.library .tabs button').evaluateAll((bs) => bs.map((b) => {
      const r = b.getBoundingClientRect(), t = document.createRange(); t.selectNodeContents(b);
      return { x: Math.round(r.x), w: r.width, text: t.getBoundingClientRect().width };
    }));
    expect(cells).toHaveLength(6);
    expect(new Set(cells.map((c) => c.x)).size, `columns at ${lw}px`).toBe(columns);
    for (const c of cells) expect(c.text).toBeLessThanOrEqual(c.w);
    expect(await page.locator('.library .tabs').evaluate((t) => t.scrollWidth <= t.clientWidth), `fits at ${lw}px`).toBe(true);
  }
});

test('projector series start folded; a click or a search opens them', async ({ page }) => {
  await freshPreset(page);
  await toolBtn(page, 'Library').click();
  const lib = page.locator('.library'), open = lib.locator('.series > details[open]'), series = lib.locator('.series');
  expect(await series.count()).toBeGreaterThan(10);
  await expect(open).toHaveCount(0);
  await series.first().locator('summary').first().click();
  await expect(open).toHaveCount(1);
  await expect(series.first().locator('.model-add').first()).toBeVisible();
  await lib.getByLabel('Search projectors').fill('RQ35K2');
  await expect(lib.locator('.model-add', { hasText: 'RQ35K2' }).first()).toBeVisible();
  await lib.getByLabel('Search projectors').fill('');
  await expect(open).toHaveCount(0);
});
