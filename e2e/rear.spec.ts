// Rear projection: the image shows on the side away from the projector, the right way round, on both renderers.
import { test, expect, type Page } from '@playwright/test';
import { freshPreset } from './helpers';

// Brightness of the left and right part of a 2 m wide patch of the wall, seen from z metres in front (or behind).
const seen = (page: Page, z: number) => page.evaluate(async (z) => {
  const { app } = (window as any).__pjx;
  const img = new Image(); img.src = app.vp.snapshot({ kind: 'persp', name: 'x', position: [0, 1.5, z], target: [0, 1.5, 0], up: [0, 1, 0], zoom: 1, mode: 'coverage' }, 400, 300); await img.decode();
  const c = document.createElement('canvas'); c.width = 400; c.height = 300; const g = c.getContext('2d')!; g.drawImage(img, 0, 0);
  const of = (x: number) => { const d = g.getImageData(x, 140, 20, 20).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return s / (d.length / 4); };
  return { left: of(130), right: of(250) };
}, z);

for (const renderer of ['webgl', 'webgpu']) test(`Rear shows the image on the far side, the right way round (${renderer})`, async ({ browser }, info) => {
  test.skip(info.project.name !== 'chromium', 'picks its own renderer');
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage(), errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript((r) => { localStorage.setItem('pjx:forceWebGL', '1'); localStorage.setItem('pjx:defaults', JSON.stringify({ renderer: r })); }, renderer);
  await freshPreset(page);
  await page.evaluate(() => {
    const a = (window as any).__pjx.app;
    a.store.commit('one projector', (d: any) => {
      d.projectors = [Object.assign(d.projectors[0], { position: [0, 1.5, 8], pan: 0, tilt: 0, roll: 0, shiftH: 0, shiftV: 0, throwRatio: 2, pattern: 'bars' })]; // white on its left, black on its right
      delete d.projectors[0].aimLock;
    });
    a.actions.select([a.store.project.value.surfaces[0].id]);
  });
  const side = page.locator('.inspector').getByRole('radiogroup', { name: 'Projection', exact: true });
  await expect(side.getByRole('radio', { name: 'Front' })).toHaveAttribute('aria-checked', 'true');
  const front = await seen(page, 5), behind = await seen(page, -5);
  expect(front.left).toBeGreaterThan(front.right + 60);
  expect(Math.abs(behind.left - behind.right)).toBeLessThan(6); // plain

  await side.getByRole('radio', { name: 'Rear' }).click();
  const far = await seen(page, -5), near = await seen(page, 5);
  expect(far.left).toBeGreaterThan(far.right + 60); // reads as it did from the front
  expect(near.right).toBeGreaterThan(near.left + 10); // faint and mirrored on the projector's own side
  expect(near.right).toBeLessThan(far.left * 0.8);
  // the surface's own content reads the same from the audience's side as it does on a front screen
  await page.evaluate(() => { const a = (window as any).__pjx.app; a.store.commit('content', (d: any) => { d.projectors[0].pattern = 'surface'; d.surfaces[0].pattern = 'bars'; }); });
  await page.waitForTimeout(300);
  const own = await seen(page, -5);
  await side.getByRole('radio', { name: 'Front' }).click();
  await page.waitForTimeout(300);
  const usual = await seen(page, 5);
  expect(Math.abs(usual.left - usual.right)).toBeGreaterThan(60);
  expect(Math.abs(own.left - usual.left)).toBeLessThan(6); expect(Math.abs(own.right - usual.right)).toBeLessThan(6);
  expect(await page.evaluate(() => 'rear' in (window as any).__pjx.app.store.project.value.surfaces[0])).toBe(false);
  expect(errors.filter((e) => /shader|WebGL|GL_|TSL/i.test(e))).toEqual([]);
});
