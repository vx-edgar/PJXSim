import { test, expect, type Page } from '@playwright/test';

const start = async (page: Page) => { await page.goto('/'); await page.waitForFunction(() => (window as any).__pjx); await page.evaluate(() => { (window as any).__pjx.overlay.value = null; }); };

test('a big view on a sharp screen draws no more pixels than a 4K picture', async ({ browser }) => {
  const page = await (await browser.newContext({ viewport: { width: 3000, height: 1700 }, deviceScaleFactor: 2 })).newPage();
  await start(page);
  const drawn = () => page.evaluate(() => { const c = (window as any).__pjx.app.vp.renderer.domElement; return { n: c.width * c.height, points: c.clientWidth * c.clientHeight }; });
  await expect.poll(async () => { const d = await drawn(); return d.n / d.points; }, { timeout: 30_000 }).toBeGreaterThan(1.2); // sharp again after the start
  expect((await drawn()).n).toBeLessThanOrEqual(3840 * 2160);
  await page.context().close();
});

test('opening another project gives back the pictures and models of the one before; undo brings a floor plan back', async ({ page }) => {
  await start(page);
  const open = (n: number) => page.evaluate(async (n) => {
    const { app } = (window as any).__pjx, c = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }), x = c.getContext('2d')!;
    x.fillStyle = '#f00'; x.fillRect(0, 0, 64, 64); const picture = c.toDataURL('image/png').split(',')[1];
    const floor = (id: string, more: object) => ({ id, name: id, kind: 'floor', visible: true, position: [0, 0, 0], rotation: [0, 0, 0], params: { width: 5, depth: 5 }, ...more });
    app.store.load({ ...app.store.project.value, id: `p${n}`, assets: { [`plan${n}`]: { format: 'image/png', fileName: 'a.png', data: picture }, [`img${n}`]: { format: 'image/png', fileName: 'b.png', data: picture } },
      surfaces: [floor('F', { plan: `plan${n}` }), floor('W', { image: `img${n}` }), floor('B', { plan: `plan${n}`, image: `img${n}` })] });
    await new Promise((r) => setTimeout(r, 900));
    return app.vp.renderer.info.memory.textures;
  }, n);
  const first = await open(1);
  for (const n of [2, 3, 4]) expect(await open(n)).toBe(first);

  const red = () => page.evaluate(async () => {
    const { vp } = (window as any).__pjx.app; vp.applyView({ kind: 'persp', position: [0.5, 2, 0.51], target: [0.5, 0, 0.5], up: [0, 1, 0], zoom: 1 });
    await new Promise((r) => setTimeout(r, 700));
    const im = new Image(); im.src = vp.screenshot(); await im.decode();
    const k = Object.assign(document.createElement('canvas'), { width: im.width, height: im.height }), g = k.getContext('2d')!; g.drawImage(im, 0, 0);
    const [r, gr] = g.getImageData(im.width / 2 + 40, im.height / 2 + 40, 1, 1).data; return r - gr;
  });
  expect(await red()).toBeGreaterThan(60);
  await page.evaluate(() => (window as any).__pjx.app.store.commit('Take it off', (d: any) => { d.surfaces = []; d.assets = {}; }));
  expect(await red()).toBeLessThan(20);
  await page.evaluate(() => (window as any).__pjx.app.store.undo());
  expect(await red()).toBeGreaterThan(60);
});

test("a painted model opens without unpacking its pictures", async ({ page }) => {
  await page.addInitScript(() => { const was = window.createImageBitmap; (window as any).unpacked = 0; window.createImageBitmap = ((...a: any[]) => { (window as any).unpacked++; return (was as any)(...a); }) as any; });
  await start(page);
  const seen = await page.evaluate(async () => {
    const { app, THREE } = (window as any).__pjx, c = Object.assign(document.createElement('canvas'), { width: 8, height: 8 }); c.getContext('2d')!.fillRect(0, 0, 8, 8);
    const bytes = new Uint8Array(new Float32Array([0, 0, 0, 5, 0, 0, 0, 5, 0, 0, 0, 1, 0, 0, 1]).buffer); // three points, then their place in the picture
    const gltf = { asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], meshes: [{ primitives: [{ attributes: { POSITION: 0, TEXCOORD_0: 1 }, material: 0 }] }],
      materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }], textures: [{ source: 0 }], images: [{ uri: c.toDataURL('image/png') }],
      buffers: [{ byteLength: 60, uri: `data:application/octet-stream;base64,${btoa(String.fromCharCode(...bytes))}` }], bufferViews: [{ buffer: 0, byteLength: 36 }, { buffer: 0, byteOffset: 36, byteLength: 24 }],
      accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [5, 5, 0] }, { bufferView: 1, componentType: 5126, count: 3, type: 'VEC2' }] };
    app.store.commit('Model', (d: any) => { d.assets.g = { format: 'gltf', fileName: 'a.gltf', data: btoa(JSON.stringify(gltf)) };
      d.surfaces = [{ id: 'M', name: 'M', kind: 'model', visible: true, position: [0, 0, 0], rotation: [0, 0, 0], params: {}, model: { assetId: 'g', units: 'm', upAxis: 'y' } }]; });
    await app.vp.sync.whenLoaded();
    return { size: new THREE.Box3().setFromObject(app.vp.sync.objectFor('M')).max.toArray(), unpacked: (window as any).unpacked };
  });
  expect(seen).toEqual({ size: [5, 5, 0], unpacked: 0 });
});

const drawnAt = (page: Page) => page.evaluate(() => { const c = (window as any).__pjx.app.vp.renderer.domElement; return c.width / c.clientWidth; });
test('behind the Dashboard the stage is drawn tiny, and whole again once it is gone', async ({ page }) => {
  await page.goto('/'); await page.waitForFunction(() => (window as any).__pjx);
  await expect.poll(() => drawnAt(page)).toBeLessThan(0.2);
  await page.evaluate(() => { (window as any).__pjx.overlay.value = null; }); await expect.poll(() => drawnAt(page), { timeout: 15_000 }).toBe(1);
  await page.evaluate(() => { (window as any).__pjx.overlay.value = 'start'; }); await expect.poll(() => drawnAt(page)).toBeLessThan(0.2);
});

test.describe('on an iPad', () => {
  test.use({ hasTouch: true, viewport: { width: 1376, height: 1032 } });
  test('after a crash the last project waits on the Dashboard instead of loading by itself', async ({ page }) => {
    await page.addInitScript(() => { Object.defineProperty(navigator, 'platform', { get: () => 'MacIntel' }); Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 }); });
    await start(page);
    const id = await page.evaluate(async () => { const { app } = (window as any).__pjx; app.actions.addProjector(); await app.flushAutosave(); return app.store.project.value.id; });
    const open = () => page.evaluate(() => (window as any).__pjx.app.store.project.value.id), again = async () => { await page.reload(); await page.waitForFunction(() => (window as any).__pjx); };
    await again(); expect(await open()).toBe(id); // closed and opened: as always
    await page.evaluate(() => { const was = localStorage.removeItem.bind(localStorage); Storage.prototype.removeItem = (k: string) => { if (k !== 'pjx:running') was(k); }; }); // a crash: no time to take the mark away
    await again(); expect(await open()).not.toBe(id);
    await expect(page.getByText('stopped unexpectedly')).toBeVisible();
    await page.locator('.continue').getByRole('button', { name: 'Open', exact: true }).click(); await expect.poll(open).toBe(id);
    await again(); expect(await open()).toBe(id);
  });
});
