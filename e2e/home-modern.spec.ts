// Home in the Modern look: the last project's picture fills the top, the menu and the projects float on it.
import { test, expect, type Page } from '@playwright/test';
import { FakeDrive } from './fake-drive';

const missing = (page: Page) => page.evaluate(() => {
  const { controlName, helpFor } = (window as any).__pjx;
  return [...document.querySelectorAll('.home [data-help],.home button,.home select,.home input,.home [role=menuitem],.home [role=tab],.home [role=radio]')]
    .filter((e) => e.getClientRects().length && !helpFor(e)?.known).map((e) => controlName(e).id ?? controlName(e).name);
});
// Nothing outside the window, or outside what scrolls in it (the menu lists are always in the window).
const outside = (page: Page) => page.evaluate(() => [...document.querySelectorAll('.home-side, .continue-foot .btn, .continue-name, .home-head :is(select, .home-search, .home-view), .home-list, .home .menu-list')].filter((e) => {
  const r = e.getBoundingClientRect(), box = e.matches('.menu-list') ? null : [e.closest('.home-main'), e.closest('.home')].find((b) => b && b.scrollHeight > b.clientHeight + 1 && getComputedStyle(b).display !== 'contents');
  const top = box ? box.getBoundingClientRect().top - box.scrollTop : 0;
  return r.left < 0 || r.top < top - 1 || r.right > innerWidth + 1 || r.bottom > top + Math.max(innerHeight, box?.scrollHeight ?? 0) + 1; }).map((e) => e.className));
const seed = (page: Page, n: number) => page.evaluate((n) => new Promise<void>((ok, no) => {
  const o = indexedDB.open('keyval-store'); o.onerror = no;
  o.onsuccess = () => { const s = o.result.transaction('keyval', 'readwrite'), t = s.objectStore('keyval'); s.oncomplete = () => ok(); s.onerror = no;
    const r = t.get('recent'); r.onsuccess = () => t.put([...(r.result ?? []), ...Array.from({ length: n }, (_, i) => ({ id: `r${i}`, name: `Show ${i + 1}`, at: Date.now() - (i + 1) * 9e7, projectors: 2, surfaces: 1, options: 1 }))], 'recent'); };
}), n);
const make = async (page: Page) => { // a project with its pictures, and 30 more in the list
  await page.goto('/'); await page.waitForFunction(() => (window as any).__pjx);
  await page.evaluate(() => { (window as any).__pjx.overlay.value = 'wizard'; }); await page.getByRole('button', { name: 'Create project' }).click(); await expect(page.locator('.outliner')).toContainText('Screen wall');
  expect(await page.evaluate(() => (window as any).__pjx.app.flushAutosave())).toBe(true); await seed(page, 30);
};
const wide = (page: Page) => expect.poll(() => page.locator('.continue img').evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth / i.naturalHeight)).toBeCloseTo(3.75, 2);

for (const [platform, look] of [['MacIntel', 'mac'], ['Win32', 'win']] as const) test(`the desktop's Home window in Modern (${look})`, async ({ page }) => {
  await page.addInitScript((p) => { Object.defineProperty(navigator, 'platform', { get: () => p }); if (!localStorage.getItem('chosen')) { localStorage.setItem('chosen', '1'); localStorage.setItem('pjx:defaults', '{"windowStyle":"modern"}'); }
    const w = window as any; let id = 0; w.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener() {} };
    w.__TAURI_INTERNALS__ = { metadata: { currentWindow: { label: 'main' }, currentWebview: { label: 'main', windowLabel: 'main' } }, transformCallback: () => ++id, unregisterCallback() {},
      invoke: async (cmd: string) => (cmd === 'take_opened' || cmd.includes('|get_all_') ? [] : cmd.includes('is_visible') ? true : null) }; }, platform);
  await make(page); await page.evaluate(() => { location.hash = '#home'; }); await page.reload(); await expect(page.locator(`.home-modern.${look}`)).toBeVisible(); await wide(page);
  for (const [width, height] of [[1440, 870], [1120, 700], [900, 480], [640, 480]]) {
    await page.setViewportSize({ width, height }); expect(await outside(page), `${width}`).toEqual([]);
    const [top, list] = await Promise.all([page.locator('.continue').boundingBox(), page.locator('.home-list').boundingBox()]); expect(top!.y + top!.height).toBeLessThanOrEqual(list!.y + 1); expect(list!.height).toBeGreaterThan(150);
  }
  await page.setViewportSize({ width: 1440, height: 870 });
  const top = await page.locator('.continue').boundingBox(), last = page.getByText('Show 30', { exact: true });
  await expect(last).not.toBeInViewport(); await page.locator('.recent').hover(); await page.mouse.wheel(0, 9000); await expect(last).toBeInViewport(); await expect(page.locator('.continue')).not.toBeInViewport(); await expect(page.locator('.home-search')).toBeInViewport({ ratio: 1 }); // the picture leaves, the search row stays
  await page.getByRole('button', { name: 'More for Show 30' }).click(); expect(await outside(page)).toEqual([]); // the list opens inside the window, also at the foot
  await expect(page.getByRole('menuitem', { name: 'Remove from list' })).toBeInViewport({ ratio: 1 });
  await page.getByRole('menuitem', { name: 'Remove from list' }).click(); await expect(last).toHaveCount(0); await expect(page.locator('.menu-list')).toHaveCount(0);
  await page.mouse.move(800, 500); await page.mouse.wheel(0, -9000); await expect.poll(() => page.locator('.continue').boundingBox()).toEqual(top);
  await page.getByRole('button', { name: 'Duplicate', exact: true }).click(); await expect(page.locator('.continue-name')).toHaveText(/ copy$/); await wide(page); // with its picture
  await page.evaluate(() => localStorage.setItem('pjx:defaults', '{"windowStyle":"classic"}')); await page.reload();
  await expect(page.locator('.home')).toBeVisible(); await expect(page.locator('.home-modern')).toHaveCount(0); await expect(page.getByRole('button', { name: 'Rename Show 1', exact: true })).toHaveCount(1);
});

test.describe('on an iPad', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 1376, height: 1032 }, storageState: { cookies: [], origins: [] } });
  test('Home fills the screen, both ways up and at every interface size, and its projects are renamed from their list', async ({ page }) => {
    await make(page); await page.reload(); await wide(page); expect(await missing(page)).toEqual([]);
    for (const size of ['tight', 'comfy']) {
      await page.evaluate((s) => { const d = JSON.parse(localStorage.getItem('pjx:defaults')!); localStorage.setItem('pjx:defaults', JSON.stringify({ ...d, uiSize: s })); }, size); await page.reload();
      for (const [width, height] of [[1376, 1032], [1032, 1376], [1194, 834], [834, 1194], [1133, 744], [744, 1133]]) {
        await page.setViewportSize({ width, height }); await expect(page.locator('.home-frame')).toHaveCSS('width', `${width}px`); expect(await outside(page), `${size} ${width}`).toEqual([]);
        expect((await page.locator('.home-list').boundingBox())!.height, `${size} ${width}`).toBeGreaterThan(150);
      }
      await page.setViewportSize({ width: 1376, height: 1032 });
    }
    await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('pjx:defaults')!); localStorage.setItem('pjx:defaults', JSON.stringify({ ...d, uiSize: 'tight' })); }); await page.reload();
    await page.getByRole('radio', { name: 'List' }).tap(); expect(await missing(page)).toEqual([]); await page.getByRole('radio', { name: 'Thumbnails' }).tap();
    const more = page.getByRole('button', { name: /^More for Show 2$/ }); await more.tap(); expect(await missing(page)).toEqual([]); expect(await outside(page)).toEqual([]);
    await page.getByRole('menuitem', { name: 'Rename' }).tap(); await expect(page.getByLabel('New name')).toBeFocused(); await page.keyboard.press('Escape');
    await page.getByLabel('Search projects').fill('Show 2'); await expect(page.locator('.continue')).toHaveCount(0); await expect(page.locator('.recent li')).toHaveCount(11); await page.getByLabel('Search projects').fill('');
    await page.locator('.continue').tap({ position: { x: 300, y: 80 } }); await expect(page.locator('.home')).toHaveCount(0); await expect(page.locator('.outliner')).toContainText('Screen wall');
  });
  test('the shared folder in it: every project with its own list', async ({ context, page }) => {
    const drive = new FakeDrive(); await drive.connect(context, 'Ana Cruz');
    for (let i = 0; i < 12; i++) drive.put(undefined, { name: `Hall ${i}.pjx`, parents: ['folder-of-projects'] }, Buffer.from('{}'), 'Ana Cruz');
    await page.goto('/'); await page.getByRole('button', { name: 'Sign in with Google' }).tap(); await expect(page.locator('.drive-state')).toContainText('Up to date');
    expect(await missing(page)).toEqual([]); expect(await outside(page)).toEqual([]);
    await page.getByRole('button', { name: 'More for Hall 3' }).tap(); await expect(page.getByRole('menuitem', { name: 'Delete' })).toBeVisible(); expect(await missing(page)).toEqual([]);
  });
});
