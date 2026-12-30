// Shadows on / off: the stripes where the light is blocked. Light never shows there, on or off; reports keep the stripes.
import { test, expect, type Page } from '@playwright/test';
import { freshPreset } from './helpers';

// The stage from one place, small, in the view or as a report picture; how many points of two of them differ.
const look = (page: Page, how: 'view' | 'report') => page.evaluate(async (how) => {
  const { vp } = (window as any).__pjx.app, v = { kind: 'persp', mode: 'coverage', position: [9, 4, 9], target: [0, 2, 0], up: [0, 1, 0], zoom: 1 };
  vp.applyView(v); await new Promise((r) => setTimeout(r, 900));
  const im = new Image(); im.src = how === 'view' ? vp.screenshot() : vp.snapshot(v, 1200, 800); await im.decode();
  const k = Object.assign(document.createElement('canvas'), { width: 120, height: 80 }), g = k.getContext('2d')!; g.drawImage(im, 0, 0, 120, 80);
  return [...g.getImageData(0, 0, 120, 80).data];
}, how);
const differ = (a: number[], b: number[]) => a.filter((v, i) => i % 4 === 1 && Math.abs(v - b[i]) > 20).length; // by green

for (const renderer of ['webgl', 'webgpu']) test(`Shadows only adds the stripes: blocked light shows neither way, reports keep them, off again in the next project (${renderer})`, async ({ page }, info) => {
  test.skip(info.project.name === 'webgpu' && renderer === 'webgl');
  await page.addInitScript((r) => { localStorage.setItem('pjx:forceWebGL', '1'); localStorage.setItem('pjx:defaults', JSON.stringify({ units: 'm', unitsRev: 1, renderer: r })); }, renderer);
  await freshPreset(page);
  const button = page.getByRole('button', { name: 'Shadows', exact: true }), key = page.locator('.legend').getByText('shadow', { exact: true });
  await expect(button).toHaveAttribute('aria-pressed', 'false'); await expect(key).toHaveCount(0); // off until asked for
  await button.click();
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.store.commit('One', (d: any) => { d.projectors = [d.projectors[0]]; d.surfaces = [d.surfaces[0]]; }); });
  const open = await look(page, 'view');
  await page.evaluate(() => { // a wide board close in front of the lens: most of its image is blocked
    const { app } = (window as any).__pjx;
    app.store.commit('Board', (d: any) => { const p = d.projectors[0]; d.surfaces.push({ id: 'B', name: 'Board', kind: 'box', visible: true, position: [p.position[0], 0, p.position[2] / 2], rotation: [0, 0, 0], params: { width: 1, height: 6, depth: 0.1 } }); });
  });
  const on = await look(page, 'view'), report = await look(page, 'report');
  await expect(key).toBeVisible();

  await button.click();
  await expect(key).toHaveCount(0);
  const off = await look(page, 'view');
  expect(differ(off, open)).toBeGreaterThan(100); // no light behind the board
  expect(differ(off, on)).toBeGreaterThan(50); // only the stripes went
  expect(differ(await look(page, 'report'), report)).toBeLessThan(10); // the report's picture keeps its stripes

  await button.click();
  await expect(key).toBeVisible();
  expect(differ(await look(page, 'view'), on)).toBeLessThan(10);

  await page.evaluate(() => { const { store } = (window as any).__pjx.app; store.load({ ...store.project.value, id: 'next' }); });
  await expect(button).toHaveAttribute('aria-pressed', 'false');
});
