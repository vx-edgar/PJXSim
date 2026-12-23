import { test, expect, type Page } from '@playwright/test';

// The desktop updater, with Tauri's side faked: calls are recorded in order in window.calls.
const fakeDesktop = (page: Page, prerelease = true) => page.addInitScript((prerelease) => {
  const w = window as any, cbs: Record<number, (x: any) => void> = {}, listeners: Record<string, number[]> = {};
  let id = 0;
  w.calls = [];
  w.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener() {} };
  w.__TAURI_INTERNALS__ = {
    metadata: { currentWindow: { label: location.hash === '#home' ? 'home' : 'main' }, currentWebview: { label: 'main', windowLabel: 'main' } },
    transformCallback: (cb: any) => { cbs[++id] = cb; return id; }, unregisterCallback() {},
    invoke: async (cmd: string, a: any) => {
      if (cmd === 'plugin:app|version') return '2.1.1';
      if (cmd === 'take_opened') return [];
      if (cmd === 'plugin:event|listen') { (listeners[a.event] ??= []).push(a.handler); return a.handler; }
      if (cmd === 'plugin:event|emit_to') {
        w.calls.push(a.event);
        if (a.event === 'home:save') for (const h of listeners['home:saved'] ?? []) cbs[h]({ event: 'home:saved', payload: w.mainSaves ?? true });
        return;
      }
      if (cmd === 'plugin:updater|check') return { rid: 1, currentVersion: '2.1.1', version: '2.1.999', rawJson: { prerelease } };
      if (cmd === 'plugin:updater|download') {
        w.calls.push('download');
        cbs[a.onEvent.id]({ index: 0, message: { event: 'Started', data: { contentLength: 200 } } });
        cbs[a.onEvent.id]({ index: 1, message: { event: 'Progress', data: { chunkLength: 90 } } });
        await new Promise<void>((r) => { w.finishDownload = r; });
        return 2;
      }
      if (cmd === 'plugin:updater|install') {
        w.calls.push('install');
        const recent: any[] = await new Promise((res) => { const o = indexedDB.open('keyval-store'); o.onsuccess = () => { const g = o.result.transaction('keyval').objectStore('keyval').get('recent'); g.onsuccess = () => res(g.result ?? []); }; });
        w.savedAtInstall = recent.map((r) => r.name);
        return;
      }
      if (cmd === 'plugin:process|restart') w.calls.push('restart');
      if (cmd.includes('is_visible')) return true;
      return null;
    },
  };
}, prerelease);
const finish = (page: Page) => page.evaluate(() => (window as any).finishDownload());
const calls = (page: Page) => page.evaluate(() => (window as any).calls as string[]);
const rename = (page: Page, name: string) => page.evaluate((n) => (window as any).__pjx.app.store.commit('Rename', (d: any) => { d.name = n; }), name);

test('a new pre-release shows a button that saves edits made during the download, installs and restarts', async ({ page }) => {
  await fakeDesktop(page); await page.goto('/');
  const button = page.locator('.topbar').getByRole('button', { name: 'Update to 2.1.999 (pre-release)' });
  await expect(button).toBeVisible();
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/title-bar.png` });
  await button.click();
  await expect(page.locator('.topbar')).toContainText('Downloading 45 %…');
  await rename(page, 'Edited while downloading');
  await finish(page);
  await expect.poll(() => calls(page)).toEqual(['download', 'install', 'restart']);
  expect(await page.evaluate(() => (window as any).savedAtInstall)).toContain('Edited while downloading');
});

test('work that cannot be saved stops the update', async ({ page }) => {
  await fakeDesktop(page, false); await page.goto('/');
  await page.locator('.topbar').getByRole('button', { name: 'Update to 2.1.999', exact: true }).click();
  await expect(page.locator('.topbar')).toContainText('Downloading');
  await page.evaluate(() => { IDBObjectStore.prototype.put = () => { throw new Error('disk full'); }; });
  await rename(page, 'Not kept');
  await finish(page);
  await expect(page.locator('body')).toContainText('could not be kept');
  expect(await calls(page)).toEqual(['download']);
});

test('Home updates after the main window has saved, and not when it could not', async ({ page }) => {
  await fakeDesktop(page); await page.goto('/#home');
  const button = page.locator('.home').getByRole('button', { name: 'Update to 2.1.999 (pre-release)' });
  await expect(button).toBeVisible();
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/home.png` });
  await page.evaluate(() => { (window as any).mainSaves = false; });
  await button.click(); await expect(page.locator('.home')).toContainText('Downloading'); await finish(page);
  await expect(page.locator('body')).toContainText('could not be kept');
  expect(await calls(page)).toEqual(['download', 'home:save']);
  await page.evaluate(() => { (window as any).mainSaves = true; (window as any).calls = []; });
  await button.click(); await expect(page.locator('.home')).toContainText('Downloading'); await finish(page);
  await expect.poll(() => calls(page)).toEqual(['download', 'home:save', 'install', 'home:save', 'restart']);
});
