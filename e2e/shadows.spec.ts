// Shadows on / off: a viewing aid. Off lets the light through and gives the shadow maps' memory back; reports keep the shadows.
import { test, expect, type Page } from '@playwright/test';
import { freshPreset } from './helpers';

// The stage from one place, small, in the view or as a report picture; how many points of two of them differ; and the size of the shadow maps in use.
const look = (page: Page, how: 'view' | 'report') => page.evaluate(async (how) => {
  const { vp } = (window as any).__pjx.app, v = { kind: 'persp', mode: 'coverage', position: [9, 4, 9], target: [0, 2, 0], up: [0, 1, 0], zoom: 1 };
  vp.applyView(v); await new Promise((r) => setTimeout(r, 900));
  const im = new Image(); im.src = how === 'view' ? vp.screenshot() : vp.snapshot(v, 1200, 800); await im.decode();
  const k = Object.assign(document.createElement('canvas'), { width: 120, height: 80 }), g = k.getContext('2d')!; g.drawImage(im, 0, 0, 120, 80);
  return [...g.getImageData(0, 0, 120, 80).data];
}, how);
const differ = (a: number[], b: number[]) => a.filter((v, i) => i % 4 === 1 && Math.abs(v - b[i]) > 20).length; // by green: the light has some, the shadow little
const map = (page: Page) => page.evaluate(() => (window as any).__pjx.app.vp.sync.shadowSize());

test('Shadows off lets the light through, frees the maps, leaves reports alone, and is on again in the next project', async ({ page }) => {
  await freshPreset(page);
  const button = page.getByRole('button', { name: 'Shadows', exact: true }), note = page.locator('.legend').getByText('Shadows off');
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  await page.evaluate(() => { // a wide board close in front of the first lens: most of its image is shadow
    const { app } = (window as any).__pjx;
    app.store.commit('Board', (d: any) => { const p = d.projectors[0]; d.projectors = [p]; d.surfaces = [d.surfaces[0], { id: 'B', name: 'Board', kind: 'box', visible: true, position: [p.position[0], 0, p.position[2] / 2], rotation: [0, 0, 0], params: { width: 1, height: 6, depth: 0.1 } }]; });
  });
  const on = await look(page, 'view'), report = await look(page, 'report');
  expect(await map(page)).toBe(1024);

  await button.click();
  await expect(note).toBeVisible();
  const off = await look(page, 'view');
  expect(differ(off, on)).toBeGreaterThan(100);
  expect(await map(page)).toBe(1);
  expect(differ(await look(page, 'report'), report)).toBeLessThan(10); // the report's picture keeps its shadows
  await expect.poll(() => map(page)).toBe(1); // and hands the memory back

  await button.click();
  await expect(note).toHaveCount(0);
  expect(differ(await look(page, 'view'), on)).toBeLessThan(10);

  await button.click();
  await page.evaluate(() => { const { store } = (window as any).__pjx.app; store.load({ ...store.project.value, id: 'next' }); });
  await expect(button).toHaveAttribute('aria-pressed', 'true');
});
