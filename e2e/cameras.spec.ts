// VIOSO calibration cameras: from the Library into the scene, aimed, looked through, and what they see.
import { test, expect, type Page } from '@playwright/test';
import { freshPreset } from './helpers';

const noHelp = (page: Page) => page.evaluate(() => { const { controlName, helpFor } = (window as any).__pjx;
  return [...document.querySelectorAll('[data-help],button,select,input,label.f,label.check')].filter((e) => e.getClientRects().length && !helpFor(e)?.known).map((e) => { const n = controlName(e); return `${n.group} › ${n.name}`; }); });
// Colour of a world point in the picture on screen.
const colourAt = (page: Page, p: number[]) => page.evaluate(async (q) => {
  const { app } = (window as any).__pjx, vp = app.vp, img = new Image();
  img.src = vp.screenshot(); await img.decode();
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d')!; x.drawImage(img, 0, 0);
  const v = vp.camera.position.clone().set(q[0], q[1], q[2]).project(vp.camera);
  return [...x.getImageData(Math.round((v.x + 1) / 2 * img.width), Math.round((1 - v.y) / 2 * img.height), 1, 1).data].slice(0, 3);
}, p);
const grey = (c: number[]) => Math.max(...c) - Math.min(...c) < 25;

test('add, aim, look through and check what a calibration camera sees', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await freshPreset(page);
  await page.getByRole('tab', { name: 'Library' }).click();
  const lib = page.locator('.library');
  await lib.getByRole('tab', { name: 'Cameras' }).click();
  await expect(lib.locator('.cam-kit')).toHaveCount(9);
  await lib.locator('.cam-kit', { hasText: 'CK_QXX-4' }).locator('summary').click();
  await lib.getByRole('button', { name: '31.5° × 23.9°' }).click();
  expect(await noHelp(page)).toEqual([]);

  const ins = page.locator('.inspector');
  await expect(ins).toContainText('4096 × 3000');
  await ins.getByLabel('Camera kit').selectOption('CK_W56-4');
  await expect(ins).toContainText('56.8° × 44.0°');

  // 8 m from the middle of the 10 × 4 m wall: 8.65 m of its width is in the picture
  await page.evaluate(() => {
    const { app } = (window as any).__pjx, id = app.store.selection.value[0], z = app.store.project.value.surfaces[0].position[2];
    app.store.commit('Place', (d: any) => { const c = d.cameras.find((x: any) => x.id === id); c.position = [0, 2, z + 8]; c.rotation = [0, 0.6, 0]; });
    app.actions.aimSelectedAt([0, 2, z]);
  });
  await expect(ins).toContainText('8.65 × 6.46 m');
  await expect(ins.locator('.cam-sees tbody tr').first()).toBeVisible({ timeout: 15000 });
  expect(await noHelp(page)).toEqual([]);

  await page.getByRole('radio', { name: 'Cameras' }).click();
  const z = await page.evaluate(() => (window as any).__pjx.app.store.project.value.surfaces[0].position[2]);
  expect(grey(await colourAt(page, [-3.5, 3.5, z]))).toBe(false); // inside its picture
  expect(grey(await colourAt(page, [-4.8, 2, z]))).toBe(true); // past its left edge (4.33 m)

  const all = () => ins.locator('.cam-sees tbody tr td:nth-child(2)').allTextContents().then((t) => t.reduce((a, x) => a + parseFloat(x), 0)), before = await all();
  // a box in the way hides part of the wall from it
  await page.evaluate((w) => { const { app } = (window as any).__pjx; app.store.commit('Box', (d: any) => { d.surfaces.push({ ...structuredClone(d.surfaces[0]), id: 'block', name: 'Block', kind: 'box', params: { width: 1, height: 1, depth: 0.2 }, position: [-1, 2, w + 4] }); }); }, z);
  await expect.poll(all, { timeout: 15000 }).toBeLessThan(before - 1);
  await page.getByRole('radio', { name: 'Coverage' }).click();
  expect(grey(await colourAt(page, [-4.8, 2, z]))).toBe(false); // back to the projectors' light

  await ins.getByRole('button', { name: 'Look through camera' }).click();
  const f = (await page.locator('.cam-frame').boundingBox())!;
  expect(f.width / f.height).toBeCloseTo(Math.tan(28.4 * Math.PI / 180) / Math.tan(22 * Math.PI / 180), 1);
  // the projected edge of its picture sits on the frame; the view's camera is placed when the next frame draws, so wait for it
  const edge = () => page.evaluate((w) => { const { app } = (window as any).__pjx, cam = app.vp.camera, v = cam.position.clone().set(-8 * Math.tan(28.4 * Math.PI / 180), 2, w).project(cam), b = app.vp.pad.getBoundingClientRect(); return b.left + (v.x + 1) / 2 * b.width; }, z);
  await expect.poll(async () => Math.abs(await edge() - f.x)).toBeLessThan(3);
  expect(errors).toEqual([]);
});

test('through lens shows the whole picture in the projector\'s own shape, in any window and in split view', async ({ page }) => {
  await freshPreset(page);
  const id = await page.evaluate(() => { const { app } = (window as any).__pjx; app.store.commit('Shift', (d: any) => { Object.assign(d.projectors[0], { shiftH: 10, shiftV: 30, resX: 3840, resY: 2400 }); }); const p = app.store.project.value.projectors[0].id; app.vp.setView({ lens: p }); return p; });
  // the corners of the picture, drawn by the view's camera, against the frame on screen
  const off = () => page.evaluate((id) => {
    const { app } = (window as any).__pjx, p = app.actions.activeProjectors().find((x: any) => x.id === id), cam = app.vp.camera, b = app.vp.pad.getBoundingClientRect(), f = document.querySelector('.cam-frame')?.getBoundingClientRect();
    if (!f || Math.abs(b.right - document.querySelector('.viewport-wrap')!.getBoundingClientRect().right) > 1) return 1e9; // not drawn yet, or the window still settling
    const w = 10 / p.throwRatio, h = w * p.resY / p.resX;
    return Math.max(...[-0.5, 0.5].flatMap((x) => [-0.5, 0.5].flatMap((y) => {
      const v = cam.position.clone().set((x + p.shiftH / 100) * w, (y + p.shiftV / 100) * h, -10).applyMatrix4(cam.matrixWorld).project(cam);
      return [Math.abs(b.left + (v.x + 1) / 2 * b.width - (f.left + (x + 0.5) * f.width)), Math.abs(b.top + (1 - v.y) / 2 * b.height - (f.top + (0.5 - y) * f.height))];
    })));
  }, id);
  const fits = async () => {
    await expect.poll(off).toBeLessThan(2);
    await expect.poll(() => page.evaluate(() => { // the whole frame inside the view, once the window has settled
      const f = document.querySelector('.cam-frame')!.getBoundingClientRect(), w = document.querySelector('.viewport-wrap')!.getBoundingClientRect();
      return { shape: +(f.width / f.height).toFixed(1), inside: f.left >= w.left - 1 && f.top >= w.top - 1 && f.right <= w.right + 1 && f.bottom <= w.bottom + 1 };
    })).toEqual({ shape: 1.6, inside: true });
  };
  await fits();
  for (const size of [{ width: 1366, height: 1024 }, { width: 1024, height: 1366 }, { width: 1900, height: 700 }]) { await page.setViewportSize(size); await fits(); }
  await page.evaluate((id) => { const { vp } = (window as any).__pjx.app; vp.setLayout('two'); vp.setView({ lens: id }); }, id);
  await fits();
});
