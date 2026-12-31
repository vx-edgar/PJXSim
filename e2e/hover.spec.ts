// The Select tool: what a click would pick has a border under the mouse, dashed when it is locked, and it is the very thing the click picks.
import { test, expect, type Page } from '@playwright/test';
import { closeSettings, freshPreset, openSettings } from './helpers';

const SHOTS = process.env.HOVER_SHOTS; // a folder: pictures of each state
const shot = async (page: Page, name: string) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); };
test.use({ deviceScaleFactor: 2 }); // the line is a hairline: enough points of it to count, also round something small
// Two walls side by side in a group "Pair" in a group "Street", or a facade of n x n panels.
async function stage(page: Page, n = 0) {
  await freshPreset(page);
  await page.evaluate(async (n) => {
    const { app } = (window as any).__pjx, wall = structuredClone(app.store.project.value.surfaces[0]), out: string[] = [], c = 4 / Math.max(1, n); let at = 1;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = -2 + i * c, y = j * c;
      out.push(`o panel${j * n + i}`, `v ${x} ${y} 0`, `v ${x + 0.9 * c} ${y} 0`, `v ${x + 0.9 * c} ${y + 0.9 * c} 0`, `v ${x} ${y + 0.9 * c} 0`, `f ${at} ${at + 1} ${at + 2}`, `f ${at} ${at + 2} ${at + 3}`); at += 4;
    }
    const node = (id: string, parentId?: string) => ({ id, name: id, type: 'group', visible: true, locked: false, position: [0, 0, 0], rotation: [0, 0, 0], parentId });
    app.store.commit('stage', (d: any) => {
      d.projectors = []; d.surfaces = [];
      if (n) return;
      d.nodes.push(node('Street'), node('Pair', 'Street'));
      for (const [id, x, parentId] of [['left', -1.5, 'Pair'], ['right', 1.5, 'Pair'], ['alone', 4.2, 'Street']] as const) d.surfaces.push({ ...structuredClone(wall), id, name: id, parentId, position: [x, 1, 0], rotation: [0, 0, 0], params: { ...wall.params, width: 2, height: 2 } });
    });
    if (n) await app.actions.importFiles([new File([out.join('\n')], 'facade.obj')]);
    app.actions.select([]);
  }, n);
  if (n) await page.getByRole('button', { name: 'Confirm size' }).click();
  await page.evaluate((x) => { const { app } = (window as any).__pjx; app.actions.select([]); app.vp.applyView({ id: 'v', name: 'v', kind: 'persp', position: [x, 2, 9], target: [x, 2, 0], up: [0, 1, 0], zoom: 1, mode: 'coverage' }); }, n ? 0 : 1);
  await page.waitForTimeout(500);
  await page.keyboard.press('v');
}
const at = (page: Page, x: number, y: number) => page.evaluate(([x, y]) => {
  const { app } = (window as any).__pjx, v = app.vp.scene.position.clone().set(x, y, 0).project(app.vp.camera), r = app.vp.pad.getBoundingClientRect();
  return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height };
}, [x, y]);
const lit = (page: Page) => page.evaluate(() => (window as any).__pjx.app.vp.sync.hovering());
const picked = (page: Page) => page.evaluate(() => (window as any).__pjx.app.store.selection.value);
const go = async (page: Page, x: number, y: number) => { const q = await at(page, x, y); await page.mouse.move(q.x, q.y); return q; };
// The share of the border's colour in the thin strip just above the top edge of a 2 m wall.
const border = async (page: Page, x: number, top: number) => {
  const a = await at(page, x - 0.8, top), b = await at(page, x + 0.8, top), png = (await page.screenshot({ clip: { x: a.x, y: a.y - 4, width: b.x - a.x, height: 5 }, scale: 'css' })).toString('base64');
  return page.evaluate(async (png) => {
    const i = new Image(); i.src = `data:image/png;base64,${png}`; await i.decode();
    const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d')!; g.drawImage(i, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data; let n = 0;
    for (let x = 0; x < c.width; x++) for (let y = 0; y < c.height; y++) if (d[(y * c.width + x) * 4 + 1] - d[(y * c.width + x) * 4] > 60) { n++; break; }
    return n / c.width;
  }, png);
};

test('the border shows what a click picks, one level of groups at a time, and is dashed when locked', async ({ page }) => {
  await stage(page);
  const q = await go(page, -1.5, 1.4);
  await expect.poll(() => lit(page)).toEqual({ id: 'Street', locked: false, inside: false }); await shot(page, '1-group');
  expect(await border(page, -1.5, 3)).toBeGreaterThan(0.95);
  await page.mouse.dblclick(q.x, q.y);
  await expect.poll(() => lit(page)).toEqual({ id: 'Pair', locked: false, inside: true }); await shot(page, '2-nested-group');
  await page.waitForTimeout(600); await page.mouse.dblclick(q.x, q.y); // the mouse stands still: the border follows the level
  await expect.poll(() => lit(page)).toEqual({ id: 'left', locked: false, inside: true }); await shot(page, '3-part');
  await go(page, 4.2, 1.4); // outside the open group: what the click would pick after going back out
  await expect.poll(() => lit(page)).toEqual({ id: 'alone', locked: false, inside: true });
  await page.mouse.down(); await page.mouse.up(); expect(await picked(page)).toEqual(['alone']);
  await expect.poll(() => lit(page)).toBeNull(); // selected: that shows already

  await page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.select([]); app.store.open.value = null; app.store.commit('lock', (d: any) => { d.surfaces.find((x: any) => x.id === 'right').locked = true; }); });
  const r = await go(page, 1.5, 1.4);
  await expect.poll(() => lit(page)).toEqual({ id: 'right', locked: true, inside: false }); await shot(page, '4-locked');
  const dashes = await border(page, 1.5, 3); expect(dashes).toBeGreaterThan(0.35); expect(dashes).toBeLessThan(0.8);
  await page.mouse.click(r.x, r.y); expect(await picked(page)).toEqual(['right']); await expect.poll(() => lit(page)).toBeNull();
  // the whole group locked: a click on a part selects the group, in the Scene list too, and it stays locked
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.store.commit('lock', (d: any) => { delete d.surfaces.find((x: any) => x.id === 'right').locked; d.nodes.find((x: any) => x.id === 'Street').locked = true; }); app.actions.select([]); });
  await page.mouse.click(r.x, r.y); expect(await picked(page)).toEqual(['Street']); await page.waitForTimeout(300); await shot(page, '5-locked-group');
  await expect(page.getByRole('treeitem', { name: /Street/ }).first()).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Delete'); expect(await page.evaluate(() => (window as any).__pjx.app.store.project.value.nodes.find((x: any) => x.id === 'Street')?.locked)).toBe(true);
  await page.waitForTimeout(600); await page.mouse.dblclick(r.x, r.y); await expect.poll(() => page.evaluate(() => (window as any).__pjx.app.store.open.value)).toBe('Street');
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.store.open.value = null; app.actions.select([]); });
  await go(page, 1.5, 3.4); await expect.poll(() => lit(page)).toBeNull();
  await go(page, 1.5, 1.4); await expect.poll(() => lit(page)).not.toBeNull();
  await page.keyboard.press('m'); await expect.poll(() => lit(page)).toBeNull(); // only with the Select tool
});

for (const [n, what] of [[4, 'parts in the list'], [15, 'very many parts']] as const) test(`one part of a model lights up inside it: ${what}`, async ({ page }) => {
  await stage(page, n);
  const c = 4 / n, x = -2 + 1.45 * c, y = (n - 0.55) * c, q = await go(page, x, y), name = `panel${(n - 1) * n + 1}`;
  await expect.poll(() => lit(page)).toMatchObject({ locked: false, inside: false }); expect((await lit(page)).part).toBeUndefined(); await shot(page, `5-model-${n}`);
  await page.mouse.dblclick(q.x, q.y);
  await expect.poll(() => lit(page)).toMatchObject({ inside: true }); await shot(page, `6-model-part-${n}`);
  if (n > 14) expect((await lit(page)).part).toBe(name);
  await page.waitForTimeout(600); await page.mouse.click(q.x, q.y);
  expect(await page.evaluate(() => { const { app } = (window as any).__pjx; return app.store.selection.value.map((id: string) => app.store.project.value.surfaces.find((s: any) => s.id === id)?.name); })).toEqual([name]);
});

test('the accent once clicked and its opposite under the mouse, on every kind of object', async ({ page }) => {
  await freshPreset(page);
  const ids = await page.evaluate(async () => {
    const { app } = (window as any).__pjx, { store, actions } = app, P = () => store.project.value;
    store.commit('clear', (d: any) => { const w = d.surfaces[0]; Object.assign(w, { position: [-6, 0, -1], rotation: [0, 0, 0] }); w.params = { ...w.params, width: 2, height: 2 }; d.projectors = [d.projectors[0]]; Object.assign(d.projectors[0], { position: [-3, 1, 0] }); });
    const add = (list: string, fn: () => void, position: number[]) => { fn(); const id = P()[list].at(-1).id; store.commit('place', (d: any) => { Object.assign(d[list].find((x: any) => x.id === id), { position }); }); return id; };
    const out = { surface: P().surfaces[0].id, projector: P().projectors[0].id,
      person: add('surfaces', () => actions.addPerson('man-standing'), [-0.8, 0, 0]), truss: add('surfaces', () => actions.addSurface('truss-tower'), [1, 0, 0]),
      seat: add('seats', () => actions.addSeat(), [2.6, 0, 0]), camera: add('cameras', () => actions.addCamera({ id: 'k', model: 'Cam', lenses: [{ fovH: 60, fovV: 40, name: 'Lens' }] }), [4, 1, 0]), measure: 'dim' };
    store.commit('m', (d: any) => { d.measurements.push({ id: 'dim', a: [-4.4, 2.4, 0], b: [-2.6, 2.4, 0] }); });
    actions.select([]); await app.vp.sync.whenDrawn();
    app.vp.applyView({ id: 'v', name: 'v', kind: 'persp', position: [0, 2.2, 10], target: [0, 1, 0], up: [0, 1, 0], zoom: 1, mode: 'coverage' });
    return out;
  });
  await page.waitForTimeout(800); await page.keyboard.press('v');
  // how much of a colour the stage shows
  const seen = (rgb: number[]) => page.evaluate(([r, g, b]) => { const c = (window as any).__pjx.app.vp.renderer.domElement as HTMLCanvasElement, d = document.createElement('canvas'); d.width = c.width; d.height = c.height;
    const x = d.getContext('2d')!; x.drawImage(c, 0, 0); const p = x.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < p.length; i += 4) if (Math.abs(p[i] - r) + Math.abs(p[i + 1] - g) + Math.abs(p[i + 2] - b) < 24) n++; return n; }, rgb);
  const over = (c: number[], a: number) => c.map((x) => Math.round(x * a + 26 * (1 - a))), OPPOSITE = [64, 255, 255], ACCENT = over([255, 64, 64], 0.75); // red, as the app comes; its line lets a little of the dark stage through
  for (const [kind, id] of Object.entries(ids)) {
    await page.mouse.move(400, 1); await page.evaluate(() => (window as any).__pjx.app.actions.select([])); await expect.poll(() => lit(page)).toBeNull(); await page.waitForTimeout(150);
    const before = await seen(OPPOSITE); expect(await seen(ACCENT), kind).toBeLessThan(5);
    const q = await page.evaluate(([id, kind]) => { // the middle of what is drawn of it
      const { app, THREE } = (window as any).__pjx, o = app.vp.sync.objectFor(id), v = new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());
      if (kind === 'measure') v.set(-3.5, 2.4, 0); v.project(app.vp.camera); const r = app.vp.pad.getBoundingClientRect(); return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height }; }, [id, kind]);
    let hit: any = null; // a truss has holes: try a few spots round the middle
    for (const [dx, dy] of [[0, 0], [0, 6], [6, 0], [-6, 6], [9, 3], [-12, 0], [12, 12], [-9, -9], [0, 20], [15, 0], [-15, 10]]) { await page.mouse.move(q.x + dx, q.y + dy); await page.waitForTimeout(120); hit = await lit(page); if (hit) break; }
    expect(hit?.id, kind).toBe(id);
    await expect.poll(async () => await seen(OPPOSITE) - before, kind).toBeGreaterThan(15); await shot(page, `all-${kind}-hover`);
    await page.mouse.down(); await page.mouse.up(); expect(await picked(page), kind).toEqual([id]);
    await expect.poll(() => seen(ACCENT), kind).toBeGreaterThan(15); await shot(page, `all-${kind}-click`);
  }
  await page.evaluate((ids) => (window as any).__pjx.app.actions.select(ids), Object.values(ids)); await page.mouse.move(400, 1); await page.waitForTimeout(400); await shot(page, 'all-selected');
});

test('a new accent colour in Settings changes both borders at once', async ({ page }) => {
  await stage(page);
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.store.commit('apart', (d: any) => { for (const s of d.surfaces) delete s.parentId; d.nodes = []; }); });
  const strong = (rgb: number[]) => page.evaluate(([r, g, b]) => { const c = (window as any).__pjx.app.vp.renderer.domElement as HTMLCanvasElement, d = document.createElement('canvas'); d.width = c.width; d.height = c.height;
    const x = d.getContext('2d')!; x.drawImage(c, 0, 0); const p = x.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < p.length; i += 4) if (Math.abs(p[i] - r) + Math.abs(p[i + 1] - g) + Math.abs(p[i + 2] - b) < 24) n++; return n; }, rgb);
  for (const [name, clicked, under] of [['Blue', [79, 139, 255], [255, 195, 79]], ['Orange', [255, 149, 0], [108, 143, 255]], ['Green', [52, 199, 89], [209, 119, 181]], ['Red', [255, 64, 64], [64, 255, 255]]] as const) {
    await openSettings(page, 'Accent colour'); await page.getByRole('radio', { name, exact: true }).click(); await closeSettings(page);
    await page.keyboard.press('v'); await page.evaluate(() => (window as any).__pjx.app.actions.select(['left']));
    await go(page, 1.5, 3.6); await go(page, 1.5, 1.4); await expect.poll(() => lit(page)).toMatchObject({ id: 'right' });
    await expect.poll(() => strong([...under]), name).toBeGreaterThan(100); await expect.poll(() => strong(clicked.map((c) => Math.round(c * 0.75 + 6.5))), name).toBeGreaterThan(100);
    await shot(page, `accent-${name}`);
  }
});
