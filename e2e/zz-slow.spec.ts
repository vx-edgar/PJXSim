import { expect, test, type Page } from '@playwright/test';
import { freshPreset } from './helpers';

test.use({ hasTouch: true, isMobile: true, viewport: { width: 1376, height: 1032 } });
test.skip(({ browserName }) => browserName !== 'chromium', 'real touches need Chromium');
type XY = [number, number];

// One 6 x 3 m wall, seen whole.
async function stage(page: Page, padStyle = 'modern') {
  await page.addInitScript((s) => localStorage.setItem('pjx:defaults', JSON.stringify({ padStyle: s, units: 'mm', unitsRev: 1 })), padStyle);
  await freshPreset(page);
  await page.evaluate(() => { const { app, overlay } = (window as any).__pjx; overlay.value = null;
    app.store.commit('t', (d: any) => { d.projectors = []; d.seats = []; d.surfaces = d.surfaces.slice(0, 1); Object.assign(d.surfaces[0], { kind: 'wall', params: { width: 6, height: 3 }, position: [0, 0, 0], rotation: [0, 0, 0], scale: undefined, pivot: undefined }); });
    app.actions.select([]); app.vp.setView('persp'); app.vp.frameAll(); });
  await page.waitForTimeout(700);
  const b = await page.evaluate(() => { const { app, THREE } = (window as any).__pjx, b = new THREE.Box3().setFromObject(app.vp.sync.surfaceRoots()[0]); return { min: b.min.toArray(), max: b.max.toArray() }; });
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: 'Start' | 'Move' | 'End', ...points: XY[]) => cdp.send('Input.dispatchTouchEvent', { type: `touch${type}`, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
  return { b, touch, async stroke(from: XY, to: XY, held?: () => Promise<void>) {
    await touch('Start', from); for (let i = 1; i <= 6; i++) await touch('Move', [from[0] + (to[0] - from[0]) * i / 6, from[1] + (to[1] - from[1]) * i / 6]);
    await held?.(); await touch('End');
  } };
}
const at = (page: Page, p: number[]): Promise<XY> => page.evaluate((q) => {
  const { app } = (window as any).__pjx, cam = app.vp.camera, r = app.vp.pad.getBoundingClientRect(); cam.updateMatrixWorld();
  const v = cam.position.clone().set(...(q as [number, number, number])).project(cam);
  return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height];
}, p);
const lines = (page: Page) => page.evaluate(() => JSON.parse(JSON.stringify((window as any).__pjx.app.store.project.value.measurements)));
const camera = (page: Page) => page.evaluate(() => (window as any).__pjx.app.vp.camera.position.toArray().map((v: number) => +v.toFixed(4)).join());
const tool = (page: Page, name: string) => page.locator('.toolbar').getByRole('radio', { name, exact: true });
const near = ([x, y]: XY, dx: number, dy: number): XY => [x + dx, y + dy];

test('press, slide, lift measures from corner to corner; the magnifier shows it, the view stands still, and a grip corrects an end', async ({ page }) => {
  const { b, stroke } = await stage(page), [x0, y0] = b.min, [x1, y1, z] = b.max;
  await tool(page, 'Measure').tap(); await page.waitForTimeout(300);
  const was = await camera(page), left = await at(page, [x0, y1, z]), right = await at(page, [x1, y1, z]);
  await stroke(near(left, 12, 9), near(right, -11, 10), async () => { await expect(page.locator('.loupe')).toContainText('Corner'); await expect(page.locator('.loupe')).toContainText('6000 mm'); });
  await expect(page.locator('.loupe')).toHaveCount(0);
  let [m] = await lines(page);
  expect(Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1])).toBeCloseTo(6, 3); expect(m.aAt && m.bAt).toBeTruthy(); expect(await camera(page)).toBe(was);
  await expect(page.locator('.grip-end')).toHaveCount(2);
  const foot = await at(page, [x1, y0, z]);
  await stroke(near(right, 14, -10), near(foot, 2, -20)); // not taken at its middle: the end keeps its distance to the finger
  const all = await lines(page); [m] = all; expect(all).toHaveLength(1);
  expect(m.b[1]).toBeCloseTo(y0, 3); expect(m.a[1]).toBeCloseTo(y1, 3);
  await page.getByRole('button', { name: 'Undo', exact: true }).tap(); expect((await lines(page))[0].b[1]).toBeCloseTo(y1, 3); // one step
});

test('two taps measure too; a pinch leaves no point and moves the view; pressed again Measure gives one finger the view', async ({ page }) => {
  const { b, touch, stroke } = await stage(page), [x0, y0] = b.min, [x1, y1, z] = b.max;
  await tool(page, 'Measure').tap(); await page.waitForTimeout(300);
  const p = await at(page, [x0, y0, z]), q = await at(page, [x0, y1, z]), mid = await at(page, [(x0 + x1) / 2, (y0 + y1) / 2, z]);
  await page.touchscreen.tap(...p); await expect(page.locator('.first-point')).toBeVisible(); await page.touchscreen.tap(...q);
  expect(await lines(page)).toHaveLength(1); await expect(page.locator('.first-point')).toHaveCount(0);
  const was = await camera(page);
  await touch('Start', mid); await touch('Move', near(mid, 20, 0)); await touch('Start', near(mid, 20, 0), near(mid, 160, 0)); for (let i = 1; i < 5; i++) await touch('Move', near(mid, 20 - 15 * i, 0), near(mid, 160 + 15 * i, 0)); await touch('End');
  await page.waitForTimeout(200); expect(await camera(page)).not.toBe(was); expect(await lines(page)).toHaveLength(1);
  await expect(page.locator('.loupe, .first-point')).toHaveCount(0);
  await tool(page, 'Measure').tap(); await expect(tool(page, 'Measure')).toHaveAttribute('aria-checked', 'false');
  const before = await camera(page); await stroke([300, 800], [420, 820]); expect(await camera(page)).not.toBe(before); expect(await lines(page)).toHaveLength(1);
});

for (const look of ['modern', 'classic']) test(`a guide pulled from an edge gets its distance from the number pad (${look})`, async ({ page }) => {
  const { b, stroke } = await stage(page, look), [x0, y0] = b.min, z = b.max[2];
  await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await page.evaluate(() => { const w = window as any; w.log = []; for (const n of ['touchstart','touchend','touchcancel','pointerdown','pointerup','pointercancel','click','contextmenu']) addEventListener(n, (e: any) => w.log.push([n, Math.round(performance.now()), (e.target.className?.baseVal ?? e.target.className)?.slice?.(0,20), e.target.textContent?.slice(0, 5), e.defaultPrevented]), true);
    new MutationObserver(() => { const o = document.querySelector('.number-pad output')?.textContent; if (o !== w.last) { w.last = o; w.log.push(['OUT', Math.round(performance.now()), o]); } }).observe(document.body, { subtree: true, childList: true, characterData: true }); });
  await tool(page, 'Tape').tap(); await page.waitForTimeout(400);
  await stroke(near(await at(page, [x0 + 0.02, y0, z]), 0, -21), await at(page, [x0 + 1.4, y0 + 0.6, z])); // near a corner: the edge under the finger wins
  const pad = page.getByRole('group', { name: 'Length of the guide' }); await expect(pad).toBeVisible({ timeout: 40000 });
  for (const k of ['2', '5', '9', '0']) await pad.getByRole('button', { name: k, exact: true }).tap();
  await pad.getByRole('button', { name: 'Delete the last digit' }).tap(); await pad.getByRole('button', { name: 'Delete the last digit' }).tap();
  for (const k of ['0', '0']) await pad.getByRole('button', { name: k, exact: true }).tap();
  await page.waitForTimeout(5000); console.log((await page.evaluate(() => (window as any).log)).map((x: any) => x.join(' ')).join('\n'));
  await expect(pad.getByLabel('Length', { exact: true })).toHaveText('2500');
  const missing = await page.evaluate(() => { const { helpFor } = (window as any).__pjx; return [...document.querySelectorAll('.number-pad button, .toolbar button')].filter((e) => e.getClientRects().length && !helpFor(e)?.known).map((e) => e.getAttribute('aria-label')); });
  expect(missing).toEqual([]);
  await pad.getByRole('button', { name: 'Set length' }).tap(); await expect(pad).toHaveCount(0);
  const [g] = await lines(page); expect(g.guide).toBe('line'); expect(g.b[0] - g.a[0]).toBeCloseTo(2.5, 4); expect(g.b[1]).toBeCloseTo(g.a[1], 4);
  await expect(page.locator('.grip-end')).toHaveCount(1); // its own end only: the other is on the edge
});

test('the Pencil draws while the hand rests on the glass', async ({ page }) => {
  const { b } = await stage(page), [x0] = b.min, [x1, y1, z] = b.max;
  await tool(page, 'Measure').tap(); await page.waitForTimeout(300);
  const p = await at(page, [x0, y1, z]), q = await at(page, [x1, y1, z]), was = await camera(page);
  await page.evaluate(([p, q]) => {
    const pad = (window as any).__pjx.app.vp.pad as HTMLElement; pad.setPointerCapture = pad.releasePointerCapture = () => {};
    const send = (type: string, pointerType: string, pointerId: number, [clientX, clientY]: number[], isPrimary = true) => pad.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType, pointerId, clientX, clientY, isPrimary, button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerup' ? 0 : 1 }));
    send('pointerdown', 'pen', 7, p); send('pointermove', 'pen', 7, [(p[0] + q[0]) / 2, p[1]]);
    send('pointerdown', 'touch', 8, [900, 900]); send('pointermove', 'touch', 8, [930, 930]);
    send('pointermove', 'pen', 7, q); send('pointerup', 'pen', 7, q); send('pointerup', 'touch', 8, [930, 930]);
  }, [p, q]);
  const all = await lines(page); expect(all).toHaveLength(1); expect(all[0].b[0] - all[0].a[0]).toBeCloseTo(6, 3); expect(await camera(page)).toBe(was);
});
