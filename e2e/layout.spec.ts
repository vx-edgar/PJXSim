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

  test('bottom tool bar is one row', async ({ page }) => {
    await freshPreset(page);
    expect((await page.locator('.toolbar').boundingBox())!.height).toBeLessThanOrEqual(44);
  });
});
