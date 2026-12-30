import { test, expect, type Page } from '@playwright/test';
import { freshPreset } from './helpers';

const guides = (page: Page) => page.evaluate(() => JSON.parse(JSON.stringify((window as any).__pjx.app.store.project.value.measurements.filter((m: any) => m.guide))));
// Where a point of the scene is on the page.
const at = (page: Page, p: number[]) => page.evaluate((q) => {
  const { app } = (window as any).__pjx, cam = app.vp.camera, r = app.vp.pad.getBoundingClientRect(); cam.updateMatrixWorld();
  const v = cam.position.clone().set(...(q as [number, number, number])).project(cam);
  return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
}, p);
const move = async (page: Page, p: number[]) => { const s = await at(page, p); await page.mouse.move(s.x, s.y, { steps: 4 }); return s; };
const click = async (page: Page, p: number[]) => { const s = await move(page, p); await page.mouse.click(s.x, s.y); };
async function wall(page: Page) {
  await freshPreset(page);
  await page.evaluate(() => { const { app } = (window as any).__pjx;
    app.store.commit('t', (d: any) => { d.projectors = []; d.seats = []; d.surfaces = d.surfaces.slice(0, 1); Object.assign(d.surfaces[0], { kind: 'wall', params: { width: 6, height: 3 }, position: [0, 0, 0], rotation: [0, 0, 0], scale: undefined, pivot: undefined }); });
    app.vp.setView('persp'); app.vp.frameAll(); });
  await page.waitForTimeout(600);
  return page.evaluate(() => { const { app, THREE } = (window as any).__pjx, b = new THREE.Box3().setFromObject(app.vp.sync.surfaceRoots()[0]); return { min: b.min.toArray(), max: b.max.toArray() }; });
}

test('tape from an edge: type the distance, an endless dotted guide runs beside the edge', async ({ page }) => {
  const b = await wall(page), y = b.min[1] + 1, z = b.max[2];
  await page.keyboard.press('Shift+T');
  await page.waitForTimeout(400); // its options take a second row: the view gets a little lower
  await expect(page.getByRole('radio', { name: 'Tape' })).toHaveAttribute('aria-checked', 'true');
  await click(page, [b.min[0] + 0.01, y, z]);
  await move(page, [b.min[0] + 1.7, y + 0.6, z]);
  await expect(page.getByLabel('Tape length (m)')).toBeFocused();
  await page.keyboard.type('250cm');
  await page.keyboard.press('Enter');
  const [g] = await guides(page);
  expect(g.guide).toBe('line');
  expect(Math.abs(g.dir[1])).toBeCloseTo(1, 6);
  expect(g.b[0] - g.a[0]).toBeCloseTo(2.5, 4); expect(g.b[1]).toBeCloseTo(g.a[1], 4); expect(g.b[2]).toBeCloseTo(g.a[2], 4);
  await expect(page.locator('.outliner')).toContainText('Guides');
  // measuring snaps to it, also above the wall
  await page.keyboard.press('t');
  await move(page, [g.b[0], b.max[1] + 0.6, z]);
  await expect(page.locator('.toolbar .hint')).toContainText('Guide');
  // it can be clicked, corrected in the inspector and undone in one step
  await page.keyboard.press('v');
  await page.waitForTimeout(400);
  await click(page, [g.b[0], b.max[1] + 0.6, z]);
  const f = page.locator('.inspector').getByLabel('Distance from the edge');
  await f.fill('3'); await f.press('Enter');
  await expect.poll(async () => { const [x] = await guides(page); return x.b[0] - x.a[0]; }).toBeCloseTo(3, 4);
});

test('tape from a point: a dotted line to where it ends, the length can be corrected; Esc drops a started one', async ({ page }) => {
  const b = await wall(page), z = b.max[2];
  await page.getByRole('radio', { name: 'Tape' }).click();
  await page.waitForTimeout(400);
  await click(page, [b.min[0], b.min[1], z]); // a corner
  await click(page, [b.min[0] - 1.5, b.min[1], z + 1.5]); // empty space beside it
  let [g] = await guides(page);
  expect(g.guide).toBe('point'); expect(g.dir).toBeUndefined();
  await page.keyboard.type('4'); await page.keyboard.press('Enter'); // correct it straight away
  const len = async () => { [g] = await guides(page); return Math.hypot(...[0, 1, 2].map((k) => g.b[k] - g.a[k])); };
  await expect.poll(len).toBeCloseTo(4, 4);
  await page.keyboard.press('Control+z');
  expect(await guides(page)).toHaveLength(0); // one undo
  await click(page, [b.min[0], b.min[1], z]);
  await move(page, [b.min[0] - 1, b.min[1], z + 1]);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('radio', { name: 'Tape' })).toHaveAttribute('aria-checked', 'true'); // still the tape
  await expect(page.locator('.toolbar .hint')).toContainText('click a start');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('radio', { name: 'Move' })).toHaveAttribute('aria-checked', 'true');
  expect(await guides(page)).toHaveLength(0);
});

// A wall 3 m high with a low box in front of it: the second point held on one axis, the cursor free to touch the box.
for (const t of ['Measure', 'Tape'] as const) test(`${t} held on an axis: the cursor leaves the line and the end stops level with what it touches`, async ({ page }) => {
  const b = await wall(page), z = b.max[2], from = [b.min[0], b.min[1], z];
  await page.evaluate(([x, z]) => { const { app } = (window as any).__pjx;
    app.store.commit('t', (d: any) => d.surfaces.push({ ...JSON.parse(JSON.stringify(d.surfaces[0])), id: 'box', name: 'Box', kind: 'box', params: { width: 4, height: 1, depth: 4 }, position: [x + 5, 0.5, z + 4] })); app.vp.frameAll(); }, [b.min[0], z]);
  await page.waitForTimeout(600);
  const box = await page.evaluate(() => { const { app, THREE } = (window as any).__pjx, q = new THREE.Box3().setFromObject(app.vp.sync.objectFor('box')); return { min: q.min.toArray(), max: q.max.toArray() }; });
  const hint = page.locator('.toolbar .hint'), hold = (k: string) => page.getByRole('radiogroup', { name: 'Second point direction' }).getByRole('radio', { name: k, exact: true }).click();
  const all = () => page.evaluate(() => JSON.parse(JSON.stringify((window as any).__pjx.app.store.project.value.measurements)));
  await page.getByRole('radio', { name: t }).click();
  await hold('Z'); await page.waitForTimeout(400);
  await click(page, from);
  // a corner off the line: the crosshair is on the corner, the end on the line
  const corner = [box.min[0], box.max[1], box.max[2]], s = await move(page, corner);
  await expect(hint).toContainText('Straight line · level with: Corner');
  const c = (await page.locator('.measure-cross').boundingBox())!;
  expect(Math.hypot(c.x + c.width / 2 - s.x, c.y + c.height / 2 - s.y)).toBeLessThan(30);
  await page.mouse.click(s.x, s.y);
  await expect.poll(async () => (await all()).length).toBe(1);
  let m = (await all())[0];
  [from[0], box.max[1], from[2]].forEach((v, i) => expect(m.b[i]).toBeCloseTo(v, 3));
  // the middle of its top is a face that looks along Z: level with it too
  if (t === 'Tape') await page.keyboard.press('Escape');
  await click(page, from);
  await move(page, [box.min[0] + 1.2, box.max[1], box.max[2] - 1.3]);
  await expect(hint).toContainText('level with: Surface');
  await click(page, [box.min[0] + 1.2, box.max[1], box.max[2] - 1.3]);
  await expect.poll(async () => (await all()).length).toBe(2);
  m = (await all())[1];
  [from[0], box.max[1], from[2]].forEach((v, i) => expect(m.b[i]).toBeCloseTo(v, 3));
  // nothing to be level with: the end follows the mouse along the line, as before
  if (t === 'Tape') await page.keyboard.press('Escape');
  await click(page, from);
  await move(page, [from[0] - 0.8, from[1] + 0.8, from[2]]);
  await expect(hint).toContainText(/^(0\.[5-9]|1\.[0-2])\d m · Straight line · click/);
});
