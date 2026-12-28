// Big models: a light copy is drawn while something moves, the full one once it stops (src/scene/light-model.ts).
import { test, expect, type Page } from '@playwright/test';
import { freshPreset } from './helpers';

// A stage with one bumpy wall of about 20,000 triangles in `parts` pieces, in front of the preset's projectors.
async function bigWall(page: Page, parts = 1, extra: Record<string, unknown> = {}) {
  await freshPreset(page);
  await page.evaluate(async ({ parts, extra }) => {
    const { app } = (window as any).__pjx, N = 100, out: string[] = []; let at = 1;
    const p = (i: number, j: number) => { const x = i / N * 6 - 3, y = j / N * 4; return [x, y, 0.15 * Math.sin(x * 3) * Math.sin(y * 3) + (Math.abs(x) < 0.7 && y > 1 && y < 2.4 ? 0.6 : 0)]; };
    for (let part = 0; part < parts; part++) {
      const lo = Math.round(part * N / parts), hi = Math.round((part + 1) * N / parts), w = hi - lo + 1;
      out.push(`o part${part}`);
      for (let j = 0; j <= N; j++) for (let i = lo; i <= hi; i++) { out.push(`v ${p(i, j).join(' ')}`, `vt ${i / N} ${j / N}`); }
      for (let j = 0; j < N; j++) for (let i = 0; i < w - 1; i++) { const a = at + j * w + i, f = (...q: number[]) => out.push(`f ${q.map((x) => `${x}/${x}`).join(' ')}`); f(a, a + 1, a + w + 1); f(a, a + w + 1, a + w); }
      at += w * (N + 1);
    }
    app.store.commit('wall', (d: any) => {
      d.assets.wall = { format: 'obj', fileName: 'wall.obj', data: btoa(out.join('\n')) };
      d.surfaces = [{ id: 'W', name: 'Wall', kind: 'model', visible: true, position: [0, 0, 0], rotation: [0, 0, 0], params: {}, model: { assetId: 'wall', units: 'm', upAxis: 'y' }, ...extra },
        { id: 'P', name: 'Plan', kind: 'floor', visible: true, position: [0, 0, 0], rotation: [0, 0, 0], params: { width: 12, depth: 8 } }];
    });
    await app.vp.sync.whenLoaded(); app.actions.select([]); app.vp.frame();
    while (!app.vp.sync.lightCopies()) await new Promise((r) => setTimeout(r, 30));
  }, { parts, extra });
  await page.waitForTimeout(1500);
}
// Counts what each drawing of the view and of the shadow maps holds.
const watch = (page: Page) => page.evaluate(() => {
  const R = (window as any).__pjx.app.vp.renderer, was = R.render.bind(R), seen = (window as any).SEEN = { view: [] as number[], maps: [] as number[] };
  R.render = (s: any, c: any) => {
    const n = () => R.info.render.triangles, had = R.isWebGPURenderer ? n() : 0; was(s, c); // the WebGPU renderer adds up over a frame
    const t = R.getRenderTarget(); if (!t || t.width === 1024 || t.width === 512) seen[t ? 'maps' : 'view'].push(n() >= had ? n() - had : n());
  };
});
const seen = (page: Page) => page.evaluate(() => (window as any).SEEN as { view: number[]; maps: number[] });
const shot = (page: Page) => page.locator('.viewport canvas').screenshot();

test('moving a big model draws its light copy, stopping brings back the very same picture', async ({ page }) => {
  await bigWall(page);
  const before = await shot(page);
  await watch(page);
  const during = await page.evaluate(async () => {
    const { app } = (window as any).__pjx, S = (window as any).SEEN;
    for (let i = 0; i < 12; i++) { app.store.commit('Move', (d: any) => { d.surfaces[0].position[0] += i < 6 ? 0.1 : -0.1; }, { merge: 'big' }); await new Promise((r) => requestAnimationFrame(r)); await new Promise((r) => requestAnimationFrame(r)); }
    app.store.commit('Move', (d: any) => { d.surfaces[0].position[0] = 0; }, { merge: 'big' });
    return { view: [...S.view], maps: [...S.maps] };
  });
  expect(during.view.length).toBeGreaterThan(3);
  expect(Math.max(...during.maps)).toBeLessThan(8000); // of 20,000 in the full wall, and the projectors' cases
  await page.waitForTimeout(1200);
  const after = await seen(page);
  expect(after.view.at(-1)! - Math.min(...during.view)).toBeGreaterThan(12000);
  expect(after.maps.at(-1)!).toBeGreaterThan(19000);
  expect(await shot(page)).toEqual(before);
});

test('Simplify off: a big model stays in full while it moves', async ({ page }) => {
  await bigWall(page);
  await page.getByRole('button', { name: 'Simplify', exact: true }).click(); await page.waitForTimeout(600);
  await watch(page);
  const view = await page.evaluate(async () => {
    const { app } = (window as any).__pjx, S = (window as any).SEEN;
    for (let i = 0; i < 4; i++) { const n = S.view.length; app.store.commit('Move', (d: any) => { d.surfaces[0].position[0] += 0.1; }, { merge: 'big' }); do await new Promise((r) => requestAnimationFrame(r)); while (S.view.length === n); }
    return S.view as number[];
  });
  expect(Math.min(...view)).toBeGreaterThan(19000);
});

test('orbiting draws the light copy with its selection colour, and never while a picture is taken', async ({ page }) => {
  await bigWall(page);
  await page.evaluate(() => (window as any).__pjx.app.actions.select(['W']));
  await page.waitForTimeout(600);
  await watch(page);
  const b = (await page.locator('.viewport canvas').boundingBox())!, x = b.x + b.width / 2, y = b.y + b.height * 0.85;
  await page.mouse.move(x, y); await page.mouse.down({ button: 'right' });
  for (let i = 1; i <= 6; i++) { await page.mouse.move(x + i * 12, y); await page.evaluate(() => new Promise((r) => requestAnimationFrame(r))); }
  const moving = (await seen(page)).view.slice();
  const tint = await page.evaluate(() => {
    const { vp } = (window as any).__pjx.app, at = (window as any).SEEN.view.length; vp.screenshot();
    return (window as any).SEEN.view[at];
  });
  await page.mouse.up({ button: 'right' });
  expect(Math.min(...moving)).toBeLessThan(tint - 24000); // the wall and its colour, both light
  await page.waitForTimeout(1200);
  expect((await seen(page)).view.at(-1)).toBeGreaterThan(tint - 4000);
});

test('the "+" and the figures come from the full model, in many parts too', async ({ page }) => {
  await bigWall(page, 40);
  const r = await page.evaluate(async () => {
    const { app, THREE, computeStats } = (window as any).__pjx, { sync } = app.vp, id = app.store.project.value.projectors[0].id;
    const steps: number[] = [];
    for (let i = 0; i < 8; i++) {
      app.store.commit('Move', (d: any) => { d.surfaces[0].position[2] += 0.05; }, { merge: 'big' });
      const c = sync.centreOf(id), p = app.actions.activeProjectors()[0], meshes: any[] = [];
      sync.objectFor('W').traverse((o: any) => { if (o.isMesh) meshes.push(o); }); // one by one, past the quick list
      const rc = new THREE.Raycaster(new THREE.Vector3(...p.position), new THREE.Vector3(...c.point).sub(new THREE.Vector3(...p.position)).normalize());
      const hits: any[] = []; for (const m of meshes) m.raycast(rc, hits);
      steps.push(Math.abs(Math.min(...hits.map((h) => h.distance)) - c.distance));
      await new Promise((res) => requestAnimationFrame(res));
    }
    app.store.commit('Move', (d: any) => { d.surfaces[0].position[2] = 0; }, { merge: 'big' });
    await new Promise((res) => setTimeout(res, 800));
    const live = (await computeStats()).stats, asked = (await computeStats(['P', 'W'])).stats;
    return { off: Math.max(...steps), live: [live.coveredPct, live.lux.avg, live.pixelMm.avg], asked: [asked.coveredPct, asked.lux.avg, asked.pixelMm.avg] };
  });
  expect(r.off).toBeLessThan(1e-3);
  r.live.forEach((v, i) => expect(v).toBeCloseTo(r.asked[i], 3));
  expect(r.live[0]).toBeGreaterThan(5);
});

test('content and X-ray stay on a big model while it moves', async ({ page }) => {
  await bigWall(page, 1, { pattern: 'uv-colour' });
  const look = () => page.evaluate(async () => { // the share of the view's pixels that the last moving frame drew light on the wall
    const { app } = (window as any).__pjx, R = app.vp.renderer;
    app.vp.sync.setLight(true); R.render(app.vp.scene, app.vp.camera); const l = R.domElement.toDataURL();
    app.vp.sync.setLight(false); R.render(app.vp.scene, app.vp.camera); const f = R.domElement.toDataURL();
    const px = async (u: string) => { const i = new Image(); i.src = u; await i.decode(); const c = document.createElement('canvas'); c.width = 300; c.height = 200; const x = c.getContext('2d')!; x.drawImage(i, 0, 0, 300, 200); return x.getImageData(0, 0, 300, 200).data; };
    const a = await px(l), b = await px(f); let far = 0;
    for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 90) far++;
    return { off: far / (a.length / 4), same: l === f };
  });
  await page.evaluate(() => (window as any).__pjx.app.store.commit('show it', (d: any) => { d.projectors.forEach((p: any) => { p.pattern = 'surface'; }); }));
  await page.waitForTimeout(800);
  const content = await look();
  expect(content.same).toBe(false); expect(content.off).toBeLessThan(0.05);
  await page.evaluate(() => { (window as any).__pjx.app.vp.applyView({ ...(window as any).__pjx.app.vp.currentView(), look: { ...(window as any).__pjx.app.vp.currentView().look, wire: true } }); });
  await page.waitForTimeout(800);
  expect((await look()).off).toBeLessThan(0.12);
});

test('a share preview, opened from disk, moves its big model as a light copy too', async ({ page, browser }, info) => {
  await bigWall(page);
  await page.getByRole('button', { name: 'Share preview' }).click();
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 50_000 }), page.getByRole('button', { name: 'Save the file' }).click()]);
  const file = info.outputPath('show.html'); await d.saveAs(file);
  const context = await browser.newContext({ offline: true, viewport: { width: 1000, height: 700 } }), show = await context.newPage(), bad: string[] = [];
  show.on('pageerror', (e) => bad.push(e.message)); show.on('console', (m) => { if (m.type() === 'warning' && m.text().includes('light copy')) bad.push(m.text()); });
  await show.goto(`file://${file}`);
  await show.waitForFunction(() => (window as any).__viewer?.vp.sync.lightCopies() === 1, null, { timeout: 40_000 });
  expect(bad).toEqual([]);
  await context.close();
});
