// Every number field (Edgar): dragging changes it, a right-click brings its default back, the wheel leaves it alone; lengths start in mm.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { closeSettings, freshPreset, openSettings } from './helpers';

const select = (page: Page, i: number) => page.evaluate((i) => { const { app } = (window as any).__pjx, p = app.store.project.value; app.actions.select([[...p.projectors, ...p.surfaces, ...p.nodes, ...p.effectors, ...p.seats, ...p.measurements][i].id]); }, i);
// An edit is drawn, then the next one goes: some take a while on a machine without a graphics card.
const settled = (page: Page) => page.evaluate(async () => { for (let i = 0; i < 4; i++) await new Promise((r) => requestAnimationFrame(r)); });
// Only the fields matter here: without a graphics card, drawing the stage after every edit takes minutes. The pointer isn't held either: under the test runner Chromium then fills
// its memory with mouse moves of its own (not in a plain or a headed Chromium with the same page); the test of the endless drag does hold it.
const noDrawing = (page: Page) => page.addInitScript(() => { const gl = WebGL2RenderingContext.prototype as any; (Element.prototype as any).requestPointerLock = undefined; for (const f of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements']) gl[f] = () => {}; });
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
  await noDrawing(page);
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
  const bad: string[] = []; await noDrawing(page);
  await page.goto('/'); await page.getByRole('button', { name: /preset/i }).first().click();
  for (const f of await page.getByRole('dialog').locator('input[type=number]').all()) await check(page, f, 'Preset', bad);
  await freshPreset(page);
  await page.getByRole('button', { name: 'Snap', exact: true }).click();
  for (const n of ['Snap distance', 'Snap angle in degrees']) await check(page, page.getByLabel(n), 'Snap', bad);
  await page.keyboard.press('Escape');
  await page.evaluate(() => (window as any).__pjx.app.store.commit('mode', (d: any) => { d.settings.mode = 'brightness'; }));
  await page.locator('.legend').getByRole('button', { name: 'Scale' }).click();
  for (const n of ['Range low', 'Range high', 'Ambient lux']) await check(page, page.getByLabel(n), 'Legend', bad);
  await openSettings(page, 'Snapping');
  for (const n of ['Default move snap', 'Default rotate snap in degrees']) await check(page, page.getByLabel(n), 'Settings', bad);
  expect(bad).toEqual([]);
});

test('Shift drags faster and Ctrl slower, also where a number has no tenths; the value shows at the top of the view', async ({ page }) => {
  test.setTimeout(240_000); await noDrawing(page); await freshPreset(page);
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.addSurface('truss-line'); app.store.commit('set up', (d: any) => { d.projectors[0].stack = { units: 3, side: 'top', gap: 0.5 }; }); });
  const steps = async (f: Locator, dx: number, dy: number, key?: string) => {
    await f.evaluate((e) => e.scrollIntoView({ block: 'center' })); await settled(page);
    const b = (await f.boundingBox())!, x = b.x + 12, y = b.y + b.height / 2, was = +(await f.inputValue()); if (key) await page.keyboard.down(key);
    await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx, y + dy, { steps: 10 });
    const shown = page.locator('.held-value b'); await expect(shown).toContainText(await f.inputValue());
    const at = (await page.locator('.held-value').boundingBox())!, view = (await page.locator('.viewport-wrap').boundingBox())!; expect(Math.abs(at.x + at.width / 2 - view.x - view.width / 2)).toBeLessThan(2); expect(Math.abs(at.y - view.y - 14)).toBeLessThan(2);
    await page.mouse.up(); if (key) await page.keyboard.up(key); await expect(shown).toBeHidden(); await settled(page);
    const by = +(await f.inputValue()) - was; await page.evaluate(() => (window as any).__pjx.app.store.undo()); await settled(page); expect(+(await f.inputValue())).toBe(was); // one undo step
    await page.waitForTimeout(250); // the panel holds this field still that long: the next one could not scroll into place
    return by;
  };
  const truss = await page.evaluate(() => { const p = (window as any).__pjx.app.store.project.value; return p.projectors.length + p.surfaces.length - 1; });
  for (const [item, name] of [[0, 'Projectors in the stack'], [0, 'Lumens'], [0, 'Pan °'], [truss, 'Length m']] as const) {
    await select(page, item); const f = page.locator('.inspector label.f').filter({ hasText: new RegExp(`^${name}`) }).locator('input').first();
    const down = await steps(f, 0, 60).catch((e) => { throw new Error(`${name}: ${e}`); }), up = await steps(f, 0, -120), slow = await steps(f, 0, -120, 'Control');
    expect(up, name).toBeGreaterThanOrEqual(0); expect(down, name).toBeLessThanOrEqual(0);
    if (name === 'Lumens') continue; // starts at its most
    expect(slow, name).toBeGreaterThan(0); expect(slow, name).toBeLessThan(up / 4);
    expect(await steps(f, 0, -120, 'Shift'), name).toBeGreaterThan(up * 4);
    expect(await steps(f, 120, 5), `${name} to the right`).toBe(up);
  }
});

test('a drag never runs out of screen: the pointer is held', async ({ page }) => { // 3000 px to the right from a panel at the right edge of a 1440 px window
  await freshPreset(page);
  await select(page, 0); const at = page.locator('[data-section=Position] input.field[type=number]').first(); await at.evaluate((e) => e.scrollIntoView({ block: 'center' })); await settled(page);
  const b = (await at.boundingBox())!, was = +(await at.inputValue()); await page.mouse.move(b.x + 12, b.y + 8); await page.mouse.down(); await page.mouse.move(b.x + 24, b.y + 8);
  await expect.poll(() => page.evaluate(() => !!document.pointerLockElement)).toBe(true);
  await page.mouse.move(b.x + 3012, b.y + 8, { steps: 20 });
  await expect.poll(async () => +(await at.inputValue()) - was).toBeCloseTo(500, 3);
  await page.mouse.up(); await expect(page.locator('.held-value')).toBeHidden();
  await expect.poll(() => page.evaluate(() => !!document.pointerLockElement)).toBe(false);
});

test('Safari and the Mac app: the first press asks for the pointer, since they refuse it to a move; after that only a drag does', async ({ page }) => {
  await page.addInitScript(() => { const w = window as any; let has: Element | null = null; w.GestureEvent = class {}; w.asked = 0;
    const turn = (e: Element | null) => { has = e; document.dispatchEvent(new Event('pointerlockchange')); };
    Object.defineProperty(document, 'pointerLockElement', { get: () => has }); document.exitPointerLock = () => turn(null);
    Element.prototype.requestPointerLock = function () { w.asked++; setTimeout(() => turn(this)); return Promise.resolve(); }; });
  await freshPreset(page); await select(page, 0);
  const at = page.locator('[data-section=Position] input.field[type=number]').first(); await at.evaluate((e) => e.scrollIntoView({ block: 'center' })); await settled(page);
  const asked = () => page.evaluate(() => (window as any).asked), held = () => page.evaluate(() => !!document.pointerLockElement);
  await at.hover(); await page.mouse.down(); expect(await asked()).toBe(1); await expect.poll(held).toBe(true); await page.mouse.up(); expect(await held()).toBe(false); // a click lets go again
  await page.mouse.down(); await page.waitForTimeout(100); expect(await asked()).toBe(1);
  const b = (await at.boundingBox())!; await page.mouse.move(b.x + b.width / 2 + 30, b.y + b.height / 2, { steps: 5 }); expect(await asked()).toBe(2); await expect.poll(held).toBe(true);
  await page.mouse.up(); expect(await held()).toBe(false);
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
