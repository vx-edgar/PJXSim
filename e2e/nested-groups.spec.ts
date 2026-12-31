// Groups inside groups work as in SketchUp: go in one level at a time, work there, and come back out.
import { test, expect, type Page } from '@playwright/test';
import { freshPreset } from './helpers';

const S = (page: Page) => page.evaluate(() => { const { app } = (window as any).__pjx, p = app.store.project.value, all = [...p.surfaces, ...p.nodes, ...p.instances, ...p.projectors, ...p.seats];
  const name = (id: string | null | undefined) => all.find((x: any) => x.id === id)?.name ?? null;
  return { open: name(app.store.open.value), selected: app.store.selection.value.map(name), in: Object.fromEntries(all.map((x: any) => [x.name, name(x.parentId)])), at: Object.fromEntries(all.map((x: any) => [x.name, x.position])) }; });
const at = (page: Page, x: number, y: number) => page.evaluate(([x, y]) => {
  const { app } = (window as any).__pjx, v = app.vp.scene.position.clone().set(x, y, 0.5).project(app.vp.camera), r = app.vp.pad.getBoundingClientRect();
  return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height };
}, [x, y]);
// Four boxes in a row at x = -3, -1, 1, 3: A and B are the group Pair, Pair and C the group Row, D stands alone.
async function boxes(page: Page) {
  await freshPreset(page);
  await page.evaluate(() => {
    const { app } = (window as any).__pjx, a = app.actions, find = (n: string) => { const p = app.store.project.value; return [...p.surfaces, ...p.nodes].find((x: any) => x.name === n).id; };
    app.store.commit('empty', (d: any) => { d.surfaces = []; d.projectors = []; d.seats = []; });
    ['A', 'B', 'C', 'D'].forEach((n, i) => { a.addSurface('box', { name: n }); app.store.commit('put', (d: any) => { Object.assign(d.surfaces.at(-1), { position: [i * 2 - 3, 0, 0], params: { ...d.surfaces.at(-1).params, width: 1, height: 1, depth: 1 } }); }); });
    const group = (ids: string[], name: string) => { a.select(ids.map(find)); a.addNode('group'); app.store.commit('name', (d: any) => { d.nodes.at(-1).name = name; }); };
    group(['A', 'B'], 'Pair'); group(['Pair', 'C'], 'Row'); a.select([]);
    app.vp.applyView({ id: 'v', name: 'v', kind: 'persp', position: [0, 2.5, 8], target: [0, 0.8, 0], up: [0, 1, 0], zoom: 1, mode: 'coverage' });
  });
  await page.waitForTimeout(500);
}

test('go in with a double-click or Enter, add and paste there, and come back out by the names at the top', async ({ page }) => {
  await boxes(page);
  const banner = page.locator('.comp-banner'), a = await at(page, -3, 0.5);
  expect((await S(page)).in).toEqual({ A: 'Pair', B: 'Pair', C: 'Row', D: null, Pair: 'Row', Row: null });
  await page.mouse.click(a.x, a.y); expect((await S(page)).selected).toEqual(['Row']);
  await page.keyboard.press('Enter'); expect((await S(page)).open).toBe('Row');
  await page.mouse.click(a.x, a.y); expect((await S(page)).selected).toEqual(['Pair']); // the group inside is one thing
  await page.waitForTimeout(600); await page.mouse.dblclick(a.x, a.y);
  await expect(banner).toContainText('Editing Row › Pair');
  await page.waitForTimeout(600); await page.mouse.click(a.x, a.y); expect((await S(page)).selected).toEqual(['A']);
  // a new item, and a copy of one, stay in the open group
  await page.evaluate(() => (window as any).__pjx.app.actions.addProjector());
  expect((await S(page)).in['PJ 1']).toBe('Pair');
  await page.keyboard.press('ControlOrMeta+d'); await expect(page.getByRole('dialog')).toHaveCount(0); // no question: it stays where you work
  expect(await page.evaluate(() => { const p = (window as any).__pjx.app.store.project.value; return p.projectors.map((x: any) => p.nodes.find((n: any) => n.id === x.parentId)?.name); })).toEqual(['Pair', 'Pair']);
  await banner.getByRole('button', { name: 'Row' }).click();
  const s = await S(page); expect(s.open).toBe('Row'); expect(s.selected).toEqual(['Pair']);
});

test('cut and paste moves an item between levels without moving it on the stage', async ({ page }) => {
  await boxes(page);
  const c = await at(page, 1, 0.5), d = await at(page, 3, 0.5);
  await page.mouse.click(d.x, d.y); const was = (await S(page)).at.D;
  await page.keyboard.press('ControlOrMeta+x');
  await page.waitForTimeout(600); await page.mouse.dblclick(c.x, c.y); expect((await S(page)).open).toBe('Row');
  await page.keyboard.press('ControlOrMeta+v');
  let s = await S(page); expect(s.in.D).toBe('Row'); expect(s.at.D).toEqual(was);
  await page.keyboard.press('ControlOrMeta+x'); await page.keyboard.press('Escape'); expect((await S(page)).open).toBeNull();
  await page.keyboard.press('ControlOrMeta+v');
  s = await S(page); expect(s.in.D).toBeNull(); expect(s.at.D).toEqual(was);
});

test('the rest of the scene steps back while a group is open; an emptied group is gone when you leave it', async ({ page }) => {
  await boxes(page);
  const c = await at(page, 1, 0.3), d = await at(page, 3, 0.3);
  const seen = () => page.evaluate(async (qs) => { // the colours on screen, read right after a drawing
    const { app } = (window as any).__pjx, cv = app.vp.renderer.domElement, r = cv.getBoundingClientRect(), t = document.createElement('canvas'), g = t.getContext('2d')!;
    app.vp.invalidate(); await new Promise((ok) => setTimeout(ok, 500));
    t.width = cv.width; t.height = cv.height; g.drawImage(cv, 0, 0);
    return qs.map((q) => g.getImageData((q.x - r.left) * cv.width / r.width, (q.y - r.top) * cv.height / r.height, 1, 1).data[0]);
  }, [c, d]);
  const [c0, d0] = await seen();
  await page.mouse.dblclick(c.x, c.y);
  const [c1, d1] = await seen();
  expect(Math.abs(c1 - c0)).toBeLessThan(4); expect(d1).toBeLessThan(d0 - 15);
  // the row's double-click and its menu go in too
  await page.keyboard.press('Escape');
  await page.locator('.outliner [role=treeitem]', { hasText: 'Pair' }).locator('.row-main').click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Edit group' }).click(); expect((await S(page)).open).toBe('Pair');
  await page.keyboard.press('ControlOrMeta+a');
  await page.evaluate(() => { const { app } = (window as any).__pjx, p = app.store.project.value; app.actions.select(p.surfaces.filter((s: any) => ['A', 'B'].includes(s.name)).map((s: any) => s.id)); });
  await page.keyboard.press('Delete'); await page.keyboard.press('Escape');
  const s = await S(page); expect(s.open).toBe('Row'); expect(Object.keys(s.in).sort()).toEqual(['C', 'D', 'Row']);
});
