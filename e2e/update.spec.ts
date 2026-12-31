import { test, expect, type Page } from '@playwright/test';
import { freshPreset, openSettings } from './helpers';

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
      if (cmd === 'plugin:updater|check' && w.name === 'no answer') throw 'Could not fetch a valid release JSON from the remote';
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
      if (cmd === 'plugin:webview|create_webview_window') w.calls.push('home window');
      if (cmd.includes('|get_all_')) return [];
      if (cmd.includes('is_visible')) return true;
      return null;
    },
  };
}, prerelease);
const finish = (page: Page) => page.evaluate(() => (window as any).finishDownload());
const calls = (page: Page) => page.evaluate(() => ((window as any).calls as string[]).filter((c) => !['home window', 'home:ready', 'home:toasts'].includes(c)));
const rename = (page: Page, name: string) => page.evaluate((n) => (window as any).__pjx.app.store.commit('Rename', (d: any) => { d.name = n; }), name);

test('a new pre-release shows a button that saves edits made during the download, installs and restarts', async ({ page }) => {
  await fakeDesktop(page); await page.goto('/');
  const button = page.locator('.topbar').getByRole('button', { name: 'Update to 2.1.999 Beta (pre-release)' });
  await expect(button).toBeVisible();
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/title-bar.png` });
  await button.click();
  await expect(page.locator('.topbar')).toContainText('Downloading 45 %…');
  await rename(page, 'Edited while downloading');
  const wall = await page.evaluate(() => {
    const { app } = (window as any).__pjx;
    app.actions.addSurface('wall');
    app.vp.applyView({ kind: 'persp', position: [7, 8, 9], target: [0, 1, 0], up: [0, 1, 0], zoom: 1 });
    return app.store.project.value.surfaces[0].id;
  });
  await finish(page);
  await expect.poll(() => calls(page)).toEqual(['download', 'install', 'restart']);
  expect(await page.evaluate(() => (window as any).savedAtInstall)).toContain('Edited while downloading');

  // the restart: the same project (never saved to a file), camera, selection and undo, without Home; the next start is a normal one
  const state = () => page.evaluate(() => { const { app, overlay } = (window as any).__pjx ?? {}; return app && { name: app.store.project.value.name, undo: app.store.canUndo.value, selection: app.store.selection.value, camera: app.vp.camera.position.toArray().map((n: number) => +n.toFixed(3)), overlay: overlay.value }; });
  await page.reload();
  await expect.poll(async () => (await state())?.camera).toEqual([7, 8, 9]);
  expect(await state()).toMatchObject({ name: 'Edited while downloading', undo: true, selection: [wall], overlay: null });
  await page.reload();
  await expect.poll(() => page.evaluate(() => (window as any).calls)).toContain('home window');
});

test('work that cannot be saved stops the update', async ({ page }) => {
  await fakeDesktop(page, false); await page.goto('/');
  await page.locator('.topbar').getByRole('button', { name: 'Update to 2.1.999 Beta', exact: true }).click();
  await expect(page.locator('.topbar')).toContainText('Downloading');
  await page.evaluate(() => { IDBObjectStore.prototype.put = () => { throw new Error('disk full'); }; });
  await rename(page, 'Not kept');
  await finish(page);
  await expect(page.locator('body')).toContainText('could not be kept');
  expect(await calls(page)).toEqual(['download']);
});

test('Home updates after the main window has saved, and not when it could not', async ({ page }) => {
  await fakeDesktop(page); await page.goto('/#home');
  const button = page.locator('.home').getByRole('button', { name: 'Update to 2.1.999 Beta (pre-release)' });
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

test('no update information: a plain message, and the button can be pressed again', async ({ page }) => {
  await page.addInitScript(() => { window.name = 'no answer'; });
  await fakeDesktop(page); await page.goto('/#home');
  const button = page.locator('.home').getByRole('button', { name: 'Check for updates' });
  await button.click();
  await expect(page.locator('.home')).toContainText('Could not look for updates. Check your internet connection, or try again later.');
  await expect(button).toBeEnabled();
});

test('in the browser: Check for updates stays in Settings; a newer page reloads with the work kept, not while offline or when it cannot be kept', async ({ page, context }) => {
  await freshPreset(page); await openSettings(page, 'Version');
  const card = page.locator('.set-page .group-block', { has: page.locator('h4', { hasText: 'Version' }) }), button = card.getByRole('button', { name: 'Check for updates' });
  await expect(card).toContainText(/Version \d+\.\d+\.\d+ Beta \(web, /);
  await page.evaluate(() => { (window as any).same = true; });
  const name = () => page.evaluate(() => (window as any).__pjx.app.store.project.value.projectors[0]?.name);
  const same = () => page.evaluate(() => !!(window as any).same);
  await context.setOffline(true); await button.click(); await expect(card).toContainText('Could not look for updates'); await context.setOffline(false);
  await button.click(); await expect(card).toContainText('You have the latest version.'); expect(await same()).toBe(true); // nothing newer: Settings stays as it is
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/latest.png` });
  // a newer page on the site: its script has another name
  await page.route('/', async (r) => { if (r.request().isNavigationRequest()) return r.continue(); const a = await r.fetch(); await r.fulfill({ response: a, body: (await a.text()).replace(/index-[\w-]+\.js/, 'index-newer.js') }); });
  await page.evaluate(() => { const { app } = (window as any).__pjx; (window as any).real = app.flushAutosave; app.flushAutosave = async () => false; });
  await button.click(); await expect(card).toContainText('Not reloaded'); expect(await same()).toBe(true);
  // an edit from just now, before autosave has written it
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.flushAutosave = (window as any).real; app.store.commit('Rename', (d: any) => { d.projectors[0].name = 'Just now'; }); });
  await Promise.all([page.waitForEvent('load'), button.click()]);
  await expect(card).toContainText('You have the latest version.'); await expect(page.locator('.home')).toHaveCount(0); // back in Settings
  expect(await same()).toBe(false); await expect.poll(name).toBe('Just now');
  await page.reload(); await expect(page.locator('.home')).toBeVisible(); await expect(page.locator('.home')).not.toContainText('You have the latest version.'); // said once
  // pressed on Home: back on Home
  const home = page.locator('.home').getByRole('button', { name: 'Check for updates' });
  await Promise.all([page.waitForEvent('load'), home.click()]);
  await expect(page.locator('.home')).toContainText('You have the latest version.');
});

test('desktop: Settings on Home opens in the main window, and closing it opens Home again', async ({ page }) => {
  await fakeDesktop(page); await page.goto('/#home');
  await page.locator('.home').getByRole('button', { name: 'Settings' }).click(); await expect.poll(() => calls(page)).toEqual(['home:pick']);
  await page.goto('about:blank'); await page.goto('/'); await page.waitForFunction(() => (window as any).__pjx); // the main window, after that pick
  const homes = () => page.evaluate(() => (window as any).calls.filter((c: string) => c === 'home window').length);
  await expect.poll(homes).toBe(1);
  await page.evaluate(() => { (window as any).__pjx.overlay.value = 'home-settings'; });
  await page.getByRole('button', { name: 'Close settings' }).click(); await expect.poll(homes).toBe(2);
});
