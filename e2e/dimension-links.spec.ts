import { test, expect, type Page } from '@playwright/test';
import { freshPreset, addItem } from './helpers';

const P = (page: Page) => page.evaluate(() => JSON.parse(JSON.stringify((window as any).__pjx.app.store.project.value)));
const edit = (page: Page, fn: string, arg?: unknown) => page.evaluate(([fn, arg]) => (window as any).__pjx.app.store.commit('t', (d: any) => new Function('d', 'arg', fn as string)(d, arg)), [fn, arg]);
const near = (got: number[], want: number[], digits = 3) => got.forEach((v, i) => expect(v).toBeCloseTo(want[i], digits));
const len = (m: any) => Math.hypot(...m.a.map((v: number, i: number) => v - m.b[i]));
const toScreen = (page: Page, w: number[]) => page.evaluate((w) => {
  const { app } = (window as any).__pjx, r = app.vp.renderer.domElement.getBoundingClientRect(), v = app.vp.camera.position.clone().set(...w).project(app.vp.camera);
  return [((v.x + 1) / 2) * r.width + r.left, ((1 - v.y) / 2) * r.height + r.top];
}, w);
// Draws a dimension between two places, each clicked a few pixels off; returns it. axis holds the second point on X, Y or Z.
async function draw(page: Page, a: number[], b: number[], [ox, oy] = [0, 0], axis?: 'X' | 'Y' | 'Z') {
  const n = (await P(page)).measurements.length;
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.store.selection.value = []; app.vp.sync.updateSelection(); });
  await page.keyboard.press('t');
  await page.locator('[aria-label="Second point direction"]').getByRole('radio', { name: axis ?? 'Free', exact: true }).click();
  const [ax, ay] = await toScreen(page, a), [bx, by] = await toScreen(page, b);
  await page.mouse.move(ax + ox, ay + oy); await page.mouse.click(ax + ox, ay + oy);
  await page.mouse.move(bx + ox, by + oy); await page.mouse.click(bx + ox, by + oy);
  const ms = (await P(page)).measurements;
  expect(ms).toHaveLength(n + 1);
  return ms[n];
}

// One box, 4 x 3 x 2 m, standing at x = 0; view from the front right.
async function oneBox(page: Page) {
  await freshPreset(page);
  await page.evaluate(() => (window as any).__pjx.app.actions.addSurface('box'));
  await edit(page, `const s = d.surfaces.at(-1); d.surfaces = [s]; d.projectors = []; d.nodes = []; d.effectors = []; s.id = 'box'; delete s.parentId; s.position = [0, 0, 0]; s.params = { ...s.params, width: 4, height: 3, depth: 2 };`);
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.vp.camera.position.set(5, 5, 9); app.vp.orbit.target.set(0, 1.3, 0); app.vp.orbit.update(); });
  await page.waitForTimeout(300);
}
// a place on the box as fractions of its width, height and depth
const on = (f: number[], [w, h, d] = [4, 3, 2]) => [(f[0] - 0.5) * w, f[1] * h, (f[2] - 0.5) * d];
const RESIZE = `const s = d.surfaces.find((x) => x.id === 'box'); Object.assign(s.params, { width: 6, height: 4, depth: 3 });`;

test('a dimension on a box is tied at both ends, however it was drawn', async ({ page }) => {
  await oneBox(page);
  const C = { tl: [0, 1, 1], tr: [1, 1, 1], bl: [0, 0, 1], br: [1, 0, 1], back: [1, 1, 0] };
  const cases: [string, number[], number[], [number, number]?, ('X' | 'Y' | 'Z')?][] = [];
  for (const off of [[0, 0], [5, 3], [-5, 3], [9, 0], [-9, 0], [0, 9], [0, -9]] as [number, number][]) cases.push([`width ${off}`, C.tl, C.tr, off], [`height ${off}`, C.tr, C.br, off], [`depth ${off}`, C.tr, C.back, off]);
  cases.push(['width along X', C.tl, C.tr, [3, 3], 'X'], ['height along Z', C.tr, C.br, [3, 3], 'Z'], ['depth along Y', C.tr, C.back, [3, 3], 'Y'], ['height along Z, from the other corner', C.tr, C.bl, [2, 2], 'Z']);
  cases.push(['edge middle to edge middle', [0.5, 1, 1], [0.5, 0, 1], [2, 2]]);
  const drawn: { name: string; m: any }[] = [];
  for (const [name, a, b, off, axis] of cases) drawn.push({ name, m: await draw(page, on(a), on(b), off, axis) });
  expect(drawn.filter((x) => !x.m.aAt || !x.m.bAt).map((x) => x.name)).toEqual([]);
  await edit(page, RESIZE);
  await page.waitForTimeout(300);
  const after = (await P(page)).measurements;
  drawn.forEach(({ m }, i) => { for (const k of ['a', 'b']) near(after[i][k], on([m[k][0] / 4 + 0.5, m[k][1] / 3, m[k][2] / 2 + 0.5], [6, 4, 3])); }); // each end is at the same place on the bigger box
  expect(len(after[0])).toBeCloseTo(6, 3); expect(len(after[1])).toBeCloseTo(4, 3); expect(len(after[2])).toBeCloseTo(3, 3);
});

test('a dimension on a turned box, moved clear of it, grows and shrinks at both ends', async ({ page }) => {
  await oneBox(page);
  await edit(page, `d.surfaces[0].rotation = [0, 0.5, 0];`);
  const world = (f: number[], size?: number[]) => { const [x, y, z] = on(f, size), c = Math.cos(0.5), s = Math.sin(0.5); return [x * c + z * s, y, z * c - x * s]; };
  const m = await draw(page, world([0, 1, 1]), world([1, 1, 1]), [2, 2]);
  near(m.a, world([0, 1, 1])); near(m.b, world([1, 1, 1]));
  await page.keyboard.press('m');
  await page.evaluate((id) => { (window as any).__pjx.app.store.selection.value = [id]; }, m.id);
  const mid = m.a.map((v: number, i: number) => (v + m.b[i]) / 2), [ox, oy] = await toScreen(page, mid);
  let r = 40;
  for (; r < 160; r += 4) { await page.mouse.move(ox, oy - r); if (await page.evaluate(() => (window as any).__pjx.handles.axis) === 'Y') break; }
  await page.mouse.down(); await page.mouse.move(ox, oy - r - 50, { steps: 5 }); await page.mouse.up(); await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  const up = (await P(page)).measurements[0].a[1] - m.a[1];
  expect(up).toBeGreaterThan(0.1);
  for (const size of [[6, 4, 3], [2, 1.5, 1]]) {
    await edit(page, `Object.assign(d.surfaces[0].params, { width: arg[0], height: arg[1], depth: arg[2] });`, size);
    await page.waitForTimeout(200);
    const q = (await P(page)).measurements[0];
    const lift = (v: number[]) => [v[0], v[1] + up, v[2]];
    near(q.a, lift(world([0, 1, 1], size)), 2); near(q.b, lift(world([1, 1, 1], size)), 2);
    expect(len(q)).toBeCloseTo(size[0], 3);
  }
});

test('a dimension from one object to another follows both', async ({ page }) => {
  await oneBox(page);
  // two boxes: from one to the other, along X too
  await edit(page, `const s = structuredClone(d.surfaces[0]); s.id = 'two'; s.name = 'Two'; s.position = [4, 0, 0]; s.params = { ...s.params, width: 1, height: 2, depth: 2 }; d.surfaces.push(s); d.surfaces[0].params.width = 2;`);
  await page.waitForTimeout(200);
  const gaps = [await draw(page, [1, 3, 1], [3.5, 2, 1], [2, 2]), await draw(page, [1, 3, 1], [3.5, 2, 1], [2, 2], 'X')];
  for (const m of gaps) { expect(m.aAt?.id).toBe('box'); expect(m.bAt?.id).toBe('two'); }
  expect(gaps[1].b[0]).toBeCloseTo(3.5, 4); expect(gaps[1].b[1]).toBeCloseTo(gaps[1].a[1], 4); // level with the far corner, straight along X
  await edit(page, `d.surfaces[0].params.width = 3; d.surfaces.find((x) => x.id === 'two').position[0] = 6;`);
  await page.waitForTimeout(200);
  for (const m of (await P(page)).measurements) { expect(m.a[0]).toBeCloseTo(1.5, 3); expect(m.b[0]).toBeCloseTo(5.5, 3); }
});

test('a dimension on an imported model grows with it at both ends', async ({ page }) => {
  await oneBox(page);
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), addItem(page, 'Model')]);
  await chooser.setFiles('tests/fixtures/box.obj');
  await page.getByRole('button', { name: /Confirm/ }).click();
  await edit(page, `const s = d.surfaces.find((x) => x.kind === 'model'); d.surfaces = [s]; d.measurements = []; s.id = 'model';`);
  await page.waitForTimeout(400);
  const box = () => page.evaluate(() => { const { app, THREE } = (window as any).__pjx, b = new THREE.Box3().setFromObject(app.vp.sync.objectFor('model')); return [b.min.toArray(), b.max.toArray()]; });
  const [lo, hi] = await box();
  await page.evaluate(([lo, hi]) => { const { app } = (window as any).__pjx, c = lo.map((v: number, i: number) => (v + hi[i]) / 2), k = Math.max(...hi.map((v: number, i: number) => v - lo[i])); app.vp.camera.position.set(c[0] + k, c[1] + k, c[2] + 2 * k); app.vp.orbit.target.set(...c); app.vp.orbit.update(); }, [lo, hi]);
  await page.waitForTimeout(200);
  const onModel = await draw(page, [lo[0], hi[1], hi[2]], [hi[0], hi[1], hi[2]], [2, 2]);
  expect([onModel.aAt?.id, onModel.bAt?.id]).toEqual(['model', 'model']);
  await edit(page, `d.surfaces[0].scale = [2, 1.5, 1];`);
  await page.waitForTimeout(200);
  const [lo2, hi2] = await box(), big = (await P(page)).measurements[0];
  near(big.a, [lo2[0], hi2[1], hi2[2]]); near(big.b, [hi2[0], hi2[1], hi2[2]]);
});

test('dimensions across a room follow its new sizes', async ({ page }) => {
  await oneBox(page);
  await edit(page, `d.surfaces = []; d.nodes = []; d.measurements = [];`);
  await page.evaluate(() => (window as any).__pjx.app.actions.addPresetSurfaces('room'));
  await edit(page, `d.surfaces.find((x) => x.roomPart === 'front').visible = false;`); // look in from the front
  const p = await P(page), room = p.nodes.at(-1), { width: w, depth: dp, height: h } = room.room, z = p.surfaces.find((s: any) => s.roomPart === 'back').position[2];
  await page.evaluate(([w, h, dp]) => { const { app } = (window as any).__pjx; app.vp.camera.position.set(0, h * 0.6, dp / 2 + w); app.vp.orbit.target.set(0, h / 2, -dp / 2); app.vp.orbit.update(); }, [w, h, dp]);
  await page.waitForTimeout(300);
  const rooms = [await draw(page, [-w / 2, h, z], [w / 2, h, z], [0, 3]), await draw(page, [-w / 2, h, z], [-w / 2, 0, z], [3, 0], 'Z')];
  for (const m of rooms) expect(m.aAt && m.bAt).toBeTruthy();
  await page.evaluate((id) => (window as any).__pjx.app.actions.select([id]), room.id);
  const size = page.locator('.inspector');
  for (const [name, v] of [['Length', w + 4], ['Wall height', h + 2]] as const) { const f = size.getByLabel(new RegExp(`^${name}( m)?$`)).first(); await f.fill(String(v)); await f.press('Enter'); }
  await expect.poll(async () => len((await P(page)).measurements[0])).toBeCloseTo(w + 4, 2);
  expect(len((await P(page)).measurements[1])).toBeCloseTo(h + 2, 2);
});

test('a dimension from a lens to its image centre follows the projector at both ends', async ({ page }) => {
  await freshPreset(page);
  const plus = () => page.evaluate(() => { const { app } = (window as any).__pjx; return app.vp.sync.centreOf(app.store.project.value.projectors[0].id).point; });
  const pj = (await P(page)).projectors[0];
  await page.evaluate((q) => { const { app } = (window as any).__pjx; app.vp.camera.position.set(q[0] + 9, q[1] + 3, q[2] + 1); app.vp.orbit.target.set(q[0], q[1], q[2] / 2); app.vp.orbit.update(); }, pj.position);
  await page.waitForTimeout(300);
  const t = await draw(page, pj.position, await plus());
  expect(t.aAt?.id).toBe(pj.id); expect(t.bAt).toMatchObject({ id: pj.id, plus: true });
  await edit(page, `const x = d.projectors[0]; x.position = [x.position[0] + 0.5, x.position[1], x.position[2] + 1]; x.pan += 0.1;`);
  await page.waitForTimeout(300);
  const q = (await P(page)).measurements[0], now = (await P(page)).projectors[0].position;
  near(q.b, await plus()); expect(Math.hypot(...q.a.map((v: number, i: number) => v - now[i]))).toBeCloseTo(Math.hypot(...t.a.map((v: number, i: number) => v - pj.position[i])), 3);
});

test('Alt+D hides and shows all dimensions, and leaves alone what the Scene list hides', async ({ page }) => {
  await oneBox(page);
  const a = await draw(page, on([0, 1, 1]), on([1, 1, 1])), b = await draw(page, on([1, 1, 1]), on([1, 0, 1]));
  await edit(page, `const m = d.measurements; m[1].visible = false; m.push({ id: 'tape', a: [0, 0, 3], b: [2, 0, 3], guide: 'line' });`);
  const seen = () => page.evaluate((ids) => ids.map((id) => (window as any).__pjx.app.vp.sync.objectFor(id).visible), [a.id, b.id, 'tape']);
  const button = page.getByRole('button', { name: 'Dimensions', exact: true }), camera = () => page.evaluate(() => (window as any).__pjx.app.vp.camera.position.toArray());
  await page.keyboard.press('v'); expect(await seen()).toEqual([true, false, true]);
  const from = await camera(), before = await P(page);
  await page.keyboard.press('Alt+d'); await expect(button).toHaveAttribute('aria-pressed', 'false'); expect(await seen()).toEqual([false, false, true]); // the tape guide stays
  expect(await camera()).toEqual(from); expect((await P(page)).measurements).toEqual(before.measurements); // no flying, and nothing of it in the project
  const kept = await page.evaluate((id) => { // a report picture has them, and the view is as it was after it
    const { vp } = (window as any).__pjx.app, o = vp.sync.objectFor(id), draw = vp.renderer.render; let was: boolean | undefined;
    vp.renderer.render = function (...x: unknown[]) { was ??= o.visible; return draw.apply(this, x); };
    vp.snapshot({ ...vp.currentView(), mode: 'coverage' }, 200, 100); vp.renderer.render = draw; return was;
  }, a.id);
  expect(kept).toBe(true); expect(await seen()).toEqual([false, false, true]);
  await edit(page, `d.surfaces[0].params.width = 5;`); expect(await seen()).toEqual([false, false, true]); // an edit doesn't bring them back
  await page.keyboard.press('Alt+d'); expect(await seen()).toEqual([true, false, true]);
  await button.click(); expect(await seen()).toEqual([false, false, true]);
  await draw(page, on([0, 0, 1]), on([0, 1, 1])); expect(await seen()).toEqual([true, false, true]); // a new one is never drawn out of sight
});
