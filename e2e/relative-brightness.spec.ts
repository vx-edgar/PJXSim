// Coverage: the closer or stronger projector is drawn brighter, by its share of the brightest one's lux.
import { test, expect } from '@playwright/test';

test('a projector twice as far, or with a quarter of the lumens, is dimmer in Coverage and in its test pattern', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Empty project' }).click();
  await page.waitForFunction(() => !!(window as any).__pjx);
  const seen = await page.evaluate(async () => {
    const { app } = (window as any).__pjx;
    app.actions.addSurface('wall'); for (let i = 0; i < 3; i++) app.actions.addProjector();
    // same model and throw ratio: 5 m, 10 m, and 5 m with a quarter of the lumens
    app.store.commit('Place', (d: any) => {
      Object.assign(d.surfaces[0], { position: [0, 0, 0], rotation: [0, 0, 0], params: { ...d.surfaces[0].params, width: 30, height: 8 } });
      [[-10, 5, 20000], [0, 10, 20000], [10, 5, 5000]].forEach(([x, z, lumens], i) => Object.assign(d.projectors[i], { position: [x, 4, z], pan: 0, tilt: 0, roll: 0, shiftH: 0, shiftV: 0, throwRatio: 1, lumens }));
    });
    // light level (linear) on the wall just right of each image's centre, clear of the +
    const levels = async () => {
      const out: number[] = [];
      for (const x of [-9, 1, 11]) {
        const img = new Image(); img.src = app.vp.snapshot({ kind: 'persp', name: 'x', position: [x, 4.5, 3], target: [x, 4.5, 0], up: [0, 1, 0], zoom: 1, mode: 'coverage' }, 100, 100); await img.decode();
        const c = document.createElement('canvas'); c.width = c.height = 1; const g = c.getContext('2d')!; g.drawImage(img, 50, 50, 1, 1, 0, 0, 1, 1);
        const [r, gr, b] = [...g.getImageData(0, 0, 1, 1).data].map((v) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
        out.push(0.2126 * r + 0.7152 * gr + 0.0722 * b);
      }
      return out;
    };
    const look = await levels();
    app.store.commit('White', (d: any) => { for (const x of d.projectors) x.pattern = 'white'; });
    const white = await levels();
    app.store.commit('Alone', (d: any) => { d.projectors[0].lumens = 5000; }); // the reference follows: now 320, 320 and 320 lx
    return { look, white, even: await levels() };
  });
  const [near, far, weak] = seen.white;
  expect(far / near, JSON.stringify(seen)).toBeCloseTo(0.25, 1); expect(weak / near).toBeCloseTo(0.25, 1);
  expect(seen.look[1], JSON.stringify(seen)).toBeLessThan(seen.look[0] * 0.5); expect(seen.look[2]).toBeLessThan(seen.look[0] * 0.5);
  for (const v of seen.even) expect(Math.abs(v - seen.even[0]), JSON.stringify(seen)).toBeLessThan(0.05);
});
