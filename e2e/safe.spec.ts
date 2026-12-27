// What must never go wrong: a project file that carries code, and an edit made just before the page goes away.
import { test, expect, type Page } from '@playwright/test';
import { freshPreset } from './helpers';

const HOSTILE = 'image/png;base64,x" onerror="window.opener&&(window.opener.hacked=1);window.hacked=1" x="';
for (const layout of ['technical', 'presentation'] as const) test(`${layout} report: code in a project file does not run, the Print button does`, async ({ page, context }) => {
  await freshPreset(page);
  await page.evaluate(([format, layout]) => {
    (window as any).__pjx.app.store.commit('Hostile', (d: any) => {
      d.assets.bad = { format, fileName: 'x.png', data: 'AAAA' };
      for (const p of d.projectors) p.resX = '<img src=x onerror="window.hacked=1">';
      d.report = { ...d.report, layout, pages: [{ id: 'cover', on: true }, { id: 'p1', on: true, own: { kind: 'picture', title: 'Mine', text: '', pictures: [{ asset: 'bad' }] } }] };
    });
  }, [HOSTILE, layout] as const);
  await page.getByRole('navigation', { name: 'Tools' }).getByRole('button', { name: 'Report', exact: true }).click();
  const [tab] = await Promise.all([context.waitForEvent('page'), page.getByRole('button', { name: 'Open report' }).click()]);
  const print = tab.getByRole('button', { name: 'Print or save as PDF' });
  await expect(print).toBeVisible({ timeout: 40_000 });
  await tab.waitForTimeout(300);
  expect(await tab.evaluate(() => (window as any).hacked)).toBeUndefined();
  expect(await page.evaluate(() => (window as any).hacked)).toBeUndefined();
  if (layout === 'presentation') await expect(tab.getByText('Mine').first()).toBeAttached(); // the page with the picture is really there
  await tab.evaluate(() => { (window as any).print = () => { (window as any).printed = 1; }; });
  await print.click();
  expect(await tab.evaluate(() => (window as any).printed)).toBe(1);
});

const rename = (page: Page, name: string) => page.evaluate((n) => { (window as any).__pjx.app.store.commit('Rename', (d: any) => { d.name = n; }); }, name);
const last = (page: Page) => page.evaluate(() => (window as any).__pjx?.app.store.project.value.name);
test('an edit made just before leaving the page is kept', async ({ page }) => {
  await freshPreset(page);
  await page.evaluate(() => (window as any).__pjx.app.flushAutosave());
  for (const wait of [0, 300, 700]) {
    await rename(page, `Left after ${wait}`);
    await page.waitForTimeout(wait);
    await page.reload();
    await expect.poll(() => last(page)).toBe(`Left after ${wait}`);
  }
});

test('it is kept also while something else is reading the browser\'s storage', async ({ page }) => {
  await freshPreset(page);
  await page.evaluate(() => (window as any).__pjx.app.flushAutosave());
  await page.evaluate(() => new Promise<void>((done) => { indexedDB.open('keyval-store').onsuccess = (e) => { // reads on until the page is gone, so no write gets a turn
    const s = (e.target as IDBOpenDBRequest).result.transaction('keyval').objectStore('keyval'), on = () => { s.get('x').onsuccess = on; }; on(); done(); }; }));
  await rename(page, 'Left while reading');
  await page.reload();
  await expect.poll(() => last(page)).toBe('Left while reading');
  expect(await page.evaluate(() => localStorage.getItem('pjx:left'))).toBeNull();
});

test('leaving during the first save of a project asks, and staying keeps it', async ({ page }) => {
  await freshPreset(page);
  await page.evaluate(() => (window as any).__pjx.app.flushAutosave());
  const asks = () => page.evaluate(() => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; });
  expect(await asks()).toBe(false);
  await rename(page, 'Small edit'); expect(await asks()).toBe(false); // written in a moment
  await page.evaluate(() => { (window as any).__pjx.app.store.commit('Model', (d: any) => { d.assets.big = { format: 'glb', fileName: 'big.glb', data: 'AAAA' }; }); });
  expect(await asks()).toBe(true);
  await expect.poll(asks).toBe(false); // saved meanwhile
});

test('desktop: closing the window waits until the last edit is kept; one that can not be kept says so, and a second close quits', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as any, back: Record<number, any> = {}; let id = 0; w.quits = 0; w.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener() {} };
    w.__TAURI_INTERNALS__ = { metadata: { currentWindow: { label: 'main' }, currentWebview: { label: 'main', windowLabel: 'main' } }, transformCallback: (f: any) => { back[++id] = f; return id; }, unregisterCallback() {},
      invoke: async (cmd: string, a: any) => {
        if (cmd === 'plugin:event|listen' && a.event === 'tauri://close-requested') w.shut = () => back[a.handler]({ event: a.event, id: 1, payload: null });
        if (cmd === 'plugin:window|destroy') w.quits++;
        if (cmd === 'take_opened' || cmd.includes('|get_all_')) return []; if (cmd.includes('is_visible')) return true; return null;
      } };
  });
  await page.goto('/'); await page.waitForFunction(() => (window as any).shut && (window as any).__pjx);
  await page.evaluate(() => { (window as any).__pjx.overlay.value = 'wizard'; }); await page.getByRole('button', { name: 'Create project' }).click();
  await rename(page, 'Closed at once');
  const shut = () => page.evaluate(async () => { await (window as any).shut(); return (window as any).quits; });
  expect(await shut()).toBe(1);
  await page.reload();
  await expect.poll(() => last(page)).toBe('Closed at once');
  await page.waitForFunction(() => (window as any).shut);
  await page.evaluate(() => { IDBObjectStore.prototype.put = () => { throw new Error('disk full'); }; }); await rename(page, 'Lost');
  expect(await shut()).toBe(0);
  await expect(page.locator('.toast', { hasText: 'close again to quit' })).toBeVisible();
  expect(await shut()).toBe(1);
});
