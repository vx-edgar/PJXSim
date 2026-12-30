import { test, expect, type Page } from '@playwright/test';
import { freshPreset, report, strip, reportMore, reportRow, layout } from './helpers';

const P = (page: Page) => page.evaluate(() => JSON.parse(JSON.stringify((window as any).__pjx.app.store.project.value)));
const last = async (page: Page) => (await P(page)).surfaces.at(-1);
const field = (page: Page, label: string) => page.locator('.inspector label.f', { hasText: new RegExp(`^${label}`) }).locator('input, select').first();
const missingHelp = (page: Page) => page.evaluate(() => {
  const sel = '[data-help],button,select,input,textarea,label.f,label.check,[role=menuitem],[role=tab],[role=radio]';
  const { controlName, helpFor } = (window as any).__pjx;
  return [...document.querySelectorAll(sel)].filter((e) => e.getClientRects().length && !helpFor(e)?.known)
    .map((e) => { const n = controlName(e); return (n.group ? `${n.group} › ` : '') + n.name; });
});
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/structures/${name}.jpg`, quality: 85 });

test('structures: add each template, fields keep only standards, wireframe, effector copies', async ({ page }) => {
  await freshPreset(page);
  await page.getByRole('tab', { name: 'Add' }).click(); await page.locator('.tiles').getByRole('button', { name: 'Structure' }).click();
  const lib = page.getByRole('group', { name: 'Structure' });
  for (const n of ['Square truss', 'Corner block', 'Truss line', 'Truss circle', 'Truss tower', 'Goal post', 'Layher tower']) {
    await lib.getByRole('button', { name: new RegExp(n) }).click();
    expect((await last(page)).name).toContain(n);
  }
  await shot(page, 'all-templates');

  // Layher tower (selected): no scale fields; levels keep only valid heights
  await expect(page.locator('.inspector')).not.toContainText('Scale X');
  expect(await missingHelp(page)).toEqual([]);
  await field(page, 'Platform levels').fill('2, 9');
  await field(page, 'Platform levels').press('Enter');
  await expect.poll(async () => (await last(page)).levels).toEqual([2]);
  await expect(field(page, 'Platform levels')).toHaveValue('2'); // the field shows what was kept
  await field(page, 'Platform levels').fill('abc'); await field(page, 'Platform levels').press('Enter');
  expect((await last(page)).levels).toEqual([2]); // nonsense keeps the platforms
  await field(page, 'H').fill('-3'); await field(page, 'H').press('Enter');
  expect((await last(page)).params.height).toBe(3);
  await field(page, 'H').fill('3.3'); await field(page, 'H').press('Enter');
  await expect.poll(async () => (await last(page)).params.height).toBe(3.5);
  await field(page, 'W').fill('2.4'); await field(page, 'W').press('Enter');
  await expect.poll(async () => (await last(page)).params.width).toBe(2.57); // nearest Layher bay
  await expect(field(page, 'W')).toHaveValue('2.57');
  expect((await last(page)).params.width).toBe(2.57);
  await expect(page.locator('.inspector .pieces')).toContainText('Base jack');
  await field(page, 'Wall width').fill('7'); await field(page, 'Wall width').press('Enter');
  await expect.poll(async () => (await last(page)).params.bays).toBe(3); // 3 × 2.57 m = 7.71 m nearest to 7
  await expect(field(page, 'Wall width')).toHaveValue('7.71');
  await expect(page.locator('.inspector .pieces')).toContainText('8 × Base jack');
  await shot(page, 'layher-tower');

  // square truss: outside W / D snap to 2 corner blocks + a stocked run
  const sq = (await P(page)).surfaces.find((s: any) => s.kind === 'truss-square');
  await page.evaluate((id) => (window as any).__pjx.app.actions.select([id]), sq.id);
  expect(await missingHelp(page)).toEqual([]);
  await field(page, 'Width').fill('6'); await field(page, 'Width').press('Enter');
  await expect.poll(async () => (await P(page)).surfaces.find((s: any) => s.id === sq.id).params.width).toBe(6.08);
  await field(page, 'Depth').fill('3,1'); await field(page, 'Depth').press('Enter');
  await expect.poll(async () => (await P(page)).surfaces.find((s: any) => s.id === sq.id).params.depth).toBe(3.08);
  await expect(page.locator('.inspector .pieces')).toContainText('4 × Corner block 2-way');
  await shot(page, 'square-truss');

  // circle: typed diameter snaps, parts follow the size
  const circle = (await P(page)).surfaces.find((s: any) => s.kind === 'truss-circle');
  await page.evaluate((id) => (window as any).__pjx.app.actions.select([id]), circle.id);
  expect(await missingHelp(page)).toEqual([]);
  await field(page, 'Diameter').fill('9'); await field(page, 'Diameter').press('Enter');
  await expect.poll(async () => (await P(page)).surfaces.find((s: any) => s.id === circle.id).params.diameter).toBe(10);
  expect((await P(page)).surfaces.find((s: any) => s.id === circle.id).params.parts).toBe(12);
  await field(page, 'Diameter').fill('abc'); await field(page, 'Diameter').press('Enter');
  expect((await P(page)).surfaces.find((s: any) => s.id === circle.id).params.diameter).toBe(10);

  // line: typed length snaps to stocked pieces
  const line = (await P(page)).surfaces.find((s: any) => s.kind === 'truss-line');
  await page.evaluate((id) => (window as any).__pjx.app.actions.select([id]), line.id);
  expect(await missingHelp(page)).toEqual([]);
  await field(page, 'Length').fill('7.4'); await field(page, 'Length').press('Enter');
  await expect.poll(async () => (await P(page)).surfaces.find((s: any) => s.id === line.id).params.length).toBe(7.5);
  await expect(page.locator('.inspector .pieces')).toContainText('Truss 4.0 m');

  const gp = (await P(page)).surfaces.find((s: any) => s.kind === 'goal-post');
  await page.evaluate((id) => (window as any).__pjx.app.actions.select([id]), gp.id);
  await field(page, 'Base plate').selectOption('1');
  expect((await P(page)).surfaces.find((s: any) => s.id === gp.id).params.plateSize).toBe(0.71);
  expect(await missingHelp(page)).toEqual([]);
  await shot(page, 'goal-post');

  // structures are not lit area: the numbers leave them out
  expect(await page.evaluate((id) => (window as any).__pjx.computeStats([id]), gp.id)).toBeNull();

  // corner block: an arm per side, 0 = none, lengths from stocked pieces
  const corner = (await P(page)).surfaces.find((s: any) => s.kind === 'truss-corner');
  await page.evaluate((id) => (window as any).__pjx.app.actions.select([id]), corner.id);
  expect(await missingHelp(page)).toEqual([]);
  await field(page, 'Left').fill('1.3'); await field(page, 'Left').press('Enter');
  await expect.poll(async () => (await P(page)).surfaces.find((s: any) => s.id === corner.id).params.left).toBe(1.25);
  await field(page, 'Back').fill('2'); await field(page, 'Back').press('Enter');
  await expect(page.locator('.inspector .pieces')).toContainText('Corner block 4-way');
  await field(page, 'Back').fill('0'); await field(page, 'Back').press('Enter');
  await expect(page.locator('.inspector .pieces')).toContainText('Corner block 3-way');
  await shot(page, 'corner-block');

  // wireframe toggle
  await page.getByRole('button', { name: 'X-ray' }).click();
  await expect(page.getByRole('button', { name: 'X-ray' })).toHaveAttribute('aria-pressed', 'true');
  await shot(page, 'wireframe');
  await page.getByRole('button', { name: 'X-ray' }).click();

  // a line array effector copies a tower like any surface
  const tower = (await P(page)).surfaces.find((s: any) => s.kind === 'scaffold-tower');
  await page.evaluate((id) => { const a = (window as any).__pjx.app; a.actions.select([id]); a.actions.addEffector('line'); }, tower.id);
  const meshes = () => page.evaluate(() => { let n = 0; (window as any).__pjx.app.vp.scene.traverse((o: any) => { if (o.userData.structure && o.parent?.visible !== false) n++; }); return n; });
  await expect.poll(meshes).toBe(7 - 1 + 4); // the tower becomes 4 live copies (line array count 4)
  await shot(page, 'line-array');

  // every structure has a raycast tree: a report sends thousands of rays past each one
  expect(await page.evaluate(() => { let without = 0; (window as any).__pjx.app.vp.scene.traverse((o: any) => { if (o.userData.structure && !o.geometry.boundsTree) without++; }); return without; })).toBe(0);

  // a symmetry copy of a goal post is a true mirror image and is drawn
  await page.evaluate((id) => { const a = (window as any).__pjx.app; a.actions.select([id]); a.actions.addEffector('mirror'); }, gp.id);
  await expect.poll(meshes).toBe(7 - 1 + 4 + 1);
  await shot(page, 'mirror');
});

test('structures report: a Structures page with totals and per structure', async ({ page, context }) => {
  await freshPreset(page);
  await page.evaluate(() => { const a = (window as any).__pjx.app.actions; a.addSurface('goal-post'); a.addSurface('truss-square'); a.addSurface('scaffold-tower'); });
  await report(page);
  await expect(strip(page).getByRole('checkbox', { name: 'Structures' })).toBeChecked();
  await expect(await reportMore(page, 'Structures as CSV')).toBeVisible(); expect(await missingHelp(page)).toEqual([]); await page.keyboard.press('Escape');
  const every = page.getByRole('checkbox', { name: 'All pages' }); await reportRow(page, 'Pages');
  await expect(every).not.toBeChecked(); await every.check(); await every.uncheck(); // Approval has to be ticked, so not every page is in a new report
  await expect(strip(page).getByRole('checkbox', { name: 'Structures' })).not.toBeChecked();
  await page.screenshot({ path: 'test-results/structures/pages-none.jpg', quality: 85 });
  await every.check();
  await expect(strip(page).getByRole('checkbox', { name: 'Structures' })).toBeChecked();
  await expect(strip(page).getByRole('checkbox', { name: 'Surfaces', exact: true })).not.toBeChecked(); // the slow one has its own tick
  await layout(page, 'Presentation'); await reportRow(page, 'Pages');
  await every.uncheck();
  expect((await P(page)).report.pages.every((x: any) => !x.on)).toBe(true);
  await every.check();
  expect((await P(page)).report.pages.every((x: any) => x.on)).toBe(true);
  await layout(page, 'Technical');
  const [tab] = await Promise.all([context.waitForEvent('page'), page.getByRole('button', { name: 'Open report' }).click()]);
  await tab.waitForLoadState();
  const sec = tab.locator('section', { has: tab.getByRole('heading', { name: 'Structures' }) });
  await expect(sec).toContainText('Corner block 2-way', { timeout: 30_000 });
  await expect(sec.locator('table').first()).toContainText(/Goal post 8\.58 × 0\.29 × 4\.29 m\s*1/);
  await expect(sec.getByRole('row', { name: 'Corner block 2-way 6', exact: true })).toBeVisible(); // 2 goal post + 4 square truss corner blocks
  await sec.scrollIntoViewIfNeeded();
  await sec.screenshot({ path: 'test-results/structures/report.jpg', quality: 85 });
});

test('projectors and structures hang from a structure and move with it', async ({ page }) => {
  await freshPreset(page);
  await page.evaluate(() => { const a = (window as any).__pjx.app.actions; a.addSurface('truss-line'); a.addSurface('truss-corner'); });
  const q = await P(page), line = q.surfaces.find((s: any) => s.kind === 'truss-line'), corner = q.surfaces.find((s: any) => s.kind === 'truss-corner'), pj = q.projectors[0];
  await page.evaluate(([l, c, p]) => { const a = (window as any).__pjx.app.actions; a.setParent([p, c], l); a.select([p]); }, [line.id, corner.id, pj.id]);
  // the Child of list offers structures
  await expect(page.locator('.inspector label.f', { hasText: 'Child of' }).locator('select')).toHaveValue(line.id);
  await page.evaluate((id) => (window as any).__pjx.app.actions.select([id]), line.id);
  await field(page, 'Hang height').fill('7'); await field(page, 'Hang height').press('Enter');
  const r = await P(page);
  expect(r.projectors.find((x: any) => x.id === pj.id).position[1]).toBeCloseTo(pj.position[1] + 2, 5);
  expect(r.surfaces.find((x: any) => x.id === corner.id).position[1]).toBeCloseTo(7, 5);
  await expect(page.locator('.outliner [role=treeitem]', { hasText: line.name })).toHaveAttribute('aria-expanded', 'true');
  // deleting the truss keeps what hung from it
  await page.evaluate(() => (window as any).__pjx.app.actions.deleteSelection());
  const after = await P(page);
  expect(after.projectors.some((x: any) => x.id === pj.id && !x.parentId)).toBe(true);
  expect(after.surfaces.some((x: any) => x.id === corner.id)).toBe(true);
});
