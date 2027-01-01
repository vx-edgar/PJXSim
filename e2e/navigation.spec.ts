import { test, expect } from '@playwright/test';
import { freshPreset, viewportCentre, addItem, openLib, analysis } from './helpers';

const cam = (page: import('@playwright/test').Page) => page.evaluate(() => {
  const { app } = (window as any).__pjx;
  return { pos: app.vp.camera.position.toArray() as number[], target: app.vp.orbit.target.toArray() as number[] };
});

test('typing in a parameter field moves the item in the 3D view before Enter', async ({ page }) => {
  await freshPreset(page);
  await page.locator('.outliner .row-main', { hasText: 'PJ 1' }).click();
  const x = page.locator('.inspector .group-block').filter({ has: page.locator('h4', { hasText: /^Position$/ }) }).locator('input').first();
  await x.click(); await x.fill('3.25'); // no Enter, no blur
  await expect.poll(() => page.evaluate(() => {
    const { app } = (window as any).__pjx;
    const id = app.store.selection.value[0];
    return app.store.project.value.projectors.find((p: any) => p.id === id).position[0];
  })).toBeCloseTo(3.25, 1);
  await x.press('Enter');
  await page.keyboard.press('ControlOrMeta+z'); // one undo step for the whole typing
  expect(Number(await x.inputValue())).not.toBe(3.25);
});

test('W A S D fly the camera, G hides the grid, middle mouse pans', async ({ page }) => {
  await freshPreset(page);
  const before = await cam(page);
  await page.locator('.viewport .view-pad').hover();
  await page.keyboard.down('w'); await page.waitForTimeout(400); await page.keyboard.up('w');
  const after = await cam(page);
  const d = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  expect(d(before.pos, after.pos)).toBeGreaterThan(0.5);
  expect(d(before.target, after.target)).toBeGreaterThan(0.5); // moves with the camera, not towards it

  const grid = () => page.evaluate(() => (window as any).__pjx.app.vp.scene.children.find((o: any) => o.type === 'GridHelper').visible);
  expect(await grid()).toBe(true);
  await page.keyboard.press('g');
  expect(await grid()).toBe(false);
  await page.getByRole('button', { name: 'Grid' }).click();
  expect(await grid()).toBe(true);

  const c = await viewportCentre(page), t0 = (await cam(page)).target;
  await page.mouse.move(c.x, c.y); await page.mouse.down({ button: 'middle' });
  await page.mouse.move(c.x + 120, c.y, { steps: 8 }); await page.mouse.up({ button: 'middle' });
  await page.waitForTimeout(300);
  expect(d(t0, (await cam(page)).target)).toBeGreaterThan(0.2);
});

test('the grid stands upright, behind everything, only in the straight side views', async ({ page }) => {
  await freshPreset(page);
  // Which way the grid faces, and how far behind the middle of the scene it is, as last drawn.
  const drawn = (view: string) => page.evaluate((v) => {
    const { vp } = (window as any).__pjx.app; vp.setView(v); vp.screenshot();
    const grid = vp.scene.children.find((o: any) => o.type === 'GridHelper'), e = grid.matrixWorld.elements, c = vp.camera.matrixWorld.elements, t = vp.orbit.target.toArray();
    return { faces: [4, 5, 6].map((i) => Math.abs(Math.round(e[i]))).join(''), behind: [0, 1, 2].reduce((s, i) => s + (t[i] - e[12 + i]) * c[8 + i], 0) };
  }, view);
  for (const [views, faces] of [[['front', 'back'], '001'], [['side', 'left'], '100']] as const) for (const v of views) {
    const g = await drawn(v);
    expect(g.faces, v).toBe(faces); expect(g.behind, v).toBeGreaterThan(100);
  }
  for (const v of ['top', 'bottom', 'iso', 'persp']) expect((await drawn(v)).faces, v).toBe('010');
});

test('trackpad: two-finger scroll pans, pinch zooms', async ({ page }) => {
  await freshPreset(page);
  const c = await viewportCentre(page);
  await page.mouse.move(c.x, c.y);
  const dist = (v: { pos: number[]; target: number[] }) => Math.hypot(...v.pos.map((p, i) => p - v.target[i]));
  const a = await cam(page);
  for (let i = 0; i < 5; i++) await page.mouse.wheel(12, 6);
  await expect.poll(async () => (await cam(page)).target[0]).not.toBeCloseTo(a.target[0], 2);
  const b = await cam(page);
  expect(dist(b)).toBeCloseTo(dist(a), 1);
  await page.keyboard.down('Control');
  for (let i = 0; i < 5; i++) await page.mouse.wheel(0, 8);
  await page.keyboard.up('Control');
  const ahead = async (v: typeof a) => { const n = await cam(page), l = dist(v); return n.pos.reduce((s, p, i) => s + (p - v.pos[i]) * (v.target[i] - v.pos[i]) / l, 0); }; // how far the camera went in since then
  await expect.poll(() => ahead(b)).toBeLessThan(-0.1);
  const z = await cam(page);
  await page.waitForTimeout(300); // the trackpad swipe is over
  await page.mouse.wheel(0, -100); // a mouse wheel notch still zooms
  await expect.poll(() => ahead(z)).toBeGreaterThan(0.1);
  const w = await cam(page);
  for (let i = 0; i < 5; i++) await page.mouse.wheel(0, 4); // a smooth-scrolling mouse: small whole steps, still zoom
  await expect.poll(() => ahead(w)).toBeLessThan(-0.1);
  const n = await cam(page); expect(Math.hypot(...n.pos.map((p, i) => p - w.pos[i]))).toBeCloseTo(-await ahead(w), 1); // straight back, not sideways
   await page.waitForTimeout(1000);
  const m = await cam(page);
  for (let i = 0; i < 5; i++) await page.mouse.wheel(0, -4.000244); // a Mac mouse wheel sends fractional steps: still zoom (Edgar)
  await expect.poll(() => ahead(m)).toBeGreaterThan(0.1);
});

test('view cube: faces, ISO, back to the last perspective; seat view turns with WASD and saves', async ({ page }) => {
  await freshPreset(page);
  const view = () => page.evaluate(() => JSON.stringify((window as any).__pjx.app.vp.view.value));
  const c = await viewportCentre(page);
  await page.mouse.move(c.x, c.y);
  await page.mouse.wheel(0, -300); // move the perspective camera somewhere
  await expect.poll(async () => (await cam(page)).pos[2]).toBeLessThan(100);
  await page.waitForTimeout(400);
  const settled = await cam(page);
  const cube = page.getByRole('group', { name: 'View cube' });
  await cube.getByRole('button', { name: 'Front view' }).click();
  expect(await view()).toBe('"front"');
  await cube.getByRole('button', { name: '3D' }).click();
  expect(await view()).toBe('"persp"');
  const back = await cam(page); // a flat view goes back to the last perspective
  back.pos.forEach((x, i) => expect(x).toBeCloseTo(settled.pos[i], 1));
  const dir = () => page.evaluate(() => { const vp = (window as any).__pjx.app.vp; return vp.camera.position.clone().sub(vp.orbit.target).normalize().toArray(); });
  await cube.getByRole('button', { name: 'Front view' }).click();
  await cube.getByRole('button', { name: 'ISO' }).click();
  expect(await view()).toBe('"iso"');
  const iso = await dir();
  await cube.getByRole('button', { name: '3D' }).click(); // ISO to 3D keeps the ISO angle
  (await dir()).forEach((x, i) => expect(x).toBeCloseTo(iso[i], 3));
  // seat
  await addItem(page, 'Seat');
  await page.getByRole('button', { name: 'From seat' }).click();
  await page.getByRole('menuitem').first().click();
  const look = () => page.evaluate(() => { const { app } = (window as any).__pjx; const d = app.vp.camera.getWorldDirection(new (app.vp.camera.position.constructor)()); return d.toArray(); });
  const l0 = await look();
  await page.locator('.viewport .view-pad').hover();
  await page.keyboard.down('a');
  await expect.poll(async () => { const l1 = await look(); return Math.abs(l1[0] - l0[0]) + Math.abs(l1[2] - l0[2]); }).toBeGreaterThan(0.05);
  await page.keyboard.up('a'); const l1 = await look();
  await page.getByRole('button', { name: 'Saved views' }).click();
  await page.getByLabel('New view name').fill('From the seat');
  await page.getByRole('button', { name: 'Save current view' }).click();
  const sv = (await page.evaluate(() => (window as any).__pjx.app.store.project.value.views))[0];
  expect(sv.kind).toBe('seat');
  await cube.getByRole('button', { name: '3D' }).click();
  // Shift+V saves at once under the next free name
  const names = () => page.evaluate(() => (window as any).__pjx.app.store.project.value.views.map((v: any) => v.name));
  await page.keyboard.press('Shift+V'); await page.keyboard.press('Shift+V');
  expect(await names()).toEqual(['From the seat', 'View 2', 'View 3']);
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.deleteView(app.store.project.value.views[1].id); });
  await page.keyboard.press('Shift+V');
  expect(await names()).toEqual(['From the seat', 'View 3', 'View 4']);
  // Rename (Enter or a click outside keeps it, Escape or an empty name doesn't) and Update to the current camera and analysis
  await page.getByRole('button', { name: 'Saved views' }).click();
  const rename = async (from: string, to: string, end: () => Promise<void>) => { await page.getByRole('button', { name: `Rename view ${from}` }).click(); await page.getByLabel('View name', { exact: true }).fill(to); await end(); };
  await rename('View 3', 'Balcony', () => page.keyboard.press('Enter'));
  await rename('Balcony', 'No', () => page.keyboard.press('Escape'));
  await rename('Balcony', ' ', () => page.keyboard.press('Enter'));
  expect(await names()).toEqual(['From the seat', 'Balcony', 'View 4']);
  await rename('View 4', 'Stage', () => page.locator('.viewport .view-pad').click({ position: { x: 300, y: 400 } }));
  expect(await names()).toEqual(['From the seat', 'Balcony', 'Stage']);
  const saved = () => page.evaluate(() => (window as any).__pjx.app.store.project.value.views[1]);
  const old = await saved();
  await cube.getByRole('button', { name: 'Top view' }).click();
  await analysis(page, 'Overlap');
  await page.getByRole('button', { name: 'Saved views' }).click();
  await page.getByRole('button', { name: 'Update view Balcony' }).click();
  expect(await saved()).toMatchObject({ id: old.id, name: 'Balcony', kind: 'top', mode: 'overlap' });
  await page.keyboard.press('ControlOrMeta+z');
  expect(await saved()).toEqual(old);
  // The last view clicked, saved or updated is lit, also after the camera moved
  const lit = () => page.locator('.menu-row[aria-current=true]').allInnerTexts();
  await page.getByRole('button', { name: 'Saved views' }).click();
  expect((await lit()).join()).toContain('Balcony');
  await page.getByRole('menuitem', { name: /Stage/ }).click();
  await cube.getByRole('button', { name: 'Top view' }).click();
  await page.getByRole('button', { name: 'Saved views' }).click();
  expect(await lit()).toHaveLength(1); expect((await lit())[0]).toContain('Stage');
  await page.keyboard.press('Escape');
  await cube.getByRole('button', { name: '3D' }).click();
  await page.getByRole('button', { name: 'Saved views' }).click();
  await page.screenshot({ path: 'test-results/shift-v.png' });
  await page.getByRole('menuitem', { name: /From the seat/ }).click();
  expect(await view()).toContain('seat');
  await expect.poll(async () => { const l2 = await look(); return Math.max(...l2.map((x: number, i: number) => Math.abs(x - l1[i]))); }).toBeLessThan(0.005); // it glides there
  // a click in the seat view goes back to the view before it
  const r = (await page.locator('.viewport canvas').boundingBox())!;
  await page.mouse.click(r.x + r.width * 0.8, r.y + r.height * 0.6); // right of the floating library
  expect(await view()).toBe('"persp"');
});

test('a big imported model is framed whole', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Empty project' }).click();
  // 150 000 mm = a 150 m building, much bigger than the default view
  const s = 150000, h = 40000, v = [[0, 0, 0], [s, 0, 0], [s, h, 0], [0, h, 0], [0, 0, s], [s, 0, s], [s, h, s], [0, h, s]];
  const obj = v.map((p) => `v ${p.join(' ')}`).join('\n') + '\nf 1 2 3 4\nf 5 6 7 8\nf 1 2 6 5\nf 4 3 7 8\nf 1 4 8 5\nf 2 3 7 6\n';
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), addItem(page, 'Model')]);
  await chooser.setFiles({ name: 'building.obj', mimeType: 'text/plain', buffer: Buffer.from(obj) });
  await expect(page.getByRole('dialog', { name: "Check the model's size" })).toContainText('building.obj');
  await page.waitForTimeout(300);
  const inside = await page.evaluate(() => {
    const { app, THREE } = (window as any).__pjx;
    const box = app.vp.sceneBox(), cam = app.vp.camera;
    cam.updateMatrixWorld();
    const out = [];
    for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
      const p = new THREE.Vector3(x, y, z).project(cam);
      out.push(Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1 && p.z > -1 && p.z < 1);
    }
    return { all: out.every(Boolean), size: box.getSize(new THREE.Vector3()).x };
  });
  expect(inside.size).toBeGreaterThan(100);
  expect(inside.all).toBe(true);
});

test('import shows a person, a 1 m cube and a car beside the model; the size readout follows File units', async ({ page }) => {
  await freshPreset(page);
  await page.evaluate(() => localStorage.removeItem('pjx:scaleRef'));
  // a 2000 × 1000 × 500 box: read as mm it is 2 × 1 × 0.5 m
  const obj = 'v 0 0 0\nv 2000 0 0\nv 2000 1000 0\nv 0 1000 0\nv 0 0 500\nv 2000 0 500\nv 2000 1000 500\nv 0 1000 500\nf 1 2 3 4\nf 5 6 7 8\nf 1 2 6 5\nf 4 3 7 8\n';
  await page.evaluate((o) => (window as any).__pjx.app.actions.importFiles([new File([o], 'crate.obj')]), obj);
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.select([app.store.project.value.surfaces.at(-1).id]); }); // the import selects its group; open the model itself
  const size = page.locator('.inspector').getByText(/ × .* m$/).first();
  await expect(size).toHaveText('2.00 × 0.50 × 1.00 m'); // width × depth × height (Z up)
  const ref = () => page.evaluate(() => {
    const { app, THREE } = (window as any).__pjx;
    const box = (name: string) => { const b = new THREE.Box3(); app.vp.scene.getObjectByName(name).traverse((o: any) => { if (o.isMesh) b.expandByObject(o); }); return b; };
    const model = new THREE.Box3().setFromObject(app.vp.sync.objectFor(app.store.selection.value[0]));
    const p = box('scale-person'), c = box('scale-cube'), car = box('scale-car');
    return { on: app.vp.scaleRef.value, visible: app.vp.scene.getObjectByName('scale-reference').visible,
      person: p.max.y - p.min.y, cube: c.max.x - c.min.x, car: car.max.x - car.min.x, beside: p.min.x > model.max.x, floor: p.min.y - model.min.y };
  });
  const r = await ref();
  expect(r.on).toBe('all');
  expect(r.visible).toBe(true);
  expect(r.person).toBeCloseTo(1.75, 2);
  expect(r.cube).toBeCloseTo(1, 3);
  expect(r.car).toBeCloseTo(4.5, 3);
  expect(r.beside).toBe(true);
  expect(r.floor).toBeCloseTo(0, 3);
  await page.locator('.inspector').getByRole('radiogroup', { name: 'File units' }).getByRole('radio', { name: 'm', exact: true }).click();
  await expect(size).toHaveText('2000.00 × 500.00 × 1000.00 m');
  await page.getByRole('button', { name: /^Scale:/ }).click();
  await page.getByRole('menuitem', { name: /Car 4\.5 m/ }).click();
  expect(await page.evaluate(() => ['person', 'cube', 'car'].map((k) => (window as any).__pjx.app.vp.scene.getObjectByName(`scale-${k}`).visible))).toEqual([false, false, true]);
  await page.locator('.inspector').getByRole('radiogroup', { name: 'Size reference' }).getByRole('radio', { name: 'Person' }).click();
  expect(await page.evaluate(() => ['person', 'cube', 'car'].map((k) => (window as any).__pjx.app.vp.scene.getObjectByName(`scale-${k}`).visible))).toEqual([true, false, false]);
  await page.locator('.inspector').getByRole('radiogroup', { name: 'File units' }).getByRole('radio', { name: 'inch' }).click();
  await expect(size).toHaveText('50.80 × 12.70 × 25.40 m');
  // the import card: pick units and a reference, then confirm and the references go
  const card = page.getByRole('dialog', { name: "Check the model's size" });
  await card.getByRole('radiogroup', { name: 'Import units' }).getByRole('radio', { name: 'cm' }).click();
  await expect(card).toContainText('20.00 × 5.00 × 10.00 m');
  await card.getByRole('radiogroup', { name: 'Compare with' }).getByRole('radio', { name: 'Box' }).click();
  expect(await page.evaluate(() => ['person', 'cube', 'car'].map((k) => (window as any).__pjx.app.vp.scene.getObjectByName(`scale-${k}`).visible))).toEqual([false, true, false]);
  // position and rotation on the card (Z up in the UI, Y up in data)
  const nums = card.locator('input[type=number]');
  await nums.nth(2).fill('2'); await nums.nth(2).press('Enter');
  await nums.nth(5).fill('90'); await nums.nth(5).press('Enter');
  const g = await page.evaluate(() => { const p = (window as any).__pjx.app.store.project.value, s = p.surfaces.at(-1); return { s, g: p.nodes.find((n: any) => n.id === s.parentId) }; });
  expect(g.g.name).toBe('crate'); // the import's group is named after the file
  expect(g.g.position[1]).toBeCloseTo(2, 3);
  expect(g.g.rotation[1]).toBeCloseTo(Math.PI / 2, 3);
  await card.getByRole('button', { name: 'Confirm size' }).click();
  await expect(card).toHaveCount(0);
  expect(await page.evaluate(() => (window as any).__pjx.app.vp.scene.getObjectByName('scale-reference').visible)).toBe(false);
});

test('value fields step 1, Shift 10, Ctrl 0.1; new items start at 0,0,0; duplicate goes 1 m along the chosen axis', async ({ page }) => {
  await freshPreset(page);
  await page.evaluate(() => (window as any).__pjx.app.actions.addProjector());
  const P = () => page.evaluate(() => JSON.parse(JSON.stringify((window as any).__pjx.app.store.project.value)));
  const prj = (await P()).projectors.at(-1);
  expect(prj.position).toEqual([0, 0, 0]);
  const x = page.locator('.inspector .group-block').filter({ has: page.locator('h4', { hasText: /^Position$/ }) }).locator('input').first();
  await x.focus();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Shift+ArrowUp');
  await page.keyboard.press('Control+ArrowUp');
  await expect.poll(async () => (await P()).projectors.at(-1).position[0]).toBeCloseTo(11.1, 6);
  await page.locator('.inspector').getByRole('button', { name: '+Z' }).click(); // Z is up
  const q = await P();
  expect(q.projectors).toHaveLength((await P()).projectors.length);
  expect(q.projectors.at(-1).position[0]).toBeCloseTo(11.1, 6);
  expect(q.projectors.at(-1).position[1]).toBeCloseTo(1, 6); // data stays Y up
});

test('layout: tool groups, resizable panes, library with surface sets', async ({ page }) => {
  await freshPreset(page);
  const tools = page.getByRole('navigation', { name: 'Tools' });
  for (const g of ['File', 'Organise', 'Copies']) await expect(tools.getByRole('group', { name: g })).toBeVisible();
  // left pane widens by dragging its edge
  const left = page.locator('aside.left');
  const w0 = (await left.boundingBox())!.width;
  const s = (await page.getByRole('separator', { name: 'Resize the left pane' }).boundingBox())!;
  await page.mouse.move(s.x + s.width / 2, s.y + 200); await page.mouse.down();
  await page.mouse.move(s.x + 80, s.y + 200, { steps: 5 }); await page.mouse.up();
  expect((await left.boundingBox())!.width).toBeGreaterThan(w0 + 60);
  // the library is part of the Add tab of the left panel
  await expect(page.locator('.library')).toBeHidden();
  const lib = await openLib(page, 'Ready-made sets');
  await lib.getByRole('button', { name: /Dome/ }).last().click();
  const p = await page.evaluate(() => (window as any).__pjx.app.store.project.value);
  const anchor = p.nodes.find((n: any) => n.name === 'Dome');
  expect(p.surfaces.some((x: any) => x.parentId === anchor.id)).toBe(true);
  // it never covers the 3D view
  const v = (await page.locator('.viewport').boundingBox())!, l = (await lib.boundingBox())!;
  expect(l.x + l.width).toBeLessThanOrEqual(v.x);
  await page.getByRole('tab', { name: 'Scene' }).click();
  await expect(lib).toBeHidden();
  await expect(page.locator('.outliner')).toContainText('Screen wall');
});

test('coordinates read with Z up: height is Z, axis letters follow', async ({ page }) => {
  await freshPreset(page);
  const ins = page.locator('.inspector');
  await page.locator('.outliner .row', { hasText: 'PJ 1' }).first().locator('.row-main').click();
  const pos = ins.locator('.group-block').filter({ has: page.locator('h4', { hasText: /^Position$/ }) }).locator('input');
  const data = await page.evaluate(() => (window as any).__pjx.app.store.project.value.projectors[0].position);
  expect(Number(await pos.nth(2).inputValue())).toBeCloseTo(data[1], 2); // Z field = height
  expect(Number(await pos.nth(1).inputValue())).toBeCloseTo(-data[2], 2);
  await pos.nth(2).fill('5'); await pos.nth(2).press('Enter');
  expect((await page.evaluate(() => (window as any).__pjx.app.store.project.value.projectors[0].position))[1]).toBeCloseTo(5, 6);
  // the Z plane in the symmetry picker mirrors up / down
  await page.getByRole('navigation', { name: 'Tools' }).getByRole('button', { name: 'Symmetry' }).click();
  await page.getByRole('dialog', { name: 'Symmetry plane' }).getByRole('button', { name: /Up ↕ down/ }).click();
  expect((await page.evaluate(() => (window as any).__pjx.app.store.project.value.effectors[0].axis))).toBe('y');
});

test('the view stops with the mouse: no glide after an orbit or a pan', async ({ page }) => {
  await freshPreset(page);
  const c = await viewportCentre(page), cube = (await page.locator('[data-face]').first().boundingBox())!;
  const stops = async (button: 'left' | 'middle' | 'right', x: number, y: number, key?: string) => {
    const before = await cam(page);
    if (key) await page.keyboard.down(key);
    await page.mouse.move(x, y); await page.mouse.down({ button });
    await page.mouse.move(x + 80, y + 20, { steps: 8 });
    const stopped = await cam(page); // the button is still down
    await page.waitForTimeout(500);
    const later = await cam(page);
    await page.mouse.up({ button }); if (key) await page.keyboard.up(key);
    expect(Math.hypot(...stopped.pos.map((v, i) => v - before.pos[i]))).toBeGreaterThan(0.05);
    later.pos.forEach((v, i) => expect(v).toBeCloseTo(stopped.pos[i], 6));
  };
  await stops('right', c.x, c.y + 150);
  await stops('middle', c.x, c.y + 150);
  await stops('left', c.x - 300, c.y + 250);
  await stops('left', c.x - 300, c.y + 250, 'Shift'); // orbits
  await stops('left', cube.x + cube.width / 2, cube.y + cube.height / 2);
});

test('left drag pans, right drag orbits without opening the action ring', async ({ page }) => {
  await freshPreset(page);
  const c = await viewportCentre(page);
  const drag = async (button: 'left' | 'right') => {
    const before = await cam(page);
    await page.mouse.move(c.x - 60, c.y + 150); await page.mouse.down({ button });
    await page.mouse.move(c.x + 40, c.y + 150, { steps: 8 }); await page.mouse.up({ button });
    await page.waitForTimeout(1200);
    const after = await cam(page);
    const d = (a: number[], b: number[]) => Math.hypot(...a.map((v, i) => v - b[i]));
    const off = (s: typeof before) => s.pos.map((v, i) => v - s.target[i]);
    return { targetMoved: d(after.target, before.target), turned: d(off(after), off(before)) };
  };
  const pan = await drag('left');
  expect(pan.targetMoved).toBeGreaterThan(0.05); // panning carries the target along
  expect(pan.turned).toBeLessThan(0.01);
  const orbit = await drag('right');
  expect(orbit.turned).toBeGreaterThan(0.05);
  await expect(page.locator('.action-ring')).toHaveCount(0);
});

test('right drag turns the view about the point under the cursor: that point stays where it was on screen', async ({ page }) => {
  await freshPreset(page);
  const c = await viewportCentre(page);
  const at = { x: c.x - 120, y: c.y + 20 }; // on the wall, off the view centre
  const screenOf = (p: number[]) => page.evaluate((p) => { const vp = (window as any).__pjx.app.vp, r = vp.renderer.domElement.getBoundingClientRect();
    const v = vp.camera.position.clone().set(p[0], p[1], p[2]).project(vp.camera); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; }, p);
  // the wall point under the cursor
  const P = await page.evaluate(([x, y]) => { const { app, THREE } = (window as any).__pjx, vp = app.vp, r = vp.renderer.domElement.getBoundingClientRect();
    const rc = new THREE.Raycaster(); rc.setFromCamera(new THREE.Vector2((x - r.left) / r.width * 2 - 1, -((y - r.top) / r.height) * 2 + 1), vp.camera);
    return vp.probe(rc.ray.origin.toArray(), rc.ray.direction.toArray()).point; }, [at.x, at.y]);
  await page.mouse.move(at.x, at.y);
  const dirBefore = await page.evaluate(() => (window as any).__pjx.app.vp.camera.getWorldDirection(new ((window as any).__pjx.app.vp.camera.position.constructor)()).toArray());
  await page.mouse.down({ button: 'right' }); await page.mouse.move(at.x + 80, at.y - 30, { steps: 8 }); await page.mouse.up({ button: 'right' });
  const dirAfter = await page.evaluate(() => (window as any).__pjx.app.vp.camera.getWorldDirection(new ((window as any).__pjx.app.vp.camera.position.constructor)()).toArray());
  expect(Math.hypot(...dirAfter.map((v: number, i: number) => v - dirBefore[i]))).toBeGreaterThan(0.05); // the view turned
  const s = await screenOf(P);
  expect(Math.hypot(s[0] - at.x, s[1] - at.y)).toBeLessThan(6); // about the point under the cursor
  await expect(page.locator('.action-ring')).toHaveCount(0);
});

test('zoom buttons by the view cube: − / + zoom, extents fits everything, frame needs a selection', async ({ page }) => {
  await freshPreset(page);
  const dist = (v: { pos: number[]; target: number[] }) => Math.hypot(...v.pos.map((p, i) => p - v.target[i]));
  const cube = page.getByRole('group', { name: 'View cube' });
  await expect(cube.getByRole('button', { name: 'Frame selection' })).toBeDisabled();
  const a = dist(await cam(page));
  await cube.getByRole('button', { name: 'Zoom in' }).click();
  await expect.poll(async () => dist(await cam(page))).toBeLessThan(a - 0.1);
  const b = dist(await cam(page));
  await cube.getByRole('button', { name: 'Zoom out' }).click();
  await expect.poll(async () => dist(await cam(page))).toBeGreaterThan(b + 0.1);
  for (let i = 0; i < 6; i++) await cube.getByRole('button', { name: 'Zoom in' }).click();
  const c = dist(await cam(page));
  await cube.getByRole('button', { name: 'Zoom extents' }).click();
  await expect.poll(async () => dist(await cam(page))).toBeGreaterThan(c + 0.5);
  await page.locator('.outliner .row-main', { hasText: 'PJ 1' }).click();
  await expect(cube.getByRole('button', { name: 'Frame selection' })).toBeEnabled();
});

test('3D and ISO swap only the projection: the same angle, target and size', async ({ page }) => {
  await freshPreset(page);
  const r = await page.evaluate(() => {
    const vp = (window as any).__pjx.app.vp;
    const dir = () => vp.camera.position.clone().sub(vp.orbit.target).normalize().toArray().map((x: number) => +x.toFixed(3));
    vp.setView('persp'); vp.camera.position.set(-7, 10, 6); vp.camera.lookAt(vp.orbit.target); const a = dir(), d = vp.camera.position.distanceTo(vp.orbit.target);
    vp.setView('iso'); vp.orbit.update(); const a2 = dir(), h = 20 / vp.camera.zoom;
    vp.camera.position.set(2, 84, -57); vp.camera.lookAt(vp.orbit.target); const b = dir(); // turned in ISO
    vp.setView('persp'); vp.orbit.update(); const b2 = dir();
    const seen = 2 * d * Math.tan((vp.camera.fov / 2) * Math.PI / 180);
    return { a, a2, b, b2, h, seen };
  });
  expect(r.a2).toEqual(r.a); // ISO from the 3D angle
  expect(r.h).toBeCloseTo(r.seen, 3); // at the same size
  expect(r.b2).toEqual(r.b); // 3D from the last ISO angle
});

test('Fit all frames every visible surface, projector and seat, keeping the angle', async ({ page }) => {
  await freshPreset(page);
  const read = () => page.evaluate(() => { const vp = (window as any).__pjx.app.vp; return vp.camera.position.clone().sub(vp.orbit.target).normalize().toArray(); });
  await page.evaluate(() => { const vp = (window as any).__pjx.app.vp; vp.camera.position.set(30, 5, -40); vp.camera.lookAt(vp.orbit.target); });
  const before = await read();
  await page.getByRole('group', { name: 'View cube' }).getByRole('button', { name: 'Fit all' }).click();
  (await read()).forEach((x, i) => expect(x).toBeCloseTo(before[i], 3));
  const inView = await page.evaluate(() => { // every projector body is on screen
    const { app } = (window as any).__pjx, vp = app.vp, cam = vp.camera;
    return app.store.project.value.projectors.every((p: any) => { const v = cam.position.clone().fromArray(p.position).project(cam); return Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1; });
  });
  expect(inView).toBe(true);
});

test('Ctrl + right click sets the orbit point (no action ring)', async ({ page }) => {
  await freshPreset(page);
  const target = () => page.evaluate(() => (window as any).__pjx.app.vp.orbit.target.toArray());
  const before = await target();
  const c = await viewportCentre(page);
  await page.mouse.move(c.x + 120, c.y + 140);
  await page.keyboard.down('Control');
  await page.mouse.down({ button: 'right' }); await page.mouse.up({ button: 'right' });
  await page.keyboard.up('Control');
  const after = await target();
  expect(Math.hypot(after[0] - before[0], after[1] - before[1], after[2] - before[2])).toBeGreaterThan(0.5);
  await expect(page.locator('.action-ring')).toHaveCount(0);
});

test('split view: four panes, each with its own view; clicks, zoom and handles work in the pane under the mouse', async ({ page }) => {
  await freshPreset(page);
  const V = () => page.evaluate(() => { const v = (window as any).__pjx.app.vp; return { views: v.paneViews.value, active: v.activePane.value, layout: v.layout.value, pos: v.camera.position.toArray(), zoom: v.camera.zoom }; });
  const box = (await page.locator('.viewport canvas').boundingBox())!;
  const at = (x: number, y: number) => ({ x: box.x + box.width * x, y: box.y + box.height * y });
  await page.getByRole('button', { name: 'Layout: One view' }).click();
  await page.getByRole('menuitem', { name: 'Four views' }).click();
  expect(await V()).toMatchObject({ views: ['top', 'front', 'side', 'persp'], active: 3, layout: 'four' });
  const selects = page.getByLabel(/View in pane/);
  await expect(selects).toHaveCount(4);
  // a click in the front pane selects the wall there, and only that pane becomes active
  const persp = (await V()).pos;
  await page.mouse.click(at(0.75, 0.27).x, at(0.75, 0.27).y);
  expect(await V()).toMatchObject({ active: 1 });
  await expect(page.locator('.inspector h3')).toHaveText('Screen wall');
  // the wheel zooms the pane under the mouse, straight away
  await page.mouse.move(at(0.25, 0.75).x, at(0.25, 0.75).y);
  await page.mouse.wheel(0, -300);
  await expect.poll(async () => (await V()).active).toBe(2);
  // each pane's view is chosen on its own; the others stay
  await selects.nth(0).selectOption({ label: 'Back' });
  expect((await V()).views).toEqual(['back', 'front', 'side', 'persp']);
  await selects.nth(1).selectOption({ label: 'PJ 1' });
  expect((await V()).views[1]).toHaveProperty('lens');
  await page.mouse.click(at(0.95, 0.95).x, at(0.95, 0.6).y);
  expect((await V()).active).toBe(3);
  (await V()).pos.forEach((p: number, i: number) => expect(p).toBeCloseTo(persp[i], 3)); // the perspective pane never moved
  // two views, one view, and back: the panes remember
  await page.getByRole('button', { name: /^Layout/ }).click(); await page.getByRole('menuitem', { name: 'Two, side by side' }).click();
  await expect(selects).toHaveCount(2);
  await page.getByRole('button', { name: /^Layout/ }).click(); await page.getByRole('menuitem', { name: 'One view' }).click();
  await expect(selects).toHaveCount(0);
  await page.getByRole('button', { name: /^Layout/ }).click(); await page.getByRole('menuitem', { name: 'Four views' }).click();
  expect((await V()).views.map((v: any) => (typeof v === 'string' ? v : 'lens'))).toEqual(['back', 'lens', 'side', 'persp']);
});

test('split view: a move handle dragged in the top pane moves the wall', async ({ page }) => {
  await freshPreset(page);
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.select([app.store.project.value.surfaces[0].id]); app.vp.setLayout('four'); app.vp.setPaneView(0, 'top'); app.vp.setPaneView(3, 'persp'); app.refreshHandles(); });
  await page.waitForTimeout(500);
  const pos = () => page.evaluate(() => (window as any).__pjx.app.store.project.value.surfaces[0].position);
  const before = await pos();
  const pts = await page.evaluate(() => { const { app, THREE } = (window as any).__pjx, vp = app.vp; vp.setPaneView(0, 'top'); const r = vp.pad.getBoundingClientRect(), s = app.store.project.value.surfaces[0];
    const out = Array.from({ length: 80 }, (_, i) => { const v = new THREE.Vector3(s.position[0] + i * 0.05, s.position[1], s.position[2]).project(vp.camera); return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height]; });
    vp.setPaneView(3, 'persp'); return out; });
  let hit = false;
  for (const [x, y] of pts.slice(5)) { // the pane isn't active yet: the press itself must reach the handle
    await page.evaluate(() => (window as any).__pjx.app.vp.setPaneView(3, 'persp'));
    await page.mouse.move(x, y); await page.mouse.down();
    hit = await page.evaluate(() => (window as any).__pjx.handles.dragging && (window as any).__pjx.handles.axis === 'X');
    if (hit) { await page.mouse.move(x + 40, y, { steps: 5 }); await page.mouse.up(); break; }
    await page.mouse.up();
  }
  expect(hit).toBe(true);
  const after = await pos();
  expect(after[0]).not.toBeCloseTo(before[0], 2);
  expect(after[2]).toBeCloseTo(before[2], 5);
});

test('saved views keep the look (grid, beams, proxy, wire, scale, blend); older ones leave it alone; report pictures follow and put it back', async ({ page }) => {
  await freshPreset(page);
  const bar = page.locator('.viewbar'), press = (n: string) => bar.getByRole('button', { name: n, exact: true }).click();
  const look = () => page.evaluate(() => (window as any).__pjx.app.vp.currentView().look);
  const go = async (n: string) => { await press('Saved views'); await page.getByRole('menuitem', { name: new RegExp(n) }).click(); };
  const plain = await look();
  await page.keyboard.press('Shift+V');
  for (const n of ['Grid', 'Beams', 'Boxy', 'X-ray']) await press(n);
  await bar.getByRole('button', { name: /^Scale/ }).click(); await page.getByRole('menuitem', { name: 'Person' }).click();
  await page.getByRole('button', { name: 'Simulate blend' }).click();
  await page.keyboard.press('Shift+V');
  const busy = { grid: !plain.grid, beams: !plain.beams, proxy: !plain.proxy, wire: !plain.wire, scale: 'person', blend: !plain.blend };
  expect(await look()).toEqual(busy);
  await go('View 1');
  expect(await look()).toEqual(plain);
  await expect(bar.getByRole('button', { name: 'X-ray' })).toHaveAttribute('aria-pressed', 'false');
  // a picture of the other view has its own look, and the screen keeps this one, also from a lens view
  const shots = await page.evaluate(() => {
    const { app } = (window as any).__pjx, [a, b] = app.store.project.value.views, pic = (v: any) => app.vp.snapshot(v, 400, 300);
    const one = pic(a), two = pic(b), after = app.vp.currentView().look, again = pic(a);
    app.vp.setView({ lens: app.store.project.value.projectors[0].id }); pic(b); app.vp.setView('persp');
    return { differ: one !== two, same: one === again, after, afterLens: app.vp.currentView().look };
  });
  expect(shots).toEqual({ differ: true, same: true, after: plain, afterLens: plain });
  await go('View 2');
  expect(await look()).toEqual(busy);
  // a view from an older version has no look
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.store.commit('x', (d: any) => { delete d.views[0].look; }); });
  await go('View 1');
  expect(await look()).toEqual(busy);
});

test('the wheel zooms towards the mouse and never stalls: it carries on past the point it used to stop at', async ({ page }) => {
  await freshPreset(page);
  const c = await viewportCentre(page), at = { x: c.x + 60, y: c.y - 20 };
  const notch = async (dy: number) => { const a = (await cam(page)).pos; await page.mouse.wheel(0, dy); await page.waitForTimeout(40); const b = (await cam(page)).pos; return Math.hypot(...b.map((v, i) => v - a[i])); };
  await page.mouse.move(at.x, at.y);
  for (let i = 0; i < 90; i++) await notch(-100);
  expect(await notch(-100)).toBeGreaterThan(0.03);
  expect(await notch(100)).toBeGreaterThan(0.03);
  // the + and − buttons too
  await page.evaluate(() => { const vp = (window as any).__pjx.app.vp; vp.orbit.target.copy(vp.camera.position).add(vp.camera.getWorldDirection(vp.camera.position.clone()).multiplyScalar(0.001)); });
  const a = (await cam(page)).pos;
  await page.getByRole('group', { name: 'View cube' }).getByRole('button', { name: 'Zoom in' }).click();
  await expect.poll(async () => Math.hypot(...(await cam(page)).pos.map((v, i) => v - a[i]))).toBeGreaterThan(0.1);
});

test('the speed slider beside the view cube: orbit and pan go further for the same drag, zoom does not, and it is remembered', async ({ page }) => {
  await freshPreset(page);
  const slider = page.getByRole('slider', { name: 'Orbit and pan speed' }), c = await viewportCentre(page);
  const cube = (await page.locator('[data-face]').first().boundingBox())!;
  const moves = async (speed: number, go: () => Promise<void>) => { // how far the camera goes, always from the same place
    await slider.fill(String(speed));
    await page.evaluate(() => { const vp = (window as any).__pjx.app.vp; vp.frame(); }); await page.waitForTimeout(100);
    const a = (await cam(page)).pos; await go(); await page.waitForTimeout(100); const b = (await cam(page)).pos;
    return Math.hypot(...b.map((v, i) => v - a[i]));
  };
  const drag = (button: 'left' | 'right', x: number, y: number, key?: string) => async () => {
    if (key) await page.keyboard.down(key);
    await page.mouse.move(x, y); await page.mouse.down({ button }); await page.mouse.move(x + 24, y, { steps: 6 }); await page.mouse.up({ button });
    if (key) await page.keyboard.up(key);
  };
  const swipe = async () => { await page.mouse.move(c.x, c.y); for (let i = 0; i < 4; i++) await page.mouse.wheel(12, 0); await page.waitForTimeout(300); };
  for (const go of [drag('left', c.x - 300, c.y + 250), drag('right', c.x, c.y + 150), drag('left', c.x - 300, c.y + 250, 'Shift'), drag('left', cube.x + cube.width / 2, cube.y + cube.height / 2), swipe]) {
    const one = await moves(1, go);
    expect(one).toBeGreaterThan(0.02);
    expect(await moves(2, go) / one).toBeGreaterThan(1.7); expect(await moves(0.5, go) / one).toBeLessThan(0.6);
  }
  const zoom = async () => { await page.mouse.move(c.x, c.y); await page.mouse.wheel(0, -100); };
  expect(await moves(2, zoom)).toBeCloseTo(await moves(1, zoom), 2);

  await slider.click({ button: 'right' }); await expect(page.locator('.move-speed output')).toHaveText('1×');
  await slider.fill('2'); await page.reload();
  await expect(page.locator('.move-speed output')).toHaveText('2×');
  await expect(slider).toHaveAttribute('min', '0.1'); await expect(slider).toHaveAttribute('max', '2');
  // a speed saved while the slider still went to 4x
  await page.addInitScript(() => { const d = JSON.parse(localStorage.getItem('pjx:defaults')!); localStorage.setItem('pjx:defaults', JSON.stringify({ ...d, moveSpeed: 4 })); });
  await page.reload(); await expect(page.locator('.move-speed output')).toHaveText('2×'); await expect(slider).toHaveValue('2');
  expect(await page.evaluate(() => (window as any).__pjx.app.vp.orbit.panSpeed)).toBe(2);
});

test('the speed slider stays under the cube at the right edge, clear of the legend, in a high and a low window', async ({ page }) => {
  await freshPreset(page); const box = async (q: string) => (await page.locator(q).boundingBox())!;
  for (const mode of ['Coverage', 'Pixels', 'Brightness'] as const) {
    await analysis(page, mode);
    for (const [width, height] of [[1600, 1300], [1600, 950], [1366, 768], [1440, 600]]) { await page.setViewportSize({ width, height });
      await expect.poll(async () => { const c = await box('.viewcube'), s = await box('.move-speed'), l = await box('.legend'), w = await box('.viewport-wrap');
        return { under: s.y >= c.y + c.height, edge: Math.round(w.x + w.width - s.x - s.width), inside: s.y + s.height <= w.y + w.height, clear: l.x + l.width <= s.x || l.y >= s.y + s.height }; }, `${mode} ${width} × ${height}`).toEqual({ under: true, edge: 12, inside: true, clear: true }); }
  }
});
