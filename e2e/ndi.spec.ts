import { expect, test, type Page } from '@playwright/test';
import { freshPreset, viewportCentre } from './helpers';

// The desktop app with its Rust side played here: one source whose picture is one colour, window.colour, sent as src-tauri/src/ndi.rs does.
const fakeDesktop = (page: Page) => page.addInitScript(() => {
  const w = window as any; let id = 0, n = 0;
  Object.assign(w, { colour: [255, 0, 0], size: [320, 180], sources: ['STAGE-PC (Resolume)'], asked: 0, noNdi: false });
  w.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener() {} };
  w.__TAURI_INTERNALS__ = {
    metadata: { currentWindow: { label: 'main' }, currentWebview: { label: 'main', windowLabel: 'main' } },
    transformCallback: () => ++id, unregisterCallback() {},
    invoke: async (cmd: string, a: any) => {
      if (cmd === 'take_opened' || cmd.includes('|get_all_')) return [];
      if (cmd.includes('is_visible')) return true;
      if (cmd.startsWith('ndi_') && w.noNdi) throw 'no-ndi: no library';
      if (cmd === 'ndi_sources') return w.sources;
      if (cmd === 'ndi_frame') {
        w.asked++; await new Promise((r) => setTimeout(r, 60));
        if (a.name !== w.sources[0]) return new ArrayBuffer(0);
        const [x, y] = w.size, b = new ArrayBuffer(12 + x * y * 4); new Uint32Array(b, 0, 3).set([x, y, ++n]);
        const p = new Uint8Array(b, 12); for (let i = 0; i < p.length; i += 4) p.set([...w.colour, 255], i);
        return b;
      }
      return null;
    },
  };
});
const wall = (page: Page, change: (s: any) => void) => page.evaluate((f) => { const { app } = (window as any).__pjx; app.store.commit('x', (d: any) => { eval(`(${f})`)(d.surfaces[0]); d.surfaces = d.surfaces.slice(0, 1); d.projectors = d.projectors.slice(0, 1); d.projectors[0].pattern = 'surface'; d.settings.mode = 'coverage'; }); app.vp.setView({ lens: app.store.project.value.projectors[0].id }); app.store.selection.value = [app.store.project.value.surfaces[0].id]; }, change.toString());
// the colour in the middle of the view, through the projector's own lens
const middle = (page: Page) => page.evaluate(async () => {
  const img = new Image(); img.src = (window as any).__pjx.app.vp.screenshot(); await img.decode();
  const c = document.createElement('canvas'); c.width = c.height = 1; const k = c.getContext('2d')!; k.drawImage(img, img.width / 2, img.height / 2, 1, 1, 0, 0, 1, 1);
  const [r, g, b] = k.getImageData(0, 0, 1, 1).data; return r > 120 && g < 80 && b < 80 ? 'red' : g > 120 && r < 80 ? 'green' : b > 120 && r < 80 ? 'blue' : `${r},${g},${b}`;
});

test('desktop: a live NDI source on a wall follows the network, pauses, stops when unused, and says when NDI is missing', async ({ page }) => {
  await fakeDesktop(page); await page.goto('/'); await page.waitForFunction(() => (window as any).__pjx); await page.evaluate(() => { (window as any).__pjx.overlay.value = 'wizard'; }); await page.getByRole('button', { name: 'Create project' }).click(); // Home is a window of its own there
  await expect(page.locator('.outliner')).toContainText('Screen wall'); await wall(page, () => {});
  await page.evaluate(() => { (window as any).noNdi = true; });
  await page.getByRole('button', { name: 'NDI source…' }).click();
  const box = page.getByRole('dialog', { name: 'NDI source' });
  await expect(box).toContainText('NDI is not installed'); await expect(box.getByRole('link', { name: 'ndi.video/tools' })).toBeVisible();
  await page.evaluate(() => { (window as any).noNdi = false; });
  await box.getByRole('button', { name: 'STAGE-PC (Resolume)' }).click(); await expect(box).toHaveCount(0); // found by itself
  await expect(page.locator('.inspector')).toContainText('NDI, live', { timeout: 10_000 });
  await expect.poll(() => middle(page)).toBe('red');
  await page.evaluate(() => { Object.assign(window, { colour: [0, 255, 0], size: [640, 360] }); }); // another size too
  await expect.poll(() => middle(page)).toBe('green');
  await page.getByRole('button', { name: 'Pause', exact: true }).click(); await page.waitForTimeout(300);
  await page.evaluate(() => { (window as any).colour = [0, 0, 255]; }); await page.waitForTimeout(500); expect(await middle(page)).toBe('green');
  await page.getByRole('button', { name: 'Play', exact: true }).click(); await expect.poll(() => middle(page)).toBe('blue');
  // the project holds the name only, and nothing is received once no surface uses it
  expect(await page.evaluate(() => (window as any).__pjx.app.store.project.value.surfaces[0].video)).toEqual({ name: 'STAGE-PC (Resolume)', ndi: true });
  await page.getByRole('button', { name: 'Remove', exact: true }).click(); await page.waitForTimeout(400);
  const asked = await page.evaluate(() => (window as any).asked); await page.waitForTimeout(500);
  expect(await page.evaluate(() => (window as any).asked)).toBe(asked);
});

test('browser: no NDI button; a project with an NDI source shows its name and says where it is live', async ({ page }) => {
  await freshPreset(page); await wall(page, (s) => { s.video = { name: 'STAGE-PC (Resolume)', ndi: true }; });
  await expect(page.locator('.inspector')).toContainText('live in the desktop app only'); await expect(page.getByRole('button', { name: 'NDI source…' })).toHaveCount(0);
  await expect(page.locator('.mediabar')).toHaveCount(0);
  await viewportCentre(page);
});
