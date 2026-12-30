// Model parts in the selection dropdown: clicks pick single parts of a model, several at once, and glass goes on just those.
import { test, expect, type Page } from '@playwright/test';
import { fileItem, freshPreset } from './helpers';

// A facade of n x n panels of 0.9 m: up to 200 parts are items of their own, more are one item.
async function facade(page: Page, n: number) {
  await freshPreset(page);
  await page.evaluate(async (n) => {
    const { app } = (window as any).__pjx, out: string[] = [], c = 4 / n; let at = 1;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = -2 + i * c, y = j * c;
      out.push(`o panel${j * n + i}`, `v ${x} ${y} 0`, `v ${x + 0.9 * c} ${y} 0`, `v ${x + 0.9 * c} ${y + 0.9 * c} 0`, `v ${x} ${y + 0.9 * c} 0`, `f ${at} ${at + 1} ${at + 2}`, `f ${at} ${at + 2} ${at + 3}`); at += 4;
    }
    app.store.commit('empty', (d: any) => { d.surfaces = []; d.projectors = []; });
    await app.actions.importFiles([new File([out.join('\n')], 'facade.obj')]);
    app.vp.applyView({ id: 'v', name: 'v', kind: 'persp', position: [0, 2, 7], target: [0, 2, 0], up: [0, 1, 0], zoom: 1, mode: 'coverage' });
  }, n);
  await page.waitForTimeout(500);
}
const at = (page: Page, x: number, y: number) => page.evaluate(([x, y]) => {
  const { app } = (window as any).__pjx, v = app.vp.scene.position.clone().set(x, y, 0).project(app.vp.camera), r = app.vp.pad.getBoundingClientRect();
  return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height };
}, [x, y]);
const glass = (page: Page) => page.evaluate(() => (window as any).__pjx.app.store.project.value.surfaces.filter((s: any) => s.through).map((s: any) => s.name).sort());

for (const [n, what] of [[4, 'a model with its parts in the list'], [15, 'a model of very many parts']] as const) test(`pick parts and turn them to glass: ${what}`, async ({ page }) => {
  await facade(page, n);
  const list = await page.evaluate(() => (window as any).__pjx.app.store.project.value.surfaces.length);
  expect(list).toBe(n === 4 ? 16 : 1);
  await page.getByRole('button', { name: 'Confirm size' }).click();
  await page.getByLabel('What clicks select').selectOption('part');
  const c = 4 / n, mid = (i: number) => (i + 0.45) * c, x = (i: number) => -2 + mid(i), j = Math.floor(n / 2), names: string[] = [];
  for (const i of [j - 1, j, j + 1]) { const q = await at(page, x(i), mid(j)); await page.mouse.click(q.x, q.y); await page.keyboard.down('Shift'); names.push(`panel${j * n + i}`); await page.waitForTimeout(200); }
  // the first click picked one, Shift-click added the others
  const again = await at(page, x(j), mid(j)); await page.mouse.click(again.x, again.y); await page.keyboard.up('Shift'); // lets go of the middle one
  expect(await page.evaluate(() => (window as any).__pjx.app.store.selection.value.length)).toBe(2);
  await page.locator('.inspector').getByRole('radio', { name: 'Glass', exact: true }).click();
  expect(await glass(page)).toEqual([names[0], names[2]].sort());
  // light goes on through the glass: a ray of the 3D view still finds the part, and nothing of the model is lost
  expect(await page.evaluate(([x, y]) => (window as any).__pjx.app.vp.probe([x, y, 5], [0, 0, -1])?.point[2], [x(j - 1), mid(j)])).toBeCloseTo(0, 3);
  expect(await page.evaluate(([x, y]) => (window as any).__pjx.app.vp.probe([x, y, 5], [0, 0, -1])?.point[2], [x(0), mid(0)])).toBeCloseTo(0, 3);
  // a drag turns the view and picks nothing
  await page.mouse.move(again.x, again.y); await page.mouse.down(); await page.mouse.move(again.x + 60, again.y, { steps: 4 }); await page.mouse.up();
  expect(await page.evaluate(() => (window as any).__pjx.app.store.selection.value.length)).toBe(2);
});

test('taps add parts on a tablet, and a share preview keeps the glass and loses nothing of the model', async ({ browser }, info) => {
  test.setTimeout(120_000);
  const page = await (await browser.newContext({ viewport: { width: 1180, height: 820 }, hasTouch: true })).newPage(), n = 15, c = 4 / n;
  await facade(page, n); await page.getByRole('button', { name: 'Confirm size' }).click(); await page.getByLabel('What clicks select').selectOption('part');
  for (const i of [6, 8]) { const q = await at(page, -2 + (i + 0.45) * c, 7.45 * c); await page.touchscreen.tap(q.x, q.y); await page.waitForTimeout(300); }
  const surfaces = (d: any) => d.surfaces.length;
  expect(await page.evaluate(() => (window as any).__pjx.app.store.selection.value.length)).toBe(2);
  expect(surfaces(await page.evaluate(() => (window as any).__pjx.app.store.project.value))).toBe(3); // the rest of the model, and the two taken out
  await page.evaluate(() => { const { app } = (window as any).__pjx, ids = app.store.selection.value; app.store.commit('glass', (d: any) => { for (const s of d.surfaces) if (ids.includes(s.id)) { s.through = 0.44; s.gain = 0.43; } }); });
  await (await fileItem(page, 'Share preview')).click();
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 60_000 }), page.getByRole('button', { name: 'Save the file' }).click()]), file = info.outputPath('show.html'); await d.saveAs(file);
  const client = await (await browser.newContext({ offline: true })).newPage(); await client.goto(`file://${file}`); await client.waitForFunction(() => (window as any).__viewer, null, { timeout: 40_000 }); await client.waitForTimeout(500);
  const seen = await client.evaluate((c) => { const { store, vp } = (window as any).__viewer; const hit = (i: number) => vp.probe([-2 + (i + 0.45) * c, 7.45 * c, 5], [0, 0, -1])?.point[2];
    return { glass: store.project.value.surfaces.filter((s: any) => s.through).length, hits: [5, 6, 7, 8, 9].map(hit) }; }, c);
  expect(seen.glass).toBe(2); for (const z of seen.hits) expect(z).toBeCloseTo(0, 2);
});

for (const [n, what] of [[4, 'parts in the list'], [15, 'very many parts']] as const) test(`double-click goes inside a model, as in SketchUp: ${what}`, async ({ page }) => {
  await facade(page, n);
  await page.getByRole('button', { name: 'Confirm size' }).click();
  const c = 4 / n, q = (i: number, j: number) => at(page, -2 + (i + 0.45) * c, (j + 0.45) * c), top = n - 1, picked = () => page.evaluate(() => { const { app } = (window as any).__pjx, p = app.store.project.value; return app.store.selection.value.map((id: string) => [...p.surfaces, ...p.nodes].find((x: any) => x.id === id).name); });
  const front = async () => { await page.evaluate(() => (window as any).__pjx.app.vp.applyView({ id: 'v', name: 'v', kind: 'persp', position: [0, 2, 7], target: [0, 2, 0], up: [0, 1, 0], zoom: 1, mode: 'coverage' })); await page.waitForTimeout(400); }; await front(); // Confirm size frames the model
  const a = await q(1, top), b = await q(2, top);
  await page.mouse.click(a.x, a.y); expect(await picked()).toEqual(['facade']); // one click: the whole model
  await page.waitForTimeout(600); await page.mouse.dblclick(a.x, a.y);
  await expect(page.locator('.comp-banner')).toContainText('Editing facade'); expect(await picked()).toEqual([]);
  await page.waitForTimeout(600); await page.mouse.click(a.x, a.y); expect(await picked()).toEqual([`panel${top * n + 1}`]);
  await page.mouse.move(b.x, b.y); await page.mouse.down(); await page.mouse.move(b.x + 50, b.y, { steps: 4 }); await page.mouse.up(); // a drag turns the view
  if (n > 14) expect(await picked()).toEqual([`panel${top * n + 1}`]);
  await front();
  await page.mouse.click(a.x, a.y); await page.keyboard.down('Shift'); await page.mouse.click(b.x, b.y); await page.keyboard.up('Shift');
  expect(await picked()).toEqual([`panel${top * n + 1}`, `panel${top * n + 2}`]);
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); // the parts, then the group
  await expect(page.locator('.comp-banner')).toHaveCount(0); expect(await picked()).toEqual(['facade']);
  // groups in a group: one level at a time, and a click on nothing goes back out
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.store.commit('nest', (d: any) => { const g = d.nodes.find((x: any) => x.name === 'facade'); d.nodes.push({ ...g, id: 'outer', name: 'Street', parentId: undefined }); g.parentId = 'outer'; }); });
  await page.waitForTimeout(600); await page.mouse.dblclick(a.x, a.y); await expect(page.locator('.comp-banner')).toContainText('Street');
  await page.waitForTimeout(600); await page.mouse.dblclick(a.x, a.y); await expect(page.locator('.comp-banner')).toContainText('facade');
  const off = await at(page, 3.4, 3); await page.waitForTimeout(600); await page.mouse.click(off.x, off.y); await expect(page.locator('.comp-banner')).toContainText('Street');
  await page.waitForTimeout(600); await page.mouse.click(off.x, off.y); await expect(page.locator('.comp-banner')).toHaveCount(0);
});

test('a double tap goes inside a model on a tablet', async ({ browser }) => {
  const page = await (await browser.newContext({ viewport: { width: 1180, height: 820 }, hasTouch: true })).newPage();
  await facade(page, 4); await page.getByRole('button', { name: 'Confirm size' }).click();
  const q = await at(page, -0.55, 3.45);
  await page.touchscreen.tap(q.x, q.y); await page.touchscreen.tap(q.x, q.y);
  await expect(page.locator('.comp-banner')).toContainText('facade');
  await page.waitForTimeout(700); await page.touchscreen.tap(q.x, q.y);
  expect(await page.evaluate(() => (window as any).__pjx.app.store.selection.value.length)).toBe(1);
});
