// Every number field (Edgar): dragging changes it, a right-click brings its default back, the wheel leaves it alone; lengths start in mm.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { closeSettings, freshPreset, openSettings } from './helpers';

const select = (page: Page, i: number) => page.evaluate((i) => { const { app } = (window as any).__pjx, p = app.store.project.value; app.actions.select([[...p.projectors, ...p.surfaces, ...p.nodes, ...p.effectors, ...p.seats, ...p.measurements][i].id]); }, i);
// An edit is drawn, then the next one goes: some take a while on a machine without a graphics card.
const settled = (page: Page) => page.evaluate(async () => { for (let i = 0; i < 4; i++) await new Promise((r) => requestAnimationFrame(r)); });
const undoSteps = (page: Page) => page.evaluate(() => (window as any).__pjx.app.store.history().past.length as number);
async function drag(page: Page, f: Locator, dy: number) {
  await f.evaluate((e) => e.scrollIntoView({ block: 'center' })); await settled(page); // lines above it come and go with the last edit
  const b = (await f.boundingBox())!, x = b.x + 12, y = b.y + b.height / 2;
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, y + dy, { steps: 5 }); await page.mouse.up(); await settled(page);
}
// Both ways, since some start at their end stop.
async function check(page: Page, f: Locator, where: string, bad: string[]) {
  const name = `${where}: ${await f.evaluate((e: HTMLInputElement) => e.getAttribute('aria-label') ?? e.closest('label')?.textContent ?? '')}`, was = await f.inputValue(); let steps = await undoSteps(page);
  await drag(page, f, -30); if ((await f.inputValue()) === was) { steps = await undoSteps(page); await drag(page, f, 30); }
  const now = await f.inputValue();
  if (now === was || now === '') bad.push(`${name} did not move from "${was}"`);
  if ((await undoSteps(page)) > steps + 1) bad.push(`${name}: a drag is ${(await undoSteps(page)) - steps} undo steps`);
  const back = await f.getAttribute('data-reset');
  if (back === null) { bad.push(`${name} has no default`); return; }
  await f.click({ button: 'right' }); await settled(page);
  const got = await f.inputValue();
  if (back === '' ? got !== '' : Math.abs(+got - +back) > 0.051) bad.push(`${name}: right-click gave ${got}, not ${back}`);
}

for (const part of ['projectors', 'surfaces', 'structures', 'the rest']) test(`every field in the inspector, ${part}: drag, and right-click for the default`, async ({ page }) => {
  test.setTimeout(240_000);
  // Only the fields matter here: without a graphics card, drawing the stage after every edit takes minutes.
  await page.addInitScript(() => { const gl = WebGL2RenderingContext.prototype as any; for (const f of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements']) gl[f] = () => {}; });
  await page.addInitScript(() => { const d = JSON.parse(localStorage.getItem('pjx:defaults') ?? '{}'); d.units = 'mm'; localStorage.setItem('pjx:defaults', JSON.stringify(d)); });
  await freshPreset(page);
  await page.evaluate(() => {
    const { app } = (window as any).__pjx, A = app.actions;
    for (const k of ['box', 'dome', 'curved', 'person', 'screen', 'door', 'truss-line', 'truss-corner', 'truss-square', 'truss-circle', 'truss-tower', 'goal-post', 'scaffold-tower']) A.addSurface(k);
    A.addPresetSurfaces('room'); A.addSeat();
    for (const [effect, kind] of [['line', 'box'], ['circle', 'dome']]) { A.select([app.store.project.value.surfaces.find((s: any) => s.kind === kind).id]); A.addEffector(effect); }
    app.store.commit('set up', (d: any) => { const p = d.projectors[0]; p.mirror = { on: true, distance: 0.4, tilt: 0.7, turn: 0.1, width: 0.5, height: 0.4, reflect: 0.9 }; p.stack = { units: 3, side: 'top', gap: 0.5 }; p.pattern = 'grid'; p.patternOptions = { border: true };
      d.projectors[1].focus = 3; d.measurements.push({ id: 'M', a: [0, 0, 0], b: [2, 0, 0] }); });
  });
  const kinds = await page.evaluate(() => { const p = (window as any).__pjx.app.store.project.value; return [...p.projectors, ...p.surfaces, ...p.nodes, ...p.effectors, ...p.seats, ...p.measurements].map((x: any) => [x.name ?? x.id, 'pan' in x ? 'projectors' : !x.params ? 'the rest' : /truss|goal|scaffold/.test(x.kind) ? 'structures' : x.roomPart ? '' : 'surfaces']); }) as [string, string][];
  const bad: string[] = []; let n = 0;
  const seen = new Set<string>(); // Position, Rotation and Scale are the same fields for every surface: once is enough
  for (const [i, [kind, group]] of kinds.entries()) {
    if (group !== part) continue;
    await select(page, i); await page.waitForTimeout(150);
    const names = await page.locator('.inspector input.field:is([type=number], [data-number]):enabled').evaluateAll((l) => l.map((e, k) => { e.setAttribute('data-k', String(k)); return `${e.closest('[data-section]')?.getAttribute('data-section')} ${e.closest('label')!.textContent}`; }));
    for (const [k, name] of names.entries()) { if (/^(Position|Rotation) |Scale/.test(name) && part !== 'projectors') { if (seen.has(name)) continue; seen.add(name); }
      const f = page.locator(`.inspector input[data-k="${k}"]`); if (!(await f.count())) continue; n++; await check(page, f, kind, bad); }
  }
  expect(n).toBeGreaterThan(12);
  expect(bad.filter((x) => !/^M: [XYZ] mm has no default$|Throw distance mm has no default/.test(x))).toEqual([]); // the ends of a measurement and a throw distance have none
});

test('the fields outside the inspector too', async ({ page }) => {
  const bad: string[] = [];
  await page.goto('/'); await page.getByRole('button', { name: /preset/i }).first().click();
  for (const f of await page.getByRole('dialog').locator('input[type=number]').all()) await check(page, f, 'Preset', bad);
  await freshPreset(page);
  await page.getByRole('button', { name: 'Snap', exact: true }).click();
  for (const n of ['Snap distance', 'Snap angle in degrees']) await check(page, page.getByLabel(n), 'Snap', bad);
  await page.keyboard.press('Escape');
  await page.evaluate(() => (window as any).__pjx.app.store.commit('mode', (d: any) => { d.settings.mode = 'brightness'; }));
  for (const n of ['Range low', 'Range high', 'Ambient lux']) await check(page, page.getByLabel(n), 'Legend', bad);
  await openSettings(page, 'Snapping');
  for (const n of ['Default move snap', 'Default rotate snap in degrees']) await check(page, page.getByLabel(n), 'Settings', bad);
  expect(bad).toEqual([]);
});

test('the wheel scrolls the panel and never changes a number, also in the field being edited', async ({ page }) => {
  await freshPreset(page); await select(page, 0);
  const f = page.getByRole('spinbutton', { name: 'Lumens' }); await f.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  for (const focus of [false, true]) {
    if (focus) { await f.evaluate((e) => e.scrollIntoView({ block: 'center' })); await f.click(); } else await f.hover();
    const was = await f.inputValue(), y = (await f.boundingBox())!.y;
    await page.mouse.wheel(0, -60); await page.mouse.wheel(0, -60);
    await expect.poll(async () => (await f.boundingBox())!.y).toBeGreaterThan(y + 50);
    expect(await f.inputValue()).toBe(was);
  }
});

test.describe('units', () => {
  test.use({ storageState: { cookies: [], origins: [] } });
  test('mm for a new install and one that had the old default; metres chosen since then stay', async ({ page }) => {
    const units = () => page.evaluate(() => JSON.parse(localStorage.getItem('pjx:defaults')!).units);
    await freshPreset(page); expect(await units()).toBe('mm');
    await expect(page.getByRole('button', { name: 'Snap', exact: true })).toContainText('100 mm');
    await page.evaluate(() => localStorage.setItem('pjx:defaults', JSON.stringify({ units: 'm', look: 'champagne' })));
    await freshPreset(page); expect(await units()).toBe('mm');
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('pjx:defaults')!).look)).toBe('champagne');
    await openSettings(page, 'Units'); await page.getByRole('radiogroup', { name: 'Length units' }).getByRole('radio', { name: 'm', exact: true }).click(); await closeSettings(page);
    await freshPreset(page); expect(await units()).toBe('m');
  });
});
