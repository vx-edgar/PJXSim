import { test, expect } from '@playwright/test';
import { freshPreset } from './helpers';

// 16 projectors: dragging one redraws only its own shadow layer; the others catch up when the drag stops.
test('dragging one of 16 projectors redraws one shadow layer per frame, all of them after it stops', async ({ page }) => {
  await freshPreset(page);
  const r = await page.evaluate(async () => {
    const { app } = (window as any).__pjx;
    for (let i = 0; i < 14; i++) app.actions.addProjector();
    app.store.commit('spread', (d: any) => d.projectors.forEach((p: any, i: number) => { p.position = [-8 + i, 1.5, 8]; }));
    await new Promise((res) => setTimeout(res, 800));
    const R = app.vp.renderer, orig = R.render.bind(R);
    let layers = 0;
    R.render = (s: any, c: any) => { if (R.getRenderTarget()) layers++; orig(s, c); };
    const frame = () => new Promise((res) => requestAnimationFrame(() => res(null)));
    for (let i = 0; i < 10; i++) { app.store.commit('Move', (d: any) => { d.projectors[0].position[0] += 0.05; }, { merge: 'perf' }); await frame(); await frame(); }
    const during = layers;
    await new Promise((res) => setTimeout(res, 600));
    return { during, after: layers - during };
  });
  expect(r.during).toBeLessThanOrEqual(10 * 2); // one layer per drag step (plus the odd extra frame)
  expect(r.after).toBeGreaterThanOrEqual(16); // the full redraw once it stops
});

test('after a drag stops, the picture equals a full redraw', async ({ page }) => {
  await freshPreset(page);
  await page.evaluate(async () => {
    const { app } = (window as any).__pjx;
    app.store.commit('box', (d: any) => { d.projectors[1].position = [d.projectors[0].position[0] + 0.3, d.projectors[0].position[1], d.projectors[0].position[2] - 0.6]; });
    for (let i = 0; i < 6; i++) { app.store.commit('Move', (d: any) => { d.projectors[1].position[0] -= 0.1; }, { merge: 'perf' }); await new Promise((r) => requestAnimationFrame(r)); }
  });
  await page.waitForTimeout(800);
  const settled = await page.locator('.viewport canvas').screenshot();
  await page.evaluate(() => (window as any).__pjx.app.vp.sync.resync());
  await page.waitForTimeout(800);
  expect(await page.locator('.viewport canvas').screenshot()).toEqual(settled);
});

test('Proxy draws library projectors as a plain box and lens of the same size', async ({ page }) => {
  await freshPreset(page);
  const look = () => page.evaluate(() => {
    const { app } = (window as any).__pjx;
    const [, g] = app.vp.sync.exportRoots().projectors[0];
    const { box, lens, solid } = g.userData;
    const tris = (geo: any) => (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
    box.geometry.computeBoundingBox();
    const s = box.geometry.boundingBox.max.clone().sub(box.geometry.boundingBox.min).toArray().map((v: number) => +v.toFixed(3));
    return { tris: tris(box.geometry) + tris(lens.geometry), shadow: tris(solid.geometry), size: s, hw: !!app.store.project.value.projectors[0].hardware };
  });
  const real = await look();
  expect(real.hw).toBe(true);
  await page.getByRole('button', { name: 'Proxy' }).click();
  await page.waitForTimeout(200);
  const proxy = await look();
  expect(proxy.tris).toBeLessThan(200);
  expect(proxy.shadow).toBeLessThan(200);
  expect(proxy.tris).toBeLessThan(real.tris);
  expect(proxy.size).toEqual(real.size); // same footprint as the real case
  await page.getByRole('button', { name: 'Proxy' }).click();
  await page.waitForTimeout(200);
  expect((await look()).tris).toBe(real.tris);
});

test('Wire draws projector bodies and lenses as wireframe too', async ({ page }) => {
  await freshPreset(page);
  const wire = () => page.evaluate(() => {
    const [, g] = (window as any).__pjx.app.vp.sync.exportRoots().projectors[0];
    return [g.userData.box.material.wireframe, g.userData.lens.material.wireframe];
  });
  expect(await wire()).toEqual([false, false]);
  await page.getByRole('button', { name: 'Wireframe' }).click();
  await page.waitForTimeout(200);
  expect(await wire()).toEqual([true, true]);
});

test('middle drag pans the view', async ({ page }) => {
  await freshPreset(page);
  const b = (await page.locator('.viewport canvas').boundingBox())!;
  const target = () => page.evaluate(() => (window as any).__pjx.app.vp.orbit.target.toArray().map((v: number) => +v.toFixed(3)));
  const before = await target();
  await page.mouse.move(b.x + b.width * 0.6, b.y + b.height * 0.6);
  await page.mouse.down({ button: 'middle' });
  await page.mouse.move(b.x + b.width * 0.4, b.y + b.height * 0.5, { steps: 8 });
  await page.mouse.up({ button: 'middle' });
  await page.waitForTimeout(300);
  expect(await target()).not.toEqual(before);
});
