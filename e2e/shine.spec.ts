// A silver or metallic surface seen from a seat: brighter where it mirrors a projector, dimmer beside it, so a blend no longer matches. Other views keep the gain from straight in front.
import { test, expect, type Page } from '@playwright/test';
import { freshPreset } from './helpers';

// two projectors side by side, blended over one 12 m wall; seats at the left, in the middle and at the right
const stage = (page: Page) => page.evaluate(() => {
  const a = (window as any).__pjx.app;
  a.store.commit('silver wall', (d: any) => {
    const w = d.surfaces[0], p = d.projectors[0]; delete p.aimLock;
    d.surfaces = [{ ...w, position: [0, 0, 0], rotation: [0, 0, 0], params: { ...w.params, width: 12, height: 4 } }];
    const at = (id: string, x: number) => ({ ...structuredClone(p), id, name: id, position: [x, 2, 9], pan: 0, tilt: 0, roll: 0, shiftH: 0, shiftV: 0, throwRatio: 1.3, pattern: 'white' });
    d.projectors = [at('L', -2.7), at('R', 2.7)];
    d.seats = [['left', -5], ['mid', 0], ['right', 5]].map(([id, x]) => ({ id, name: `Seat ${id}`, position: [x, 0, 9], eyeHeight: 1.6 }));
    d.settings.blend = true; d.settings.autoRange = false; d.settings.ranges.brightness = [0, 500 * Math.PI]; d.settings.steps = 0; d.settings.ambient = 0;
  });
  a.actions.select([]);
});
const material = (page: Page, gain: number, fabric?: string) => page.evaluate(([gain, fabric]) => (window as any).__pjx.app.store.commit('m', (d: any) => { d.surfaces[0].gain = gain; d.surfaces[0].fabric = fabric; }), [gain, fabric] as const);
// brightness of the picture under the left and the right image centre (the + itself is drawn in red)
const look = (page: Page, from: string | null, mode: string, unit?: string) => page.evaluate(async ([from, mode, unit]) => {
  const { app } = (window as any).__pjx, img = new Image(), x = from === 'left' ? -5 : from === 'right' ? 5 : 0;
  const view = from ? { kind: 'seat', seatId: from, position: [x, 1.6, 9], target: [0, 2, 0] } : { kind: 'persp', position: [0, 1.6, 9], target: [0, 2, 0] };
  img.src = app.vp.snapshot({ ...view, name: 'x', up: [0, 1, 0], zoom: 1, mode }, 600, 400, unit); await img.decode();
  const c = document.createElement('canvas'); c.width = 600; c.height = 400; const g = c.getContext('2d')!; g.drawImage(img, 0, 0);
  const cam = app.vp.shotCamera.clone(); cam.aspect = 1.5; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
  const of = (wx: number) => { const v = cam.position.clone().set(wx, 1.2, 0).project(cam), d = g.getImageData((v.x + 1) * 300 - 4, (1 - v.y) * 200 - 4, 8, 8).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return s / (d.length / 4); };
  return { l: of(-2.7), r: of(2.7) };
}, [from, mode, unit] as const);

for (const renderer of ['webgl', 'webgpu']) test(`a silver wall changes with the seat, a matte one doesn't (${renderer})`, async ({ browser }, info) => {
  test.skip(info.project.name !== 'chromium', 'picks its own renderer');
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage(), errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript((r) => { localStorage.setItem('pjx:forceWebGL', '1'); localStorage.setItem('pjx:defaults', JSON.stringify({ renderer: r })); }, renderer);
  await freshPreset(page); await stage(page);
  await material(page, 1, 'Matte white screen'); await page.waitForTimeout(400);
  const matte = await look(page, 'left', 'coverage'), even = await look(page, 'left', 'brightness', 'nits');
  expect(Math.abs(even.l - even.r)).toBeLessThan(12); expect(Math.abs(matte.l - matte.r)).toBeLessThan(12);
  await material(page, 2.4, 'Silver cinema screen'); await page.waitForTimeout(400);
  const left = await look(page, 'left', 'coverage'), right = await look(page, 'right', 'coverage'), straight = await look(page, null, 'coverage');
  expect(left.l).toBeGreaterThan(left.r * 1.15); expect(right.r).toBeGreaterThan(right.l * 1.15); // the image nearest the seat is the bright one
  expect(Math.abs(straight.l - straight.r)).toBeLessThan(12);
  const lux = await look(page, 'left', 'brightness', 'lux'), nits = await look(page, 'left', 'brightness', 'nits');
  expect(Math.abs(lux.l - lux.r)).toBeLessThan(12); expect(Math.abs(nits.l - nits.r)).toBeGreaterThan(25);
  expect(errors.filter((e) => /shader|WebGL|GL_|TSL/i.test(e))).toEqual([]);
});

test('the hover box gives the gain from the seat, and the inspector the half-gain angle', async ({ page }) => {
  await freshPreset(page); await stage(page); await material(page, 2.4, 'Silver cinema screen');
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.select([app.store.project.value.surfaces[0].id]); });
  const box = page.locator('.inspector'), half = box.getByLabel(/^Half-gain angle/), gain = box.getByLabel('Gain', { exact: true });
  await expect(half).toHaveValue('24');
  await gain.fill('1.8'); await gain.press('Enter'); await expect(half).toHaveValue('24'); // a typed gain keeps the angle
  await page.evaluate(() => (window as any).__pjx.app.vp.setView({ seat: 'left' }));
  const pad = (await page.locator('.viewport').first().boundingBox())!;
  await page.mouse.move(pad.x + pad.width / 2, pad.y + pad.height / 2); await page.mouse.move(pad.x + pad.width / 2 + 5, pad.y + pad.height / 2);
  await expect(page.locator('.readout')).toContainText('Gain from this seat');
  await half.fill('0'); await half.press('Enter');
  await page.mouse.move(pad.x + pad.width / 2, pad.y + pad.height / 2);
  await expect(page.locator('.readout')).not.toContainText('from this seat');
});

for (const renderer of ['webgl', 'webgpu']) test(`metal shows a hot spot and a blurred mirror image, in Coverage only (${renderer})`, async ({ browser }, info) => {
  test.skip(info.project.name !== 'chromium', 'picks its own renderer');
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage(), errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); }); page.on('pageerror', (e) => errors.push(`shader ${e.message}`));
  await page.addInitScript((r) => { localStorage.setItem('pjx:forceWebGL', '1'); localStorage.setItem('pjx:defaults', JSON.stringify({ renderer: r })); }, renderer);
  await freshPreset(page);
  // a wall (or a ball) that takes no light, and 3 m in front of it a lit box on the right side, out of the picture's way
  const set = (kind: string, fabric: string, gain: number, lit = false) => page.evaluate(([kind, fabric, gain, lit]) => { const a = (window as any).__pjx.app; a.store.commit('metal', (d: any) => {
    const w = d.surfaces[0], p = d.projectors[0]; delete p.aimLock;
    d.surfaces = [{ ...w, id: 'm', kind, position: [0, 0, 0], rotation: [0, 0, 0], params: kind === 'wall' ? { ...w.params, width: 8, height: 4 } : { radius: 2 }, fabric, gain },
      { ...w, id: 'box', kind: 'box', position: [4.5, 0, 3], rotation: [0, 0, 0], params: { width: 1, height: 4, depth: 2 }, fabric: undefined, gain: 1 }];
    d.projectors = [Object.assign(p, { position: lit ? [0, 2, 9] : [-6, 2, 3], pan: lit ? 0 : -Math.PI / 2, tilt: 0, roll: 0, shiftH: 0, shiftV: 0, throwRatio: lit ? 1.3 : 5, pattern: 'white' })]; d.settings.ambient = 0; d.settings.blend = false;
  }); a.actions.select([]); }, [kind, fabric, gain, lit] as const);
  const row = async (x = 0, mode = 'coverage') => { await page.waitForTimeout(400); return page.evaluate(async ([x, mode]) => {
    const { app } = (window as any).__pjx, img = new Image();
    img.src = app.vp.snapshot({ kind: 'persp', name: 'x', position: [x, 2.2, 7], target: [0, 2.2, 0], up: [0, 1, 0], zoom: 1, mode }, 400, 300); await img.decode();
    const c = document.createElement('canvas'); c.width = 400; c.height = 300; const g = c.getContext('2d')!; g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 130, 400, 1).data; return Array.from({ length: 400 }, (_, i) => d[4 * i + 1]);
  }, [x, mode] as const); };
  const step = (r: number[]) => Math.max(...r.slice(205, 330).map((v, i) => Math.abs(v - r[206 + i]))), most = (r: number[], a: number, b: number) => Math.max(...r.slice(a, b));
  await set('wall', 'White matt wall', 0.8); const white = await row();
  await set('wall', 'Glossy metal', 0.15); const gloss = await row(), map = await row(0, 'brightness');
  expect(most(white, 280, 325) - white[100]).toBeLessThan(8); // nothing on a matt wall
  expect(most(gloss, 280, 325) - gloss[100]).toBeGreaterThan(40); expect(step(gloss)).toBeLessThan(25); // the box, on the right where a mirror shows it, without a hard edge
  expect(most(map, 280, 325) - map[100]).toBeLessThan(8);
  await set('wall', 'Matt aluminium', 0.7); const dull = await row(); expect(most(dull, 280, 325)).toBeLessThan(most(gloss, 280, 325)); // spread wider, so weaker
  await set('sphere', 'Glossy metal', 0.15); const ball = await row(); expect(most(ball, 240, 285) - most(ball, 110, 155)).toBeGreaterThan(2);
  // the hot spot is on the viewer's side, and goes with them
  await set('wall', 'Glossy metal', 0.15, true); const left = await row(-3), right = await row(3);
  const peak = (r: number[]) => r.reduce((a, v, i) => a + i * v ** 4, 0) / r.reduce((a, v) => a + v ** 4, 0);
  expect(Math.abs(peak(left) + peak(right) - 399)).toBeLessThan(40); expect(Math.abs(peak(left) - peak(right))).toBeGreaterThan(20);
  expect(errors.filter((e) => /shader|WebGL|GL_|TSL/i.test(e))).toEqual([]);
});

for (const renderer of ['webgl', 'webgpu']) test(`many metals: six pictures a view at most, none for the maps, and nothing left over (${renderer})`, async ({ browser }, info) => {
  test.skip(info.project.name !== 'chromium', 'picks its own renderer');
  const page = await (await browser.newContext({ viewport: { width: 1000, height: 700 } })).newPage();
  await page.addInitScript((r) => { localStorage.setItem('pjx:forceWebGL', '1'); localStorage.setItem('pjx:defaults', JSON.stringify({ renderer: r })); }, renderer);
  await freshPreset(page);
  const seen = await page.evaluate(async () => {
    const { app } = (window as any).__pjx, { vp } = app, R = vp.renderer, wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    app.store.commit('metals', (d: any) => { const w = d.surfaces[0]; d.surfaces = Array.from({ length: 16 }, (_, i) => ({ ...w, id: `m${i}`, kind: 'sphere', position: [(i % 4) * 3 - 4.5, 0, Math.floor(i / 4) * 3], rotation: [0, 0, 0], params: { radius: 1 }, fabric: 'Glossy metal', gain: 0.15 })); });
    app.actions.select([]); await wait(800);
    let targets = new Set<unknown>(), most = 0, now = 0, depth = 0; const render = R.render.bind(R), first = () => vp.scene.children.filter((o: any) => o.children[0]?.material?.colorWrite === false && o.children[0].renderOrder === -1 && o.visible).length;
    R.render = (s: any, c: any) => { if (depth && s === vp.scene) { targets.add(R.getRenderTarget()); now++; } depth++; render(s, c); depth--; if (!depth) { most = Math.max(most, now); now = 0; } };
    const round = async (mode: string) => { app.store.commit('mode', (d: any) => { d.settings.mode = mode; }); await wait(500); targets = new Set(); most = 0; // all the way round: other metals are the nearest six every time
      for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; vp.camera.position.set(14 * Math.sin(a), 3, 4.5 + 14 * Math.cos(a)); vp.orbit.target.set(0, 1, 4.5); vp.camera.lookAt(0, 1, 4.5); vp.invalidate(); await wait(120); }
      return [most, targets.size]; };
    return { coverage: await round('coverage'), brightness: await round('brightness'), left: first() };
  });
  expect(seen).toEqual({ coverage: [6, 6], brightness: [0, 0], left: 0 });
});
