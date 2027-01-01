import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { freshPreset, count, viewportCentre, toolBtn, openSettings, pickPattern, addItem, openLib, closeSettings, analysis } from './helpers';

const P = (page: Page) => page.evaluate(() => { const { app } = (window as any).__pjx; return JSON.parse(JSON.stringify(app.store.project.value)); });
const lit = (page: Page) => page.evaluate(() => (window as any).__pjx.app.actions.activeProjectors().map((x: any) => x.name));
const row = (page: Page, name: string) => page.locator('.outliner .row', { hasText: name }).first();

test('filter the scene list, switch elements on and off', async ({ page }) => {
  await freshPreset(page);
  const rows = page.locator('.outliner .row');
  const before = await rows.count();
  await page.getByLabel('Filter the scene list').fill('PJ 1');
  await expect(rows).toHaveCount(1);
  await page.getByLabel('Filter the scene list').fill('');
  await expect(rows).toHaveCount(before);
  await page.getByRole('button', { name: 'Filter by type or folder' }).click();
  await page.getByLabel('Show only this type').selectOption('projector');
  await expect(rows).toHaveCount(await count(page, 'Projectors'));
  await page.getByLabel('Show only this type').selectOption('all');

  await row(page, 'PJ 1').getByRole('button', { name: 'Hide PJ 1' }).click();
  expect(await lit(page)).not.toContain('PJ 1');
  await expect(row(page, 'PJ 1')).toHaveClass(/off/);
  await row(page, 'PJ 1').locator('.row-main').click();
  await page.keyboard.press('h');
  expect(await lit(page)).toContain('PJ 1');
});

test('closed groups and effectors stay closed in the Scene list, after another tab and a reload', async ({ page }) => {
  await freshPreset(page);
  await page.evaluate(() => { const { actions, store } = (window as any).__pjx.app; const p = store.project.value;
    actions.select([p.surfaces[0].id]); actions.addNode('group'); actions.select([p.projectors[0].id]); actions.addEffector('line'); });
  const folders = page.locator('.outliner .row[aria-expanded]'), tab = (name: string) => page.locator('.outliner').getByRole('tab', { name }).click();
  const allAre = async (open: string) => { await expect(folders).toHaveCount(2); for (const i of [0, 1]) await expect(folders.nth(i)).toHaveAttribute('aria-expanded', open); };
  await allAre('true');
  for (const i of [0, 1]) await folders.nth(i).locator('.twisty').click();
  await allAre('false');
  await tab('Add'); await tab('Scene'); await allAre('false');
  await folders.nth(0).locator('.twisty').click(); await tab('Layers'); await tab('Scene');
  await expect(folders.nth(0)).toHaveAttribute('aria-expanded', 'true'); await expect(folders.nth(1)).toHaveAttribute('aria-expanded', 'false');
  await folders.nth(0).locator('.twisty').click();
  await page.waitForTimeout(1500); // autosave
  await page.reload(); await page.waitForFunction(() => (window as any).__pjx?.app?.store.project.value.effectors.length); await allAre('false');
});

test('design options are separate: anchors, arrays and surfaces of one never touch another', async ({ page }) => {
  await freshPreset(page);
  const option = async (name: RegExp | string) => { await page.getByRole('button', { name: /^Option:/ }).click(); await page.getByRole('menuitem', { name }).click(); };
  const stage = async () => { const p = await P(page); return { surfaces: p.surfaces, projectors: p.projectors, nodes: p.nodes, effectors: p.effectors }; };
  const seen = () => page.evaluate(() => { const { app } = (window as any).__pjx; return { walls: app.vp.sync.surfaceRoots().map((o: any) => +o.position.x.toFixed(3)), lights: app.actions.activeProjectors().map((x: any) => +x.position[0].toFixed(3)) }; });
  await page.evaluate(() => { const { actions, store } = (window as any).__pjx.app; const p = store.project.value;
    actions.select([p.surfaces[0].id, p.projectors[0].id]); actions.addNode('anchor'); actions.select([p.projectors[1].id]); actions.addEffector('line'); });
  const a = await stage(), seenA = await seen();
  await option('Duplicate this option'); expect(await stage()).toEqual(a);
  await page.evaluate(() => { const { store } = (window as any).__pjx.app; store.commit('Array', (d: any) => { d.effectors[0].count = 6; }); });
  await row(page, 'Anchor 1').locator('.row-main').click();
  const x = page.locator('.inspector .group-block').filter({ has: page.locator('h4', { hasText: /^Position$/ }) }).locator('input').first(); await x.fill('3'); await x.press('Enter');
  const b = await stage(); expect(b.nodes[0].position[0]).toBe(3); expect((await seen()).walls).not.toEqual(seenA.walls); expect((await seen()).lights.length).toBe(seenA.lights.length + 2);
  await option(/○ Option A$/); expect(await stage()).toEqual(a); await expect.poll(seen).toEqual(seenA);
  // the anchor and what it holds to the other option; one Undo brings it back
  await row(page, 'Anchor 1').locator('.row-main').click(); await page.locator('.inspector').getByLabel('Option', { exact: true }).selectOption({ label: 'Option A copy' });
  await expect(page.locator('.outliner')).not.toContainText('Screen wall'); await expect(page.locator('.outliner')).not.toContainText('Anchor 1');
  await option(/Option A copy/); await expect(page.locator('.outliner .row', { hasText: 'Screen wall' })).toHaveCount(2); expect((await stage()).nodes).toHaveLength(2);
  await page.keyboard.press('ControlOrMeta+z'); await page.keyboard.press('ControlOrMeta+z'); expect(await stage()).toEqual(a);
  // an empty one starts with nothing, and a reload keeps them all
  await option('New empty option'); await expect.poll(seen).toEqual({ walls: [], lights: [] });
  await page.evaluate(() => (window as any).__pjx.app.flushAutosave()); await page.reload();
  await expect(page.getByRole('button', { name: /^Option:/ })).toContainText('Option C'); await page.evaluate(() => { (window as any).__pjx.overlay.value = null; }); await option(/Option A copy/); expect(await stage()).toEqual(b);
});

test('copy, paste and cut', async ({ page }) => {
  await freshPreset(page);
  const n = await count(page, 'Surfaces');
  await row(page, 'Screen wall').locator('.row-main').click();
  await page.keyboard.press('ControlOrMeta+c');
  await page.keyboard.press('ControlOrMeta+v');
  expect(await count(page, 'Surfaces')).toBe(n + 1);
  await page.keyboard.press('ControlOrMeta+x');
  expect(await count(page, 'Surfaces')).toBe(n);
  await page.keyboard.press('ControlOrMeta+v');
  expect(await count(page, 'Surfaces')).toBe(n + 1);
});

test('group: a click in the view picks the group and moving it carries the members', async ({ page }) => {
  await freshPreset(page);
  await row(page, 'Screen wall').locator('.row-main').click();
  await row(page, 'PJ 1').locator('.row-main').click({ modifiers: ['Shift'] });
  await page.keyboard.press('ControlOrMeta+g');
  await expect(page.locator('.outliner [aria-expanded]')).toHaveCount(1); // the group is a folder row
  await page.keyboard.press('Escape');
  const c = await viewportCentre(page);
  await page.mouse.click(c.x, c.y); // on the wall
  await expect(page.locator('.inspector h3')).toHaveText('Group 1');
  const wall0 = (await P(page)).surfaces.find((s: any) => s.name === 'Screen wall').position[0];
  const x = page.locator('.inspector .group-block').filter({ has: page.locator('h4', { hasText: /^Position$/ }) }).locator('input').first();
  const gx = (await P(page)).nodes[0].position[0];
  await x.fill(String(+(gx + 2).toFixed(2))); await x.press('Enter');
  const moved = (await P(page)).nodes[0].position[0] - gx;
  const p = await P(page);
  expect(p.surfaces.find((s: any) => s.name === 'Screen wall').position[0]).toBeCloseTo(wall0 + moved, 5);
  expect(moved).toBeCloseTo(2, 1);
  // Delete on the group removes what is inside it too; Ungroup keeps the members
  const ids = async () => { const q = await P(page); return [q.nodes.length, q.surfaces.some((s: any) => s.name === 'Screen wall'), q.projectors.some((s: any) => s.name === 'PJ 1')]; };
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.select([app.store.project.value.nodes[0].id]); app.actions.deleteSelection(); });
  expect(await ids()).toEqual([0, false, false]);
  await page.keyboard.press('ControlOrMeta+z');
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.select([app.store.project.value.nodes[0].id]); app.actions.ungroup(); });
  expect(await ids()).toEqual([0, true, true]);
});

test('deleting a preset room (an anchor) deletes its walls and floor', async ({ page }) => {
  await freshPreset(page);
  const before = (await P(page)).surfaces.length;
  await page.evaluate(() => { const a = (window as any).__pjx.app.actions; a.addPresetSurfaces('room'); a.deleteSelection(); });
  const q = await P(page);
  expect(q.surfaces.length).toBe(before);
  expect(q.nodes.length).toBe(0);
});

test('circular array stays live, then bakes into a group', async ({ page }) => {
  await freshPreset(page);
  const base = (await lit(page)).length;
  await row(page, 'PJ 1').locator('.row-main').click();
  await page.locator('.inspector').getByRole('button', { name: 'Circular array' }).click(); await page.getByRole('dialog', { name: 'Array spread' }).getByRole('button', { name: /From the original/ }).click();
  expect((await lit(page)).length).toBe(base + 5);
  const countField = page.locator('.inspector').getByLabel(/Count/);
  await countField.fill('3'); await countField.press('Enter');
  expect((await lit(page)).length).toBe(base + 2);
  // change the source: the copies follow
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.store.commit('t', (d: any) => { d.projectors.find((x: any) => x.name === 'PJ 1').lumens = 12345; }); });
  const copies = await page.evaluate(() => (window as any).__pjx.app.actions.activeProjectors().filter((x: any) => x.id.includes('~')).map((x: any) => x.lumens));
  expect(copies).toEqual([12345, 12345]);
  await row(page, 'Circular array').locator('.row-main').click();
  await page.getByRole('button', { name: 'Bake into a group' }).click();
  const p = await P(page);
  expect(p.effectors).toHaveLength(0);
  expect(p.projectors.filter((x: any) => x.parentId === p.nodes[0].id)).toHaveLength(3);
  expect((await lit(page)).length).toBe(base + 2);
});

test('line array has position and rotation like an anchor: moving it carries the source and the copies', async ({ page }) => {
  await freshPreset(page);
  await row(page, 'PJ 1').locator('.row-main').click();
  const x0 = (await P(page)).projectors.find((x: any) => x.name === 'PJ 1').position[0];
  await page.locator('.inspector').getByRole('button', { name: 'Line array' }).click(); await page.getByRole('dialog', { name: 'Array spread' }).getByRole('button', { name: /From the original/ }).click();
  const group = (t: string) => page.locator('.inspector .group-block').filter({ has: page.locator('h4', { hasText: new RegExp(`^${t}$`) }) });
  const x = group('Position').locator('input').first();
  const ex0 = (await P(page)).effectors[0].position[0];
  await x.fill(String(Number(await x.inputValue()) + 3)); await x.press('Enter');
  const shift = (await P(page)).effectors[0].position[0] - ex0; // the field shows a rounded value
  const xs = () => page.evaluate(() => (window as any).__pjx.app.actions.activeProjectors().filter((p: any) => p.name.startsWith('PJ 1')).map((p: any) => p.position[0]));
  const moved = await xs();
  expect(shift).toBeCloseTo(3, 1);
  expect(moved[0]).toBeCloseTo(x0 + shift, 6); // the source came along
  expect(moved).toHaveLength(4);
  const ry = group('Rotation').locator('input').nth(2); // Z is up: the turn about the vertical is the Z field
  await ry.fill('90'); await ry.press('Enter');
  const turned = await page.evaluate(() => (window as any).__pjx.app.actions.activeProjectors().filter((p: any) => p.name.startsWith('PJ 1')).map((p: any) => p.position));
  expect(turned[3][0]).toBeCloseTo(turned[0][0], 3); // the row now runs along Z
  expect(Math.abs(turned[3][2] - turned[0][2])).toBeCloseTo(6, 3);
});

test('test pattern on one projector and on a selection', async ({ page }) => {
  await freshPreset(page);
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await row(page, 'PJ 1').locator('.row-main').click();
  await page.locator('.inspector').getByRole('button', { name: 'Look through lens' }).click();
  const shot = () => page.evaluate(() => (window as any).__pjx.app.vp.screenshot());
  const before = await shot();
  await pickPattern(page, 'Grid');
  expect(await shot()).not.toBe(before);
  await page.locator('.viewbar').getByRole('button', { name: 'Perspective' }).click();
  await row(page, 'PJ 2').locator('.row-main').click({ modifiers: ['Shift'] });
  await pickPattern(page, 'Colour bars');
  const pats = (await P(page)).projectors.filter((x: any) => ['PJ 1', 'PJ 2'].includes(x.name)).map((x: any) => x.pattern);
  expect(pats).toEqual(['bars', 'bars']);
  expect(errors.filter((e) => /shader|WebGL|GL_/i.test(e))).toEqual([]);
});

test('test pattern options: border, ID, cells, uploaded image', async ({ page }) => {
  await freshPreset(page);
  await row(page, 'PJ 1').locator('.row-main').click();
  const ins = page.locator('.inspector');
  await ins.getByRole('button', { name: 'Look through lens' }).click();
  const shot = () => page.evaluate(() => (window as any).__pjx.app.vp.screenshot());
  await pickPattern(page, 'Grid');
  let last = await shot();
  const changed = async () => { await expect.poll(shot).not.toBe(last); last = await shot(); };
  await ins.getByLabel('Cells across').fill('4'); await ins.getByLabel('Cells across').press('Enter');
  await changed();
  await ins.getByText('Border round the image').click();
  await changed();
  await ins.getByText('Show projector ID').click();
  await changed();
  const o = (await P(page)).projectors.find((x: any) => x.name === 'PJ 1').patternOptions;
  expect(o).toMatchObject({ cellsX: 4, border: true, showId: true });
  await pickPattern(page, 'Image');
  const chooser = page.waitForEvent('filechooser');
  await ins.getByRole('button', { name: 'Upload an image…' }).click();
  // 2x2 red PNG
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEklEQVR4nGP4z8DAwMDAxMAAAAZ+AQPUhNoXAAAAAElFTkSuQmCC', 'base64');
  await (await chooser).setFiles({ name: 'red.png', mimeType: 'image/png', buffer: png });
  await expect(ins).toContainText('red.png');
  await changed();
});

test('any element can become a component; an anchor keeps its kind', async ({ page }) => {
  await freshPreset(page);
  const ins = page.locator('.inspector');
  await row(page, 'Screen wall').locator('.row-main').click();
  await ins.getByRole('button', { name: 'Make component' }).click();
  await ins.getByRole('button', { name: 'Place a copy' }).click();
  const p = await P(page), wall = p.surfaces.find((x: any) => x.name === 'Screen wall');
  const comp = p.nodes.find((x: any) => x.component);
  expect(wall.parentId).toBe(comp.id);
  expect(p.instances.map((x: any) => x.componentId)).toEqual([comp.id]);
  expect(await page.evaluate(() => (window as any).__pjx.app.vp.sync.objectFor([...(window as any).__pjx.app.store.project.value.instances][0].id) != null)).toBe(true);
  // an anchor made a component stays an anchor
  await row(page, 'PJ 1').locator('.row-main').click();
  await page.evaluate(() => (window as any).__pjx.app.actions.addNode('anchor'));
  await ins.getByRole('button', { name: 'Make component' }).click();
  const n = (await P(page)).nodes.find((x: any) => x.component && x.type === 'anchor');
  expect(n).toBeTruthy();
});

test('snap defaults apply to new projects', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Empty project' }).click();
  await openSettings(page, 'Snapping');
  const move = page.getByLabel('Default move snap');
  await move.fill('0.25'); await move.press('Tab');
  await closeSettings(page);
  await toolBtn(page, 'Dashboard').click();
  await page.getByRole('button', { name: 'Empty project' }).click();
  expect((await P(page)).settings.snap.move).toBe(0.25);
});

test('components work like SketchUp: equal copies, edit in place, scale and flip, make unique, explode, components list', async ({ page }) => {
  await freshPreset(page);
  const ins = page.locator('.inspector');
  await row(page, 'PJ 1').locator('.row-main').click();
  await ins.getByRole('button', { name: 'Make component' }).click();
  await expect(page.locator('.outliner')).not.toContainText('master'); // no master: every copy is equal
  await ins.getByRole('button', { name: 'Place a copy' }).click();
  await ins.getByRole('button', { name: 'Place a copy' }).click(); // from the new copy: copy 3
  await expect(ins).toContainText('One of 3 copies');
  const base = (await lit(page)).length;
  // edit in place from a copy that is not the one holding the parts: every copy changes
  await row(page, 'Component 1 2').locator('.row-main').click();
  await ins.getByRole('button', { name: 'Edit component' }).click();
  await expect(page.locator('.comp-banner')).toContainText('all 3 copies change');
  expect((await lit(page)).length).toBe(base); // nothing moved or vanished
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.store.commit('t', (d: any) => { d.projectors.find((x: any) => x.name === 'PJ 1').lumens = 7777; }); });
  const lumens = await page.evaluate(() => (window as any).__pjx.app.actions.activeProjectors().filter((x: any) => x.name.startsWith('PJ 1')).map((x: any) => x.lumens));
  expect(lumens).toEqual([7777, 7777, 7777]);
  await page.keyboard.press('Escape'); // Esc closes the open component
  await expect(page.locator('.comp-banner')).toHaveCount(0);
  // flip one copy: only it mirrors
  await row(page, 'Component 1 3').locator('.row-main').click();
  await ins.getByRole('button', { name: 'Flip X' }).click();
  expect((await P(page)).instances.find((x: any) => x.name === 'Component 1 3').scale).toEqual([-1, 1, 1]);
  await ins.getByRole('button', { name: 'Reset scale' }).click();
  expect((await P(page)).instances.find((x: any) => x.name === 'Component 1 3').scale).toBeUndefined();
  // the Components tab lists it with its copy count
  await openLib(page, 'Components');
  await expect(page.locator('.comp-lib')).toContainText('3 copies');
  await page.getByRole('tab', { name: 'Scene' }).click();
  // make unique, then explode another
  await ins.getByRole('button', { name: 'Make unique' }).click();
  let p = await P(page);
  expect(p.nodes.filter((x: any) => x.component)).toHaveLength(2);
  expect(p.instances).toHaveLength(1);
  await row(page, 'Component 1 2').locator('.row-main').click();
  await ins.getByRole('button', { name: 'Explode' }).click();
  p = await P(page);
  expect(p.instances).toHaveLength(0);
  expect((await lit(page)).length).toBe(base);
  expect(p.projectors.filter((x: any) => x.lumens === 7777)).toHaveLength(3);
});

test('blank anchor, drag an element onto it, and turn about a moved anchor point', async ({ page }) => {
  await freshPreset(page);
  await page.evaluate(() => (window as any).__pjx.app.actions.select([]));
  await toolBtn(page, 'Anchor').click();
  await expect(page.locator('.outliner')).toContainText('Anchor 1');
  await row(page, 'Screen wall').locator('.row-main').click();
  await row(page, 'Screen wall').dragTo(row(page, 'Anchor 1'));
  let p = await P(page);
  expect(p.surfaces.find((s: any) => s.name === 'Screen wall').parentId).toBe(p.nodes[0].id);
  // anchor point via the inspector, then rotate about it: the anchor point stays put
  await row(page, 'Screen wall').locator('.row-main').click();
  const piv = page.locator('.inspector [data-section="Position"]').getByRole('group', { name: 'Anchor point' }).locator('input');
  await piv.first().fill('1'); await piv.first().press('Enter');
  const pw = () => page.evaluate(() => (window as any).__pjx.handles.object.position.toArray().map((v: number) => +v.toFixed(3)));
  const rot = page.locator('.inspector .group-block').filter({ has: page.locator('h4', { hasText: /^Rotation$/ }) }).locator('input');
  const at = await pw();
  await rot.nth(1).fill('90'); await rot.nth(1).press('Enter');
  await page.waitForTimeout(100);
  expect(await pw()).toEqual(at); // turned about the anchor point, which stayed put
  p = await P(page);
  expect(p.surfaces.find((s: any) => s.name === 'Screen wall').pivot[0]).toBe(1);
});

test('a selected group and a baked array show a selection box; baked items are clickable one by one', async ({ page }) => {
  await freshPreset(page);
  const boxes = () => page.evaluate(() => { const out: number[] = []; (window as any).__pjx.app.vp.scene.traverse((o: any) => { if (o.type === 'Box3Helper') out.push(o.box.max.x - o.box.min.x); }); return out; });
  await row(page, 'PJ 1').locator('.row-main').click();
  await page.keyboard.down('Shift'); await row(page, 'PJ 2').locator('.row-main').click(); await page.keyboard.up('Shift');
  await page.keyboard.press('Control+g');
  const g = await boxes();
  expect(g).toHaveLength(1);
  expect(g[0]).toBeGreaterThan(1); // round both projectors, not the small anchor marker
  const p = await P(page);
  expect(p.nodes.find((n: any) => n.type === 'group')).toBeTruthy();
  // bake a line array: the result is an anchor, so a click on one baked copy picks that copy
  await row(page, 'Screen wall').locator('.row-main').click();
  await page.locator('.inspector').getByRole('button', { name: 'Line array' }).click(); await page.getByRole('dialog', { name: 'Array spread' }).getByRole('button', { name: /From the original/ }).click();
  await page.getByRole('button', { name: 'Bake into a group' }).click();
  const q = await P(page);
  const baked = q.nodes.find((n: any) => n.name.includes('baked'));
  expect(baked.type).toBe('anchor');
  const copy = q.surfaces.find((s: any) => s.parentId === baked.id && s.id.startsWith('bake'));
  expect(await page.evaluate((id) => { const { app } = (window as any).__pjx; return app.vp.sync.idFor(app.vp.sync.objectFor(id)); }, copy.id)).toBe(copy.id);
});

test('undo still works after the page is reloaded', async ({ page }) => {
  await freshPreset(page);
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.store.commit('Rename', (d: any) => { d.projectors[0].name = 'Renamed'; }); });
  await page.evaluate(() => (window as any).__pjx.app.flushAutosave?.());
  await page.waitForTimeout(1200);
  await page.reload(); await page.locator('.continue').click(); // behind Home the keys do nothing
  await expect(page.locator('.outliner')).toContainText('Renamed'); await expect(page.locator('.home')).toHaveCount(0);
  await page.keyboard.press('Control+z');
  await expect(page.locator('.outliner')).not.toContainText('Renamed');
});

test('scene list: effectors are folders, rows reorder and go into folders, Shift selects a range', async ({ page }) => {
  await freshPreset(page);
  await row(page, 'PJ 1').locator('.row-main').click();
  await page.locator('.inspector').getByRole('button', { name: 'Line array' }).click(); await page.getByRole('dialog', { name: 'Array spread' }).getByRole('button', { name: /From the original/ }).click();
  let p = await P(page);
  const eff = p.effectors[0];
  expect(p.projectors.find((x: any) => x.name === 'PJ 1').parentId).toBe(eff.id); // the source sits inside its effector
  // drag Screen wall into the effector folder, then PJ 2 before the effector
  const drag = async (from: string, to: string, f: number) => {
    const t = (await row(page, to).boundingBox())!;
    await row(page, from).dragTo(row(page, to), { targetPosition: { x: 40, y: t.height * f } });
  };
  await drag('Screen wall', eff.name, 0.5);
  p = await P(page);
  expect(p.surfaces.find((x: any) => x.name === 'Screen wall').parentId).toBe(eff.id);
  await drag('PJ 2', eff.name, 0.1);
  const names = await page.locator('.outliner .row .row-name').allInnerTexts();
  expect(names.indexOf('PJ 2')).toBeLessThan(names.indexOf(eff.name));
  // Shift range from the first row to the last
  await page.locator('.outliner .row .row-main').first().click();
  await page.locator('.outliner .row .row-main').last().click({ modifiers: ['Shift'] });
  expect(await page.evaluate(() => (window as any).__pjx.app.store.selection.value.length)).toBe(names.length);
  // hide the folder: its source and copies go dark
  await row(page, eff.name).getByRole('button', { name: `Hide ${eff.name}` }).click();
  expect(await lit(page)).not.toContain('PJ 1');
});

test('measurement: lands in a Measurements folder, has handles, a note and a text override; snaps with an indicator', async ({ page }) => {
  await freshPreset(page);
  const b = (await page.locator('.viewport canvas').boundingBox())!;
  await page.keyboard.press('t');
  await expect(page.getByRole('group', { name: 'Measure snapping' })).toBeVisible();
  await page.getByRole('radio', { name: 'X', exact: true }).click();
  await page.mouse.move(b.x + b.width / 2 - 60, b.y + b.height / 2);
  await page.mouse.click(b.x + b.width / 2 - 60, b.y + b.height / 2);
  await page.mouse.move(b.x + b.width / 2 + 60, b.y + b.height / 2 - 30);
  await expect(page.locator('.toolbar .hint')).toContainText('Straight line');
  await page.mouse.click(b.x + b.width / 2 + 60, b.y + b.height / 2 - 30);
  let p = await P(page);
  const m = p.measurements[0];
  expect(m.a[1]).toBeCloseTo(m.b[1], 6); expect(m.a[2]).toBeCloseTo(m.b[2], 6); // held on the X line
  const folder = p.nodes.find((n: any) => n.id === m.parentId);
  expect(folder.name).toBe('Measurements');
  await expect(page.locator('.outliner .row-main', { hasText: /^Measurements$/ }).locator('svg path')).toHaveAttribute('d', /^M2 11 11 2/); // ruler, not the anchor
  await page.keyboard.press('Escape');
  await page.locator('.outliner .row-main', { hasText: /^\d+\.\d+ m$/ }).first().click();
  await page.locator('.inspector').getByLabel('Note (second line)').fill('Stage left');
  await page.locator('.inspector').getByLabel('Note (second line)').press('Enter');
  await page.locator('.inspector').getByLabel(/Text shown/).fill('Wall gap');
  await page.locator('.inspector').getByLabel(/Text shown/).press('Enter');
  p = await P(page);
  expect(p.measurements[0].note).toBe('Stage left');
  await expect(page.locator('.outliner')).toContainText('Wall gap');
  await page.keyboard.press('m');
  expect(await page.evaluate(() => !!(window as any).__pjx.handles.object)).toBe(true);
});

test('symmetry asks which plane with pictures, and the plane can be changed later', async ({ page }) => {
  await freshPreset(page);
  await row(page, 'PJ 1').locator('.row-main').click();
  await page.locator('.inspector').getByRole('button', { name: 'Symmetry…' }).click();
  await page.getByRole('dialog', { name: 'Symmetry plane' }).getByRole('button', { name: /Up ↕ down/ }).click();
  let p = await P(page);
  expect(p.effectors[0]).toMatchObject({ effect: 'mirror', axis: 'y', position: [0, 0, 0] });
  await page.locator('.inspector').getByRole('button', { name: 'Choose the mirror plane…' }).click();
  await page.getByRole('button', { name: /Front ↔ back/ }).click();
  p = await P(page);
  expect(p.effectors[0].axis).toBe('z');
});

test('projector: lock the aim to the image centre, custom lens with suggestions, drag the image edge to zoom', async ({ page }) => {
  await freshPreset(page);
  await row(page, 'PJ 1').locator('.row-main').click();
  await page.locator('.inspector').getByRole('checkbox', { name: 'Lock aim' }).check();
  let p = await P(page);
  const lock = p.projectors.find((x: any) => x.name === 'PJ 1').aimLock;
  expect(lock).toHaveLength(3);
  // move the projector: it keeps pointing at the locked point
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.store.commit('Move', (d: any) => { d.projectors.find((x: any) => x.name === 'PJ 1').position[0] += 2; }); });
  const c = await page.evaluate(() => { const { app } = (window as any).__pjx; const x = app.store.project.value.projectors.find((y: any) => y.name === 'PJ 1'); return app.vp.sync.centreOf(x.id)?.point; });
  c.forEach((v: number, i: number) => expect(v).toBeCloseTo(lock[i], 2));
  // custom lens: no limits, and library lenses that fit are offered
  await page.locator('.inspector').getByRole('combobox', { name: 'Lens', exact: true }).selectOption('custom');
  await expect(page.locator('.inspector .suggest')).toBeVisible();
  // drag the right edge of the image outward: the throw ratio drops (wider image)
  const before = (await P(page)).projectors.find((x: any) => x.name === 'PJ 1').throwRatio;
  const edge = await page.evaluate(() => {
    const { app, THREE } = (window as any).__pjx;
    const x = app.store.project.value.projectors.find((y: any) => y.name === 'PJ 1');
    const seg = app.vp.sync.outlineOf(x.id).filter((s: any) => s.side === 1)[10];
    const r = app.vp.renderer.domElement.getBoundingClientRect();
    const scr = (w: number[]) => { const v = new THREE.Vector3(...w).project(app.vp.camera); return { x: ((v.x + 1) / 2) * r.width + r.left, y: ((1 - v.y) / 2) * r.height + r.top }; };
    const e = scr(seg.a), c = scr(app.vp.sync.centreOf(x.id).point);
    const len = Math.hypot(e.x - c.x, e.y - c.y);
    return { ...e, dx: ((e.x - c.x) / len) * 40, dy: ((e.y - c.y) / len) * 40 }; // 40 px further from the image centre
  });
  await page.mouse.move(edge.x, edge.y);
  await expect.poll(() => page.evaluate(() => (window as any).__pjx.app.vp.pad.style.cursor)).toBe('ew-resize');
  await page.mouse.down();
  await page.mouse.move(edge.x, edge.y + 0.5); // grabbing the edge alone barely changes the zoom
  expect(Math.abs((await P(page)).projectors.find((x: any) => x.name === 'PJ 1').throwRatio - before)).toBeLessThan(0.02);
  await page.mouse.move(edge.x + edge.dx, edge.y + edge.dy, { steps: 4 });
  await page.mouse.up();
  const after = (await P(page)).projectors.find((x: any) => x.name === 'PJ 1').throwRatio;
  expect(after).toBeLessThan(before);
});

test('beam rectangle in the air: drag its corner to zoom; a library lens stops at its limit and turns orange', async ({ page }) => {
  await freshPreset(page);
  // aim PJ 1 away from every surface: its beam ends in the air
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.store.commit('Aim', (d: any) => { const x = d.projectors.find((y: any) => y.name === 'PJ 1'); x.pan = Math.PI; x.tilt = 0.6; }); });
  await row(page, 'PJ 1').locator('.row-main').click();
  const corner = () => page.evaluate(() => {
    const { app, THREE } = (window as any).__pjx;
    const x = app.store.project.value.projectors.find((y: any) => y.name === 'PJ 1');
    const fr = app.vp.sync.frameOf(x.id), r = app.vp.renderer.domElement.getBoundingClientRect();
    const scr = (w: number[]) => { const v = new THREE.Vector3(...w).project(app.vp.camera); return [((v.x + 1) / 2) * r.width + r.left, ((1 - v.y) / 2) * r.height + r.top]; };
    const k = fr.corners.map(scr), mid = [(k[0][0] + k[2][0]) / 2, (k[0][1] + k[2][1]) / 2];
    return { x: k[2][0], y: k[2][1], ox: k[2][0] - mid[0], oy: k[2][1] - mid[1] };
  });
  // look at the beam from behind its projector so its whole rectangle is on screen
  await page.evaluate(() => {
    const { app } = (window as any).__pjx;
    const x = app.store.project.value.projectors.find((y: any) => y.name === 'PJ 1');
    const c = app.vp.sync.frameOf(x.id).corners, t = [0, 1, 2].map((i) => c.reduce((s: number, v: number[]) => s + v[i], 0) / 4);
    const pos = [0, 1, 2].map((i) => x.position[i] + (x.position[i] - t[i]) * 0.8 + (i === 1 ? 1 : 0));
    app.vp.applyView({ kind: 'persp', position: pos, target: t, up: [0, 1, 0], zoom: 1 });
  });
  await page.waitForTimeout(300);
  const k = await corner();
  const throwOf = async () => (await P(page)).projectors.find((x: any) => x.name === 'PJ 1').throwRatio;
  const t0 = await throwOf();
  // the selected beam is labelled: width, height, throw ratio
  const tags = await page.evaluate(() => { const { app } = (window as any).__pjx; let t = ''; app.vp.scene.traverse((o: any) => { if (o.userData?.tagText) t = o.userData.tagText; }); return t; });
  expect(tags).toMatch(new RegExp(`^[\\d.]+ m\\|[\\d.]+ m\\|Throw ${t0.toFixed(2)}:1`));
  await page.mouse.move(k.x, k.y);
  await expect.poll(() => page.evaluate(() => (window as any).__pjx.app.vp.pad.style.cursor)).toBe('nwse-resize');
  await page.mouse.down();
  await page.mouse.move(k.x + k.ox * 0.5, k.y + k.oy * 0.5, { steps: 4 }); // 50 % bigger image
  await page.mouse.up();
  const t1 = await throwOf();
  expect(t1).toBeLessThan(t0);
  const p = (await P(page)).projectors.find((x: any) => x.name === 'PJ 1');
  expect(t1).toBeGreaterThanOrEqual(p.limits.throwMin - 1e-9); // a library lens never goes past its range
  const colour = await page.evaluate(() => { const { app } = (window as any).__pjx; let c = ''; app.vp.scene.traverse((o: any) => { if (o.isLineSegments && o.parent?.userData?.body && o.material.color.getHexString() === 'ff9f43') c = 'orange'; }); return c; });
  if (t1 <= p.limits.throwMin + 1e-6) expect(colour).toBe('orange');
});

test('geometry: sizes and scale factor stay in proportion, or change alone when unlinked', async ({ page }) => {
  await freshPreset(page);
  const field = (label: string) => page.locator('.inspector .group-block').filter({ has: page.locator('h4', { hasText: /^Geometry$/ }) }).getByLabel(new RegExp(`^${label}\\b`));
  const S = () => page.evaluate(() => JSON.parse(JSON.stringify((window as any).__pjx.app.store.project.value.surfaces.at(-1))));
  // a wall: width doubles, height follows
  await row(page, 'Screen wall').locator('.row-main').click();
  const w0 = (await S()).params;
  await field('Width').fill(String(w0.width * 2)); await field('Width').press('Enter');
  await expect.poll(async () => (await S()).params.height).toBeCloseTo(w0.height * 2, 3);
  // an imported 2 × 0.5 × 1 m crate: W 4 m scales it all to 200 %
  const obj = 'v 0 0 0\nv 2000 0 0\nv 2000 1000 0\nv 0 1000 0\nv 0 0 500\nv 2000 0 500\nv 2000 1000 500\nv 0 1000 500\nf 1 2 3 4\nf 5 6 7 8\nf 1 2 6 5\nf 4 3 7 8\n';
  await page.evaluate((o) => (window as any).__pjx.app.actions.importFiles([new File([o], 'crate.obj')]), obj);
  expect(await page.locator('.tree > li').evaluateAll((l) => { const i = l.findIndex((e) => e.textContent!.startsWith('crate')); return l.slice(0, i).findLast((e) => e.classList.contains('tree-head'))!.textContent; })).toBe('Imported models1'); // not under Anchors and groups
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.select([app.store.project.value.surfaces.at(-1).id]); }); // the import selects its group; open the model itself
  await expect(field('W')).toHaveValue('2');
  await field('W').fill('4'); await field('W').press('Enter');
  await expect.poll(async () => (await S()).scale).toEqual([2, 2, 2]);
  await expect(field('H')).toHaveValue('2');
  await expect(field('Scale Z')).toHaveValue('200');
  // unlinked: only the height changes
  await page.locator('.inspector').getByLabel('Keep proportions').uncheck();
  await field('Scale Z').fill('50'); await field('Scale Z').press('Enter');
  await expect.poll(async () => (await S()).scale).toEqual([2, 0.5, 2]);
  await expect(field('H')).toHaveValue('0.5');
  await expect(field('W')).toHaveValue('4');
});

test('a circle array starts at 0, 0, 0 and turns about it until moved', async ({ page }) => {
  await freshPreset(page);
  await row(page, 'Screen wall').locator('.row-main').click();
  await toolBtn(page, 'Circle').click();
  await page.getByRole('dialog', { name: 'Array spread' }).getByRole('button', { name: /Centre spread/ }).click(); // the spread popup comes first
  const e = await page.evaluate(() => (window as any).__pjx.app.store.project.value.effectors.at(-1));
  expect(e.effect).toBe('circle');
  expect(e.spread).toBe('centre');
  expect(e.position).toEqual([0, 0, 0]);
});

test('a test pattern shows only in Coverage; other analyses look as without it', async ({ page }) => {
  await freshPreset(page);
  const shot = () => page.evaluate(() => (window as any).__pjx.app.vp.screenshot());
  const mode = (m: string) => page.evaluate((m) => (window as any).__pjx.app.store.commit('Analysis mode', (d: any) => { d.settings.mode = m; }), m);
  const pattern = (on: boolean) => page.evaluate((on) => (window as any).__pjx.app.store.commit('Pattern', (d: any) => { const x = d.projectors.find((y: any) => y.name === 'PJ 1'); if (on) x.pattern = 'grid'; else delete x.pattern; }), on);
  await page.evaluate(() => (window as any).__pjx.app.store.commit('Fixed range', (d: any) => { })); // the colours would shift when the figures arrive between two pictures
  await mode('coverage');
  let plain = await shot();
  await pattern(true);
  await expect.poll(shot).not.toBe(plain); // coverage shows it
  for (const m of ['brightness', 'pixels', 'overlap']) {
    await pattern(false); await mode(m); await page.waitForTimeout(200); plain = await shot();
    await pattern(true); await page.waitForTimeout(400);
    expect(await shot(), m).toBe(plain);
  }
});

test('settings: length units show everywhere while data stays metres; beams off keeps only the selected one', async ({ page }) => {
  await freshPreset(page);
  await row(page, 'Screen wall').locator('.row-main').click();
  const width = page.locator('.inspector').getByLabel(/^Width/);
  await expect(width).toHaveValue('10');
  await openSettings(page, 'Units');
  await page.getByRole('radiogroup', { name: 'Length units' }).getByRole('radio', { name: 'mm' }).click();
  await page.getByRole('tab', { name: 'View' }).click(); await page.getByRole('checkbox', { name: /Projector beams/ }).uncheck();
  await closeSettings(page);
  await expect(width).toHaveValue('10000');
  await expect(page.locator('.inspector')).toContainText('Width mm');
  await width.fill('12000'); await width.press('Enter');
  await expect.poll(() => P(page).then((p) => p.surfaces[0].params.width)).toBe(12); // stored in metres
  const beams = () => page.evaluate(() => { const { app } = (window as any).__pjx; const v: boolean[] = []; app.vp.scene.traverse((o: any) => { if (o.isLineSegments && o.parent?.userData?.body) v.push(o.visible); }); return v; });
  expect(await beams()).toEqual([false, false]);
  await row(page, 'PJ 1').locator('.row-main').click();
  await expect.poll(beams).toEqual([true, false]);
  await expect(page.locator('.inspector')).toContainText(' mm'); // throw distance and image size follow
  await page.getByRole('button', { name: 'Beams', exact: true }).click(); // all beams on from the view bar
  await expect.poll(beams).toEqual([true, true]);
  await page.locator('.viewport canvas').focus(); await page.keyboard.press('b'); // and off again with B
  await expect.poll(beams).toEqual([true, false]);
  await page.evaluate(() => localStorage.removeItem('pjx:defaults'));
});

test('the aim "+" highlights on hover, drags to re-aim, and a click opens the action ring (aim lock, aim point)', async ({ page }) => {
  await freshPreset(page);
  const mark = () => page.evaluate(() => {
    const { app, THREE } = (window as any).__pjx;
    const x = app.store.project.value.projectors.find((y: any) => y.name === 'PJ 1');
    const c = app.vp.sync.centreOf(x.id), r = app.vp.renderer.domElement.getBoundingClientRect();
    const v = new THREE.Vector3(...c.point).project(app.vp.camera);
    return { x: ((v.x + 1) / 2) * r.width + r.left, y: ((1 - v.y) / 2) * r.height + r.top };
  });
  const pj = () => P(page).then((p) => p.projectors.find((x: any) => x.name === 'PJ 1'));
  const m = await mark();
  await page.mouse.move(m.x, m.y);
  await expect.poll(() => page.evaluate(() => (window as any).__pjx.app.vp.pad.style.cursor)).toBe('grab');
  // drag it sideways along the wall: the projector turns
  const pan0 = (await pj()).pan;
  await page.mouse.down(); await page.mouse.move(m.x + 60, m.y, { steps: 6 }); await page.mouse.up();
  await expect.poll(async () => (await pj()).pan).not.toBeCloseTo(pan0, 3);
  // click it: the action ring by the cursor, with the aim lock in it; Aim point… opens the pop-out to type the height
  const m2 = await mark();
  await page.mouse.move(m2.x, m2.y); await page.mouse.down(); await page.mouse.up();
  const ring = page.getByRole('menu', { name: 'Actions' });
  await ring.getByRole('menuitem', { name: 'Lock aim' }).click();
  await expect.poll(async () => !!(await pj()).aimLock).toBe(true);
  const m3 = await mark();
  await page.mouse.move(m3.x, m3.y); await page.mouse.down(); await page.mouse.up();
  await ring.getByRole('menuitem', { name: 'Aim point…' }).click();
  const pop = page.getByRole('dialog', { name: 'Aim point' });
  await expect(pop).toContainText('PJ 1 aims at');
  const z = pop.getByLabel(/^Z/);
  await z.fill('1.5'); await z.press('Enter');
  await expect.poll(async () => (await pj()).aimLock[1]).toBeCloseTo(1.5, 3); // Z up = data y
  await page.keyboard.press('Escape');
  const m4 = await mark();
  await page.mouse.move(m4.x, m4.y); await page.mouse.down(); await page.mouse.up();
  await ring.getByRole('menuitem', { name: 'Unlock aim' }).click();
  await expect.poll(async () => (await pj()).aimLock).toBeUndefined();
});

test('layers: add, assign from the list, hide (no light), lock (no click in the view); options stay top right', async ({ page }) => {
  await freshPreset(page);
  await expect(page.getByRole('button', { name: /Option:/ })).toBeVisible();
  await page.getByRole('tab', { name: 'Layers' }).click();
  await page.getByRole('button', { name: 'Add layer' }).click();
  await page.getByLabel('Layer name').fill('Screens'); await page.getByLabel('Layer name').press('Enter');
  await page.getByRole('tab', { name: 'Scene' }).click();
  await page.getByLabel('Layer of Screen wall').selectOption({ label: 'Screens' });
  const wall = () => P(page).then((p) => p.surfaces.find((s: any) => s.name === 'Screen wall'));
  expect((await wall()).viewLayerId).toBeTruthy();
  // lock: a click on the wall in the view selects nothing
  await page.getByRole('tab', { name: 'Layers' }).click();
  await page.getByRole('button', { name: 'Lock Screens' }).click();
  await page.evaluate(() => (window as any).__pjx.app.actions.select([]));
  const c = await viewportCentre(page);
  await page.mouse.click(c.x, c.y);
  expect(await page.evaluate(() => (window as any).__pjx.app.store.selection.value)).toEqual([]);
  // hide: the wall is gone from the view and the analysis
  await page.getByRole('button', { name: 'Hide Screens' }).click();
  await expect.poll(() => page.evaluate(() => (window as any).__pjx.app.vp.sync.surfaceRoots().length)).toBe(0);
  // the count selects what is on the layer
  await page.getByRole('button', { name: 'Show Screens' }).click();
  await page.locator('.layer-row').filter({ has: page.getByLabel('Layer name') }).getByRole('button', { name: '1' }).click();
  expect(await page.evaluate(() => (window as any).__pjx.app.store.selection.value.length)).toBe(1);
});

test('active layer: new items go on it, copies keep theirs, the view shows and switches it', async ({ page }) => {
  await freshPreset(page);
  await expect(page.getByLabel('Active layer')).toHaveCount(0); // no layers yet, no indicator
  await page.getByRole('tab', { name: 'Layers' }).click();
  await page.getByRole('button', { name: 'Add layer' }).click();
  await page.getByRole('button', { name: 'Add layer' }).click();
  const [one, two] = (await P(page)).viewLayers.map((l: any) => l.id);
  await page.getByLabel('Layer name').first().click();
  await expect(page.getByRole('radio', { name: 'Work on Layer 1' })).toBeChecked();
  await expect(page.getByLabel('Active layer')).toHaveValue(one);
  const run = (fn: string) => page.evaluate((f) => { new Function('a', f)((window as any).__pjx.app.actions); }, fn);
  const last = async (k: string) => (await P(page))[k].at(-1);
  await run('a.select([]); a.addProjector()');
  expect((await last('projectors')).viewLayerId).toBe(one);
  await page.getByLabel('Active layer').selectOption(two);
  await run('a.duplicateSelection()'); // the copy stays with its original
  expect((await last('projectors')).viewLayerId).toBe(one);
  await run("a.select([]); a.addSurface('wall')"); expect((await last('surfaces')).viewLayerId).toBe(two);
  await run('a.select([]); a.addSeat()'); expect((await last('seats')).viewLayerId).toBe(two);
  await run("a.addNode('group')"); expect((await last('nodes')).viewLayerId).toBeUndefined(); // around an item that exists
  await run("a.select([]); a.addPresetSurfaces('room')"); expect((await last('nodes')).viewLayerId).toBe(two);
  await page.getByRole('button', { name: 'Hide Layer 2' }).click();
  await expect(page.locator('.active-layer')).toContainText('hidden');
  await page.getByRole('button', { name: 'Delete Layer 2' }).click();
  await expect(page.getByLabel('Active layer')).toHaveValue('');
  await run('a.select([]); a.addSeat()'); expect((await last('seats')).viewLayerId).toBeUndefined();
});

test('a dimension has its own colour, a default in Settings, and shows selection as a thicker line', async ({ page }) => {
  await freshPreset(page);
  await page.evaluate(() => {
    const { app } = (window as any).__pjx;
    app.store.commit('m', (p: any) => { p.measurements.push({ id: 'm1', a: [0, 1, 0], b: [2, 1, 0] }); });
    app.actions.select(['m1']);
  });
  const state = () => page.evaluate(() => {
    const { app } = (window as any).__pjx;
    const g = app.vp.sync.objectFor('m1');
    const boxes: string[] = [];
    app.vp.scene.traverse((o: any) => { if (o.type === 'Box3Helper') boxes.push(o.type); });
    const shaft = g.getObjectByName('measure-shaft');
    return { boxes: boxes.length, shaft: !!shaft?.visible, colour: '#' + g.children[0].material.color.getHexString() };
  });
  await expect.poll(async () => (await state()).boxes).toBe(0);
  expect((await state()).shaft).toBe(true);
  // own colour from the inspector
  await page.getByLabel('Dimension colour', { exact: true }).evaluate((el: HTMLInputElement) => { el.value = '#00ff00'; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); });
  await expect.poll(() => page.evaluate(() => (window as any).__pjx.app.store.project.value.measurements[0].color)).toBe('#00ff00');
  expect((await state()).colour).toBe('#00ff00');
  // the default follows Settings when the dimension has no colour of its own
  await page.getByRole('button', { name: 'Use default' }).click();
  await expect.poll(async () => (await state()).colour).toBe('#c6ff00'); // bright yellow-green out of the box
  await page.evaluate(() => { localStorage.setItem('pjx:defaults', JSON.stringify({ ...JSON.parse(localStorage.getItem('pjx:defaults') || '{}'), measureColor: '#ff00ff' })); });
  await openSettings(page, 'Dimensions');
  await page.getByLabel('Default dimension colour').evaluate((el: HTMLInputElement) => { el.value = '#ff00ff'; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); });
  await expect.poll(async () => (await state()).colour).toBe('#ff00ff');
  // so does the text size, until the dimension has its own
  const tall = () => page.evaluate(() => (window as any).__pjx.app.vp.sync.objectFor('m1').children.find((o: any) => o.isSprite).scale.y as number);
  const was = await page.evaluate(async () => { // its size is set as it is drawn, and it was just made anew for the colour: wait for that
    const { vp } = (window as any).__pjx.app, l = vp.sync.objectFor('m1').children.find((o: any) => o.isSprite);
    l.scale.y = 0; vp.invalidate(); while (!l.scale.y) await new Promise(requestAnimationFrame); return l.scale.y as number;
  });
  const own = () => page.evaluate(() => (window as any).__pjx.app.store.project.value.measurements[0].textSize), size = page.getByLabel('Default dimension text size');
  await size.fill('26'); await size.press('Enter');
  await expect.poll(async () => (await tall()) / was).toBeCloseTo(2, 2);
  await size.fill('2'); await size.press('Enter'); await expect(size).toHaveValue('26'); // too small to read
  expect(await own()).toBeUndefined();
  await page.evaluate(() => (window as any).__pjx.app.store.commit('own', (d: any) => { d.measurements[0].textSize = 13; }));
  await expect.poll(async () => (await tall()) / was).toBeCloseTo(1, 2);
  // deselected: thin again
  await page.evaluate(() => { (window as any).__pjx.app.actions.select([]); });
  await expect.poll(async () => (await state()).shaft).toBe(false);
  await page.evaluate(() => localStorage.removeItem('pjx:defaults'));
});

test('a dimension keeps its size on screen at any zoom, and a click near its line picks it', async ({ page }) => {
  await freshPreset(page);
  await page.evaluate(() => {
    const { app } = (window as any).__pjx;
    app.store.commit('m', (p: any) => { p.surfaces = []; p.projectors = []; p.measurements = [{ id: 'm1', a: [-3, 1, 0], b: [3, 1, 0] }]; });
    app.actions.select(['m1']);
  });
  // text height, arrowhead length and the selected line's thickness, in screen px, with the camera `far` metres away (or zoomed in a flat view)
  const sizes = (view: string, far: number) => page.evaluate(async ([view, far]) => {
    const { vp } = (window as any).__pjx.app; vp.setView(view);
    const c = vp.camera, flat = c.isOrthographicCamera;
    if (flat) { c.zoom = 20 / (far as number); c.updateProjectionMatrix(); } else { c.position.set(0, 1, far); vp.orbit.target.set(0, 1, 0); vp.orbit.update(); }
    vp.invalidate(); await new Promise((r) => setTimeout(r, 300));
    const g = vp.sync.objectFor('m1'), h = vp.renderer.domElement.clientHeight;
    const px = (o: any, size: number) => size * h / (flat ? (c.top - c.bottom) / c.zoom : 2 * Math.tan(c.fov * Math.PI / 360) * -o.getWorldPosition(c.position.clone()).applyMatrix4(c.matrixWorldInverse).z);
    const tag = g.children.find((o: any) => o.isSprite), cone = g.children.find((o: any) => o.geometry?.type === 'ConeGeometry'), rod = g.getObjectByName('measure-shaft');
    return [px(tag, tag.scale.y), px(cone, cone.scale.y), px(rod, (rod.morphTargetInfluences[0] + rod.morphTargetInfluences[1]))];
  }, [view, far] as const);
  const near = await sizes('persp', 6);
  expect(near[0]).toBeGreaterThan(15);
  for (const [view, far] of [['persp', 20], ['persp', 50], ['front', 10], ['front', 40]] as const) (await sizes(view, far)).forEach((x, i) => expect(Math.abs(x / near[i] - 1), `${view} ${far} part ${i}`).toBeLessThan(0.02));
  await sizes('persp', 50);
  await page.evaluate(() => (window as any).__pjx.app.actions.select([]));
  const c = await viewportCentre(page);
  await page.mouse.click(c.x + 12, c.y + 3);
  await expect.poll(() => page.evaluate(() => (window as any).__pjx.app.store.selection.value)).toEqual(['m1']);
});

test('action ring: right-click shows round actions by the cursor; Lock stops handles and Delete, Lock all / Unlock all, view from projector', async ({ page }) => {
  await freshPreset(page);
  const c = await viewportCentre(page);
  await page.mouse.click(c.x, c.y, { button: 'right' });
  const ring = page.getByRole('menu', { name: 'Actions' });
  await expect(ring).toBeVisible();
  const box = await ring.boundingBox();
  expect(Math.abs(box!.x - c.x)).toBeLessThan(5); // centred on the cursor
  await ring.getByRole('menuitem', { name: 'Lock' }).click();
  const wall = () => P(page).then((p) => p.surfaces.find((x: any) => x.name === 'Screen wall'));
  await expect.poll(async () => (await wall()).locked).toBe(true);
  // a click selects a locked item, which stays locked: no handles, no delete
  await page.mouse.click(c.x - 300, c.y - 200); // empty space first
  await page.mouse.click(c.x, c.y);
  await expect(page.locator('.inspector h3')).toHaveText('Screen wall');
  expect(await page.evaluate(() => { let on = false; (window as any).__pjx.app.vp.scene.traverse((o: any) => { on ||= !!o.isTransformControlsRoot && o.visible && !!o.controls.object; }); return on; })).toBe(false);
  await page.keyboard.press('Delete');
  expect((await wall()).locked).toBe(true);
  // it can be unlocked from the ring
  await page.mouse.click(c.x, c.y, { button: 'right' });
  await ring.getByRole('menuitem', { name: 'Unlock' }).click();
  await expect.poll(async () => (await wall()).locked).toBeUndefined();
  // empty space: Lock all, Unlock all
  await page.keyboard.press('Escape');
  await page.evaluate(() => (window as any).__pjx.app.actions.select([]));
  const vr = (await page.locator('.viewport canvas').boundingBox())!;
  const corner = await page.evaluate(([x0, y0, w, h]) => { // a spot of open view: the canvas itself under the cursor, and no object there
    const { app } = (window as any).__pjx;
    for (let fy = 0.1; fy < 0.95; fy += 0.05) for (let fx = 0.05; fx < 0.95; fx += 0.05) {
      const x = x0 + w * fx, y = y0 + h * fy;
      if (document.elementFromPoint(x, y)?.tagName !== 'CANVAS') continue;
      return { x, y };
    }
    return { x: x0 + 10, y: y0 + 10 };
  }, [vr.x, vr.y, vr.width, vr.height]);
  await page.mouse.click(corner.x, corner.y, { button: 'right' });
  // there it is Insert, at the mouse: it closes once something was added, and on Escape, also from its search
  const insert = page.getByRole('group', { name: 'Insert', exact: true }), seats = (await P(page)).seats.length;
  await expect(ring).toHaveCount(0); const at = (await insert.boundingBox())!;
  expect(at.x).toBeLessThanOrEqual(corner.x + 1); expect(at.y + at.height).toBeLessThanOrEqual(page.viewportSize()!.height);
  await insert.getByRole('button', { name: 'Seat', exact: true }).click();
  await expect.poll(async () => (await P(page)).seats.length).toBe(seats + 1); await expect(insert).toHaveCount(0);
  await page.mouse.click(corner.x, corner.y, { button: 'right' }); await insert.getByRole('button', { name: 'Surface', exact: true }).click();
  await expect(insert.getByRole('button', { name: 'Wall', exact: true })).toBeVisible();
  const grown = (await insert.boundingBox())!; expect(grown.y + grown.height).toBeLessThanOrEqual(page.viewportSize()!.height); // stays in the window as it grows
  await insert.locator('.library input').first().focus(); await page.keyboard.press('Escape'); await expect(insert).toHaveCount(0);
  await page.mouse.click(corner.x, corner.y, { button: 'right' });
  await insert.getByRole('menuitem', { name: 'Lock all' }).click();
  await expect.poll(async () => (await P(page)).projectors.every((x: any) => x.locked)).toBe(true);
  await page.mouse.click(corner.x, corner.y, { button: 'right' });
  await insert.getByRole('menuitem', { name: 'Unlock all' }).click();
  await expect.poll(async () => (await P(page)).projectors.some((x: any) => x.locked)).toBe(false);
  // a projector: View from projector looks through its lens; More… opens the full menu
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.select([app.store.project.value.projectors[0].id]); });
  const pid = await page.evaluate(() => (window as any).__pjx.app.store.project.value.projectors[0].id);
  await page.evaluate(([id, x, y]) => { (window as any).__pjx.ring.value = { x, y, point: null, targetId: id }; }, [pid, c.x, c.y] as const);
  await ring.getByRole('menuitem', { name: 'View from projector' }).click();
  await expect.poll(() => page.evaluate(() => JSON.stringify((window as any).__pjx.app.vp.view.value))).toContain('lens');
  await page.mouse.click(c.x, c.y, { button: 'right' });
  await ring.getByRole('menuitem', { name: 'More…' }).click();
  await expect(page.locator('.menu-list.context')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.evaluate(([id, x, y]) => { const { app, ring } = (window as any).__pjx; app.actions.select([id]); ring.value = { x, y, point: null, targetId: id }; }, [pid, c.x, c.y] as const);
  await ring.getByRole('menuitem', { name: 'More…' }).click();
  await expect(page.locator('.menu-list.context').getByRole('menuitem', { name: 'View from projector' })).toBeVisible();
  // a seat: View from seat puts the camera at its eyes
  await page.keyboard.press('Escape');
  const sid = await page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.addSeat(); const id = app.store.project.value.seats.at(-1).id; app.actions.select([id]); return id; });
  await page.evaluate(([id, x, y]) => { (window as any).__pjx.ring.value = { x, y, point: null, targetId: id }; }, [sid, c.x, c.y] as const);
  await ring.getByRole('menuitem', { name: 'View from seat' }).click();
  await expect.poll(() => page.evaluate(() => JSON.stringify((window as any).__pjx.app.vp.view.value))).toContain(sid);
});

test('projector: type the throw distance, it slides along its centre line', async ({ page }) => {
  await freshPreset(page);
  await row(page, 'PJ 1').locator('.row-main').click();
  const dist = page.locator('.inspector label.f').filter({ hasText: 'Throw distance' }).locator('input');
  await dist.fill('7'); await dist.press('Enter');
  // the preset aims square at the wall: along the beam = lens to the wall, from the lens front
  const d = () => page.evaluate(() => { const { app } = (window as any).__pjx; const p = app.store.project.value.projectors[0], h = app.vp.sync.centreOf(p.id);
    return +(Math.hypot(h.point[0] - p.position[0], h.point[2] - p.position[2]) / Math.cos(p.tilt) - (p.hardware?.fit?.nodal ?? 0)).toFixed(3); });
  await expect.poll(d).toBe(7);
  await page.screenshot({ path: 'test-results/distance-tag.png' });
});

test('projector: type the diagonal in inches, the lens zooms to it and the beam says it', async ({ page }) => {
  await freshPreset(page);
  await row(page, 'PJ 1').locator('.row-main').click();
  const diag = page.getByLabel('Diagonal "', { exact: true });
  const read = () => page.evaluate(() => { const { app } = (window as any).__pjx; const p = app.store.project.value.projectors[0]; let tag = '';
    app.vp.scene.traverse((o: any) => { if (o.userData?.tagText) tag = o.userData.tagText.split('|').slice(-2).join(' ').trim(); }); return { tag, throwRatio: p.throwRatio, position: p.position, limits: p.limits }; });
  const before = await read(), start = Number(await diag.inputValue());
  expect(before.tag).toBe(`${start.toFixed(0)}"`);
  const typed = Math.round(start * 0.9);
  await diag.fill(String(typed)); await diag.press('Enter');
  await expect.poll(async () => (await read()).tag).toBe(`${typed}"`);
  const after = await read();
  expect(after.position).toEqual(before.position);
  expect(after.throwRatio).toBeCloseTo(before.throwRatio / (typed / start), 2);
  await page.screenshot({ path: 'test-results/diagonal.png' });
  // more than the lens can do: it stops at its limit and says so
  await diag.fill('5000'); await diag.press('Enter');
  await expect.poll(async () => (await read()).throwRatio).toBe(before.limits.throwMin);
  await expect.poll(async () => (await read()).tag).toMatch(/" limit$/); // amber
  await page.screenshot({ path: 'test-results/diagonal-limit.png' });
  await expect(page.locator('.inspector').getByText('This is the biggest image the lens makes from here.')).toBeVisible();
});

test('projector anchor Reset goes back to the lens nodal point from the model data, not the case origin', async ({ page }) => {
  await freshPreset(page);
  await row(page, 'PJ 1').locator('.row-main').click();
  const body = () => page.evaluate(() => (window as any).__pjx.app.store.project.value.projectors[0].body?.map((c: number) => +c.toFixed(4)));
  const b0 = await body();
  expect(b0).toBeTruthy(); // preset projectors carry library hardware
  await page.evaluate(() => (window as any).__pjx.app.store.commit('nudge', (d: any) => { const p = d.projectors[0]; p.position[1] += 0.3; p.body[1] -= 0.3; }));
  expect(await body()).not.toEqual(b0);
  await page.getByTitle('Back to the lens nodal point from the projector data').click();
  await expect.poll(body).toEqual(b0);
});

test('surface content (video, image) shows only under a Surface content projector; a projector can also play a video', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Empty project' }).click();
  await page.waitForFunction(() => !!(window as any).__pjx);
  const centre = () => page.evaluate(async () => {
    const { app } = (window as any).__pjx, cv = app.vp.renderer.domElement as HTMLCanvasElement;
    const img = new Image(); img.src = app.vp.screenshot(); await img.decode();
    const s = document.createElement('canvas'); s.width = s.height = 1;
    const g = s.getContext('2d')!; g.drawImage(img, cv.width * 0.6, cv.height * 0.7, 1, 1, 0, 0, 1, 1); // off centre: the gizmo and labels sit in the middle
    return [...g.getImageData(0, 0, 1, 1).data.slice(0, 3)];
  });
  const pick = async (button: string) => {
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: button }).click();
    await (await chooser).setFiles('e2e/fixtures/red.webm');
  };
  const all = () => page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.select([]); });
  const selWall = () => page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.select([app.store.project.value.surfaces[0].id]); });
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.addSurface('wall'); const id = app.store.project.value.surfaces[0].id; app.store.selection.value = [id]; app.vp.setView('front'); app.vp.frame([id]); });
  await pick('Choose a video…');
  await expect(page.getByText('red.webm').first()).toBeVisible();
  await all();
  await expect.poll(async () => { const [r, g] = await centre(); return Math.abs(r - g) < 30; }).toBe(true); // no projector: the content doesn't show
  await page.evaluate(() => {
    const { app } = (window as any).__pjx;
    app.actions.addProjector();
    app.store.commit('Place', (d: any) => { Object.assign(d.projectors[0], { position: [0, 1.5, 6], pan: 0, tilt: 0, throwRatio: 1, pattern: 'surface' }); d.settings.mode = 'coverage'; });
    app.actions.select([]);
  });
  await expect.poll(async () => { const [r, g, b] = await centre(); return r > 120 && g < 80 && b < 80; }).toBe(true); // lit: the red video shows
  // an image as content: a solid blue PNG
  const png = Buffer.from(await page.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 8; const g = c.getContext('2d')!; g.fillStyle = '#0000ff'; g.fillRect(0, 0, 8, 8); return c.toDataURL('image/png').split(',')[1]; }), 'base64');
  await selWall();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose an image…' }).click();
  await (await chooser).setFiles({ name: 'blue.png', mimeType: 'image/png', buffer: png });
  await expect(page.getByText('blue.png')).toBeVisible();
  await all();
  await expect.poll(async () => { const [r, g, b] = await centre(); return b > 120 && r < 80 && g < 80; }).toBe(true);
  expect(await page.evaluate(() => (window as any).__pjx.app.store.project.value.surfaces[0].video)).toBeUndefined(); // the image replaced the video
  // the projector's border draws over the content: a border wider than the image covers it all in the border colour
  await page.evaluate(() => (window as any).__pjx.app.store.commit('Border', (d: any) => { d.projectors[0].patternOptions = { ...d.projectors[0].patternOptions, border: true, borderColor: '#ff0000', borderWidth: 5000 }; }));
  await expect.poll(async () => { const [r, g, b] = await centre(); return r > 120 && g < 80 && b < 80; }).toBe(true);
  await page.evaluate(() => (window as any).__pjx.app.store.commit('No border', (d: any) => { d.projectors[0].patternOptions.border = false; }));

  // a projector playing a video through its lens
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.store.commit('No content', (d: any) => { delete d.surfaces[0].image; }); app.store.selection.value = [app.store.project.value.projectors[0].id]; });
  await analysis(page, 'Brightness');
  // choosing Video asks for the file at once and switches to Coverage, where patterns show
  const chooser2 = page.waitForEvent('filechooser');
  await pickPattern(page, 'Video');
  await (await chooser2).setFiles('e2e/fixtures/red.webm');
  await expect(page.locator('.viewbar .modes button', { hasText: 'Coverage' })).toHaveAttribute('aria-checked', 'true');
  await expect.poll(async () => { const [r, g, b] = await centre(); return r > 120 && g < 80 && b < 80; }).toBe(true);
});

test('a picked video loads again by itself after a reload; Play / Pause', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Empty project' }).click();
  await page.waitForFunction(() => !!(window as any).__pjx);
  const selWall = () => page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.select([app.store.project.value.surfaces[0].id]); });
  await page.evaluate(() => (window as any).__pjx.app.actions.addSurface('wall'));
  await selWall();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose a video…' }).click();
  await (await chooser).setFiles('e2e/fixtures/red.webm');
  await page.locator('.mediabar').getByRole('button', { name: 'Pause' }).click(); // floats at the top centre of the view
  await expect(page.locator('.mediabar').getByRole('button', { name: 'Play', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /all videos/ })).toHaveCount(0); // one video: no Play all
  // a second video on a second wall: Play all / Pause all appears under the per-video buttons and does both at once
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.addSurface('wall'); app.actions.select([app.store.project.value.surfaces[1].id]); });
  const chooser2 = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose a video…' }).click();
  await (await chooser2).setFiles({ name: 'second.webm', mimeType: 'video/webm', buffer: readFileSync('e2e/fixtures/red.webm') });
  await expect(page.locator('.mediabar button')).toHaveCount(2);
  await page.getByRole('button', { name: 'Pause all videos' }).click();
  await expect(page.locator('.mediabar').getByRole('button', { name: 'Play', exact: true })).toHaveCount(2);
  await page.getByRole('button', { name: 'Play all videos' }).click();
  await expect(page.locator('.mediabar').getByRole('button', { name: 'Pause' })).toHaveCount(2);
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.store.commit('One video', (d: any) => { d.surfaces.pop(); }); });
  await page.locator('.mediabar').getByRole('button', { name: 'Pause' }).click();
  await page.waitForTimeout(1500); // autosave
  await page.reload();
  await page.waitForFunction(() => !!(window as any).__pjx);
  await page.keyboard.press('Escape'); // close Home: the last project is behind it
  await selWall();
  await expect(page.getByText('red.webm').first()).toBeVisible();
  await expect(page.getByText('not loaded')).toHaveCount(0);
  await expect(page.locator('.mediabar').getByRole('button', { name: 'Pause' })).toBeVisible();
});

test('surface content is never upside down or mirrored: glTF models (V from the top) and curved screens (seen from inside)', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Empty project' }).click();
  await page.waitForFunction(() => !!(window as any).__pjx);
  // a 2 × 2 glTF quad facing +Z whose UVs count V from the top, as glTF does
  const f32 = (a: number[]) => Buffer.from(new Float32Array(a).buffer), bin = Buffer.concat([f32([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), f32([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), f32([0, 1, 1, 1, 1, 0, 0, 0]), Buffer.from(new Uint16Array([0, 1, 2, 0, 2, 3]).buffer)]);
  const gltf = JSON.stringify({ asset: { version: '2.0' }, scenes: [{ nodes: [0] }], scene: 0, nodes: [{ mesh: 0 }], meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 }, indices: 3 }] }],
    buffers: [{ byteLength: bin.length, uri: 'data:application/octet-stream;base64,' + bin.toString('base64') }],
    bufferViews: [[0, 48], [48, 48], [96, 32], [128, 12]].map(([byteOffset, byteLength]) => ({ buffer: 0, byteOffset, byteLength })),
    accessors: [{ bufferView: 0, componentType: 5126, count: 4, type: 'VEC3', min: [-1, -1, 0], max: [1, 1, 0] }, { bufferView: 1, componentType: 5126, count: 4, type: 'VEC3' }, { bufferView: 2, componentType: 5126, count: 4, type: 'VEC2' }, { bufferView: 3, componentType: 5123, count: 6, type: 'SCALAR' }] });
  // UV at the mesh's top-left vertex (as seen from the front, +Z): upright and unmirrored content has u ≈ 0, v ≈ 1 there
  const topLeftUv = await page.evaluate(async (gltf) => {
    const { app } = (window as any).__pjx;
    await app.actions.importFiles([new File([gltf], 'quad.gltf')]);
    app.actions.addSurface('curved');
    app.store.commit('Content', (d: any) => { d.assets.img = { format: 'png', fileName: 'x.png', data: '' }; d.surfaces.forEach((s: any) => { s.image = 'img'; }); });
    await app.vp.sync.whenLoaded();
    return app.store.project.value.surfaces.map((s: any) => {
      let best: number[] | null = null, score = -Infinity;
      app.vp.scene.traverse((o: any) => {
        if (!o.isMesh || !o.material?.uniforms?.uContent) return;
        let r = o; while (r && r.userData.pickId !== s.id) r = r.parent;
        if (!r) return;
        const p = o.geometry.getAttribute('position'), uv = o.geometry.getAttribute('uv');
        for (let i = 0; i < p.count; i++) { const k = p.getY(i) - p.getX(i); if (k > score) { score = k; best = [uv.getX(i), uv.getY(i)]; } }
      });
      return best;
    });
  }, gltf);
  for (const uv of topLeftUv) { expect(uv![0]).toBeLessThan(0.1); expect(uv![1]).toBeGreaterThan(0.9); }
});

test('import a Mapping Matter projector table', async ({ page }) => {
  await freshPreset(page);
  const before = (await P(page)).projectors.length;
  const head = 'Projector_Name,Projector_Qte(Stack),Projector_Native-Rez-X,Projector_Native-Rez-Y,Projector_Lumens(lux),Projector_Brightness(%),Projector_Total_Lumens(lux),Projector_Trow-Ratio,Lens_Shift-H(%),Lens_Shift-V(%),Lens_X,Lens_Y,Lens_Z,Pitch(deg),Yaw(deg),Roll(deg),Target_X,Target_Y,Target_Z,Unit_Dim';
  const csv = `${head}\nMM A,1,3840,2160,20000,100,20000,1.1,0,10,-2,8,3,0,0,0,-2,0,2,m\nMM B,1,3840,2160,20000,100,20000,1.1,0,10,2,8,3,0,0,0,2,0,2,m\n`;
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), addItem(page, 'Model')]);
  await chooser.setFiles({ name: 'mm-job.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await expect(page.getByText('2 projectors added')).toBeVisible();
  const p = await P(page);
  expect(p.projectors.length).toBe(before + 2);
  const a = p.projectors.find((x: any) => x.name === 'MM A');
  expect(a.position).toEqual([-2, 3, -8]); // Z up in the table, Y up in the data
  expect(a.throwRatio).toBe(1.1);
  expect(p.nodes.find((n: any) => n.id === a.parentId).name).toBe('mm-job');
});

test('selecting an effector selects what is inside; copy and delete take it all', async ({ page }) => {
  await freshPreset(page);
  await row(page, 'PJ 1').locator('.row-main').click();
  await page.locator('.inspector').getByRole('button', { name: 'Line array' }).click(); await page.getByRole('dialog', { name: 'Array spread' }).getByRole('button', { name: /From the original/ }).click();
  const n0 = (await P(page)).projectors.length;
  await row(page, 'Line array').locator('.row-main').click();
  await expect(row(page, 'PJ 1')).toHaveClass(/\bon\b/); // the source inside lights up too
  await page.keyboard.press('Control+c'); await page.keyboard.press('Control+v');
  expect((await P(page)).projectors.length).toBe(n0 + 1); // the pasted effector brought its source
  await row(page, 'Line array').locator('.row-main').click();
  await page.keyboard.press('Delete');
  const p = await P(page);
  expect(p.projectors.length).toBe(n0); // the first effector and PJ 1 are gone, the pasted copy stays
  expect(p.effectors).toHaveLength(1);
});

test('a measurement on a surface follows it when it moves or is resized', async ({ page }) => {
  await freshPreset(page);
  const b = (await page.locator('.viewport canvas').boundingBox())!;
  await page.keyboard.press('t');
  for (const dx of [-60, 60]) { await page.mouse.move(b.x + b.width / 2 + dx, b.y + b.height / 2); await page.mouse.click(b.x + b.width / 2 + dx, b.y + b.height / 2); }
  let m = (await P(page)).measurements[0];
  expect(m.aAt?.id && m.bAt?.id).toBeTruthy();
  const wallId = m.aAt.id, len = (x: any) => Math.hypot(x.b[0] - x.a[0], x.b[2] - x.a[2]); // across the wall (height stays)
  const before = { a: m.a, len: len(m) };
  await page.evaluate((id) => { const { app } = (window as any).__pjx; app.store.commit('t', (d: any) => { const s = d.surfaces.find((x: any) => x.id === id); s.position[0] += 1; s.params.width *= 2; }); }, wallId);
  await expect.poll(async () => len((await P(page)).measurements[0])).toBeCloseTo(before.len * 2, 3); // the dimension grew with the wall
  m = (await P(page)).measurements[0];
  expect(m.a[1]).toBeCloseTo(before.a[1], 4); // same height
  await page.evaluate(() => (window as any).__pjx.app.store.undo()); // one undo puts back the wall and the dimension
  await expect.poll(async () => len((await P(page)).measurements[0])).toBeCloseTo(before.len, 4);
});

test('a moved dimension keeps both ends off the surface, and still follows it', async ({ page }) => {
  await freshPreset(page);
  const b = (await page.locator('.viewport canvas').boundingBox())!;
  await page.keyboard.press('t');
  for (const dx of [-60, 60]) { await page.mouse.move(b.x + b.width / 2 + dx, b.y + b.height / 2); await page.mouse.click(b.x + b.width / 2 + dx, b.y + b.height / 2); }
  // one dimension tied at both ends, one tied at its start only (Edgar's picture)
  await page.evaluate(() => (window as any).__pjx.app.store.commit('t', (d: any) => { const { bAt, ...m } = structuredClone(d.measurements[0]); d.measurements.push({ ...m, id: 'half' }); }));
  const ends = async () => (await P(page)).measurements.map((m: any) => [...m.a, ...m.b]);
  const near = (got: number[][], want: number[][]) => got.flat().forEach((v, i) => expect(v).toBeCloseTo(want.flat()[i], 4));
  const drawn = await ends(), wallId = (await P(page)).measurements[0].aAt.id;
  await page.keyboard.press('m');
  for (const i of [0, 1]) { // drag with the real move handle: up
    await page.evaluate((k) => { const { app } = (window as any).__pjx; app.store.selection.value = [app.store.project.value.measurements[k].id]; }, i);
    const at = await page.evaluate(() => { const { app } = (window as any).__pjx, vp = app.vp, m = app.store.project.value.measurements.find((x: any) => x.id === app.store.selection.value[0]);
      const r = vp.renderer.domElement.getBoundingClientRect(), px = (y: number) => { const v = vp.camera.position.clone().set((m.a[0] + m.b[0]) / 2, (m.a[1] + m.b[1]) / 2 + y, (m.a[2] + m.b[2]) / 2).project(vp.camera); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; };
      const o = px(0), u = px(0.1), l = Math.hypot(u[0] - o[0], u[1] - o[1]); return { x: o[0], y: o[1], ux: (u[0] - o[0]) / l, uy: (u[1] - o[1]) / l }; });
    let r = 0; // find the up arrow
    for (r = 40; r < 160; r += 4) { await page.mouse.move(at.x + at.ux * r, at.y + at.uy * r); if (await page.evaluate(() => (window as any).__pjx.handles.axis) === 'Y') break; }
    await page.mouse.down(); await page.mouse.move(at.x + at.ux * (r + 60), at.y + at.uy * (r + 60), { steps: 5 }); await page.mouse.up();
    await page.keyboard.press('Escape');
  }
  await page.waitForTimeout(300);
  const moved = await ends(), up = moved.map((m: number[], i: number) => m[1] - drawn[i][1]);
  for (const u of up) expect(Math.abs(u)).toBeGreaterThan(0.1);
  near(moved, drawn.map((m: number[], i: number) => m.map((v, k) => v + (k % 3 === 1 ? up[i] : 0)))); // both ends went, the line is not slanted
  await page.evaluate((id) => (window as any).__pjx.app.store.commit('t', (d: any) => { d.surfaces.find((x: any) => x.id === id).position[0] += 1; }), wallId);
  await expect.poll(async () => (await ends())[0][0]).toBeCloseTo(moved[0][0] + 1, 4);
  near(await ends(), moved.map((m: number[], i: number) => m.map((v, k) => v + (k === 0 || (k === 3 && i === 0) ? 1 : 0)))); // tied ends follow, the free one stays
});

test('measure: crosshair cursor, snaps to the image centre + and to a surface bounding box corner', async ({ page }) => {
  await freshPreset(page);
  await page.keyboard.press('t');
  const sc = (w: number[]) => page.evaluate((w) => { const { app } = (window as any).__pjx, cam = app.vp.camera; const v = new cam.position.constructor(...w).project(cam); const r = app.vp.renderer.domElement.getBoundingClientRect();
    return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; }, w);
  const plus = await page.evaluate(() => { const { app } = (window as any).__pjx; return app.vp.sync.centreOf(app.store.project.value.projectors[0].id).point; });
  let [x, y] = [0, 0];
  await expect(async () => { // the measure bar opens under the stage and makes it lower: aim again until it stands still
    [x, y] = await sc(plus); await page.mouse.move(x + 5, y + 4);
    await expect(page.locator('.hint')).toContainText('Image centre (+)', { timeout: 500 });
  }).toPass({ timeout: 15000 });
  await expect(page.locator('.measure-cross')).toBeVisible();
  await expect(page.locator('.measure-cross')).toHaveClass(/snap/);
  const corner = await page.evaluate(() => { const { app } = (window as any).__pjx, r = app.vp.sync.surfaceRoots()[0], B = new (app.vp.camera.position.constructor)();
    const bb = { max: [-Infinity, -Infinity, -Infinity] }; r.updateWorldMatrix(true, true);
    r.traverse((o: any) => { if (o.geometry) { o.geometry.computeBoundingBox(); const g = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld); for (let k = 0; k < 3; k++) bb.max[k] = Math.max(bb.max[k], g.max.getComponent(k)); } });
    return bb.max; });
  [x, y] = await sc(corner); await page.mouse.move(x + 6, y + 5);
  await expect(page.locator('.hint')).toContainText(/Bounding box|Corner/);
});

test('measure snaps to projectors: lens centre first, then body corners and edge / side middles', async ({ page }) => {
  await freshPreset(page);
  await page.keyboard.press('t');
  const toScreen = (w: number[]) => page.evaluate((w) => {
    const { app } = (window as any).__pjx, r = app.vp.renderer.domElement.getBoundingClientRect();
    const v = new app.vp.camera.position.constructor(...w).project(app.vp.camera);
    return [((v.x + 1) / 2) * r.width + r.left, ((1 - v.y) / 2) * r.height + r.top];
  }, w);
  const pj = (await P(page)).projectors[0];
  await page.evaluate((id) => (window as any).__pjx.app.vp.frame([id]), pj.id); // bring the projector into view
  await page.waitForTimeout(300);
  const [x, y] = await toScreen(pj.position);
  await page.mouse.move(x + 3, y + 2);
  await page.mouse.click(x + 3, y + 2);
  const corner = await page.evaluate((id) => { // a body corner in world space
    const { app } = (window as any).__pjx, box = app.vp.sync.objectFor(id).parent.userData.box;
    box.geometry.computeBoundingBox(); return box.geometry.boundingBox.max.clone().applyMatrix4(box.matrixWorld).toArray();
  }, pj.id);
  const [cx, cy] = await toScreen(corner);
  await page.mouse.move(cx + 2, cy - 2);
  await page.mouse.click(cx + 2, cy - 2);
  const m = (await P(page)).measurements[0];
  expect(Math.hypot(...m.a.map((v: number, i: number) => v - pj.position[i]))).toBeLessThan(0.3); // starts on the lens (nodal point, lens middle or front)
  expect(Math.hypot(...m.b.map((v: number, i: number) => v - corner[i]))).toBeLessThan(1e-4); // ends exactly on the body corner
});

test('test pattern panel: shuts on a choice and stays shut, UV maps, radar in its own colour, true colours in the view', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await freshPreset(page);
  await row(page, 'PJ 1').locator('.row-main').click();
  await pickPattern(page, 'UV colour grid');
  const panel = page.getByRole('dialog', { name: 'Image', exact: true });
  const field = page.locator('.inspector').getByRole('button', { name: 'Image', exact: true }), select = (i?: number) => page.evaluate((i) => { const { app } = (window as any).__pjx; app.actions.select(i === undefined ? [] : [app.store.project.value.projectors[i].id]); }, i);
  await expect(panel).toHaveCount(0); // a choice shuts it
  await row(page, 'PJ 2').locator('.row-main').click();
  await expect(field).toHaveAttribute('aria-expanded', 'false'); await expect(panel).toHaveCount(0);
  // left open without a choice: nothing selected shuts it, and the next projector doesn't bring it back
  await field.click(); await expect(panel).toContainText('PJ 2');
  await select(); await expect(panel).toHaveCount(0);
  await select(0); await expect(field).toHaveAttribute('aria-expanded', 'false'); await expect(panel).toHaveCount(0);
  await field.click(); await expect(panel.getByRole('radio', { name: 'UV colour grid' })).toHaveAttribute('aria-checked', 'true');
  await row(page, 'PJ 2').locator('.row-main').click();
  await panel.getByRole('radio', { name: 'Radar' }).click();
  await page.locator('.inspector [data-help="pattern.colour"] input').fill('#22c55e');
  let prj = (await P(page)).projectors;
  expect(prj.map((x: any) => x.pattern)).toEqual(['uv-colour', 'radar']);
  expect(prj[1].patternOptions.color).toBe('#22c55e');
  // drag the panel by its title bar
  await field.click();
  const b0 = (await panel.boundingBox())!;
  await page.mouse.move(b0.x + 150, b0.y + 14); await page.mouse.down(); await page.mouse.move(b0.x - 50, b0.y + 44, { steps: 3 }); await page.mouse.up();
  expect((await panel.boundingBox())!.x).toBeCloseTo(b0.x - 200, 0);
  await page.keyboard.press('Escape'); // shuts the panel, keeps the selection
  await expect(panel).toHaveCount(0);
  expect(await page.evaluate(() => (window as any).__pjx.app.store.selection.value.length)).toBe(1);
  // a surface gets the patterns it can show, and drops an image for one
  await row(page, 'Screen wall').locator('.row-main').click();
  await pickPattern(page, 'UV four corners');
  await field.click(); await expect(panel).toBeVisible(); await expect(panel.getByRole('radio', { name: 'Video' })).toHaveCount(0);
  expect((await P(page)).surfaces[0].pattern).toBe('uv-corners');
  // a projected image keeps its own colours (it used to come out washed out)
  const rgb = await page.evaluate(async () => {
    const { app } = (window as any).__pjx, c = document.createElement('canvas'); c.width = c.height = 8;
    const x = c.getContext('2d')!; x.fillStyle = 'rgb(128,64,32)'; x.fillRect(0, 0, 8, 8);
    app.actions.select([]); // a selected surface is tinted blue
    app.store.commit('Image', (d: any) => { d.assets.t = { format: 'image/png', fileName: 't.png', data: c.toDataURL().split(',')[1] }; d.projectors.splice(1); Object.assign(d.projectors[0], { pattern: 'image', patternOptions: { imageAssetId: 't' } }); });
    await new Promise((r) => setTimeout(r, 1000));
    const img = new Image(); img.src = app.vp.screenshot(); await img.decode();
    const h = app.vp.sync.centreOf(app.store.project.value.projectors[0].id).point, v = new (app.vp.camera.position.constructor)(h[0] + 0.7, h[1] + 0.5, h[2]).project(app.vp.camera);
    c.width = img.width; c.height = img.height; x.drawImage(img, 0, 0);
    return [...x.getImageData((v.x + 1) / 2 * img.width, (1 - v.y) / 2 * img.height, 1, 1).data].slice(0, 3);
  });
  [128, 64, 32].forEach((want, i) => expect(Math.abs(rgb[i] - want)).toBeLessThan(6));
  expect(errors).toEqual([]);
});

test('selection dropdown: a type selects every one, then clicks pick only that type', async ({ page }) => {
  await freshPreset(page);
  const sel = () => page.evaluate(() => [...(window as any).__pjx.app.store.selection.value]);
  const kind = page.getByLabel('What clicks select');
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.vp.frame([app.store.project.value.projectors[0].id]); });
  await page.waitForTimeout(500);
  // a wall right in front of the first projector, as the camera sees it
  const at = await page.evaluate(() => {
    const { app } = (window as any).__pjx, cam = app.vp.camera, pj = app.store.project.value.projectors[0];
    const e = cam.position, v = pj.position.map((x: number, i: number) => e.getComponent(i) + (x - e.getComponent(i)) * 0.7);
    app.store.commit('t', (d: any) => { d.surfaces.push({ ...JSON.parse(JSON.stringify(d.surfaces[0])), id: 'block', name: 'Block', parentId: undefined, kind: 'box', params: { width: 1.5, height: 1.5, depth: 1.5 }, position: v, rotation: [0, 0, 0], visible: true }); });
    const s = cam.position.clone().fromArray(pj.position).project(cam), r = app.vp.renderer.domElement.getBoundingClientRect();
    return { id: pj.id, x: r.left + ((s.x + 1) / 2) * r.width, y: r.top + ((1 - s.y) / 2) * r.height };
  });
  const click = async () => { await page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.select([]); app.refreshHandles(); }); await page.waitForTimeout(300); await page.mouse.click(at.x, at.y); };
  await click();
  expect(await sel()).toEqual(['block']);
  await kind.selectOption('projector');
  const all = await page.evaluate(() => (window as any).__pjx.app.store.project.value.projectors.map((x: any) => x.id));
  expect(all.length).toBeGreaterThan(1);
  expect(await sel()).toEqual(all);
  await click();
  expect(await sel()).toEqual([at.id]);
  await page.getByRole('button', { name: 'Select all of this type' }).click();
  expect(await sel()).toEqual(all);
  await kind.selectOption('all');
  expect(await sel()).toEqual(all); // Everything keeps the selection
  await click();
  expect(await sel()).toEqual(['block']);
  // at the foot of the left panel; in the tool bar while that is folded away, with the type still chosen
  await expect(page.locator('aside.left').getByLabel('What clicks select')).toBeVisible();
  await kind.selectOption('projector');
  await page.getByRole('button', { name: 'Left panel handle', exact: true }).click();
  await expect(kind).toHaveCount(1);
  await expect(page.locator('.toolbar').getByLabel('What clicks select')).toHaveValue('projector');
});

test('duplicating a projector inside an anchor asks: keep inside or place in the scene', async ({ page }) => {
  await freshPreset(page);
  const id = await page.evaluate(() => { const { app } = (window as any).__pjx, id = app.store.project.value.projectors[0].id;
    app.store.commit('t', (d: any) => { d.nodes.push({ id: 'rig', name: 'Rig', type: 'anchor', position: [0, 0, 0], rotation: [0, 0, 0], visible: true }); d.projectors[0].parentId = 'rig'; }); app.actions.select([id]); return id; });
  const parent = () => page.evaluate(() => { const { store } = (window as any).__pjx.app; return store.project.value.projectors.find((x: any) => x.id === store.selection.value[0]).parentId ?? null; });
  const n = await count(page, 'Projectors'), ask = page.getByRole('dialog', { name: 'Where does the copy go?' });
  const again = () => page.evaluate((id) => (window as any).__pjx.app.actions.select([id]), id);
  await page.keyboard.press('ControlOrMeta+d');
  await expect(ask).toContainText('Rig');
  await page.keyboard.press('Escape');
  await expect(ask).toHaveCount(0);
  expect(await count(page, 'Projectors')).toBe(n);
  await page.keyboard.press('ControlOrMeta+d');
  await page.keyboard.press('Enter');
  expect(await count(page, 'Projectors')).toBe(n + 1);
  expect(await parent()).toBe('rig');
  await again(); await page.keyboard.press('ControlOrMeta+c'); await page.keyboard.press('ControlOrMeta+v');
  await ask.getByRole('button', { name: 'Place in the scene' }).click();
  expect(await count(page, 'Projectors')).toBe(n + 2);
  expect(await parent()).toBeNull();
  await page.keyboard.press('ControlOrMeta+d'); // a free one doesn't ask
  await expect(ask).toHaveCount(0);
  expect(await count(page, 'Projectors')).toBe(n + 3);
});

test('Alt-drag of a projector in an array asks at the end; in the scene, the array stays as it was', async ({ page }) => {
  await freshPreset(page);
  const id = await page.evaluate(() => { const { app } = (window as any).__pjx, id = app.store.project.value.projectors[0].id; app.actions.select([id]); app.actions.addEffector('line'); app.actions.select([id]); app.vp.frame([id]); app.refreshHandles(); return id; });
  await page.waitForTimeout(500);
  const state = () => page.evaluate((id) => { const { store } = (window as any).__pjx.app, p = store.project.value, x = p.projectors.find((y: any) => y.id === id); return { parent: x.parentId ?? null, src: p.effectors[0].sourceIds, pos: x.position.join(), all: p.projectors.map((y: any) => y.position.join()) }; }, id);
  const before = await state();
  // walk out along the X arrow until the handle lights up
  const pts = await page.evaluate((id) => { const { app } = (window as any).__pjx, cam = app.vp.camera, pj = app.store.project.value.projectors.find((x: any) => x.id === id), r = app.vp.renderer.domElement.getBoundingClientRect();
    return Array.from({ length: 60 }, (_, i) => { const s = cam.position.clone().fromArray([pj.position[0] + (i + 1) * 0.05, pj.position[1], pj.position[2]]).project(cam); return [r.left + ((s.x + 1) / 2) * r.width, r.top + ((1 - s.y) / 2) * r.height]; }); }, id);
  let at = { x: 0, y: 0 };
  for (const [x, y] of pts.reverse()) { await page.mouse.move(x, y); at = { x, y }; if (await page.evaluate(() => (window as any).__pjx.handles.axis === 'X')) break; }
  await page.keyboard.down('Alt'); await page.mouse.down(); await page.keyboard.up('Alt');
  await page.mouse.move(at.x + 60, at.y, { steps: 8 }); await page.mouse.up();
  await page.getByRole('dialog', { name: 'Where does the copy go?' }).getByRole('button', { name: 'Place in the scene' }).click();
  const after = await state();
  expect(after.parent).toBeNull();
  expect(after.src).not.toContain(id);
  expect(after.pos).not.toBe(before.pos);
  expect(after.all).toContain(before.pos); // the copy left behind holds its place in the array
  await expect(page.getByLabel(/Move by/)).toBeFocused(); // and a distance can still be typed
  await page.keyboard.press('Escape'); await page.keyboard.press('ControlOrMeta+z');
  expect((await state()).parent).toBe(before.parent);
  await page.keyboard.press('ControlOrMeta+z'); // the drag, then the copy
  expect((await state()).all.length).toBe(before.all.length);
});

test('the preview installed as an app saves a real .pjx in Downloads and Save as never replaces one; not allowed, it uses the save prompt', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as any; w.files = {}; w.allowed = true;
    const ask = () => { if (!w.allowed) throw new Error('EPERM: no'); };
    const fs = { exists: async (p: string) => { ask(); return p in w.files; }, writeFile: async (p: string, d: string) => { ask(); w.files[p] = d; } };
    w.claude = { use: async (n: string) => (n === 'desktop' ? { fs } : { save: async (r: any) => { w.saved = r.filename; return { status: 'saved' }; } }) };
  });
  await freshPreset(page);
  const names = () => page.evaluate(() => Object.keys((window as any).files).map((f) => f.replace(/^.*\//, '')));
  await page.keyboard.press('Control+s'); await expect.poll(async () => (await names()).length).toBe(1);
  await page.keyboard.press('Control+Shift+s'); await expect.poll(async () => (await names()).length).toBe(2);
  await page.evaluate(() => (window as any).__pjx.app.store.commit('Rename', (d: any) => { d.name = 'Again'; }));
  await page.keyboard.press('Control+s'); // the same file again, not a third one
  await expect.poll(() => page.evaluate(() => Object.values((window as any).files).map((f: any) => JSON.parse(f).name))).toEqual(['Flat wall', 'Again']);
  expect((await names()).length).toBe(2);
  const [a, b] = await names();
  expect(a).toMatch(/^[\w-]+\.pjx$/); expect(b).toBe(a.replace('.pjx', ' (2).pjx'));
  expect(await page.evaluate(() => JSON.parse(Object.values((window as any).files)[0] as string).schemaVersion)).toBe(3);
  await page.evaluate(() => { (window as any).allowed = false; });
  await page.keyboard.press('Control+s');
  await expect.poll(() => page.evaluate(() => (window as any).saved)).toBe('Again.pjx.json');
});

test('in the browser preview, Save goes through the page\'s own save prompt as .pjx.json', async ({ page }) => {
  await page.addInitScript(() => { (window as any).claude = { use: async (n: string) => (n === 'downloads' ? { save: async (r: any) => { (window as any).saved = r; return { status: 'saved' }; } } : null) }; });
  await freshPreset(page);
  await page.keyboard.press('ControlOrMeta+s');
  await expect.poll(() => page.evaluate(() => (window as any).saved?.filename)).toMatch(/\.pjx\.json$/);
  expect(JSON.parse(await page.evaluate(() => (window as any).saved.data)).project ?? true).toBeTruthy();
});

test('Solo beside the projector name: only that one shines, until it is pressed again', async ({ page }) => {
  await freshPreset(page);
  const lit = () => page.evaluate(() => (window as any).__pjx.app.actions.litProjectors().map((x: any) => x.name));
  const all = await lit();
  expect(all.length).toBeGreaterThan(1);
  const ring = page.locator('.action-ring');
  // step back so the projector is in view (again if the preset's own framing comes later), then right-click its body
  let at = { x: 0, y: 0 };
  await expect(async () => {
    at = await page.evaluate(() => { const { app, THREE } = (window as any).__pjx, vp = app.vp, id = app.store.project.value.projectors[0].id;
      vp.camera.position.set(9, 7, 20); vp.orbit.target.set(0, 1.5, 4); vp.orbit.update(); vp.camera.updateMatrixWorld(); vp.invalidate();
      const v = new THREE.Box3().setFromObject(vp.sync.objectFor(id)).getCenter(new THREE.Vector3()).project(vp.camera), r = document.querySelector('.viewport canvas')!.getBoundingClientRect();
      return { x: r.x + (v.x + 1) / 2 * r.width, y: r.y + (1 - v.y) / 2 * r.height }; });
    await page.mouse.click(at.x, at.y, { button: 'right' });
    await expect(ring).toContainText(all[0], { timeout: 1000 });
  }).toPass({ timeout: 15000 });
  await ring.getByRole('menuitemcheckbox', { name: 'Solo' }).click();
  await expect.poll(lit).toEqual([all[0]]);
  await expect(page.locator('.solo-banner')).toContainText(all[0]);
  // the small i: values on the selected beam off, and back on from the full menu
  const tags = () => page.evaluate(() => { let n = 0; (window as any).__pjx.app.vp.scene.traverse((o: any) => { n += o.userData?.tags?.length ?? 0; }); return n; });
  await expect.poll(tags).toBeGreaterThan(3);
  await page.mouse.click(at.x, at.y, { button: 'right' });
  await page.screenshot({ path: 'test-results/info-ring.png' });
  await page.waitForTimeout(800); // the view at rest: from here only the button may draw it again
  const drawn = () => page.evaluate(() => (window as any).__pjx.app.vp.renderer.info.render.frame);
  const before = await drawn();
  await ring.getByRole('menuitem', { name: 'Info' }).evaluate((b: HTMLElement) => b.click()); // no mouse move or press, which would draw it too
  await expect.poll(drawn, { timeout: 2000 }).toBeGreaterThan(before);
  await expect.poll(tags).toBe(0);
  await page.mouse.click(at.x, at.y, { button: 'right' });
  await ring.getByRole('menuitem', { name: 'More…' }).click();
  await page.screenshot({ path: 'test-results/info-menu.png' });
  await page.locator('.menu-list.context .menu-head').getByRole('menuitemcheckbox', { name: 'Info' }).click();
  await expect.poll(tags).toBeGreaterThan(3);
  // the full menu shows it beside the name, pressed; pressing it brings the others back
  await page.mouse.click(at.x, at.y, { button: 'right' });
  await ring.getByRole('menuitem', { name: 'More…' }).click();
  const solo = page.locator('.menu-list.context .menu-head').getByRole('menuitemcheckbox', { name: 'Solo' });
  await expect(solo).toHaveAttribute('aria-checked', 'true');
  await solo.click();
  await expect.poll(lit).toEqual(all);
  await expect(page.locator('.solo-banner')).toHaveCount(0);
  // in an effector it isolates the one that was clicked: the original, then a single copy; a grouped projector too
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.store.commit('Array', (d: any) => d.effectors.push({ id: 'arr', name: 'Array', effect: 'line', sourceIds: [d.projectors[0].id], visible: true, position: [0, 0, 0], count: 3, step: [0, 2, 0], angleDeg: 360, axis: 'x' })); });
  const ids = () => page.evaluate(() => (window as any).__pjx.app.actions.litProjectors().map((x: any) => x.id));
  expect(await ids()).toHaveLength(4);
  const pid = (await ids())[0], bodyAt = (id: string) => page.evaluate((id) => { const { app, THREE } = (window as any).__pjx, vp = app.vp;
    const v = new THREE.Box3().setFromObject(vp.sync.objectFor(id)).getCenter(new THREE.Vector3()).project(vp.camera), r = document.querySelector('.viewport canvas')!.getBoundingClientRect();
    return { x: r.x + (v.x + 1) / 2 * r.width, y: r.y + (1 - v.y) / 2 * r.height }; }, id);
  const soloAt = async (id: string) => {
    const q = await bodyAt(id);
    await page.mouse.click(q.x, q.y, { button: 'right' });
    await ring.getByRole('menuitemcheckbox', { name: 'Solo' }).click();
    await expect.poll(ids).toEqual([id]);
  };
  await soloAt(pid);
  await soloAt(`arr~1~${pid}`);
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.store.commit('Group', (d: any) => { d.effectors = []; d.nodes.push({ id: 'grp', name: 'G', type: 'group', position: [0, 0, 0], rotation: [0, 0, 0], visible: true }); d.projectors.forEach((x: any) => { x.parentId = 'grp'; }); }); });
  await soloAt(pid);
});

test('adding with an anchor selected nests the item on the anchor; its Position counts from it until it is taken out', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Empty project' }).click();
  await toolBtn(page, 'Anchor').click();
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.store.commit('t', (d: any) => { d.nodes[0].position = [2, 3, -4]; }); });
  const ins = page.locator('.inspector'), pos = ins.locator('.group-block').filter({ has: page.locator('h4', { hasText: /^Position$/ }) }), nums = () => pos.locator('input[type=number]').evaluateAll((l) => l.slice(0, 3).map((x: any) => +x.value));
  const pickAnchor = async () => { await page.getByRole('tab', { name: 'Scene' }).click(); await row(page, 'Anchor 1').locator('.row-main').click(); };

  await addItem(page, 'Projector');
  const anchor = (await P(page)).nodes[0].id;
  let prj = (await P(page)).projectors[0];
  expect([prj.parentId, prj.position]).toEqual([anchor, [2, 3, -4]]);
  await expect(pos).toContainText('Counted from Anchor 1');
  expect(await nums()).toEqual([0, 0, 0]);
  await pos.locator('input').first().fill('1.5'); await pos.locator('input').first().press('Enter');
  expect((await P(page)).projectors[0].position).toEqual([3.5, 3, -4]);

  // surfaces, structures, sets, seats, cameras, models: every way of adding
  for (const add of ["addSurface('box')", "addSurface('truss-line')", "addSurface('screen')", "addPerson('man-standing')", "addPresetSurfaces('flat')", 'addSeat()']) {
    await pickAnchor();
    const x = await page.evaluate((add) => { const { app } = (window as any).__pjx; new Function('a', `a.${add}`)(app.actions); const id = app.store.selection.value[0], p = app.store.project.value;
      const y = [...p.surfaces, ...p.seats, ...p.nodes].find((s: any) => s.id === id); return [y.parentId, y.position]; }, add);
    expect(x, add).toEqual([anchor, [2, 3, -4]]);
  }
  await pickAnchor();
  await page.evaluate(() => (window as any).__pjx.app.actions.importFiles([new File(['v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n'], 'tri.obj')]));
  const model = (await P(page)).nodes.find((n: any) => n.name === 'tri');
  expect([model.parentId, model.position]).toEqual([anchor, [2, 3, -4]]);
  await page.getByRole('button', { name: 'Confirm size' }).click();

  // a component anchor never takes a copy of itself
  await pickAnchor();
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.makeComponent(); app.actions.addInstance(); });
  expect((await P(page)).instances[0].parentId).toBeUndefined();

  // taken out: it stays in place and counts from the scene again
  await row(page, 'PJ 1').locator('.row-main').click();
  await ins.getByLabel('Child of').selectOption('');
  prj = (await P(page)).projectors[0];
  expect([prj.parentId, prj.position]).toEqual([undefined, [3.5, 3, -4]]);
  expect(await nums()).toEqual([3.5, 4, 3]);
  await expect(pos).not.toContainText('Counted from');
  await addItem(page, 'Projector'); // no anchor selected: the scene's origin, as before
  expect((await P(page)).projectors[1].position).toEqual([0, 0, 0]);
});

test('several projectors: one edit in the inspector reaches all, Mixed where they differ', async ({ page }) => {
  await freshPreset(page);
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.store.commit('t', (d: any) => {
    d.nodes.push({ id: 'rig', name: 'Rig', type: 'anchor', position: [1, 1, 0], rotation: [0, 0, 0], visible: true });
    d.projectors[0].lumens = 1000; d.projectors[0].pan = 0.3; d.projectors[0].parentId = 'rig'; }); });
  await page.getByLabel('What clicks select').selectOption('projector');
  const ins = page.locator('.inspector'), get = (k: string) => page.evaluate((k) => (window as any).__pjx.app.store.project.value.projectors.map((x: any) => x[k]), k);
  const before = await get('lumens'), pos = await get('position');
  const lumens = ins.getByLabel('Lumens');
  await expect(lumens).toHaveValue('');
  await expect(lumens).toHaveAttribute('placeholder', 'Mixed');
  await expect(ins.getByLabel('Child of')).toHaveValue('mixed');
  await lumens.focus(); await page.keyboard.press('ArrowUp'); await page.keyboard.press('Tab');
  expect(await get('lumens')).toEqual(before); // nothing to step from, nothing changed
  await lumens.fill('20000'); await lumens.press('Enter');
  expect(new Set(await get('lumens'))).toEqual(new Set([20000]));
  await expect(lumens).toHaveValue('20000');
  await page.keyboard.press('ControlOrMeta+z');
  expect(await get('lumens')).toEqual(before);
  await pickPattern(page, 'Grid');
  expect(new Set(await get('pattern'))).toEqual(new Set(['grid']));
  // one axis of the position; inside an anchor it counts from the anchor, the other axes stay
  const z = ins.locator('[data-section="Position"]').getByLabel('Z');
  await z.fill('3'); await z.press('Enter');
  const now = await get('position');
  expect(now[0][1]).toBeCloseTo(4); expect(now[1][1]).toBeCloseTo(3);
  now.forEach((v: number[], i: number) => { expect(v[0]).toBeCloseTo(pos[i][0]); expect(v[2]).toBeCloseTo(pos[i][2]); });
  // out of the lens range: each stays inside its own, with a note
  const thr = ins.locator('[data-section="Lens"]').getByLabel('Throw');
  await thr.fill('90'); await thr.press('Enter');
  await expect(ins.getByRole('status')).toContainText('Kept inside the lens range');
  // another model for all: the old one's specs are gone
  const model = ins.getByRole('combobox', { name: 'Model' });
  await model.click(); await model.fill('mz882'); await model.press('Enter');
  expect(new Set(await get('model')).size).toBe(1);
  expect((await get('model'))[0]).toContain('MZ882');
  await ins.getByText('Mirror in front of the lens').click();
  expect((await get('mirror')).every((m: any) => m.on)).toBe(true);
});

test('aim lock: on / off in the inspector and from the list; in an array it moves with the array', async ({ page }) => {
  await freshPreset(page);
  await row(page, 'PJ 1').locator('.row-main').click();
  const box = page.locator('.inspector').getByRole('checkbox', { name: 'Lock aim' }), mark = row(page, 'PJ 1').getByRole('button', { name: 'Unlock the aim of PJ 1' });
  const pj = async () => (await P(page)).projectors.find((x: any) => x.name === 'PJ 1');
  await expect(mark).toHaveCount(0);
  await row(page, 'PJ 1').getByRole('button', { name: 'Lock the aim of PJ 1' }).click();
  await expect(box).toBeChecked();
  await mark.click();
  await expect(box).not.toBeChecked();
  expect((await pj()).aimLock).toBeUndefined();
  await box.check();
  await page.locator('.inspector').getByRole('button', { name: 'Line array' }).click();
  await page.getByRole('dialog', { name: 'Array spread' }).getByRole('button', { name: /From the original/ }).click();
  const was = await pj();
  const x = page.locator('.inspector .group-block').filter({ has: page.locator('h4', { hasText: /^Position$/ }) }).locator('input').first();
  await x.fill(String(+(await x.inputValue()) + 1)); await x.press('Enter');
  const now = await pj();
  expect(now.aimLock[0] - was.aimLock[0]).toBeCloseTo(now.position[0] - was.position[0], 4);
  expect(now.position[0]).not.toBeCloseTo(was.position[0], 1);
  expect(now.pan).toBeCloseTo(was.pan, 4);
  // every row has its own object lock, apart from the aim lock
  await row(page, 'Screen wall').getByRole('button', { name: 'Lock Screen wall', exact: true }).click();
  expect((await P(page)).surfaces[0].locked).toBe(true);
  await row(page, 'Screen wall').getByRole('button', { name: 'Unlock Screen wall' }).click();
  expect((await P(page)).surfaces[0].locked).toBeUndefined();
  // several projectors: one click locks them all
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.select(app.store.project.value.projectors.map((p: any) => p.id)); });
  await box.click();
  await expect(box).toBeChecked();
  expect((await P(page)).projectors.every((p: any) => p.aimLock)).toBe(true);
});

test('a click on an effector\'s copy selects the effector, a double-click its original: projector, surface, seat, camera and group', async ({ page }) => {
  await freshPreset(page);
  await page.evaluate(() => { const { app } = (window as any).__pjx, a = app.actions, at = (l: string, x: number, parentId?: string) => app.store.commit('put', (d: any) => { Object.assign(d[l].at(-1), { position: [x, 0.5, 0], parentId }); });
    app.store.commit('empty', (d: any) => { d.surfaces = []; d.projectors = []; d.seats = []; d.cameras = []; });
    a.addSurface('box', { name: 'Box' }); at('surfaces', -4); app.store.commit('size', (d: any) => Object.assign(d.surfaces[0].params, { width: 0.8, height: 0.8, depth: 0.8 }));
    a.addProjector(); at('projectors', -2); a.addSeat(); at('seats', 0); a.addCamera({ id: 'k', model: 'Cam', lenses: [{ fovH: 60, fovV: 40, name: 'Lens' }] }); at('cameras', 2);
    a.addSurface('box', { name: 'In group' }); at('surfaces', 4); app.store.commit('size', (d: any) => Object.assign(d.surfaces[1].params, { width: 0.8, height: 0.8, depth: 0.8 }));
    a.select([app.store.project.value.surfaces[1].id]); a.addNode('group');
    const p = app.store.project.value; a.select([p.surfaces[0].id, p.projectors[0].id, p.seats[0].id, p.cameras[0].id, p.nodes[0].id]); a.addEffector('line');
    app.store.commit('step', (d: any) => { Object.assign(d.effectors[0], { count: 2, step: [0, 3, 0] }); }); a.select([]);
    app.vp.applyView({ id: 'v', name: 'v', kind: 'persp', position: [0, 3, 12], target: [0, 2, 0], up: [0, 1, 0], zoom: 1, mode: 'coverage' });
  });
  await page.waitForTimeout(500);
  const p = await P(page), eff = p.effectors[0].id, picked = () => page.evaluate(() => (window as any).__pjx.app.store.selection.value);
  const bodyOf = (id: string) => page.evaluate((id) => { const { app, THREE } = (window as any).__pjx, vp = app.vp;
    const v = new THREE.Box3().setFromObject(vp.sync.objectFor(id)).getCenter(new THREE.Vector3()).project(vp.camera), r = vp.pad.getBoundingClientRect();
    return { x: r.x + (v.x + 1) / 2 * r.width, y: r.y + (1 - v.y) / 2 * r.height }; }, id);
  for (const [name, item, original] of [['surface', p.surfaces[0].id, p.surfaces[0].id], ['projector', p.projectors[0].id, p.projectors[0].id], ['seat', p.seats[0].id, p.seats[0].id], ['camera', p.cameras[0].id, p.cameras[0].id], ['group', p.surfaces[1].id, p.nodes[0].id]]) {
    const q = await bodyOf(`${eff}~1~${item}`);
    await page.mouse.click(q.x, q.y); expect(await picked(), name).toEqual([eff]);
    await page.waitForTimeout(600); await page.mouse.dblclick(q.x, q.y); expect(await picked(), name).toEqual([original]);
    if (name === 'projector') { await expect(page.locator('.inspector')).toContainText('PJ 1'); if (process.env.COPY_SHOT) await page.screenshot({ path: process.env.COPY_SHOT }); }
    await page.waitForTimeout(600);
  }
  expect((await P(page)).effectors[0]).toEqual(p.effectors[0]); // only the selection changed
});

test('the values on a beam go along when the projector slides beside a flat wall and none of them changes', async ({ page }) => {
  await freshPreset(page);
  await row(page, 'PJ 1').locator('.row-main').click();
  const look = () => page.evaluate(() => {
    const { app } = (window as any).__pjx, x = app.store.project.value.projectors.find((y: any) => y.name === 'PJ 1');
    let g: any; app.vp.scene.traverse((o: any) => { if (o.userData?.tagText) g = o; });
    const c = app.vp.sync.frameOf(x.id).corners;
    return { text: g.userData.tagText, tags: g.userData.tags.map((t: any) => t.position.toArray()), corners: [c[3], c[2]] };
  });
  const a = await look();
  expect(a.tags).toHaveLength(6);
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.store.commit('Move', (d: any) => { d.projectors.find((y: any) => y.name === 'PJ 1').position[0] += 0.5; }); });
  await expect.poll(async () => (await look()).corners[0][0] - a.corners[0][0]).toBeCloseTo(0.5, 2);
  const b = await look();
  expect(b.text).toBe(a.text); // the case that left them behind
  b.tags.forEach((t: number[], i: number) => expect(t[0] - a.tags[i][0]).toBeCloseTo(0.5, 2));
  expect(b.tags[2]).toEqual(b.corners[0].map((v: number) => expect.closeTo(v, 4)));
});
