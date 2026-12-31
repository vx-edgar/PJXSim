// The Select tool: what a click would pick has a white border under the mouse, dashed when it is locked, and it is the very thing the click picks.
import { test, expect, type Page } from '@playwright/test';
import { freshPreset } from './helpers';

const SHOTS = process.env.HOVER_SHOTS; // a folder: pictures of each state
const shot = async (page: Page, name: string) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); };
if (SHOTS) test.use({ deviceScaleFactor: 2 });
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
// The share of white in the thin strip just above the top edge of a 2 m wall.
const border = async (page: Page, x: number, top: number) => {
  const a = await at(page, x - 0.8, top), b = await at(page, x + 0.8, top), png = (await page.screenshot({ clip: { x: a.x, y: a.y - 4, width: b.x - a.x, height: 5 }, scale: 'css' })).toString('base64');
  return page.evaluate(async (png) => {
    const i = new Image(); i.src = `data:image/png;base64,${png}`; await i.decode();
    const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d')!; g.drawImage(i, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data; let n = 0;
    for (let x = 0; x < c.width; x++) for (let y = 0; y < c.height; y++) if (d[(y * c.width + x) * 4] > 200) { n++; break; }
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
  await page.mouse.click(r.x, r.y); expect(await picked(page)).toEqual([]);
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
