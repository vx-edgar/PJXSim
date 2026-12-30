// Blend: overlapping images fade into each other, so the overlap is no brighter than a single image.
import { test, expect } from '@playwright/test';
import { freshPreset, analysis } from './helpers';

test('Blend on removes the hotspot where two images overlap', async ({ page }) => {
  await freshPreset(page);
  await analysis(page, 'Brightness');
  // the screen-space point in the middle of the overlap: between the two lenses' image centres, on the wall
  const at = await page.evaluate(() => {
    const a = (window as any).__pjx.app, vp = a.vp, THREE = vp.camera.constructor.prototype; void THREE;
    const pr = a.store.project.value.projectors, x = (pr[0].position[0] + pr[1].position[0]) / 2;
    const v = vp.camera.position.clone().set(x, 2, 0).project(vp.camera), r = vp.renderer.domElement.getBoundingClientRect();
    return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height };
  });
  const together = async () => {
    await page.mouse.move(at.x + 1, at.y); await page.mouse.move(at.x, at.y);
    const t = await page.locator('.readout').innerText();
    return Number(t.match(/Together\s+(\d+) lx/)![1]);
  };
  const raw = await together();
  await page.getByRole('button', { name: 'Simulate blend' }).click();
  await page.waitForTimeout(200);
  const blended = await together();
  expect(blended).toBeLessThan(raw * 0.6); // about one image's worth instead of two
  expect(blended).toBeGreaterThan(raw * 0.4);
});

for (const renderer of ['webgl', 'webgpu']) test(`A border round the image stays whole through the blend (${renderer})`, async ({ browser }, info) => {
  test.skip(info.project.name !== 'chromium', 'picks its own renderer');
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  await page.addInitScript((r) => { localStorage.setItem('pjx:forceWebGL', '1'); localStorage.setItem('pjx:defaults', JSON.stringify({ renderer: r })); }, renderer);
  await freshPreset(page);
  // the reddest point of each half of the overlap, where the two borders stand, and the colour of its middle
  const look = async (border: boolean) => {
    await page.evaluate((border) => (window as any).__pjx.app.store.commit('x', (d: any) => {
      d.settings.blend = true;
      d.projectors.forEach((p: any) => { p.pattern = 'grid'; p.patternOptions = { border, borderColor: '#ff0000', borderWidth: 40, line: '#101010', background: '#101010' }; });
    }), border);
    await page.waitForTimeout(300);
    return page.evaluate(async () => {
      const img = new Image(); img.src = (window as any).__pjx.app.vp.snapshot({ kind: 'persp', name: 'x', position: [0, 2, 3], target: [0, 2, 0], up: [0, 1, 0], zoom: 1, mode: 'coverage' }, 800, 400); await img.decode();
      const c = document.createElement('canvas'); c.width = 800; c.height = 400; const g = c.getContext('2d')!; g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 180, 800, 1).data, red = (a: number, b: number) => { let m = 0; for (let x = a; x < b; x++) m = Math.max(m, d[x * 4] - d[x * 4 + 1]); return m; };
      return { left: red(200, 390), right: red(410, 600), middle: [...d.slice(1600, 1603)] };
    });
  };
  const without = await look(false), on = await look(true);
  expect(without.left).toBeLessThan(20); expect(without.right).toBeLessThan(20);
  expect(on.left).toBeGreaterThan(200); expect(on.right).toBeGreaterThan(200);
  expect(on.middle).toEqual(without.middle); // the picture inside keeps its blend
});
