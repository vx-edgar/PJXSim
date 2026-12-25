// Home with many projects: the Continue card and the start buttons stay, only the projects scroll.
import { test, expect, type Page } from '@playwright/test';

const seed = async (page: Page, n: number) => {
  await page.goto('/'); await page.waitForFunction(() => (window as any).__pjx);
  await page.evaluate((n) => new Promise<void>((ok, no) => {
    const o = indexedDB.open('keyval-store'); o.onupgradeneeded = () => o.result.createObjectStore('keyval'); o.onerror = no;
    o.onsuccess = () => { const t = o.result.transaction('keyval', 'readwrite'); t.oncomplete = () => ok(); t.onerror = no;
      t.objectStore('keyval').put(Array.from({ length: n }, (_, i) => ({ id: `r${i}`, name: `Show ${i + 1}`, at: Date.now() - i * 9e7, projectors: 2, surfaces: 1 })), 'recent'); };
  }), n);
  await page.reload();
};
for (const [name, view] of [['computer', { width: 1920, height: 1080 }], ['tablet, upright', { width: 1024, height: 1366 }]] as const) test(`only the projects scroll (${name})`, async ({ page }) => {
  await page.setViewportSize(view); await seed(page, 30);
  const card = page.locator('.continue'), list = page.locator('.home .recent'), last = page.getByText('Show 30', { exact: true });
  for (const way of ['Thumbnails', 'List']) {
    await page.getByRole('radio', { name: way }).click();
    const top = await card.boundingBox(); expect(top!.height).toBeGreaterThan(385);
    await expect(last).not.toBeInViewport();
    await list.hover(); await page.mouse.wheel(0, 9000);
    await expect(last).toBeInViewport(); expect(await card.boundingBox()).toEqual(top);
    await list.evaluate((e) => { e.scrollTop = 0; });
  }
});
test('in a low window all of Home scrolls, so the projects stay reachable', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 560 }); await seed(page, 30);
  await page.locator('.home-top').hover(); await page.mouse.wheel(0, 9000);
  await expect(page.locator('.home .recent')).toBeInViewport({ ratio: 0.9 });
});
