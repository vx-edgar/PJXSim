import { expect, test } from '@playwright/test';
import { freshPreset } from './helpers';
import { rayDirection } from '../src/model/frustum';

test('warp preview: every pixel sent lands on its own spot of the content, blend, grid, and the PNG is full size', async ({ page }) => {
  await freshPreset(page);
  // two tilted projectors that overlap on a wall whose content is colour bars
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.store.commit('x', (d: any) => {
    const s = d.surfaces[0], [a, b] = d.projectors; d.surfaces = [s]; d.projectors = [a, b]; s.pattern = 'bars'; s.rotation = [0, 0, 0];
    const at = (p: any, x: number, pan: number) => Object.assign(p, { pan, tilt: -0.1, roll: 0.05, shiftH: 0, shiftV: 0, resX: 1920, resY: 1200, position: [s.position[0] + x, s.position[1] + 4, s.position[2] + 10] });
    at(a, -2, -0.15); at(b, 2, 0.15);
  }); app.vp.setView('front'); });
  await page.waitForTimeout(800);
  const id = await page.evaluate(() => { const { app } = (window as any).__pjx, x = app.store.project.value.projectors[0]; app.store.selection.value = [x.id]; return x.id; });
  await page.getByRole('button', { name: 'Warp preview…' }).click();
  const box = page.getByRole('dialog', { name: 'Warp preview' }), sent = box.getByAltText(/What .* sends out/);
  await expect(sent).toHaveJSProperty('naturalWidth', 1280, { timeout: 20_000 });
  const bars = [[255, 255, 255], [255, 255, 0], [0, 255, 255], [0, 255, 0], [255, 0, 255], [255, 0, 0], [0, 0, 255], [0, 0, 0]];
  const x0 = await page.evaluate(() => (window as any).__pjx.app.store.project.value.projectors[0]), rays: [number, number, number[]][] = [];
  for (let i = 1; i < 24; i++) for (let j = 1; j < 16; j++) rays.push([i / 24, j / 16, rayDirection(x0, i / 24, 1 - j / 16)]);
  // each pixel's ray, by the app's own probe, says which bar it lands on
  const check = () => page.evaluate(async ({ id, bars, rays }) => {
    const { app } = (window as any).__pjx, p = app.store.project.value, x = p.projectors.find((o: any) => o.id === id), s = p.surfaces[0];
    const img = document.querySelector('.warp-pics img') as HTMLImageElement; await img.decode();
    const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; const k = c.getContext('2d')!; k.drawImage(img, 0, 0);
    let good = 0, all = 0, black = 0, dim = 0, stray = 0;
    for (const [u, v, dir] of rays) {
      const hit = app.vp.probe(x.position, dir);
      const got = [...k.getImageData(Math.round(u * c.width), Math.round(v * c.height), 1, 1).data].slice(0, 3);
      if (!hit) { black++; if (Math.max(...got) > 8) stray++; continue; }
      const across = (hit.point[0] - s.position[0]) / s.params.width + 0.5, bar = across * 8;
      if (bar < 0 || bar > 8 || hit.point[1] > 3.95) continue; // the edge itself
      if (Math.abs(bar - Math.round(bar)) < 0.06 || hit.point[1] < s.position[1] + s.params.height * 0.16) continue; // on a seam, or in the ramp below the bars
      all++; const want = bars[Math.floor(bar)], top = Math.max(...got);
      if (want.every((w: number, n: number) => Math.abs((w / 255) * (Math.max(...want) ? top : 0) - got[n]) < 12)) good++;
      if (Math.max(...want) && top < 235) dim++;
    }
    return { good, all, black, dim, stray };
  }, { id, bars, rays });
  const plain = await check();
  expect(plain.all).toBeGreaterThan(80); expect(plain.black).toBeGreaterThan(5); expect(plain.stray).toBeLessThan(2); expect(plain.good).toBe(plain.all); expect(plain.dim).toBe(0);
  const change = async (group: string, name: string) => { const was = await sent.getAttribute('src'); await box.getByRole('radiogroup', { name: group }).getByRole('radio', { name }).click(); await expect(sent).not.toHaveAttribute('src', was!); };
  await change('Blend', 'On');
  const soft = await check(); expect(soft.good).toBe(soft.all); expect(soft.dim).toBeGreaterThan(5); // the right colour still, darker in the overlap
  await change('Picture', 'Grid'); await expect(box).toContainText('Squares of'); await change('Warp', 'Off');
  const [file] = await Promise.all([page.waitForEvent('download'), box.getByRole('button', { name: 'Save as PNG' }).click()]);
  const png = (await import('node:fs')).readFileSync(await file.path()); expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1920, 1200]);
  // every control explains itself, and looking changed nothing
  expect(await page.evaluate(() => { const { helpFor, controlName } = (window as any).__pjx; return [...document.querySelectorAll('.dialog.warp :is(button,select)')].filter((e) => !helpFor(e)?.known).map((e) => controlName(e).name); })).toEqual([]);
  await page.keyboard.press('Escape'); await expect(box).toHaveCount(0);
  expect(await page.evaluate(() => { const { app } = (window as any).__pjx, u = app.vp.sync.material.uniforms; return [app.store.project.value.settings.blend ?? false, app.vp.view.value, u?.uOut.value ?? -1, u?.uGrid.value ?? 0]; })).toEqual([false, 'front', -1, 0]);
});
