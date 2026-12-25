import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { freshPreset, toolBtn } from './helpers';

// The desktop app with Tauri's side faked: a disk that outlives a reload, and a save dialog that answers window.answer.
const fakeDesktop = (page: Page) => page.addInitScript(() => {
  const w = window as any;
  const disk = () => JSON.parse(localStorage.getItem('disk') ?? '{}');
  w.disk = disk; w.dialogs = []; w.answer = '/jobs/Show.pjx';
  w.touch = (path: string, text: string, time: number) => localStorage.setItem('disk', JSON.stringify({ ...disk(), [path]: { text, time } }));
  w.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener() {} };
  let id = 0;
  w.__TAURI_INTERNALS__ = {
    metadata: { currentWindow: { label: 'main' }, currentWebview: { label: 'main', windowLabel: 'main' } },
    transformCallback: () => ++id, unregisterCallback() {},
    invoke: async (cmd: string, a: any, o: any) => {
      if (cmd === 'take_opened') return w.opened ?? [];
      if (cmd === 'plugin:dialog|save') { w.dialogs.push(a.options.defaultPath); return w.answer; }
      if (cmd === 'plugin:fs|write_text_file') { if (w.locked) throw 'forbidden path'; w.touch(decodeURIComponent(o.headers.path), new TextDecoder().decode(a), Date.now()); return; }
      if (cmd === 'plugin:fs|stat') { const f = disk()[a.path]; if (!f) throw 'no such file'; return { mtime: f.time }; }
      if (cmd.includes('|get_all_')) return [];
      if (cmd.includes('is_visible')) return true;
      return null;
    },
  };
});
const preset = async (page: Page) => { await page.goto('/'); await page.waitForFunction(() => (window as any).__pjx); await page.evaluate(() => { (window as any).__pjx.overlay.value = 'wizard'; }); await page.getByRole('button', { name: 'Create project' }).click(); };
const rename = (page: Page, name: string) => page.evaluate((n) => (window as any).__pjx.app.store.commit('Rename', (d: any) => { d.name = n; }), name);
const disk = (page: Page) => page.evaluate(() => Object.fromEntries(Object.entries((window as any).disk()).map(([k, f]: any) => [k, JSON.parse(f.text).name])));
const dialogs = (page: Page) => page.evaluate(() => (window as any).dialogs);
const light = (page: Page) => page.locator('.unsaved-dot');

test('desktop: Save asks where once, then writes to that file, also after a restart; the light shows unsaved changes', async ({ page }) => {
  await fakeDesktop(page); await preset(page);
  await expect(light(page)).toBeVisible(); // a new preset is in no file yet
  await page.keyboard.press('Control+s');
  await expect(light(page)).toBeHidden();
  expect(await dialogs(page)).toEqual(['Flat_wall.pjx']);

  // a name still being typed is saved too
  await page.getByLabel('Project name').fill('Second');
  await page.keyboard.press('Control+s');
  await expect.poll(() => disk(page)).toEqual({ '/jobs/Show.pjx': 'Second' });
  await expect(light(page)).toBeHidden();
  expect((await dialogs(page)).length).toBe(1);

  await rename(page, 'Third'); await expect(light(page)).toBeVisible();
  await page.evaluate(() => (window as any).__pjx.app.store.undo()); await expect(light(page)).toBeHidden(); // back to what the file has
  await page.evaluate(() => (window as any).__pjx.app.store.redo()); await expect(light(page)).toBeVisible();
  await page.evaluate(() => (window as any).__pjx.app.flushAutosave());

  await page.reload(); // the app restarts and opens the last project behind Home
  await expect.poll(() => page.evaluate(() => (window as any).__pjx?.app.store.project.value.name)).toBe('Third');
  await expect(light(page)).toBeVisible();
  await page.keyboard.press('Control+s');
  await expect.poll(() => disk(page)).toEqual({ '/jobs/Show.pjx': 'Third' });
  await expect(light(page)).toBeHidden();
  expect(await dialogs(page)).toEqual([]);
  await page.reload();
  await expect.poll(() => page.evaluate(() => (window as any).__pjx?.app.store.project.value.name)).toBe('Third');
  await expect(light(page)).toBeHidden();
});

test('desktop: Save as moves on to a new file, and Cancel saves nothing', async ({ page }) => {
  await fakeDesktop(page); await preset(page);
  await toolBtn(page, 'Save').click(); await expect(light(page)).toBeHidden();
  await rename(page, 'B');
  await page.evaluate(() => { (window as any).answer = null; });
  await toolBtn(page, 'Save as').click(); await expect.poll(async () => (await dialogs(page)).length).toBe(2);
  await expect(light(page)).toBeVisible();
  await page.evaluate(() => { (window as any).answer = '/jobs/B.pjx'; });
  await page.keyboard.press('Control+Shift+s'); await expect(light(page)).toBeHidden();
  await rename(page, 'B2'); await page.keyboard.press('Control+s');
  await expect.poll(() => disk(page)).toEqual({ '/jobs/Show.pjx': 'Flat wall', '/jobs/B.pjx': 'B2' });
});

test('desktop: Save asks again rather than replace a file changed elsewhere, one it cannot write, or one another project took', async ({ page }) => {
  await fakeDesktop(page); await preset(page);
  await page.keyboard.press('Control+s'); await expect(light(page)).toBeHidden();
  await page.evaluate(() => { const w = window as any; w.touch('/jobs/Show.pjx', '{"name":"From the other computer"}', Date.now() + 60_000); w.answer = '/jobs/Mine.pjx'; });
  await rename(page, 'Mine'); await page.keyboard.press('Control+s');
  await expect.poll(() => disk(page)).toEqual({ '/jobs/Show.pjx': 'From the other computer', '/jobs/Mine.pjx': 'Mine' });
  await expect(page.locator('.toast').filter({ hasText: 'was changed outside PJxSim' })).toBeVisible();

  await page.evaluate(() => { (window as any).locked = true; });
  await rename(page, 'Mine 2'); await page.keyboard.press('Control+s');
  await expect.poll(async () => (await dialogs(page)).length).toBe(3);
  await expect(page.locator('.toast').filter({ hasText: 'Could not save' })).toBeVisible();
  await expect(light(page)).toBeVisible();
  await page.evaluate(() => { (window as any).locked = false; });

  // another project saved over Mine.pjx: going back to the first one must not write over it silently
  const first = await page.evaluate(() => { const { store } = (window as any).__pjx.app, p = store.project.value; store.load({ ...p, id: 'other', name: 'Other' }); return p; });
  await page.keyboard.press('Control+s'); await expect(light(page)).toBeHidden();
  await page.evaluate((p) => { (window as any).answer = null; (window as any).__pjx.app.store.load(p); }, first);
  await expect(light(page)).toBeVisible();
  await page.keyboard.press('Control+s'); await expect.poll(async () => (await dialogs(page)).length).toBe(5);
  expect((await disk(page))['/jobs/Mine.pjx']).toBe('Other');
});

test('desktop: a project opened by a double-click saves back to its own file', async ({ page }) => {
  await fakeDesktop(page); await preset(page);
  await page.keyboard.press('Control+s'); await expect(light(page)).toBeHidden();
  await page.addInitScript(() => { const w = window as any, text = w.disk()['/jobs/Show.pjx'].text; w.opened = [{ name: 'Show.pjx', path: '/jobs/Show.pjx', text, error: null }]; localStorage.removeItem('pjx:files'); });
  await page.reload();
  await expect(page.locator('.toast').filter({ hasText: 'Opened Show.pjx' })).toBeVisible();
  await expect(light(page)).toBeHidden();
  await rename(page, 'Edited'); await page.keyboard.press('Control+s');
  await expect.poll(() => disk(page)).toEqual({ '/jobs/Show.pjx': 'Edited' });
  expect(await dialogs(page)).toEqual([]);
});

test('browser: the light goes off with a download', async ({ page }) => {
  await freshPreset(page);
  await expect(light(page)).toBeVisible();
  const [d] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('ControlOrMeta+s')]);
  expect(d.suggestedFilename()).toBe('Flat_wall.pjx');
  await expect(light(page)).toBeHidden();
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/saved.png` });
  await rename(page, 'Flat wall, north side'); await expect(light(page)).toBeVisible();
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/unsaved.png` });
});

test('a saved view exports as a PNG of that view, and the screen stays as it was', async ({ page }) => {
  await freshPreset(page);
  await page.evaluate(() => { const { app } = (window as any).__pjx, A = app.actions; A.saveView('Front: A/B'); app.vp.setView('top'); });
  const cam = () => page.evaluate(() => { const { vp } = (window as any).__pjx.app; return JSON.stringify([vp.view.value, vp.camera.position.toArray().map((x: number) => +x.toFixed(2))]); });
  const was = await cam();
  await page.getByRole('button', { name: 'Saved views' }).click();
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export view Front: A/B as PNG' }).click()]);
  expect(d.suggestedFilename()).toMatch(/ - Front_ A_B\.png$/);
  const png = readFileSync((await d.path())!);
  expect(png.subarray(1, 4).toString()).toBe('PNG'); expect(png.readUInt32BE(16) / png.readUInt32BE(20)).toBeCloseTo(16 / 9, 2); expect(png.length).toBeGreaterThan(20_000);
  expect(await cam()).toBe(was);
});
