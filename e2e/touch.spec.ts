import { expect, test, type Page } from '@playwright/test';
import { analysis, freshPreset, cubeItem, viewportCentre } from './helpers';

test.use({ hasTouch: true });

const ring = (p: Page) => p.locator('.action-ring');
// Where an item's middle is on the page.
const at = (page: Page, name: string) => page.evaluate((n) => {
  const { app } = (window as any).__pjx, p = app.store.project.value, o = [...p.projectors, ...p.surfaces].find((x: any) => x.name === n);
  const c = app.vp.camera, r = app.vp.pad.getBoundingClientRect(), v = c.position.clone().set(...o.position).project(c);
  return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height, id: o.id };
}, name);
const state = (page: Page) => page.evaluate(() => { const { app } = (window as any).__pjx; return JSON.stringify([app.store.project.value.projectors[0].position, app.vp.camera.position.toArray(), app.vp.orbit.target.toArray()]); });

test('press and hold opens the right-click actions; sliding, a second finger or a tap does not', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'real touches need Chromium');
  await freshPreset(page); await page.waitForTimeout(800);
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: 'Start' | 'Move' | 'End', ...points: number[][]) => cdp.send('Input.dispatchTouchEvent', { type: `touch${type}`, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
  const name = await page.evaluate(() => (window as any).__pjx.app.store.project.value.projectors[0].name as string);
  await page.evaluate(() => { const { app } = (window as any).__pjx, A = app.actions; A.select([app.store.project.value.projectors[0].id]); A.frameSelection(); A.select([]); });
  await page.waitForTimeout(800);
  const p = await at(page, name);

  // twice: the second time the projector is selected, so its move handles are under the finger
  for (let i = 0; i < 2; i++) {
    const was = await state(page);
    await touch('Start', [p.x, p.y]);
    await expect(ring(page).getByRole('menuitem', { name: 'View from projector' })).toBeVisible();
    await touch('Move', [p.x + 60, p.y + 40]); await touch('End');
    await page.waitForTimeout(300);
    await expect(ring(page)).toHaveCount(1);
    expect(await state(page)).toBe(was);
    expect(await page.evaluate(() => (window as any).__pjx.app.store.selection.value)).toEqual([p.id]);
    await page.keyboard.press('Escape');
  }
  await touch('Start', [p.x, p.y]); await expect(ring(page)).toHaveCount(1); await touch('End');
  await expect(page.getByRole('button', { name: 'Turn off solo' })).toHaveCount(0); // the lifted finger didn't press what is under it
  await ring(page).getByRole('menuitem', { name: 'Lock', exact: true }).tap();
  expect(await page.evaluate((id) => (window as any).__pjx.app.store.project.value.projectors.find((x: any) => x.id === id).locked, p.id)).toBe(true);

  const box = (await page.locator('.view-pad').boundingBox())!, x = box.x + 60, y = box.y + box.height - 90;
  await touch('Start', [x, y]); await touch('Move', [x + 40, y]); await page.waitForTimeout(700); await expect(ring(page)).toHaveCount(0); await touch('End');
  await touch('Start', [x, y]); await touch('Start', [x, y], [x + 120, y]); await page.waitForTimeout(700); await expect(ring(page)).toHaveCount(0); await touch('End');
  await touch('Start', [x, y]); await touch('End'); await page.waitForTimeout(700); await expect(ring(page)).toHaveCount(0);
});

// iPads in Safari: 11", an old 9.7", a 12.9", and one held upright.
for (const [width, height] of [[1194, 790], [1024, 690], [1376, 960], [820, 1106]]) test.describe(`finger-sized at ${width} × ${height}`, () => {
  test.use({ viewport: { width, height }, isMobile: true });
  test('tools are icons, every control can be hit, nothing is cut off', async ({ page }) => {
    await freshPreset(page);
    await page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.select([app.store.project.value.projectors[0].id]); });
    await expect(page.locator('.toolbar .tname:visible, .act > span:visible')).toHaveCount(0);
    const bad = await page.evaluate(() => [...document.querySelectorAll('.actionbar button, .viewbar button, .toolbar button, .toolbar input, .inspector button, .inspector input, .outliner button')].flatMap((e) => {
      const r = (e.closest('label.check') ?? e).getBoundingClientRect(), bar = e.closest('.actionbar, .viewbar, .toolbar')?.getBoundingClientRect();
      if (!r.width) return [];
      const cut = bar && (r.left < bar.left || r.right > bar.right + 1 || r.bottom > bar.bottom + 1);
      return r.height < 36 || cut ? [`${e.getAttribute('aria-label') ?? e.textContent} ${Math.round(r.width)}x${Math.round(r.height)}${cut ? ' cut off' : ''}`] : [];
    }));
    expect(bad).toEqual([]);
    const v = (await page.locator('.view-pad').boundingBox())!;
    expect(v.height).toBeGreaterThan(300); expect(v.width).toBeGreaterThan(450);
  });
});

for (const touch of [true, false]) test.describe(touch ? 'tablet' : 'mouse', () => {
  test.use({ isMobile: touch, hasTouch: touch, viewport: { width: 1194, height: 790 } });
  test(`the values on a beam are ${touch ? '75% of their size' : 'their full size'}`, async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'isMobile needs Chromium');
    await freshPreset(page);
    // letter height on screen: a label is 64 high for letters of 34
    const letters = () => page.evaluate(() => { const { app } = (window as any).__pjx, vp = app.vp, c = vp.camera; app.actions.select([app.store.project.value.projectors[0].id]); vp.invalidate();
      let t: any; vp.scene.traverse((o: any) => { t = o.userData.tags?.[0] ?? t; }); if (!t) return 0;
      const far = -t.getWorldPosition(c.position.clone()).applyMatrix4(c.matrixWorldInverse).z;
      return (t.scale.y * 34) / 64 / ((2 * Math.tan((c.fov * Math.PI) / 360) * far) / vp.pad.getBoundingClientRect().height); });
    await expect.poll(letters).toBeCloseTo(touch ? 9.75 : 13, 1);
    await page.screenshot({ path: `test-results/beam-values-${touch ? 'ipad' : 'mouse'}.png` });
  });
  test(touch ? 'dragging a handle opens no text field, so no keyboard' : 'with a mouse the box to type a value still opens', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'real touches need Chromium');
    await freshPreset(page);
    const p = await page.evaluate(() => { const { app } = (window as any).__pjx, A = app.actions; const x = app.store.project.value.projectors[0]; A.select([x.id]); A.frameSelection(); return x; });
    await page.waitForTimeout(800);
    // the X arrow's tip side, found by asking the handles themselves
    const c = await at(page, p.name);
    const grab = await page.evaluate(({ x, y }) => { const { app, handles } = (window as any).__pjx, r = app.vp.pad.getBoundingClientRect();
      for (let d = 20; d < 160; d += 4) for (let a = 0; a < 360; a += 5) { const px = x + d * Math.cos(a * Math.PI / 180), py = y + d * Math.sin(a * Math.PI / 180);
        handles.pointerHover({ x: (px - r.left) / r.width * 2 - 1, y: -(py - r.top) / r.height * 2 + 1, button: 0 }); if (handles.axis === 'X') { handles.axis = null; return { x: px, y: py }; } }
      return null; }, c);
    expect(grab).not.toBeNull();
    const g = grab!, x = () => page.evaluate(() => (window as any).__pjx.app.store.project.value.projectors[0].position[0]), was = await x();
    if (touch) {
      const cdp = await page.context().newCDPSession(page), send = (type: string, ...pts: number[][]) => cdp.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: pts.map(([px, py]) => ({ x: px, y: py, id: 0 })) });
      await send('touchStart', [g.x, g.y]); for (let i = 1; i < 9; i++) await send('touchMove', [g.x + i * 6, g.y]); await send('touchEnd');
    } else { await page.mouse.move(g.x, g.y); await page.mouse.down(); await page.mouse.move(g.x + 48, g.y, { steps: 8 }); await page.mouse.up(); }
    await page.waitForTimeout(300);
    expect(Math.abs(await x() - was)).toBeGreaterThan(0.01);
    await expect(page.locator('.type-box')).toHaveCount(touch ? 0 : 1);
    expect(await page.evaluate(() => document.activeElement?.tagName)).toBe(touch ? 'BODY' : 'INPUT');
    if (touch && process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  });
});

test('Scene list: press and hold, or right-click, opens the item\'s menu with Delete; scrolling and a tap don\'t', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'real touches need Chromium');
  await freshPreset(page);
  const cdp = await page.context().newCDPSession(page), send = (type: string, ...p: number[][]) => cdp.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: p.map(([x, y]) => ({ x, y, id: 0 })) });
  const names = () => page.evaluate(() => { const p = (window as any).__pjx.app.store.project.value; return [...p.surfaces, ...p.projectors].map((x: any) => x.name); });
  const row = (n: string) => page.locator('.tree .row', { hasText: n }), menu = page.locator('.menu-list.context'), was = await names();
  const mid = async (n: string) => { const b = (await row(n).boundingBox())!; return [b.x + 90, b.y + b.height / 2]; };
  let [x, y] = await mid('PJ 1');
  await send('touchStart', [x, y]); await send('touchEnd'); await page.waitForTimeout(600); await expect(menu).toHaveCount(0); // a tap selects
  await send('touchStart', [x, y]); await send('touchMove', [x, y + 30]); await page.waitForTimeout(600); await expect(menu).toHaveCount(0); await send('touchEnd');
  [x, y] = await mid('PJ 2');
  await send('touchStart', [x, y]); await expect(menu).toBeVisible(); await send('touchEnd'); await page.waitForTimeout(300);
  await expect(menu).toBeVisible(); await expect(row('PJ 2')).toHaveAttribute('aria-selected', 'true'); expect(await names()).toEqual(was); // the lifted finger pressed nothing
  await expect(menu.getByRole('menuitem', { name: 'Add projector' })).toHaveCount(0);
  await menu.getByRole('menuitem', { name: 'Delete' }).tap();
  expect(await names()).toEqual(was.filter((n) => n !== 'PJ 2')); await expect(menu).toHaveCount(0);
  // lock and unlock, and the menu stays on the screen beside a list on the right
  const locked = () => page.evaluate(() => !!(window as any).__pjx.app.store.project.value.projectors[0].locked);
  await row('PJ 1').click({ button: 'right' }); await menu.getByRole('menuitem', { name: 'Lock', exact: true }).click(); expect(await locked()).toBe(true);
  await row('PJ 1').click({ button: 'right' }); await expect(menu.getByRole('menuitem', { name: 'Lock', exact: true })).toHaveCount(0);
  await menu.getByRole('menuitem', { name: 'Unlock' }).click(); expect(await locked()).toBe(false);
  const size = page.viewportSize()!; await page.setViewportSize({ width: 1024, height: 1366 });
  await row('PJ 1').click({ button: 'right' }); const b = (await menu.boundingBox())!; expect(b.x + b.width).toBeLessThanOrEqual(1024); expect(b.y + b.height).toBeLessThanOrEqual(1366);
  await page.keyboard.press('Escape'); await page.locator('.view-pad').click({ position: { x: 20, y: 300 } }); await page.setViewportSize(size); await expect(menu).toHaveCount(0);
  // the mouse: a row of the selection keeps the whole selection
  await page.evaluate(() => { const { app } = (window as any).__pjx, p = app.store.project.value; app.actions.select([p.surfaces[0].id, p.projectors[0].id]); });
  await row('PJ 1').click({ button: 'right' }); await menu.getByRole('menuitem', { name: 'Delete' }).click();
  expect(await names()).toEqual([]);
});

test.describe('tablet held upright', () => {
  test.use({ viewport: { width: 820, height: 1106 }, isMobile: true });
  test('the side panel folds away, the list resizes, menus and one-button switches work', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'isMobile needs Chromium');
    await freshPreset(page);
    const box = async (q: string) => (await page.locator(q).boundingBox())!;
    const list = await box('aside.left'), tools = await box('.actionbar'), view = await box('.view-pad');
    expect(tools.width).toBeLessThan(60); expect(list.x).toBeGreaterThan(view.x + view.width - 2); expect((await box('.toolbar')).height).toBeLessThan(60); // tools at the left, panels at the right, one row of tools below

    const mids = await page.locator('.actionbar button > svg:first-child').evaluateAll((s) => s.map((x) => { const r = x.getBoundingClientRect(); return r.x + r.width / 2; }));
    expect(Math.max(...mids) - Math.min(...mids)).toBeLessThan(1.5); // one straight column of icons, the ones with a list too

    const grip = page.getByRole('separator', { name: 'Resize the list' }), g = (await grip.boundingBox())!, x = g.x + g.width / 2, y = g.y + g.height / 2;
    await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, y + 120, { steps: 4 }); await page.mouse.up();
    expect((await box('aside.left')).height).toBeCloseTo(list.height + 120, 0);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('pjx:panes')!).list)).toBeCloseTo(list.height + 120, 0);

    const side = page.getByRole('button', { name: 'Side panel handle', exact: true });
    await side.tap(); await expect(page.locator('aside.left')).toBeHidden(); await expect(page.locator('aside.right')).toBeHidden();
    await expect.poll(async () => (await box('.view-pad')).width).toBeGreaterThan(view.width + 200);
    await page.getByRole('button', { name: 'Analysis' }).tap(); await expect(page.locator('.menu-list')).toBeVisible(); await page.keyboard.press('Escape');
    await side.tap(); await page.getByRole('tab', { name: 'Add' }).tap(); await expect(page.locator('.library')).toBeVisible();

    await page.getByRole('button', { name: 'File', exact: true }).tap(); await page.getByRole('menuitem', { name: 'Export 3D' }).tap(); // its longest: fits the screen
    const menu = await box('.menu-list'); expect(menu.y).toBeGreaterThanOrEqual(8); expect(menu.y + menu.height).toBeLessThanOrEqual(1100);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Analysis' }).tap(); await page.getByRole('menuitem', { name: 'Overlap' }).tap();
    expect(await page.evaluate(() => (window as any).__pjx.app.store.project.value.settings.mode)).toBe('overlap');
    await cubeItem(page, 'Object'); await cubeItem(page, 'World');
    await page.setViewportSize({ width: 1106, height: 820 }); await expect(side).toHaveCount(0); await expect(page.locator('aside.left')).toBeVisible(); // turned: the usual layout
  });
});

for (const touch of [true, false]) test(`left and right panels fold away and stay so (${touch ? 'tablet on its side' : 'mouse'})`, async ({ browser, browserName }) => {
  test.skip(touch && browserName !== 'chromium', 'isMobile needs Chromium');
  const page = await (await browser.newContext({ viewport: { width: touch ? 1024 : 1440, height: 800 }, ...(touch ? { isMobile: true, hasTouch: true } : {}) })).newPage();
  await freshPreset(page);
  const wide = async () => (await page.locator('.view-pad').boundingBox())!.width, both = await wide();
  const left = page.getByRole('button', { name: 'Left panel handle', exact: true }), right = page.getByRole('button', { name: 'Right panel handle', exact: true });
  await left.click(); await expect(page.locator('aside.left')).toBeHidden(); await expect.poll(wide).toBeGreaterThan(both + 200); const one = await wide();
  await right.click(); await expect(page.locator('aside.right')).toBeHidden(); await expect.poll(wide).toBeGreaterThan(one + 240);
  await page.getByRole('button', { name: 'Saved views' }).click(); await expect(page.locator('.menu-list')).toBeVisible(); await page.keyboard.press('Escape'); // the bars' menus still open
  await page.reload(); await expect(left).toHaveAttribute('aria-expanded', 'false'); await expect(page.locator('aside.right')).toBeHidden();
  await page.keyboard.press('Escape');
  await page.evaluate(() => { (window as any).__pjx.app.actions.addProjector(); });
  await right.dispatchEvent('click'); await expect(page.locator('aside.right')).toBeVisible();
  await left.dispatchEvent('click'); await expect(page.locator('aside.left')).toBeVisible();
  await expect.poll(wide).toBe(both);
  await page.context().close();
});

for (const [name, side, width] of [['Left panel handle', 'left', 1194], ['Right panel handle', 'right', 1194], ['Side panel handle', 'right', 820]] as const) test(`${name}: a tap hides and shows, a drag resizes, a drag to the edge hides`, async ({ browser, browserName }) => {
  test.skip(browserName !== 'chromium', 'isMobile needs Chromium');
  const page = await (await browser.newContext({ viewport: { width, height: width === 820 ? 1106 : 790 }, isMobile: true, hasTouch: true })).newPage();
  await freshPreset(page);
  const grab = page.getByRole('button', { name }), panel = page.locator(`aside.${side}`), size = async () => (await panel.boundingBox())?.width ?? 0, was = await size();
  const inward = side === 'left' ? 1 : -1, edge = side === 'left' ? 0 : width;
  const drag = async (by: number) => { const b = (await grab.boundingBox())!, x = b.x + b.width / 2, y = b.y + b.height / 2; await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + by * inward, y, { steps: 5 }); await page.mouse.up(); };
  await grab.tap(); await expect(panel).toBeHidden();
  const b = (await grab.boundingBox())!; expect(b.x).toBeGreaterThanOrEqual(0); expect(b.x + b.width).toBeLessThanOrEqual(width); expect(Math.abs(b.x + b.width / 2 - edge)).toBeLessThan(20); // whole and at the edge
  await grab.tap(); await expect(panel).toBeVisible(); expect(await size()).toBe(was);
  await drag(40); expect(await size()).toBeCloseTo(was + 40, 0); await expect(panel).toBeVisible();
  await drag(-width); await expect(panel).toBeHidden();
  await drag(260); await expect(panel).toBeVisible(); expect(Math.abs(await size() - 260)).toBeLessThan(20);
  await page.context().close();
});

test('a tablet on its side: the analysis modes are a list, the view bar one row', async ({ browser, browserName }) => {
  test.skip(browserName !== 'chromium', 'isMobile needs Chromium');
  const page = await (await browser.newContext({ viewport: { width: 1180, height: 790 }, isMobile: true, hasTouch: true })).newPage();
  await freshPreset(page);
  expect((await page.locator('.viewbar').boundingBox())!.height).toBeLessThan(60);
  await page.getByRole('button', { name: 'Analysis' }).tap(); await page.getByRole('menuitem', { name: 'Overlap' }).tap();
  expect(await page.evaluate(() => (window as any).__pjx.app.store.project.value.settings.mode)).toBe('overlap');
  await expect(page.getByRole('button', { name: 'Analysis' })).toContainText('Overlap');
  await page.context().close();
});

// Edgar, 2026-12-29: more air between the buttons on the iPad, the tools under the view in the middle there; the mouse layout stays as it was.
for (const [width, height, touch] of [[1690, 1230, true], [1376, 960, true], [820, 1106, true], [1440, 900, false], [1920, 1080, false]] as const) test(`bars at ${width} × ${height}: ${touch ? 'air between the buttons, the bottom one centred' : 'with a mouse as before, tools at the left'}`, async ({ browser, browserName }) => {
  test.skip(touch && browserName !== 'chromium', 'isMobile needs Chromium');
  const page = await (await browser.newContext({ viewport: { width, height }, isMobile: touch, hasTouch: touch })).newPage();
  await freshPreset(page);
  const [off, view, tools] = await page.evaluate(() => { const box = (q: string) => [...document.querySelectorAll(q)].map((x) => x.getBoundingClientRect());
    const bar = box('.toolbar')[0], seg = box('.toolbar > .seg'), gap = (q: string) => { const [a, b] = box(q); return b.left - a.right; };
    return [(seg[0].left + seg.at(-1)!.right) / 2 - (bar.left + bar.right) / 2, gap('.viewbar [aria-label=Show] > button'), gap('.toolbar [role=radio]')]; });
  if (touch) expect(Math.abs(off)).toBeLessThan(2); else { expect(off).toBeLessThan(-50); expect(tools).toBeLessThan(3); }
  if (touch) { expect(view).toBeGreaterThan(4); expect(tools).toBeGreaterThan(4); for (const b of ['.viewbar', '.toolbar']) expect((await page.locator(b).boundingBox())!.height, b).toBeLessThan(60); }
  if (width === 1920) expect((await page.locator('.viewbar').boundingBox())!.height).toBeLessThan(60); // one row, with Ruler
  await page.context().close();
});

test('a big tablet held upright, zoomed out: the list and the inspector still share the right column', async ({ browser, browserName }) => {
  test.skip(browserName !== 'chromium', 'isMobile needs Chromium');
  const page = await (await browser.newContext({ viewport: { width: 1376, height: 1782 }, isMobile: true, hasTouch: true })).newPage(); // a 13" iPad with Safari at 75 %
  await freshPreset(page);
  const box = async (q: string) => (await page.locator(q).boundingBox())!, list = await box('aside.left'), insp = await box('aside.right');
  expect(list.x).toBe(insp.x); expect(insp.y).toBeGreaterThanOrEqual(list.y + list.height); expect(insp.x + insp.width).toBe(1376);
  const bar = page.locator('.splitter.list'), b = (await bar.boundingBox())!, x = b.x + b.width / 2, y = b.y + b.height / 2;
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, y - 120, { steps: 4 }); await page.mouse.up();
  expect((await box('aside.left')).height).toBeCloseTo(list.height - 120, 0); expect((await box('aside.right')).height).toBeCloseTo(insp.height + 120, 0);
  await page.context().close();
});

test.describe('seat view', () => {
  test.use({ viewport: { width: 1194, height: 790 }, isMobile: true });
  test('a joystick at the bottom left turns the view, faster the further it is pushed', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'real touches need Chromium');
    await freshPreset(page);
    const stick = page.getByRole('button', { name: 'Look around' }), look = () => page.evaluate(() => { const c = (window as any).__pjx.app.vp.camera; return c.getWorldDirection(c.position.clone()).toArray() as number[]; });
    await expect(stick).toHaveCount(0);
    await page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.addSeat(); app.vp.setView({ seat: app.store.project.value.seats[0].id }); });
    await page.waitForTimeout(300);
    const view = (await page.locator('.viewport').boundingBox())!, b = (await stick.boundingBox())!, legend = (await page.locator('.legend').boundingBox())!;
    expect(b.x).toBeLessThan(view.x + 20); expect(view.y + view.height - b.y - b.height).toBeLessThan(90);
    expect(legend.x > b.x + b.width || legend.y >= b.y + b.height).toBe(true); // never under the legend
    const cdp = await page.context().newCDPSession(page), x = b.x + b.width / 2, y = b.y + b.height / 2;
    const touch = (type: string, ...p: number[]) => cdp.send('Input.dispatchTouchEvent', { type: `touch${type}` as 'touchStart', touchPoints: p.length ? [{ x: p[0], y: p[1] }] : [] });
    const pushed = () => page.evaluate(() => ({ ...(window as any).__pjx.stick }));
    const was = await look();
    await touch('Start', x, y); await touch('Move', x + 12, y - 8); const little = await pushed();
    await touch('Move', x + 200, y - 120); const far = await pushed(); // past the ring: full speed, no more
    expect(little.x).toBeGreaterThan(0.1); expect(far.x).toBeGreaterThan(little.x); expect(Math.hypot(far.x, far.y)).toBeCloseTo(1, 3);
    await page.waitForTimeout(700); await expect(ring(page)).toHaveCount(0); // longer than press and hold: no menu
    await touch('End'); await page.waitForTimeout(100); const now = await look();
    expect(now[1]).toBeGreaterThan(was[1] + 0.05); // looks up
    expect(Math.hypot(now[0] - was[0], now[2] - was[2])).toBeGreaterThan(0.05);
    await page.waitForTimeout(300); expect(await look()).toEqual(now); // letting go stops it
    await touch('Start', x, y); await touch('Move', x + 30, y); // the view closed under the finger
    await page.evaluate(() => (window as any).__pjx.app.vp.setView('persp')); await expect(stick).toHaveCount(0); expect(await pushed()).toEqual({ x: 0, y: 0 });
    await touch('End');
  });
});

for (const touch of [true, false]) test.describe(touch ? 'finger' : 'mouse', () => {
  test.use({ hasTouch: touch });
  test('fields and buttons of one row have the same height and line up', async ({ page }) => {
    const even = async (row: string, items: string) => { // top and bottom of each, in whole pixels
      const at = await page.locator(row).evaluate((e, s) => [...e.querySelectorAll(s)].map((x) => { const r = x.getBoundingClientRect(); return `${Math.round(r.top)} ${Math.round(r.bottom)}`; }), items);
      expect(at.length).toBeGreaterThan(1); expect(new Set(at).size, `${row}: ${at.join(', ')}`).toBe(1);
    };
    await page.goto('/'); await even('.home-head', '.home-search, .home-view');
    await freshPreset(page);
    await page.evaluate(() => { (window as any).__pjx.app.store.commit('x', (d: any) => { d.settings.mode = 'brightness'; }); });
    await page.locator('.legend').getByRole('button', { name: 'Scale' }).click();
    await even('.scale-range', '.btn, .field'); await even('.ambient', '.field');
  });
});

test('the zoom slider by the cube: up is closer, it follows the wheel, and works in ISO', async ({ page }) => {
  await freshPreset(page); const cam = () => page.evaluate(() => { const vp = (window as any).__pjx.app.vp; return { pos: vp.camera.position.toArray() as number[], target: vp.orbit.target.toArray() as number[] }; });
  const slider = page.getByRole('slider', { name: 'Zoom' }), at = () => slider.evaluate((e: HTMLInputElement) => +e.value), c = await viewportCentre(page);
  const away = async () => { const v = await cam(); return Math.hypot(...v.pos.map((p, i) => p - v.target[i])); };
  await slider.fill('-0.5'); await expect.poll(away).toBeCloseTo(10 ** 0.5, 1);
  await slider.fill('-2'); await expect.poll(away).toBeCloseTo(100, 0);
  await page.mouse.move(c.x, c.y); for (let i = 0; i < 5; i++) await page.mouse.wheel(0, -100);
  await expect.poll(at).toBeGreaterThan(-1.95);
  await cubeItem(page, 'ISO');
  const zoom = () => page.evaluate(() => (window as any).__pjx.app.vp.camera.zoom), z = await zoom(), v = await at();
  await slider.fill((v + 0.4).toFixed(2)); await expect.poll(zoom).toBeGreaterThan(z * 2);
});

test('pressed and slid, zoom and speed in the rail pop out a slider of three quarters of the view, gone when let go', async ({ page }) => {
  await freshPreset(page); const cdp = await page.context().newCDPSession(page), cube = page.getByRole('group', { name: 'View cube' }), big = page.locator('.slide-big');
  const touch = (type: string, x = 0, y = 0) => cdp.send('Input.dispatchTouchEvent', { type: `touch${type}` as 'touchStart', touchPoints: type === 'End' ? [] : [{ x, y }] });
  const view = (await page.locator('.viewport-wrap').boundingBox())!;
  for (const [name, from, range] of [['Zoom', '-1.5', 3.6], ['Orbit and pan speed', '1', 1.9]] as const) {
    const slider = page.getByRole('slider', { name, exact: true }), at = () => slider.evaluate((e: HTMLInputElement) => +e.value);
    await slider.fill(from); await expect(big).toHaveCount(0);
    const b = (await slider.boundingBox())!, x = b.x + b.width / 2, y = b.y + b.height / 2; await touch('Start', x, y); await page.waitForTimeout(300);
    const s = (await big.boundingBox())!; expect(s.height / view.height).toBeCloseTo(0.75, 2); expect(s.x + s.width).toBeLessThan(b.x); expect(s.y).toBeGreaterThanOrEqual(view.y); expect(s.y + s.height).toBeLessThanOrEqual(view.y + view.height);
    expect(await at()).toBeCloseTo(+from, 1); // pressing alone changes nothing
    await touch('Move', x, y - 80); await expect.poll(async () => Math.abs(await at() - +from - 80 / (s.height - 62) * range)).toBeLessThan(0.08);
    await touch('End'); await expect(big).toHaveCount(0);
  }
  expect(await page.evaluate(() => (window as any).__pjx.app.vp.orbit.panSpeed)).toBeGreaterThan(1);
  await expect(cube.getByRole('button', { name: 'Frame selection' })).toBeDisabled(); await expect(cube.getByRole('button', { name: 'Zoom in' })).toHaveCount(0); await expect(cube.getByRole('radio', { name: 'World', exact: true })).toHaveCount(0); // the mouse's controls are not there
  await analysis(page, 'Brightness'); // the rail keeps clear of the legend
  for (const [width, height] of [[1690, 1230], [1194, 834], [834, 1194]]) { await page.setViewportSize({ width, height });
    await expect.poll(async () => { const r = (await page.locator('.cube-rail').boundingBox())!, l = (await page.locator('.legend').boundingBox())!; return l.y - r.y - r.height; }, `${width} wide`).toBeGreaterThan(0); }
});

test('Select several: taps add items in the view and the Scene list, a second tap lets go, then they move together', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'real touches need Chromium');
  await page.setViewportSize({ width: 1690, height: 1230 });
  await freshPreset(page); await page.waitForTimeout(800);
  const cdp = await page.context().newCDPSession(page), touch = (type: 'Start' | 'Move' | 'End', ...points: number[][]) => cdp.send('Input.dispatchTouchEvent', { type: `touch${type}`, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
  // a truss with a projector on each side of it, well apart on screen
  const ids = await page.evaluate(() => {
    const { app } = (window as any).__pjx, A = app.actions; A.addSurface('truss-line');
    const p = app.store.project.value, [a, b] = p.projectors, s = p.surfaces.at(-1);
    app.store.commit('set', (d: any) => { d.projectors = d.projectors.slice(0, 2); d.surfaces = d.surfaces.slice(-1); d.surfaces[0].position = [0, 0, 0]; delete d.surfaces[0].parentId; d.projectors[0].position = [-3, 1, 5]; d.projectors[1].position = [3, 1, 5]; for (const x of d.projectors) delete x.parentId; });
    app.vp.applyView({ id: 'v', name: 'v', kind: 'persp', position: [0, 6, 16], target: [0, 1, 2], up: [0, 1, 0], zoom: 1, mode: 'coverage' }); A.select([]);
    return [s.id, a.id, b.id];
  });
  await page.waitForTimeout(500);
  const spot = (i: number) => page.evaluate(([id]) => {
    const { app } = (window as any).__pjx, p = app.store.project.value, o = [...p.projectors, ...p.surfaces].find((x: any) => x.id === id), c = app.vp.camera, r = app.vp.pad.getBoundingClientRect();
    const v = c.position.clone().set(o.position[0], o.position[1], o.position[2]).project(c);
    return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height];
  }, [ids[i]]);
  const tap = async (i: number) => { const p = await spot(i); await page.touchscreen.tap(p[0], p[1]); await page.waitForTimeout(400); };
  const picked = () => page.evaluate(() => (window as any).__pjx.app.store.selection.value), handles = () => page.evaluate(() => !!(window as any).__pjx.app.handles?.object);
  const button = page.getByRole('button', { name: 'Select several' });

  await tap(1); await tap(2); expect(await picked()).toEqual([ids[2]]); // without it a tap still replaces
  await tap(1); await button.tap(); await expect(button).toHaveAttribute('aria-pressed', 'true');
  await tap(0); await tap(2); expect(await picked()).toEqual([ids[1], ids[0], ids[2]]);
  await tap(1); expect(await picked()).toEqual([ids[0], ids[2]]); // lets go
  const [x, y] = await spot(1), pad = (await page.locator('.view-pad').boundingBox())!;
  await page.touchscreen.tap(pad.x + 40, pad.y + pad.height - 60); await page.waitForTimeout(400); expect(await picked()).toEqual([ids[0], ids[2]]); // beside everything
  await touch('Start', [x, y]); await touch('Move', [x + 30, y]); await touch('Move', [x + 60, y]); await touch('End'); expect(await picked()).toEqual([ids[0], ids[2]]); // a drag turns the view
  const q = await spot(1); await touch('Start', q); await touch('Start', q, [q[0] + 90, q[1]]); await touch('End'); await page.waitForTimeout(400); expect(await picked()).toEqual([ids[0], ids[2]]); // two fingers
  await touch('Start', await spot(1)); await expect(ring(page)).toHaveCount(1); await touch('End'); expect(await picked()).toEqual([ids[0], ids[2], ids[1]]); // hold: the menu, for all of them
  await page.locator('.action-ring').waitFor(); await page.evaluate(() => (window as any).__pjx.app.actions.select((window as any).__pjx.app.store.selection.value.slice(0, 2)));
  await page.touchscreen.tap(pad.x + 40, pad.y + pad.height - 60); await expect(ring(page)).toHaveCount(0); expect(await picked()).toEqual([ids[0], ids[2]]);
  const name = await page.evaluate((id) => (window as any).__pjx.app.store.project.value.projectors.find((p: any) => p.id === id).name, ids[1]);
  const row = page.locator('.tree .row-main').filter({ hasText: name }); await row.tap(); expect(await picked()).toEqual([ids[0], ids[2], ids[1]]);
  await row.tap(); await page.waitForTimeout(400); await row.tap(); expect(await picked()).toEqual([ids[0], ids[2], ids[1]]);

  await button.tap(); await expect(button).toHaveAttribute('aria-pressed', 'false'); expect(await picked()).toHaveLength(3);
  await page.waitForTimeout(500);
  // the handles stand in the middle of the three: drag the upward arrow
  const where = () => page.evaluate((ids) => { const p = (window as any).__pjx.app.store.project.value; return ids.map((id: string) => [...p.projectors, ...p.surfaces].find((x: any) => x.id === id).position); }, ids);
  const was = await where(), grip = await page.evaluate((ids) => {
    const { app } = (window as any).__pjx, c = app.vp.camera, r = app.vp.pad.getBoundingClientRect(), p = app.store.project.value;
    const m = ids.map((id: string) => app.pivotOf?.(id) ?? [...p.projectors, ...p.surfaces].find((x: any) => x.id === id).position).reduce((a: number[], b: number[]) => a.map((v, i) => v + b[i] / 3), [0, 0, 0]);
    const to = (y: number) => { const v = c.position.clone().set(m[0], m[1] + y, m[2]).project(c); return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height]; };
    return [to(0), to(1)];
  }, ids);
  const up = grip[1][1] - grip[0][1] < 0 ? -1 : 1, gx = grip[0][0], gy = grip[0][1] + up * 60;
  await page.evaluate(() => { const { app } = (window as any).__pjx, L: any[] = (window as any).LOG = [], h: any = (() => { let r: any; app.vp.scene.traverse((o: any) => { if (o.isTransformControlsRoot) r = o.controls; }); return r; })(), t0 = performance.now(); const at = () => Math.round(performance.now() - t0);
    for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) window.addEventListener(t, (e: any) => { const was = h.axis; L.push([at(), t, Math.round(e.clientX), Math.round(e.clientY), e.isTrusted, e.isPrimary, was, h.dragging, e.target.className]); setTimeout(() => L.push([at(), 'after ' + t, h.axis, h.dragging, h.mode, !!h.object, h.enabled]), 0); }, true);
    const f = () => { L.push([at(), 'frame']); requestAnimationFrame(f); }; requestAnimationFrame(f); });
  const T: number[] = [], w0 = Date.now(); await touch('Start', [gx, gy]); T.push(Date.now() - w0); for (let i = 1; i <= 6; i++) { await touch('Move', [gx, gy + up * i * 12]); T.push(Date.now() - w0); } await touch('End'); T.push(Date.now() - w0);
  console.log('DIAG', JSON.stringify({ grip, up, gx, gy, T, ring: await page.locator('.action-ring').count(), log: await page.evaluate(() => (window as any).LOG) })); await page.screenshot({ path: 'test-results/diag.png' });
  const now = await where(), d = now.map((n: number[], i: number) => n.map((v, k) => +(v - was[i][k]).toFixed(4)));
  expect(d[0][1]).toBeGreaterThan(0.1); expect(d[1]).toEqual(d[0]); expect(d[2]).toEqual(d[0]);
  await page.keyboard.press('Control+z'); expect(await where()).toEqual(was); // one step back
});

test('without a touch screen there is no Select several button', async ({ browser }) => {
  const page = await (await browser.newContext({ hasTouch: false })).newPage(); await freshPreset(page);
  await expect(page.getByLabel('What clicks select')).toBeVisible(); await expect(page.getByRole('button', { name: 'Select several' })).toHaveCount(0);
});
