import { test, expect, type Page } from '@playwright/test';
import { freshPreset } from './helpers';

type XY = [number, number];
const C = [3, 0, 0], R3 = Math.sqrt(3);
const at = (page: Page, p: number[]): Promise<XY> => page.evaluate((q) => {
  const { app } = (window as any).__pjx, cam = app.vp.camera, r = app.vp.pad.getBoundingClientRect(); cam.updateMatrixWorld();
  const v = cam.position.clone().set(...(q as [number, number, number])).project(cam);
  return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height];
}, p);
const move = async (page: Page, p: number[]) => { const s = await at(page, p); await page.mouse.move(s[0], s[1], { steps: 4 }); return s; };
const click = async (page: Page, p: number[]) => { const s = await move(page, p); await page.mouse.click(s[0], s[1]); };
const all = (page: Page) => page.evaluate(() => JSON.parse(JSON.stringify((window as any).__pjx.app.store.project.value.measurements)));
const angle = async (page: Page) => (await all(page)).find((m: any) => m.arc), guide = async (page: Page) => (await all(page)).find((m: any) => m.guide);
const tool = (page: Page, name: string) => page.locator('.toolbar').getByRole('radio', { name, exact: true });
// Two walls that meet at 120 degrees in C, or a curved screen of 5 m and 120 degrees, seen from above.
async function stage(page: Page, curved = false) {
  await freshPreset(page);
  await page.evaluate((curved) => { const { app, overlay } = (window as any).__pjx; overlay.value = null;
    app.store.commit('t', (d: any) => { d.projectors = []; d.seats = []; d.measurements = []; const w = d.surfaces[0]; d.surfaces = [w];
      Object.assign(w, { kind: curved ? 'curved' : 'wall', params: curved ? { radius: 5, angleDeg: 120, height: 3 } : { width: 6, height: 3 }, position: [0, 0, 0], rotation: [0, 0, 0], scale: undefined, pivot: undefined });
      if (!curved) d.surfaces.push({ ...JSON.parse(JSON.stringify(w)), id: 'w2', params: { width: 4, height: 3 }, position: [4, 0, Math.sqrt(3)], rotation: [0, -Math.PI / 3, 0] }); });
    app.actions.select([]); app.vp.setView('persp'); app.vp.frameAll(); }, curved);
  await page.waitForTimeout(500);
  await page.evaluate((curved) => { const { app } = (window as any).__pjx, c = app.vp.camera; c.position.set(0, 9, curved ? 7 : 11); app.vp.controls?.target?.set(1, 0.5, curved ? -3 : 1); c.lookAt(1, 0.5, curved ? -3 : 1); app.vp.controls?.update?.(); app.vp.invalidate(); }, curved);
  await page.waitForTimeout(400);
}
async function three(page: Page) { await tool(page, 'Angle').click(); await page.waitForTimeout(400); await click(page, C); await click(page, [-3, 0, 0]); await click(page, [5, 0, 2 * R3]); }

test('angle: three clicks give the degrees and a linked guide, in one undo step; it follows the wall', async ({ page }) => {
  await stage(page); await three(page);
  let m = await angle(page); const g = await guide(page);
  expect(m.arc.deg).toBeCloseTo(120, 3); expect(m.aAt && m.bAt && m.cAt).toBeTruthy(); expect(g.of).toBe(m.id); expect(g.dir[0]).toBeCloseTo(0.5, 4); expect(g.dir[2]).toBeCloseTo(R3 / 2, 4);
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await expect(tool(page, 'Angle')).toHaveAttribute('aria-checked', 'false');
  await page.evaluate(() => (window as any).__pjx.app.store.commit('turn', (d: any) => { const w = d.surfaces.find((x: any) => x.id === 'w2'); w.rotation = [0, -Math.PI / 2, 0]; w.position = [3, 0, 2]; }));
  await expect.poll(async () => (await angle(page)).arc.deg).toBeCloseTo(90, 3); await expect.poll(async () => (await guide(page)).dir[2]).toBeCloseTo(1, 4);
  await page.evaluate(() => { const s = (window as any).__pjx.app.store; s.undo(); s.undo(); }); expect(await all(page)).toHaveLength(0);
});

test('angle: typed degrees, corrected after; Ctrl leaves no guide; Esc starts over', async ({ page }) => {
  await stage(page); await tool(page, 'Angle').click(); await page.waitForTimeout(400);
  await click(page, C); await page.keyboard.press('Escape'); await expect(page.locator('.toolbar .hint')).toContainText('click the corner'); await expect(tool(page, 'Angle')).toHaveAttribute('aria-checked', 'true');
  const button = page.locator('.toolbar').getByRole('button', { name: 'With guide', exact: true });
  await page.keyboard.press('Control'); await expect(button).toHaveAttribute('aria-pressed', 'false');
  await click(page, C); await click(page, [-3, 0, 0]); await move(page, [4, 0, 2.5]);
  await expect(page.getByLabel('Angle (degrees)')).toBeFocused(); await page.keyboard.type('90'); await page.keyboard.press('Enter');
  expect(await all(page)).toHaveLength(1); let m = await angle(page); expect(m.arc.deg).toBeCloseTo(90, 6); expect(m.b[0]).toBeCloseTo(3, 4); expect(m.b[2]).toBeGreaterThan(0.1);
  // an arrow key turns the protractor, the same one again lets it choose
  await page.keyboard.press('ArrowRight'); await expect(tool(page, 'X')).toHaveAttribute('aria-checked', 'true'); await page.keyboard.press('ArrowRight'); await expect(tool(page, 'Auto')).toHaveAttribute('aria-checked', 'true');
});

test('angle: after the last click other degrees can be typed; the inspector opens it, and the guide follows', async ({ page }) => {
  await stage(page); await three(page);
  await page.keyboard.type('100'); await page.keyboard.press('Enter'); await expect.poll(async () => (await angle(page)).arc.deg).toBeCloseTo(100, 6);
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.select([app.store.project.value.measurements.find((m: any) => m.guide).id]); });
  const f = page.locator('.inspector').getByLabel('Measured angle'); await f.fill('90'); await f.press('Enter');
  await expect.poll(async () => (await angle(page)).arc.deg).toBeCloseTo(90, 6); await expect.poll(async () => (await guide(page)).dir[2]).toBeCloseTo(1, 4);
});

test('arc length: both ends and a point between them, on a curved screen', async ({ page }) => {
  await stage(page, true); await tool(page, 'Arc length').click(); await page.waitForTimeout(400);
  await click(page, [-2.5 * R3, 0, -2.5]); await click(page, [2.5 * R3, 0, -2.5]); await move(page, [0, 0, -5]); await expect(page.locator('.toolbar .hint')).toContainText('10.47');
  await click(page, [0, 0, -5]);
  const m = await angle(page); expect(m.arc.angle).toBeFalsy(); expect(m.arc.deg).toBeCloseTo(120, 2); expect(m.aAt && m.bAt && m.cAt).toBeTruthy();
  await page.evaluate(() => (window as any).__pjx.app.store.commit('bend', (d: any) => { d.surfaces[0].params = { radius: 5, angleDeg: 90, height: 3 }; }));
  await expect.poll(async () => (await angle(page)).arc.deg).toBeCloseTo(90, 0);
});

test.describe('on an iPad', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 1376, height: 1032 } });
  test.skip(({ browserName }) => browserName !== 'chromium', 'real touches need Chromium');
  for (const style of ['modern', 'classic']) test(`angle with two strokes, then the number pad (${style})`, async ({ page }) => {
    await page.addInitScript((s) => localStorage.setItem('pjx:defaults', JSON.stringify({ padStyle: s, units: 'mm', unitsRev: 1 })), style);
    await stage(page); await tool(page, 'Measure').tap(); await tool(page, 'Angle').tap(); await page.waitForTimeout(500);
    const cdp = await page.context().newCDPSession(page), touch = (type: string, ...p: XY[]) => cdp.send('Input.dispatchTouchEvent', { type: `touch${type}` as any, touchPoints: p.map(([x, y], id) => ({ x, y, id })) });
    const stroke = async (a: XY, b: XY, held?: () => Promise<void>) => { await touch('Start', a); for (let i = 1; i <= 6; i++) await touch('Move', [a[0] + (b[0] - a[0]) * i / 6, a[1] + (b[1] - a[1]) * i / 6]); await held?.(); await touch('End'); await page.waitForTimeout(200); };
    await stroke(await at(page, C), await at(page, [-3, 0, 0])); expect(await all(page)).toHaveLength(0);
    const end = await at(page, [5, 0, 2 * R3]); await stroke([end[0] - 70, end[1] - 20], end, async () => { await expect(page.locator('.loupe')).toContainText('120.0°'); });
    expect((await angle(page)).arc.deg).toBeCloseTo(120, 3);
    const pad = page.getByRole('group', { name: 'Degrees of the angle' }); for (const k of ['4', '5']) await pad.getByRole('button', { name: k, exact: true }).tap(); await pad.getByRole('button', { name: 'Set angle' }).tap();
    await expect.poll(async () => (await angle(page)).arc.deg).toBeCloseTo(45, 6);
  });
});
