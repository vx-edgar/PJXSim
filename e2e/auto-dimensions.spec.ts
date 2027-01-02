import { test, expect, type Page } from '@playwright/test';
import { freshPreset, openSettings } from './helpers';

const P = (page: Page) => page.evaluate(() => JSON.parse(JSON.stringify((window as any).__pjx.app.store.project.value)));
const edit = (page: Page, fn: string) => page.evaluate((fn) => (window as any).__pjx.app.store.commit('t', (d: any) => new Function('d', fn)(d)), fn);
const press = async (page: Page, which = 'Relative dimension') => { await page.locator('.toolbar').getByRole('button', { name: 'Automatic dimension' }).click(); await page.getByRole('menuitem', { name: which, exact: true }).click(); };
const len = (m: any) => Math.hypot(...m.a.map((v: number, i: number) => v - m.b[i]));
const rows = async (page: Page) => Object.fromEntries((await P(page)).measurements.filter((m: any) => m.auto).map((m: any) => [m.auto.name, m]));
// Only these surfaces; the projectors go too, unless they are kept.
const only = (page: Page, kinds: string[], keep = false) => page.evaluate(([kinds, keep]) => {
  const { app } = (window as any).__pjx;
  app.store.commit('t', (d: any) => { d.surfaces = []; if (!keep) d.projectors = []; d.effectors = []; d.nodes = []; });
  for (const k of kinds as string[]) { app.actions.addSurface(k); app.store.commit('t', (d: any) => { const s = d.surfaces.at(-1); s.name = k; s.position = [0, 0, 0]; s.rotation = [0, 0, 0]; delete s.parentId; }); }
}, [kinds, keep] as const);

test('a screen off the ground and a row of projectors: size, clearance, throw, lens height and spacing, live', async ({ page }) => {
  await freshPreset(page);
  await only(page, ['wall'], true);
  await edit(page, `const s = d.surfaces[0]; s.params = { width: 9, height: 3 }; s.position = [0, 1.2, 0];
    const x = d.projectors[0]; d.projectors = [-3, 0, 3].map((at, i) => ({ ...structuredClone(x), id: 'p' + i, name: 'P' + (i + 1), position: [at, 2.7, 6], pan: 0, tilt: 0, roll: 0, shiftH: 0, shiftV: 0, parentId: undefined, aimLock: undefined }));`);
  await press(page);
  await expect.poll(async () => Object.keys(await rows(page)).length).toBe(11);
  let m = await rows(page);
  expect(len(m['Width of wall'])).toBeCloseTo(9, 3); expect(len(m['Height of wall'])).toBeCloseTo(3, 3); expect(len(m['Clearance of wall'])).toBeCloseTo(1.2, 3);
  const tip = (await P(page)).projectors[0].hardware?.fit?.nodal ?? 0;
  for (const k of ['P1', 'P2', 'P3']) { expect(len(m[`${k} to wall`])).toBeCloseTo(6 - tip, 3); expect(len(m[`Lens height of ${k}`])).toBeCloseTo(2.7, 3); }
  expect(len(m['P1 to P2'])).toBeCloseTo(3, 3); expect(len(m['P2 to P3'])).toBeCloseTo(3, 3); expect(m['P1 to P3']).toBeUndefined();
  // all in one folder of the scene list
  const p = await P(page), top = p.nodes.find((n: any) => n.name === 'Automatic dimension'), folder = p.nodes.find((n: any) => n.name === 'Relative dimension');
  expect(folder.parentId).toBe(top.id);
  expect(p.measurements.every((x: any) => x.parentId === folder.id)).toBe(true);
  // they follow the scene
  await edit(page, `d.projectors[2].position = [3.5, 3, 7]; d.surfaces[0].params.width = 11;`);
  await expect.poll(async () => len((await rows(page))['Lens height of P3'])).toBeCloseTo(3, 3);
  m = await rows(page);
  expect(len(m['P3 to wall'])).toBeCloseTo(7 - tip, 3); expect(len(m['Width of wall'])).toBeCloseTo(11, 3); expect(m['Lens height of P3'].a[1]).toBe(0);
  // a second press: the new projector is added, the deleted one goes, a colour stays, no second folder
  await edit(page, `d.measurements.find((x) => x.auto.name === 'Width of wall').color = '#ff0000'; d.projectors = d.projectors.filter((x) => x.id !== 'p1'); d.projectors.push({ ...structuredClone(d.projectors[0]), id: 'p9', name: 'P9', position: [-1, 2.7, 6] });`);
  await press(page);
  await expect.poll(async () => Object.keys(await rows(page)).sort()).toEqual(['Lens height of P1', 'P1 to P9', 'P1 to wall', 'Lens height of P3', 'P3 to P9', 'P3 to wall', 'Lens height of P9', 'P9 to wall', 'Clearance of wall', 'Height of wall', 'Width of wall'].sort());
  expect((await rows(page))['Width of wall'].color).toBe('#ff0000');
  expect((await P(page)).nodes.filter((n: any) => n.name === 'Automatic dimension')).toHaveLength(1);
  // one Undo takes the press back
  await page.evaluate(() => (window as any).__pjx.app.store.undo());
  expect((await rows(page))['P2 to wall']).toBeTruthy();
});

test('domes, spheres and curved screens have their own measures', async ({ page }) => {
  await freshPreset(page);
  await only(page, ['dome', 'sphere', 'curved']);
  await edit(page, `const [dome, ball, arc] = d.surfaces; dome.params = { radius: 5, angleDeg: 360 }; ball.params = { radius: 1.5 }; ball.position = [12, 2, 0]; arc.params = { radius: 6, angleDeg: 90, height: 3 }; arc.position = [-15, 0, 0];`);
  await press(page);
  await expect.poll(async () => Object.keys(await rows(page)).sort()).toEqual(['Angle of curved', 'Arc length of curved', 'Height of curved', 'Width of curved', 'Diameter of dome', 'Height of dome', 'Radius of dome', 'Diameter of sphere', 'Clearance of sphere', 'Height of sphere', 'Radius of sphere'].sort());
  const m = await rows(page), list = page.locator('.outliner');
  for (const [k, v] of [['Radius of dome', 5], ['Diameter of dome', 10], ['Height of dome', 5], ['Radius of sphere', 1.5], ['Diameter of sphere', 3], ['Height of sphere', 3], ['Clearance of sphere', 2], ['Width of curved', 6 * Math.SQRT2], ['Height of curved', 3]] as const) expect(len(m[k]), k).toBeCloseTo(v, 3);
  await expect(list).toContainText('Arc length of curved: 9.42 m'); // 6 m × π / 2
  await expect(list).toContainText('Angle of curved: 90°');
  // moved clear by hand, the curve stays off the screen and still follows
  await edit(page, `d.measurements.find((x) => x.auto.name === 'Arc length of curved').offset = [0, 1, 0];`);
  await expect.poll(async () => (await rows(page))['Arc length of curved'].arc.c[1]).toBeCloseTo(m['Arc length of curved'].arc.c[1] + 1, 3);
  await edit(page, `d.surfaces[2].params.angleDeg = 180;`);
  await expect(list).toContainText('Arc length of curved: 18.85 m');
  expect(len((await rows(page))['Width of curved'])).toBeCloseTo(12, 3);
  // an empty stage has nothing to measure
  await only(page, []); await press(page);
  await expect.poll(async () => (await P(page)).measurements.length).toBe(0);
});

test('from the origin: X, Y and Z of every lens tip, a folder for each projector', async ({ page }) => {
  await freshPreset(page);
  await only(page, ['wall'], true);
  await edit(page, `const x = d.projectors[0]; d.projectors = [-2, 2, 4].map((at, i) => ({ ...structuredClone(x), id: 'p' + i, name: 'P' + (i + 1), position: [at, 3, 6], pan: 0, tilt: 0, roll: 0, parentId: undefined, aimLock: undefined }));`);
  await press(page); await press(page, 'From origin');
  await expect.poll(async () => Object.keys(await rows(page)).filter((k) => / [XYZ] from origin/.test(k)).length).toBe(9);
  let p = await P(page), m = await rows(page);
  const tip = p.projectors[0].hardware?.fit?.nodal ?? 0, named = (n: string) => p.nodes.find((x: any) => x.name === n);
  expect(len(m['P1 X from origin'])).toBeCloseTo(2, 3); expect(len(m['P3 X from origin'])).toBeCloseTo(4, 3); expect(len(m['P3 Y from origin'])).toBeCloseTo(6 - tip, 3); expect(len(m['P3 Z from origin'])).toBeCloseTo(3, 3);
  expect(m['P3 X from origin'].a[2]).not.toBeCloseTo(m['P2 X from origin'].a[2], 1); // side by side, not on each other
  for (const n of ['P1', 'P2', 'P3']) { expect(named(n).parentId).toBe(named('From origin').id); expect(p.measurements.filter((x: any) => x.parentId === named(n).id).map((x: any) => x.auto.what)).toEqual(['x', 'y', 'z']); }
  expect(named('From origin').parentId).toBe(named('Automatic dimension').id);
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.store.selection.value = []; });
  await expect(page.locator('.outliner')).toContainText('X -2.00 m'); // the side of zero, as in Position
  // in a colour of its own, which Settings can change
  const colours = () => page.evaluate(() => { const { app } = (window as any).__pjx, of = (n: string) => '#' + app.vp.sync.objectFor(app.store.project.value.measurements.find((x: any) => x.auto.name === n).id).children[0].material.color.getHexString(); return [of('P1 X from origin'), of('Lens height of P1')]; });
  expect(await colours()).toEqual(['#ff4fd8', '#c6ff00']);
  await openSettings(page, 'Dimensions'); await page.getByLabel('Default origin colour').fill('#00aaff');
  await expect.poll(colours).toEqual(['#00aaff', '#c6ff00']);
  await page.getByRole('button', { name: 'Close settings' }).click();
  // the projector goes, and its folder with it; a new one gets its own; the relative ones are left alone
  const relative = Object.keys(m).filter((k) => !/origin/.test(k) && !/P1/.test(k)).length;
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.store.selection.value = ['p0']; app.actions.deleteSelection(); });
  p = await P(page); expect(named('P1')).toBeUndefined(); expect(named('P2')).toBeTruthy();
  await edit(page, `d.projectors.push({ ...structuredClone(d.projectors[0]), id: 'p9', name: 'P9', position: [-5, 2, 4] }); d.projectors[0].name = 'Left';`);
  await press(page, 'From origin');
  await expect.poll(async () => { p = await P(page); return p.nodes.filter((n: any) => n.parentId === named('From origin').id).map((n: any) => n.name).sort(); }).toEqual(['Left', 'P3', 'P9']);
  m = await rows(page); expect(Object.keys(m).filter((k) => !/origin/.test(k))).toHaveLength(relative);
});

test('an imported model in parts is measured as one, under its own name', async ({ page }) => {
  await freshPreset(page);
  await only(page, [], true);
  await page.evaluate(async () => {
    const box = (name: string, n: number, [x, X, y, Y, z, Z]: number[]) => `o ${name}\n` + [[x, y, z], [X, y, z], [X, Y, z], [x, Y, z], [x, y, Z], [X, y, Z], [X, Y, Z], [x, Y, Z]].map((v) => `v ${v.join(' ')}\n`).join('') + [[1, 4, 3, 2], [5, 6, 7, 8], [1, 2, 6, 5], [2, 3, 7, 6], [3, 4, 8, 7], [4, 1, 5, 8]].map((f) => `f ${f.map((i) => i + n).join(' ')}\n`).join('');
    await (window as any).__pjx.app.actions.importFiles([new File([box('wall', 0, [-6, 6, 0, 5, -2, 2]) + box('glass', 8, [-2, 2, 1, 4, 2, 2.1]) + box('dome', 16, [-1, 1, 5, 8, -1, 1])], 'Hall.obj')]);
  });
  await page.getByRole('button', { name: 'Confirm size' }).click();
  await edit(page, `const x = d.projectors[0]; d.projectors = [-4, 0].map((at, i) => ({ ...structuredClone(x), id: 'p' + i, name: 'P' + (i + 1), position: [at, 2.5, 12], pan: 0, tilt: 0, roll: 0, shiftH: 0, shiftV: 0, parentId: undefined, aimLock: undefined }));`);
  await press(page);
  await expect.poll(async () => Object.keys(await rows(page)).sort()).toEqual(['Height of Hall', 'Lens height of P1', 'Lens height of P2', 'P1 to Hall', 'P1 to P2', 'P2 to Hall', 'Width of Hall']);
  const m = await rows(page); expect(len(m['Width of Hall'])).toBeCloseTo(12, 3); expect(len(m['Height of Hall'])).toBeCloseTo(8, 3);
});

test('only selected: just those surfaces and projectors, the rest stays as it is', async ({ page }) => {
  await freshPreset(page);
  await only(page, ['wall', 'box'], true);
  await edit(page, `d.surfaces[1].position = [20, 0, 0];
    const x = d.projectors[0]; d.projectors = [-3, 0, 3].map((at, i) => ({ ...structuredClone(x), id: 'p' + i, name: 'P' + (i + 1), position: [at, 2.7, 6], pan: 0, tilt: 0, roll: 0, shiftH: 0, shiftV: 0, parentId: undefined, aimLock: undefined }));`);
  const select = (fn: string) => page.evaluate((fn) => { const { app } = (window as any).__pjx; app.store.selection.value = new Function('p', `return ${fn}`)(app.store.project.value); }, fn);
  const names = async () => Object.keys(await rows(page)).sort(), R = 'Relative, only selected', O = 'From origin, only selected';
  // nothing selected: nothing to choose
  await select('[]');
  await page.locator('.toolbar').getByRole('button', { name: 'Automatic dimension' }).click();
  await expect(page.getByRole('menuitem', { name: R })).toBeDisabled();
  await page.keyboard.press('Escape');
  // one projector, then a box that no projector points at: added to what is there
  await select(`['p1']`); await press(page, R);
  await expect.poll(names).toEqual(['Lens height of P2', 'P2 to wall']);
  await select(`[p.surfaces[1].id]`); await press(page, R);
  await expect.poll(names).toEqual(['Height of box', 'Lens height of P2', 'P2 to wall', 'Width of box']);
  await select(`['p0', 'p1']`); await press(page, O);
  await expect.poll(async () => (await names()).filter((n) => /origin/.test(n))).toEqual(['P1 X from origin', 'P1 Y from origin', 'P1 Z from origin', 'P2 Y from origin', 'P2 Z from origin']); // P2 stands at X 0
  // everything: the box that was asked for stays, and a later Only selected takes nothing away
  await press(page);
  await expect.poll(async () => (await names()).length).toBe(5 + 2 + 2 + 8); // origin, box, wall, projectors (3 throws, 3 heights, 2 gaps)
  const all = await names();
  await select(`['p0']`); await press(page, R); await press(page, O);
  expect(await names()).toEqual(all);
  // two of a row: the distance between them, and a group counts for what is in it
  await edit(page, `d.measurements = []; d.nodes = [{ id: 'g', name: 'G', type: 'group', position: [0, 0, 0], rotation: [0, 0, 0], visible: true }]; d.projectors[0].parentId = d.projectors[2].parentId = 'g';`);
  await select(`['g']`); await press(page, R);
  await expect.poll(names).toEqual(['Lens height of P1', 'Lens height of P3', 'P1 to P3', 'P1 to wall', 'P3 to wall']);
});
