import { test, expect } from '@playwright/test';
import { freshPreset, count, viewportCentre, addItem } from './helpers';

test('first launch shows the start screen', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('group', { name: 'Start something new' })).toBeVisible();
});

test('preset, library, layer and undo', async ({ page }) => {
  await freshPreset(page);
  expect(await count(page, 'Projectors')).toBe(2);
  await page.getByRole('tab', { name: 'Add' }).click();
  await page.getByLabel('Search projectors').fill('PT-RZ17K');
  await page.getByRole('button', { name: /PT-RZ17K/ }).first().click();
  await page.getByLabel('Search projectors').fill('PT-MZ14KL');
  await page.getByRole('button', { name: /PT-MZ14KL/ }).first().click();
  expect(await count(page, 'Projectors')).toBe(4);
  await page.getByRole('button', { name: /^Option:/ }).click();
  await page.getByRole('menuitem', { name: 'New empty option' }).click();
  expect(await count(page, 'Projectors')).toBe(0);
  await page.keyboard.press('ControlOrMeta+z');
  expect(await count(page, 'Projectors')).toBe(4);
});

test('click selects, dragging the object does not move it, Delete key, undo', async ({ page }) => {
  await freshPreset(page);
  const c = await viewportCentre(page);
  await page.mouse.click(c.x, c.y);
  await expect(page.locator('.inspector h3')).toHaveText('Screen wall');
  const x0 = await page.locator('.inspector .group-block').filter({ has: page.locator('h4', { hasText: /^Position$/ }) }).locator('input').first().inputValue();
  await page.mouse.move(c.x, c.y); expect(await page.evaluate(() => (window as any).__pjx.handles.axis)).toBe('Y'); // the up arrow reaches here, so drag beside it
  await page.mouse.move(c.x + 120, c.y); expect(await page.evaluate(() => (window as any).__pjx.handles.axis)).toBeNull(); await page.mouse.down();
  await page.mouse.move(c.x + 180, c.y, { steps: 8 }); await page.mouse.up();
  await page.waitForTimeout(200);
  expect(await page.locator('.inspector .group-block').filter({ has: page.locator('h4', { hasText: /^Position$/ }) }).locator('input').first().inputValue()).toBe(x0); // the drag orbits the view instead
  await page.keyboard.press('Delete');
  expect(await count(page, 'Surfaces')).toBe(0);
  await page.keyboard.press('ControlOrMeta+z');
  expect(await count(page, 'Surfaces')).toBe(1);
});

test('Add: Surface and Structure open their lists in place, one at a time, and add an item', async ({ page }) => {
  await freshPreset(page);
  const n = await count(page, 'Surfaces');
  await addItem(page, 'Surface', 'Dome');
  expect(await count(page, 'Surfaces')).toBe(n + 1);
  await addItem(page, 'Structure', 'Square truss');
  await expect(page.getByRole('group', { name: 'Surface', exact: true })).toHaveCount(0);
  expect(await count(page, 'Surfaces')).toBe(n + 2);
});

for (const f of ['box.obj', 'box.glb', 'box.dae', 'box.fbx', 'box.skp']) {
  test(`import ${f} from the Add menu`, async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Empty project' }).click();
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), addItem(page, 'Model')]);
    await chooser.setFiles(`tests/fixtures/${f}`);
    await expect(page.getByRole('dialog', { name: "Check the model's size" })).toContainText(f);
    expect(await count(page, 'Surfaces')).toBeGreaterThan(0);
  });
}

test('a broken SketchUp file explains what to do', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Empty project' }).click();
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), addItem(page, 'Model')]);
  await chooser.setFiles('tests/fixtures/corrupt.skp');
  await expect(page.locator('.toast').filter({ hasText: 'COLLADA' })).toBeVisible();
});

test('refresh keeps the project (autosave)', async ({ page }) => {
  await freshPreset(page);
  await page.getByRole('tab', { name: 'Add' }).click();
  await page.getByLabel('Search projectors').fill('PT-RZ17K');
  await page.getByRole('button', { name: /PT-RZ17K/ }).first().click();
  await page.waitForTimeout(1200); // autosave debounce
  await page.reload();
  await expect(page.locator('.outliner')).toContainText('Screen wall');
  expect(await count(page, 'Projectors')).toBe(3);
});

test('no example sprinkle panel by default', async ({ page }) => {
  await freshPreset(page);
  await page.locator('.outliner .row-main', { hasText: 'PJ 1' }).click();
  await expect(page.locator('section[aria-label="Example sprinkle"]')).toHaveCount(0);
});

test('example sprinkle panel follows the project and its notes undo', async ({ page }) => {
  // the example is off by default: serve a sprinkle list that turns it on
  await page.route('**/sprinkles/index.js', (r) => r.fulfill({ contentType: 'text/javascript', body: "export default ['./example/index.js'];" }));
  await freshPreset(page);
  const panel = page.locator('section[aria-label="Example sprinkle"]');
  await expect(panel).toContainText('2 projectors, 100,000 lm total');
  const notes = panel.getByLabel('Notes for the report');
  await notes.fill('Check rigging points'); await notes.blur();
  await page.keyboard.press('ControlOrMeta+z');
  await expect(notes).toHaveValue('');
});

test('lens limits: typing a zoom outside the lens shows a warning and clamps', async ({ page }) => {
  await freshPreset(page);
  await page.locator('.outliner .row-main', { hasText: 'PJ 1' }).click();
  const throwField = page.getByLabel('Throw', { exact: true });
  await throwField.fill('9'); await throwField.press('Enter');
  await expect(page.locator('.inspector .warn')).toContainText('Kept inside the lens range');
  await expect.poll(async () => Number(await throwField.inputValue())).toBeLessThan(9);
});

test('a box in front of the wall casts a shadow in the stats', async ({ page }) => {
  await freshPreset(page);
  await expect(page.locator('.stats')).toContainText('In shadow0%');
  await page.evaluate(() => {
    const { app } = (window as any).__pjx;
    app.actions.addSurface('box');
    app.store.commit('Move', (d: any) => { const b = d.surfaces.at(-1); b.position = [d.projectors[0].position[0], 1.5, d.projectors[0].position[2] / 2]; });
    app.actions.select([]);
  });
  await expect.poll(async () => Number((await page.locator('.meter.bad .meter-value').innerText()).replace('%', '')), { timeout: 10_000 }).toBeGreaterThan(0);
});

// Finds a screen point on a handle by walking out from the selected item's centre along a world axis
// until the handles report that axis under the mouse (a real hover, as a person would do).
async function handlePoint(page: import('@playwright/test').Page, axis: 'X' | 'Y' | 'Z', dir: [number, number, number]) {
  const pts = await page.evaluate(([d]) => {
    const { app, THREE } = (window as any).__pjx;
    const id = app.store.selection.value[0];
    const item = [...app.store.project.value.surfaces, ...app.store.project.value.projectors].find((x: any) => x.id === id);
    const r = app.vp.renderer.domElement.getBoundingClientRect();
    const out: [number, number][] = [];
    for (let t = 0.05; t < 4; t += 0.05) {
      const v = new THREE.Vector3(...item.position).add(new THREE.Vector3(...d).multiplyScalar(t)).project(app.vp.camera);
      out.push([r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height]);
    }
    return out;
  }, [dir] as const);
  for (const [x, y] of pts) {
    await page.mouse.move(x, y);
    if (await page.evaluate(() => (window as any).__pjx.handles.axis) === axis) return { x, y };
  }
  throw new Error(`no ${axis} handle found under the mouse`);
}

test('the move and rotate handles drag with a real mouse', async ({ page }) => {
  await freshPreset(page);
  const c = await viewportCentre(page);
  await page.mouse.click(c.x, c.y);
  await expect(page.locator('.inspector h3')).toHaveText('Screen wall');
  const xyz = page.locator('.inspector .group-block').filter({ has: page.locator('h4', { hasText: /^Position$/ }) }).locator('input');
  const x0 = await xyz.first().inputValue(), y0 = await xyz.nth(1).inputValue();
  const p = await handlePoint(page, 'X', [1, 0, 0]);
  await page.mouse.down(); await page.mouse.move(p.x + 80, p.y, { steps: 10 }); await page.mouse.up();
  await expect.poll(() => xyz.first().inputValue()).not.toBe(x0);
  expect(await xyz.nth(1).inputValue()).toBe(y0); // only X moved
  // rotate: grab the Y ring and turn it
  await page.keyboard.press('r');
  const state = () => page.evaluate(() => JSON.stringify((window as any).__pjx.app.store.project.value.surfaces[0].rotation));
  const r0 = await state();
  const q = await handlePoint(page, 'Y', [1, 0, 0]);
  await page.mouse.down(); await page.mouse.move(q.x + 80, q.y, { steps: 10 }); await page.mouse.up();
  await expect.poll(state).not.toBe(r0);
});

test('scale handles: one direction, all with Shift, typed value, one undo step', async ({ page }) => {
  await freshPreset(page);
  const c = await viewportCentre(page);
  await page.mouse.click(c.x, c.y);
  await page.keyboard.press('e');
  await expect(page.getByRole('radio', { name: 'Scale' })).toHaveAttribute('aria-checked', 'true');
  const scale = () => page.evaluate(() => { const { app } = (window as any).__pjx, id = app.store.selection.value[0]; return app.store.project.value.surfaces.find((s: any) => s.id === id).scale ?? [1, 1, 1]; });
  const drag = async (during = async () => {}) => { const p = await handlePoint(page, 'X', [1, 0, 0]); await page.mouse.down(); await page.mouse.move(p.x + 40, p.y, { steps: 8 }); await during(); await page.mouse.up(); };
  await page.keyboard.down('Shift'); await drag(); await page.keyboard.up('Shift');
  const k = await scale();
  expect(k[0]).toBeGreaterThan(1.05); expect(k[1]).toBeCloseTo(k[0], 6); expect(k[2]).toBeCloseTo(k[0], 6); // Shift: all together
  await page.keyboard.press('Escape'); // shuts the type box
  await page.keyboard.press('ControlOrMeta+z');
  expect(await scale()).toEqual([1, 1, 1]);
  await expect(page.locator('.inspector').getByLabel('Keep proportions')).toBeChecked(); // only for typed sizes: a drag ignores it
  await drag(async () => { // Shift pressed and let go with the mouse still
    await page.keyboard.down('Shift'); expect((await scale())[1]).toBeGreaterThan(1.05);
    await page.keyboard.up('Shift'); expect((await scale())[1]).toBe(1);
  });
  expect((await scale())[0]).toBeGreaterThan(1.05); expect((await scale()).slice(1)).toEqual([1, 1]);
  await page.getByLabel('Scale to (%)').fill('150'); await page.keyboard.press('Enter');
  expect((await scale())[0]).toBeCloseTo(1.5, 6);
  await drag(); // a second drag starts from where the last one ended
  expect((await scale())[0]).toBeGreaterThan(1.5);
  // the middle handle: all sides, and only as far as the mouse goes
  await page.keyboard.press('Escape');
  const at = await page.evaluate(() => { const { app, THREE, handles } = (window as any).__pjx, v = handles.object.getWorldPosition(new THREE.Vector3()).project(app.vp.camera), r = app.vp.renderer.domElement.getBoundingClientRect();
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height }; });
  const was = await scale();
  await page.mouse.move(at.x, at.y);
  expect(await page.evaluate(() => (window as any).__pjx.handles.axis)).toBe('XYZ');
  await page.mouse.down(); await page.mouse.move(at.x + 75, at.y, { steps: 8 }); await page.mouse.up();
  const now = await scale(), r = now[0] / was[0];
  expect(r).toBeGreaterThan(1.3); expect(r).toBeLessThan(1.5); expect(now[1] / was[1]).toBeCloseTo(r, 6);
  // a projector has no scale: no handles, and a note says why
  await page.keyboard.press('Escape');
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.select([app.store.project.value.projectors[0].id]); app.refreshHandles(); });
  expect(await page.evaluate(() => !!(window as any).__pjx.handles.object)).toBe(false);
  await expect(page.locator('.toast', { hasText: 'Scale works on one surface' })).toBeVisible();
});

test('Alt held on the handles leaves a copy where it was (move and rotate)', async ({ page }) => {
  await freshPreset(page);
  const c = await viewportCentre(page);
  await page.mouse.click(c.x, c.y);
  const surfaces = () => page.evaluate(() => (window as any).__pjx.app.store.project.value.surfaces.map((s: any) => ({ id: s.id, p: s.position.join(), r: s.rotation.join() })));
  const before = await surfaces(), id = await page.evaluate(() => (window as any).__pjx.app.store.selection.value[0]);
  const orig = before.find((s: any) => s.id === id)!;
  const p = await handlePoint(page, 'X', [1, 0, 0]);
  await page.keyboard.down('Alt'); await page.mouse.down(); await page.keyboard.up('Alt');
  await page.mouse.move(p.x + 80, p.y, { steps: 10 }); await page.mouse.up();
  const after = await surfaces();
  expect(after.length).toBe(before.length + 1);
  expect(after.find((s: any) => s.id === id)!.p).not.toBe(orig.p); // the dragged one moved
  expect(after.filter((s: any) => s.id !== id && s.p === orig.p && s.r === orig.r).length).toBe(before.filter((s: any) => s.p === orig.p).length); // a copy stayed behind
  // rotate with Alt: one more copy
  await page.keyboard.press('Escape'); await page.keyboard.press('r');
  const q = await handlePoint(page, 'Y', [1, 0, 0]);
  await page.keyboard.down('Alt'); await page.mouse.down(); await page.keyboard.up('Alt');
  await page.mouse.move(q.x + 80, q.y, { steps: 10 }); await page.mouse.up();
  expect((await surfaces()).length).toBe(before.length + 2);
  // without Alt: no copy
  await page.keyboard.press('Escape');
  const q2 = await handlePoint(page, 'Y', [1, 0, 0]);
  await page.mouse.down(); await page.mouse.move(q2.x + 60, q2.y, { steps: 8 }); await page.mouse.up();
  expect((await surfaces()).length).toBe(before.length + 2);
});

test('moving the anchor point shows the distance and takes a typed one, like Move', async ({ page }) => {
  await freshPreset(page);
  const c = await viewportCentre(page);
  await page.mouse.click(c.x, c.y);
  const wall = () => page.evaluate(() => { const s = (window as any).__pjx.app.store.project.value.surfaces[0]; return { position: s.position as number[], x: (s.pivot?.[0] ?? 0) as number }; });
  const at = (await wall()).position;
  await page.keyboard.press('p');
  const box = page.getByLabel(/Move by/);
  const p = await handlePoint(page, 'X', [1, 0, 0]);
  await page.mouse.down(); await page.mouse.move(p.x - 60, p.y, { steps: 8 });
  await expect(page.locator('.cursor-tag')).toContainText('m');
  await page.mouse.up();
  await expect(box).toBeFocused();
  await page.keyboard.type('1.5'); await box.press('Enter');
  await expect.poll(async () => +(await wall()).x.toFixed(3)).toBe(-1.5);
  // a click on the arrow opens the box too
  await handlePoint(page, 'X', [1, 0, 0]);
  await page.mouse.down(); await page.mouse.up();
  await box.fill('0.5'); await box.press('Enter');
  await expect.poll(async () => +(await wall()).x.toFixed(3)).toBe(-1);
  expect((await wall()).position).toEqual(at); // the wall itself stayed put
  // a projector: the lens point moves by the typed distance, the case stays where it is
  const lens = () => page.evaluate(() => { const x = (window as any).__pjx.app.store.project.value.projectors[0]; return { x: x.position[0] as number, body: x.body as number[] | undefined }; });
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.select([app.store.project.value.projectors[0].id]); app.actions.frameSelection(); });
  const was = await lens();
  await handlePoint(page, 'X', [1, 0, 0]);
  await page.mouse.down(); await page.mouse.up();
  await box.fill('0.25'); await box.press('Enter');
  await expect.poll(async () => +((await lens()).x - was.x).toFixed(3)).toBe(0.25);
  expect((await lens()).body).toBeTruthy();
});

test('the squares of the anchor point snap to a corner and let go again', async ({ page }) => {
  await freshPreset(page);
  const c = await viewportCentre(page);
  await page.mouse.click(c.x, c.y);
  await page.keyboard.press('p');
  // screen place of the anchor point and of the wall's top right corner
  const look = () => page.evaluate(() => {
    const { app, THREE, handles } = (window as any).__pjx, r = app.vp.renderer.domElement.getBoundingClientRect();
    const to = (v: any) => { const s = v.clone().project(app.vp.camera); return { x: r.left + ((s.x + 1) / 2) * r.width, y: r.top + ((1 - s.y) / 2) * r.height }; };
    const root = app.vp.sync.objectFor(app.store.selection.value[0]), bb = new THREE.Box3().setFromObject(root), corner = bb.max.clone();
    return { at: to(handles.object.position), corner: to(corner), pos: handles.object.position.toArray() as number[], want: corner.toArray() as number[] };
  });
  const s = await look();
  // the XY square: up and to the right of the anchor point
  let grab: { x: number; y: number } | null = null;
  for (let d = 8; d < 60 && !grab; d += 3) {
    await page.mouse.move(s.at.x + d, s.at.y - d);
    if (await page.evaluate(() => (window as any).__pjx.handles.axis) === 'XY') grab = { x: s.at.x + d, y: s.at.y - d };
  }
  expect(grab).toBeTruthy();
  // perspective: steer the mouse until the free point is about where it should be on screen
  let m = grab!;
  const by = async (dx: number, dy: number) => {
    for (let i = 0; i < 5; i++) {
      const l = await look(), ex = s.corner.x + dx - l.at.x, ey = s.corner.y + dy - l.at.y;
      if (Math.hypot(ex, ey) < 7) return;
      m = { x: m.x + ex, y: m.y + ey }; await page.mouse.move(m.x, m.y, { steps: 6 });
    }
  };
  await page.mouse.down();
  await by(-5, 4); // near the corner, not on it
  const cross = page.locator('.measure-cross');
  await expect(cross).toHaveClass(/snap/);
  const on = await look();
  on.pos.forEach((v, i) => expect(v).toBeCloseTo(on.want[i], 2));
  await by(-120, 90); // pulled away: free again
  await expect(cross).toBeHidden();
  await by(-5, 4);
  await page.mouse.up();
  await expect(cross).toBeHidden();
  const done = await look();
  done.pos.forEach((v, i) => expect(v).toBeCloseTo(done.want[i], 2));
  await expect(page.getByLabel(/Move by/)).toBeFocused();
});

test('moving and rotating show the value by the cursor; a typed value goes the way it was dragged (SketchUp-style)', async ({ page }) => {
  await freshPreset(page);
  const c = await viewportCentre(page);
  await page.mouse.click(c.x, c.y);
  const pos = () => page.evaluate(() => (window as any).__pjx.app.store.project.value.surfaces[0].position as number[]);
  const x0 = (await pos())[0];
  // drag the X arrow towards -X: the tag shows the distance, then typing 2 moves exactly 2 m that way
  const p = await handlePoint(page, 'X', [1, 0, 0]);
  await page.mouse.down(); await page.mouse.move(p.x - 60, p.y, { steps: 8 });
  await expect(page.locator('.cursor-tag')).toContainText('m');
  await page.mouse.up();
  const box = page.getByLabel(/Move by/);
  await expect(box).toBeFocused(); // ready to type straight away, no click needed
  expect((await pos())[0]).toBeLessThan(x0);
  await page.keyboard.type('2');
  await box.press('Enter');
  await expect.poll(async () => +((await pos())[0] - x0).toFixed(3)).toBe(-2);
  // a click on the arrow (no drag) opens the box at once; a negative number goes the other way
  const q = await handlePoint(page, 'X', [1, 0, 0]);
  await page.mouse.down(); await page.mouse.up();
  await expect(box).toBeVisible();
  await box.fill('-1'); await box.press('Enter');
  await expect.poll(async () => +((await pos())[0] - x0).toFixed(3)).toBe(-3);
  // rotate: the tag shows degrees; typing 30 after a drag turns exactly 30° from where it started
  await page.keyboard.press('r');
  const rot = () => page.evaluate(() => (window as any).__pjx.app.store.project.value.surfaces[0].rotation as number[]);
  const r0 = await rot();
  const g = await handlePoint(page, 'Y', [1, 0, 0]);
  await page.mouse.down(); await page.mouse.move(g.x + 60, g.y, { steps: 8 });
  await expect(page.locator('.cursor-tag')).toContainText('°');
  await page.mouse.up();
  await page.keyboard.type('30'); await page.keyboard.press('Enter');
  await expect.poll(async () => {
    const r = await rot();
    return +Math.abs(((r[1] - r0[1]) * 180) / Math.PI).toFixed(1);
  }).toBe(30);
  void q;
});

test('number fields keep a typed decimal point (preset wizard, inspector)', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'From a preset' }).click();
  const width = page.getByRole('dialog').locator('label', { hasText: 'Width (m)' }).locator('input');
  await width.fill(''); await width.pressSequentially('12.5');
  await expect(width).toHaveValue('12.5');
  await page.getByRole('button', { name: 'Create project' }).click();
  await expect.poll(() => page.evaluate(() => (window as any).__pjx.app.store.project.value.surfaces[0].params.width)).toBe(12.5);
  // inspector: typing 3.25 into Width lands as 3.25
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.select([app.store.project.value.surfaces[0].id]); });
  const w = page.locator('.inspector').getByLabel('Width', { exact: false }).first();
  await w.click({ clickCount: 3 }); await w.pressSequentially('3.25');
  await expect(w).toHaveValue('3.25');
  await expect.poll(() => page.evaluate(() => (window as any).__pjx.app.store.project.value.surfaces[0].params.width)).toBe(3.25);
});

test('a dome slices by degrees, undoes, and an old dome without an angle reads 360', async ({ page }) => {
  await freshPreset(page);
  await addItem(page, 'Surface', 'Dome');
  const slice = page.locator('.inspector').getByLabel('Slice');
  const angle = () => page.evaluate(() => (window as any).__pjx.app.store.project.value.surfaces.at(-1).params.angleDeg);
  await expect(slice).toHaveValue('360');
  await slice.fill('90'); await slice.press('Enter');
  await expect.poll(angle).toBe(90);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); // the edit ends a frame after Enter; sooner, both would be one undo step
  await slice.fill('500'); await slice.press('Enter');
  await expect.poll(angle).toBe(360);
  await page.evaluate(() => (window as any).__pjx.app.store.undo());
  await expect(slice).toHaveValue('90');
  await page.evaluate(() => (window as any).__pjx.app.store.commit('Old file', (p: any) => { delete p.surfaces.at(-1).params.angleDeg; }));
  await expect(slice).toHaveValue('360');
});

test('handles with a mouse: arms on one side only, a trail while moving, a dial while turning', async ({ page }) => {
  await freshPreset(page);
  const c = await viewportCentre(page);
  await page.mouse.click(c.x, c.y);
  await expect(page.locator('.inspector h3')).toHaveText('Screen wall');
  const drawn = () => page.evaluate(() => { const look = (window as any).__pjx.handles._gizmo, [trail, dial] = look.children.filter((o: any) => o.isGroup); return { trail: trail.visible, dial: dial.visible, turn: dial.children.at(-1).rotation.z, shaded: look.gizmo.translate.children.some((m: any) => m.material.isMeshMatcapMaterial) }; });
  expect(await drawn()).toMatchObject({ trail: false, dial: false, shaded: false });
  await expect(handlePoint(page, 'X', [-1, 0, 0])).rejects.toThrow('no X handle'); // nothing drawn there, so nothing to catch the mouse
  let p = await handlePoint(page, 'X', [1, 0, 0]);
  await page.mouse.down(); await page.mouse.move(p.x + 80, p.y, { steps: 8 });
  await expect.poll(async () => (await drawn()).trail).toBe(true);
  await page.mouse.up(); await page.keyboard.press('Escape'); await expect.poll(async () => (await drawn()).trail).toBe(false);
  await page.evaluate(() => (window as any).__pjx.app.store.undo());
  await page.keyboard.press('r');
  p = await handlePoint(page, 'Y', [1, 0, 0]);
  await page.mouse.down(); await page.mouse.move(p.x + 40, p.y, { steps: 8 });
  await expect.poll(async () => (await drawn()).dial).toBe(true);
  // the dial's hand stands at the turn the wall really made
  expect((await drawn()).turn).toBeCloseTo(await page.evaluate(() => (window as any).__pjx.app.store.project.value.surfaces[0].rotation[1]), 3);
  await page.mouse.up(); await expect.poll(async () => (await drawn()).dial).toBe(false);
});
