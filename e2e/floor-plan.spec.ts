import { test, expect, type Page } from '@playwright/test';

// A plan twice as wide as it is deep: left half red, right half transparent (as a line drawing's paper often is).
const drawing = (page: Page) => page.evaluate(() => { const c = Object.assign(document.createElement('canvas'), { width: 200, height: 100 }), x = c.getContext('2d')!; x.fillStyle = '#f00'; x.fillRect(0, 0, 100, 100); return c.toDataURL('image/png').split(',')[1]; });
// The colour of the plan's left (red) and right (paper) half, seen from above.
const look = async (page: Page) => { await page.waitForTimeout(700); return page.evaluate(async () => {
  const { vp, store, actions } = (window as any).__pjx.app, was = store.selection.value;
  actions.select([]); // a selected surface is tinted
  const at = async (x: number) => {
    vp.applyView({ kind: 'persp', position: [x, 2, 0.01], target: [x, 0, 0], up: [0, 1, 0], zoom: 1 });
    await new Promise((r) => setTimeout(r, 500));
    const im = new Image(); im.src = vp.screenshot(); await im.decode();
    const k = Object.assign(document.createElement('canvas'), { width: im.width, height: im.height }), g = k.getContext('2d')!; g.drawImage(im, 0, 0);
    return [...g.getImageData(im.width / 2 + 40, im.height / 2 + 40, 1, 1).data].slice(0, 3);
  };
  const seen = { red: await at(-1.5), paper: await at(1.5) };
  actions.select(was); return seen;
}); };

test('a floor plan shows its picture, can hide it, and takes light', async ({ page }) => {
  await page.goto('/'); await page.waitForFunction(() => (window as any).__pjx);
  await page.evaluate(() => { (window as any).__pjx.overlay.value = null; });
  await page.getByRole('tab', { name: 'Add' }).click(); await page.getByRole('button', { name: 'Surface', exact: true }).click(); await page.getByRole('button', { name: 'Floor plan', exact: true }).click();
  const plain = await look(page);
  const insp = page.locator('.inspector'), floor = () => page.evaluate(() => (window as any).__pjx.app.store.project.value.surfaces[0]);
  await insp.getByRole('button', { name: 'Choose a plan…' }).click(); const chosen = page.waitForEvent('filechooser'); await page.getByRole('button', { name: 'Choose a file…' }).click();
  await (await chosen).setFiles({ name: 'plan.png', mimeType: 'image/png', buffer: Buffer.from(await drawing(page), 'base64') });
  await page.getByRole('button', { name: 'Use picture' }).click(); await expect(insp.getByText('plan.png')).toBeVisible();
  expect((await floor()).params).toEqual({ width: 10, depth: 5 }); // the picture's proportions

  const dark = await look(page); // no projector: the picture is there anyway
  expect(dark.red[0], JSON.stringify(dark)).toBeGreaterThan(dark.red[1] + 80); expect(dark.paper[1]).toBeGreaterThan(plain.paper[1] + 20);
  await insp.getByLabel('Show picture').uncheck();
  expect(await look(page)).toEqual(plain);
  await insp.getByLabel('Show picture').check();

  await page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.addProjector(); app.store.commit('Aim', (d: any) => { Object.assign(d.projectors[0], { position: [0, 6, 0], pan: 0, tilt: -Math.PI / 2, throwRatio: 0.8 }); d.settings.mode = 'overlap'; }); });
  const lit = await look(page); // one projector is green in Overlap, darker where the drawing is
  expect(lit.paper[1], JSON.stringify(lit)).toBeGreaterThan(lit.paper[0] + 60); expect(lit.red[1]).toBeGreaterThan(lit.red[0] + 20); expect(lit.red[1]).toBeLessThan(lit.paper[1] - 20);

  await page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.select([app.store.project.value.surfaces[0].id]); });
  await insp.getByLabel('Accepts light').uncheck(); // no light on it, but the drawing stays
  expect(await look(page)).toEqual(dark);
});

test('a floor plan can be cropped, turned and toned, and the floor follows', async ({ page }) => {
  await page.goto('/'); await page.waitForFunction(() => (window as any).__pjx);
  const png = await drawing(page);
  await page.evaluate((data) => { const { app, overlay } = (window as any).__pjx; overlay.value = null; app.actions.addSurface('floor', { name: 'Floor plan', params: { width: 10, depth: 5 } });
    app.store.commit('plan', (d: any) => { d.assets.raw = { format: 'image/png', fileName: 'plan.png', data }; d.surfaces[0].plan = 'raw'; }); }, png);
  const insp = page.locator('.inspector'), box = page.getByRole('dialog', { name: 'Edit picture' }), use = box.getByRole('button', { name: 'Use picture' });
  const now = () => page.evaluate(() => { const p = (window as any).__pjx.app.store.project.value, s = p.surfaces[0]; return { size: [s.params.width, s.params.depth].map((v: number) => +v.toFixed(1)), assets: Object.keys(p.assets).length, plan: s.plan, from: s.planFrom?.asset }; });
  await insp.getByRole('button', { name: 'Edit picture…' }).click(); await expect(box).toBeVisible();
  const missing = await page.evaluate(() => { const { helpFor, controlName } = (window as any).__pjx; return [...document.querySelectorAll('.picture [data-help],.picture button,.picture input,.picture label')].filter((e) => !helpFor(e)?.known).map((e) => controlName(e).name); });
  expect(missing).toEqual([]);

  // crop to the left half with the right-hand grip, then a quarter turn: 5 × 5 m, and the drawing keeps its scale
  const c = (await box.locator('canvas').boundingBox())!, grip = (await box.locator('[data-grip=e]').boundingBox())!;
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2); await page.mouse.down(); await page.mouse.move(grip.x + grip.width / 2 - c.width / 2, grip.y, { steps: 4 }); await page.mouse.up();
  await box.getByRole('button', { name: 'Rotate right' }).click(); await box.getByLabel('Grayscale').check(); await use.click(); await expect(box).toHaveCount(0);
  const cropped = await now(); expect(cropped.size[0]).toBeCloseTo(5, 0); expect(cropped.size[1]).toBeCloseTo(5, 0); expect(cropped).toMatchObject({ assets: 2, from: 'raw' });
  const seen = await look(page); expect(Math.abs(seen.red[0] - seen.red[1]), JSON.stringify(seen)).toBeLessThan(8); // grey now

  // inverted: the red half, dark in grey, is now lighter than before; it is kept in the settings
  await insp.getByRole('button', { name: 'Edit picture…' }).click(); await box.getByLabel('Invert').check(); await use.click(); await expect(box).toHaveCount(0);
  expect((await look(page)).red[0], JSON.stringify(seen)).toBeGreaterThan(seen.red[0] + 30); expect(await now()).toMatchObject({ size: cropped.size, assets: 2, from: 'raw' });

  // everything can be taken back, and nothing is left behind in the project
  await insp.getByRole('button', { name: 'Edit picture…' }).click(); await expect(box.getByLabel('Grayscale')).toBeChecked(); await expect(box.getByLabel('Invert')).toBeChecked();
  await box.getByRole('button', { name: 'Reset all' }).click(); await use.click();
  await expect.poll(now).toEqual({ size: [10, 5], assets: 1, plan: 'raw', from: undefined });
  await page.evaluate(() => (window as any).__pjx.app.store.undo()); expect((await now()).size).toEqual(cropped.size);
});

test('a floor plan can be pasted; without a picture, paste still copies the floor', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/'); await page.waitForFunction(() => (window as any).__pjx);
  const png = await drawing(page), floors = () => page.evaluate(() => (window as any).__pjx.app.store.project.value.surfaces.length);
  await page.evaluate(() => { const { app, overlay } = (window as any).__pjx; overlay.value = null; app.actions.addSurface('floor', { name: 'Floor plan' }); });
  const copy = () => page.evaluate(async (data) => navigator.clipboard.write([new ClipboardItem({ 'image/png': await (await fetch(`data:image/png;base64,${data}`)).blob() })]), png);
  const box = page.getByRole('dialog', { name: 'Edit picture' });
  await copy(); await page.keyboard.press('ControlOrMeta+v'); await expect(box).toBeVisible();
  await box.getByRole('button', { name: 'Rotate right' }).click(); await box.getByRole('button', { name: 'Reset all' }).click();
  await page.keyboard.press('ControlOrMeta+v'); await page.waitForTimeout(300); await expect(box).toHaveCount(1); // not a second window
  await box.getByRole('button', { name: 'Cancel' }).click();
  await page.locator('.inspector').getByRole('button', { name: 'Choose a plan…' }).click(); await expect(box.getByRole('button', { name: 'Use picture' })).toBeDisabled(); // empty: paste in the window
  await box.getByRole('button', { name: 'Paste picture' }).click(); await box.getByRole('button', { name: 'Use picture' }).click();
  expect(await page.evaluate(() => (window as any).__pjx.app.store.project.value.surfaces[0].params)).toEqual({ width: 10, depth: 5 });
  await page.evaluate(() => (document.activeElement as HTMLElement)?.blur());
  await page.keyboard.press('ControlOrMeta+c'); await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe('PJxSim'); await page.keyboard.press('ControlOrMeta+v'); // the newer copy wins over the picture
  await expect.poll(floors).toBe(2); await expect(box).toHaveCount(0);
});

test('typing a new width keeps the shape of the plan, also through 0 on the way', async ({ page }) => {
  await page.goto('/'); await page.waitForFunction(() => (window as any).__pjx);
  await page.evaluate(() => { const { app, overlay } = (window as any).__pjx; overlay.value = null; app.actions.addSurface('floor', { name: 'Floor plan', params: { width: 10, depth: 5 } }); });
  const size = () => page.evaluate(() => { const { width, depth } = (window as any).__pjx.app.store.project.value.surfaces[0].params; return [width, depth].map((v: number) => +v.toFixed(3)); });
  const width = page.locator('.inspector .group-block').filter({ has: page.locator('h4', { hasText: /^Geometry$/ }) }).getByLabel(/^Width\b/);
  await width.click(); await width.press('ControlOrMeta+a'); await width.pressSequentially('0.8', { delay: 100 }); // each key is an edit: 0 first
  await width.press('Enter'); await expect.poll(size).toEqual([0.8, 0.4]);
  await width.fill('12'); await width.press('Enter'); await expect.poll(size).toEqual([12, 6]);
});

test('a page of a PDF becomes the plan, at the scale of the drawing', async ({ page }) => {
  await page.goto('/'); await page.waitForFunction(() => (window as any).__pjx);
  await page.evaluate(() => { const { app, overlay } = (window as any).__pjx; overlay.value = null; app.actions.addSurface('floor', { name: 'Floor plan' }); });
  const box = page.getByRole('dialog', { name: 'Edit picture' }), use = box.getByRole('button', { name: 'Use picture' });
  await page.locator('.inspector').getByRole('button', { name: 'Choose a plan…' }).click();
  const chosen = page.waitForEvent('filechooser'); await box.getByRole('button', { name: 'Choose a file…' }).click();
  await (await chosen).setFiles('e2e/fixtures/plan.pdf'); // A3: a cover sheet, a drawing with its left half red, and the same as a JPEG 2000 scan
  const pages = box.getByRole('group', { name: 'Pages' }); await expect(pages.getByRole('button')).toHaveCount(3); await expect(pages.locator('canvas')).toHaveCount(3);
  const missing = () => page.evaluate(() => { const { helpFor } = (window as any).__pjx; return [...document.querySelectorAll('.picture button,.picture label')].filter((e) => !helpFor(e)?.known).map((e) => e.outerHTML); });
  expect(await missing()).toEqual([]);

  const corner = () => box.locator('.picture-view > div > canvas').evaluate((c: HTMLCanvasElement) => [...c.getContext('2d')!.getImageData(c.width * 0.25, c.height / 2, 1, 1).data].slice(0, 3));
  await pages.getByRole('button', { name: 'Page 3' }).click(); await expect(use).toBeEnabled();
  await expect.poll(async () => { const [r, g] = await corner(); return r > 240 && g < 15; }).toBe(true); // the scan's decoder is in the app
  await box.getByRole('button', { name: 'Other page…' }).click(); await expect(use).toBeDisabled();
  await pages.getByRole('button', { name: 'Page 2' }).click(); await expect(use).toBeEnabled(); await expect.poll(corner).toEqual([255, 0, 0]);

  await box.getByLabel('Drawing scale').fill('100'); await expect(box.getByText('42.00 m wide on the floor')).toBeVisible(); expect(await missing()).toEqual([]);
  await box.getByRole('button', { name: 'Rotate right' }).click(); await expect(box.getByText('29.70 m wide on the floor')).toBeVisible();
  await box.getByRole('button', { name: 'Rotate left' }).click(); await use.click(); await expect(box).toHaveCount(0);
  const { params, file } = await page.evaluate(() => { const p = (window as any).__pjx.app.store.project.value, s = p.surfaces[0]; return { params: s.params, file: p.assets[s.plan].fileName }; });
  expect(params.width).toBeCloseTo(42, 1); expect(params.depth).toBeCloseTo(29.7, 1); expect(file).toBe('plan.pdf · page 2');
  const seen = await look(page); expect(seen.red[0], JSON.stringify(seen)).toBeGreaterThan(seen.red[1] + 80);
});

test('a broken PDF says so and the window stays usable', async ({ page }) => {
  await page.goto('/'); await page.waitForFunction(() => (window as any).__pjx);
  await page.evaluate(() => { const { app, overlay } = (window as any).__pjx; overlay.value = null; app.actions.addSurface('floor', { name: 'Floor plan' }); });
  const box = page.getByRole('dialog', { name: 'Edit picture' });
  await page.locator('.inspector').getByRole('button', { name: 'Choose a plan…' }).click();
  const chosen = page.waitForEvent('filechooser'); await box.getByRole('button', { name: 'Choose a file…' }).click();
  await (await chosen).setFiles({ name: 'broken.pdf', mimeType: 'application/pdf', buffer: Buffer.from('not a pdf') });
  await expect(page.getByText('Could not read broken.pdf')).toBeVisible(); await expect(box.getByRole('button', { name: 'Use picture' })).toBeDisabled();
});

test('the picture window opens from the right-click menu, also for a plan in a group', async ({ page }) => {
  await page.goto('/'); await page.waitForFunction(() => (window as any).__pjx);
  const png = await drawing(page);
  await page.evaluate((data) => { const { app, overlay } = (window as any).__pjx; overlay.value = null; app.actions.addSurface('floor', { name: 'Floor plan', params: { width: 10, depth: 5 } });
    app.store.commit('plan', (d: any) => { d.assets.raw = { format: 'image/png', fileName: 'plan.png', data }; d.surfaces[0].plan = 'raw'; });
    app.actions.addNode('group'); app.vp.applyView({ kind: 'persp', position: [1, 8, 8], target: [1, 0, 0], up: [0, 1, 0], zoom: 1 }); }, png);
  await page.waitForTimeout(500);
  const b = (await page.locator('.viewport canvas').first().boundingBox())!, x = b.x + b.width / 2 + 60, y = b.y + b.height / 2 + 30, box = page.getByRole('dialog', { name: 'Edit picture' });
  await page.mouse.click(x, y, { button: 'right' });
  await page.getByRole('menu', { name: 'Actions' }).getByRole('menuitem', { name: 'Edit picture…' }).click();
  await expect(box.locator('canvas')).toBeVisible(); await box.getByRole('button', { name: 'Cancel' }).click();
  await page.mouse.click(x, y, { button: 'right' });
  await page.getByRole('menuitem', { name: 'More…' }).click(); await page.getByRole('menuitem', { name: 'Edit picture…' }).click();
  await expect(box.locator('canvas')).toBeVisible();
});

test('the amber highlight hides during a move, rotate or scale drag; the handles stay', async ({ page }) => {
  await page.goto('/'); await page.waitForFunction(() => (window as any).__pjx);
  await page.evaluate(() => { const { app, overlay } = (window as any).__pjx; overlay.value = null; app.actions.addSurface('floor', { params: { width: 10, depth: 5 } });
    app.store.commit('x', (d: any) => { d.surfaces[0].position = [0, 0, 0]; }); app.vp.applyView({ kind: 'persp', position: [0, 9, 9], target: [0, 0, 0], up: [0, 1, 0], zoom: 1 }); });
  const blue = () => page.evaluate(() => { const { app } = (window as any).__pjx; let tint = 0, handles = 0;
    app.vp.scene.traverse((o: any) => { if (o.isMesh && o.material.transparent && o.material.opacity !== 0 && (o.material.uniforms?.uTint || o.material.color?.getHex() === 0xffb020 && !o.isInstancedMesh) && o.material.visible) tint++; if (o.isTransformControlsRoot && o.visible) handles++; });
    return { tint, handles }; });
  const b = (await page.locator('.viewport canvas').first().boundingBox())!, cx = b.x + b.width / 2, cy = b.y + b.height / 2;
  for (const key of ['m', 'r', 'e']) {
    await page.evaluate(() => (document.activeElement as HTMLElement)?.blur()); await page.keyboard.press(key); await page.waitForTimeout(300);
    expect(await blue(), key).toEqual({ tint: 1, handles: 1 });
    // the first spot right of the middle where a handle lights up
    let x = cx + 20, on = false;
    for (; x < cx + 260 && !on; x += on ? 0 : 6) { await page.mouse.move(x, cy); on = await page.evaluate(() => { let a: any = null; (window as any).__pjx.app.vp.scene.traverse((o: any) => { if (o.isTransformControlsRoot) a = o.controls.axis; }); return !!a; }); if (on) break; }
    expect(on, key).toBe(true);
    await page.mouse.down(); await page.mouse.move(x + 25, cy + 12, { steps: 3 });
    expect(await blue(), key).toEqual({ tint: 0, handles: 1 });
    await page.mouse.up(); expect(await blue(), key).toEqual({ tint: 1, handles: 1 });
    await page.keyboard.press('Escape');
  }
});
