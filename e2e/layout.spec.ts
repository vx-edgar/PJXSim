import { test, expect } from '@playwright/test';
import { freshPreset } from './helpers';

// Laptop screen: 1366 wide, about 700 tall inside the browser.
test.describe('laptop layout (1366 × 700)', () => {
  test.use({ viewport: { width: 1366, height: 700 } });

  test('toolbar fits: every tool group is on screen, no scrolling', async ({ page }) => {
    await freshPreset(page);
    const bar = page.locator('.actionbar');
    const { scroll, client } = await bar.evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }));
    expect(scroll).toBeLessThanOrEqual(client);
    for (const g of await bar.locator('.act-group').all()) {
      const b = (await g.boundingBox())!;
      expect(b.x + b.width).toBeLessThanOrEqual(1366);
    }
    await expect(bar.getByRole('button', { name: 'Component' })).toBeInViewport();
  });

  test('tool bar under the view fits in one row', async ({ page }) => {
    await freshPreset(page);
    const { scroll, client, h } = await page.locator('.toolbar').evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth, h: el.clientHeight }));
    expect(scroll).toBeLessThanOrEqual(client); expect(h).toBeLessThanOrEqual(44);
  });

  test('the 3D view is the biggest part of the window', async ({ page }) => {
    await freshPreset(page);
    const v = (await page.locator('.viewport').boundingBox())!;
    expect(v.width * v.height).toBeGreaterThanOrEqual(0.4 * 1366 * 700);
  });

  test('view controls and analysis modes share one row', async ({ page }) => {
    await freshPreset(page);
    const bar = page.locator('.viewbar');
    await expect(bar.getByRole('radiogroup', { name: 'Analysis' })).toBeVisible();
    expect((await bar.boundingBox())!.height).toBeLessThanOrEqual(44);
    const kids = await bar.locator('> *').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().top));
    expect(new Set(kids.map(Math.round)).size).toBe(1);
  });

  test('wide screen (1920): bigger bars, tool strip still fits', async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await freshPreset(page);
    const { scroll, client } = await page.locator('.actionbar').evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }));
    expect(scroll).toBeLessThanOrEqual(client);
    await expect(page.locator('.act-name').first()).toBeVisible();
  });

  test('1600 wide: tool strip fits', async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 900 });
    await freshPreset(page);
    const { scroll, client } = await page.locator('.actionbar').evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }));
    expect(scroll).toBeLessThanOrEqual(client);
  });

  test('one text size for tool strip, view bar, bottom bar, scene list and inspector', async ({ page }) => {
    await freshPreset(page);
    await page.locator('.outliner .row-main', { hasText: 'PJ 1' }).click();
    const sizes = await page.evaluate(() => ['.act > span', '.viewbar .seg > button', '.toolbar .seg > button', '.outliner .row-main', '.inspector input.field']
      .map((s) => { const e = document.querySelector(s); if (!e) return `${s}: missing`; const z = parseFloat(getComputedStyle(e.closest('.actionbar, .toolbar') ?? e).zoom || '1');
        return `${(parseFloat(getComputedStyle(e).fontSize) * z).toFixed(1)}`; }));
    expect(new Set(sizes)).toEqual(new Set(['12.5']));
  });

  test('a tooltip never covers its own button', async ({ page }) => {
    await freshPreset(page);
    for (const name of ['Model', 'Coverage', 'Move']) {
      const b = page.getByRole('button', { name, exact: true }).or(page.getByRole('radio', { name, exact: true })).first();
      await b.hover();
      const tip = page.locator('.tip');
      await expect(tip).toBeVisible();
      const r = (await b.boundingBox())!, t = (await tip.boundingBox())!;
      const hit = t.x < r.x + r.width && t.x + t.width > r.x && t.y < r.y + r.height && t.y + t.height > r.y;
      expect(hit, name).toBe(false);
      await page.mouse.move(5, 300);
    }
  });

  test('bottom tool bar is one row and nothing in it is cut off', async ({ page }) => {
    await freshPreset(page);
    const bar = page.locator('.toolbar');
    expect((await bar.boundingBox())!.height).toBeLessThanOrEqual(44);
    expect(await bar.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  });

  for (const width of [1280, 1100]) {
    test(`smaller window (${width}): no bar hides a control`, async ({ page }) => {
      await page.setViewportSize({ width, height: 700 });
      await freshPreset(page);
      for (const sel of ['.actionbar', '.viewbar', '.toolbar']) {
        expect(await page.locator(sel).evaluate((el) => el.scrollWidth <= el.clientWidth), sel).toBe(true);
      }
    });
  }
});
