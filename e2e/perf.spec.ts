import { test, expect } from '@playwright/test';
import { freshPreset } from './helpers';

// 16 projectors: dragging one redraws only its own shadow layer; the others catch up when the drag stops.
test('dragging one of 16 projectors redraws one shadow layer per frame, all of them after it stops', async ({ page }) => {
  await freshPreset(page);
  const r = await page.evaluate(async () => {
    const { app } = (window as any).__pjx;
    for (let i = 0; i < 14; i++) app.actions.addProjector();
    app.store.commit('spread', (d: any) => d.projectors.forEach((p: any, i: number) => { p.position = [-8 + i, 1.5, 8]; }));
    await app.vp.sync.whenDrawn(); await new Promise((res) => setTimeout(res, 800)); // a 3D shape that arrives during the drag redraws every layer
    const R = app.vp.renderer, orig = R.render.bind(R);
    let layers = 0; // of the shadow maps, not the small picture of the outline
    R.render = (s: any, c: any) => { if (R.getRenderTarget()?.depth > 1) layers++; orig(s, c); };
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

test('Boxy draws library projectors as a plain box and lens of the same size', async ({ page }) => {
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
  await page.evaluate(() => (window as any).__pjx.app.vp.sync.whenDrawn());
  const real = await look();
  expect(real.hw).toBe(true);
  await page.getByRole('button', { name: 'Boxy' }).click();
  await page.waitForTimeout(200);
  const proxy = await look();
  expect(proxy.tris).toBeLessThan(200);
  expect(proxy.shadow).toBeLessThan(200);
  expect(proxy.tris).toBeLessThan(real.tris);
  expect(proxy.size).toEqual(real.size); // same footprint as the real case
  await page.getByRole('button', { name: 'Boxy' }).click();
  await page.waitForTimeout(200);
  expect((await look()).tris).toBe(real.tris);
});

test('X-ray draws projector bodies and lenses as lines too', async ({ page }) => {
  await freshPreset(page);
  const wire = () => page.evaluate(() => {
    const [, g] = (window as any).__pjx.app.vp.sync.exportRoots().projectors[0];
    return [g.userData.box.material.wireframe, g.userData.lens.material.wireframe];
  });
  expect(await wire()).toEqual([false, false]);
  await page.getByRole('button', { name: 'X-ray' }).click();
  await page.waitForTimeout(200);
  expect(await wire()).toEqual([true, true]);
  // surfaces turn see-through, with their edges, and back
  const xray = () => page.evaluate(() => { const out: any[] = []; (window as any).__pjx.app.vp.sync.surfaceRoots()[0].traverse((m: any) => { if (m.isMesh) out.push([m.material.transparent, m.material.depthWrite, !!m.userData.edges?.visible]); }); return out[0]; });
  expect(await xray()).toEqual([true, false, true]);
  await page.getByRole('button', { name: 'X-ray' }).click();
  await page.waitForTimeout(200);
  expect(await xray()).toEqual([false, true, false]);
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

// Moving a model redraws only the shadow maps of projectors that can see it, and the picture stays exactly right.
test('moving a small surface redraws only the projectors that see it', async ({ page }) => {
  await freshPreset(page);
  const r = await page.evaluate(async () => {
    const { app } = (window as any).__pjx;
    for (let i = 0; i < 6; i++) app.actions.addProjector();
    app.store.commit('spread', (d: any) => {
      d.projectors.forEach((p: any, i: number) => { Object.assign(p, { position: [i * 20, 1.5, 8], pan: 0, tilt: 0, roll: 0 }); });
      d.surfaces.push({ id: 'probe-wall', name: 'Probe', kind: 'wall', visible: true, params: { width: 1, height: 1 }, position: [40, 1, 4], rotation: [0, 0, 0] });
    });
    await new Promise((res) => setTimeout(res, 1500));
    const R = app.vp.renderer, orig = R.render.bind(R), sync = app.vp.sync;
    let layers = 0; // of the shadow maps, not the small picture of the outline
    R.render = (s: any, c: any) => { if (R.getRenderTarget()?.depth > 1) layers++; orig(s, c); };
    app.store.commit('Move', (d: any) => { d.surfaces.find((s: any) => s.id === 'probe-wall').position[0] += 0.1; });
    sync.beforeRender(null);
    const n = layers; R.render = orig;
    return n;
  });
  expect(r).toBe(1);
  await page.waitForTimeout(1000);
  const shot = () => page.evaluate(() => (window as any).__pjx.app.vp.screenshot());
  const after = await shot();
  await page.evaluate(() => (window as any).__pjx.app.vp.sync.resync());
  expect(await shot()).toBe(after);
});

test('passing the mouse over the view does not redraw it', async ({ page }) => {
  await freshPreset(page);
  await page.waitForTimeout(1500);
  const b = (await page.locator('.viewport canvas').boundingBox())!;
  await page.evaluate(() => {
    const R = (window as any).__pjx.app.vp.renderer, orig = R.render.bind(R); (window as any).draws = 0;
    R.render = (s: any, c: any) => { if (!R.getRenderTarget()) (window as any).draws++; orig(s, c); };
  });
  const t = Date.now();
  for (let i = 0; i < 40; i++) { await page.mouse.move(b.x + 40 + i * 3, b.y + b.height - 60); await page.waitForTimeout(25); }
  const draws = await page.evaluate(() => (window as any).draws);
  expect(draws).toBeLessThanOrEqual(Math.ceil((Date.now() - t) / 500) + 2); // the twice-a-second safety redraw only
});

// They used to step only with the twice-a-second safety redraw.
test('animated test patterns keep moving by themselves, and the view rests without one', async ({ page }) => {
  await freshPreset(page);
  const moves = (projector: string, surface?: string, mode = 'coverage') => page.evaluate(async ([projector, surface, mode]) => {
    const { app } = (window as any).__pjx;
    app.store.commit('Pattern', (d: any) => { d.settings.mode = mode; d.projectors.forEach((p: any) => { p.pattern = projector; }); d.surfaces.forEach((s: any) => { s.pattern = surface; }); });
    await new Promise((res) => setTimeout(res, 1000));
    const R = app.vp.renderer, orig = R.render.bind(R); let n = 0;
    R.render = (s: any, c: any) => { if (!R.getRenderTarget()) n++; orig(s, c); };
    for (let i = 0; i < 60 && n < 4; i++) await new Promise((res) => setTimeout(res, 100));
    R.render = orig;
    return n >= 4;
  }, [projector, surface, mode] as const);
  // SwiftShader draws slowly: 4 pictures in 6 seconds is moving; at rest there is one in ten seconds
  expect(await moves('scan')).toBe(true);
  expect(await moves('radar')).toBe(true);
  expect(await moves('surface', 'diagonal')).toBe(true);
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.addSurface('dome'); });
  expect(await moves('globe-sweep')).toBe(true);
  expect(await moves('surface', 'globe-wave')).toBe(true);
  expect(await moves('globe-degrees')).toBe(false);
  expect(await moves('surface', 'grid')).toBe(false);
  expect(await moves('scan', undefined, 'brightness')).toBe(false);
});

test('a new edit ends the running surface stats, and the newest edit gets its figures', async ({ page }) => {
  await freshPreset(page);
  const r = await page.evaluate(async () => {
    const { app, computeStats } = (window as any).__pjx;
    for (let i = 0; i < 6; i++) app.actions.addProjector();
    const first = computeStats();
    await new Promise((res) => setTimeout(res, 30));
    app.store.commit('Lumens', (d: any) => { d.projectors[0].lumens += 100; });
    return { first: await first === undefined, second: (await computeStats()).stats.lux.avg };
  });
  expect(r.first).toBe(true);
  expect(r.second).toBeGreaterThan(0);
});

test('plain bodies while moving: boxes during an orbit, the real models once still', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('pjx:defaults', JSON.stringify({ ...JSON.parse(localStorage.getItem('pjx:defaults') ?? '{}'), quickBodies: true })));
  await freshPreset(page);
  await page.waitForTimeout(1000);
  const look = () => page.evaluate(() => {
    const [, g] = (window as any).__pjx.app.vp.sync.exportRoots().projectors[0], n = (geo: any) => (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
    return { body: n(g.userData.box.geometry), shadow: n(g.userData.solid.geometry) };
  });
  const real = await look();
  expect(real.body).toBeGreaterThan(200);
  const b = (await page.locator('.viewport canvas').boundingBox())!;
  await page.mouse.move(b.x + b.width * 0.6, b.y + b.height * 0.7);
  await page.mouse.down({ button: 'middle' });
  let moving = real;
  for (let i = 0; i < 20 && moving.body === real.body; i++) { await page.mouse.move(b.x + b.width * 0.6 - i * 6, b.y + b.height * 0.7); moving = await look(); }
  await page.mouse.up({ button: 'middle' });
  expect(moving.body).toBeLessThan(200);
  expect(moving.shadow).toBe(real.shadow);
  await page.waitForTimeout(1200);
  expect(await look()).toEqual(real);
});
