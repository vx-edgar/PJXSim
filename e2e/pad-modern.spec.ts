import { test, expect, type Page } from '@playwright/test';
import { freshPreset, settingsRow, listsOpen } from './helpers';

test.use({ hasTouch: true, isMobile: true, viewport: { width: 1376, height: 1032 }, storageState: { cookies: [], origins: [] } }); // nothing kept: what a new iPad gets
const missing = (page: Page) => page.evaluate(() => {
  const { controlName, helpFor } = (window as any).__pjx;
  return [...document.querySelectorAll('[data-help],button,select,input,textarea,label.f,label.check,[role=menuitem],[role=tab],[role=radio],[role=slider]')]
    .filter((e) => e.getClientRects().length && !helpFor(e)?.known).map((e) => controlName(e).id ?? controlName(e).name);
});
const first = (page: Page) => page.evaluate(() => { const p = (window as any).__pjx.app.store.project.value.projectors[0]; return { throwRatio: p.throwRatio, shiftV: p.shiftV, pan: p.pan, max: p.limits.throwMax }; });
const modern = (page: Page) => page.evaluate(() => { const { app, overlay } = (window as any).__pjx; overlay.value = null; app.actions.select([app.store.project.value.projectors[0].id]); });
const slide = async (page: Page, by: number) => { const r = (await page.locator('.ring').boundingBox())!, x = r.x + r.width / 2, y = r.y + 30; await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x - by, y, { steps: 4 }); await page.mouse.up(); };

test('Modern on a tablet: the default there, also when the desktop is on Classic; every control has help, the menus reach Settings and Classic comes back', async ({ page }) => {
  await page.addInitScript(() => { if (!localStorage.getItem('pjx:defaults')) localStorage.setItem('pjx:defaults', JSON.stringify({ windowStyle: 'classic' })); }); // the desktop's choice leaves the tablet alone
  await freshPreset(page);
  await expect(page.locator('.app.modern.ipad')).toBeVisible(); expect(await missing(page)).toEqual([]);
  await modern(page); await expect(page.locator('.lens-ring')).toBeVisible(); expect(await missing(page)).toEqual([]);
  expect((await page.locator('.viewport canvas').boundingBox())!.width).toBe(1376); // the stage fills the screen
  const tools = page.getByRole('toolbar', { name: 'Tools' });
  for (const name of ['Project', 'Analysis', '3D', 'Show', 'Arrange']) {
    const b = tools.getByRole('button', { name, exact: true }); await b.tap(); await expect(b).toHaveAttribute('aria-expanded', 'true');
    expect(await missing(page), name).toEqual([]);
    const list = (await page.locator('.mtools .menu-list').boundingBox())!; expect(list.y + list.height, name).toBeLessThanOrEqual(1032); expect(list.x + list.width, name).toBeLessThanOrEqual(1376);
    await page.keyboard.press('Escape');
  }
  await page.getByRole('tab', { name: 'Assets' }).tap(); expect(await missing(page)).toEqual([]);
  const things = () => page.evaluate(() => (window as any).__pjx.app.store.project.value.surfaces.length), was = await things();
  await page.locator('.tiles').getByRole('button', { name: 'Surface', exact: true }).tap(); await page.getByRole('group', { name: 'Surface', exact: true }).getByRole('button').first().tap();
  expect(await things()).toBe(was + 1);
  await tools.getByRole('button', { name: 'Project', exact: true }).tap(); await page.getByRole('menuitem', { name: 'Settings' }).tap();
  await settingsRow(page, 'Window style'); await page.getByRole('radio', { name: 'Classic' }).tap();
  await expect(page.locator('.modern')).toHaveCount(0);
});

test('the lens ring zooms, stops where the lens stops, is one undo step, and leaves a locked aim alone', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('pjx:defaults', JSON.stringify({ padStyle: 'modern' })));
  await freshPreset(page); await modern(page);
  const was = await first(page);
  await page.getByRole('tab', { name: 'Shift V' }).tap(); await slide(page, 90);
  expect((await first(page)).shiftV).toBeCloseTo(was.shiftV + 10, 0);
  await page.getByRole('button', { name: 'Undo', exact: true }).tap(); expect((await first(page)).shiftV).toBeCloseTo(was.shiftV, 5);
  await page.getByRole('tab', { name: 'Zoom' }).tap(); for (let i = 0; i < 12 && (await first(page)).throwRatio < was.max; i++) await slide(page, 230);
  expect((await first(page)).throwRatio).toBeCloseTo(was.max, 5);
  // two taps put a value back, two quick slides or one tap don't
  const shiftV = page.getByRole('tab', { name: 'Shift V' }); await shiftV.tap(); await slide(page, 90); const moved = (await first(page)).shiftV; expect(moved).not.toBe(0);
  await page.waitForTimeout(450); await shiftV.tap(); expect((await first(page)).shiftV).toBe(moved);
  await page.locator('.ring').evaluate((el) => { for (let i = 0; i < 2; i++) for (const [type, x] of [['pointerdown', 500], ['pointermove', 460], ['pointerup', 460]] as const) el.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: 'touch', clientX: x, clientY: 500 })); });
  expect((await first(page)).shiftV).not.toBe(0);
  await page.waitForTimeout(450); // both taps in one go: a slow machine needs more than the 0.4 s of a double tap between two real ones
  await shiftV.evaluate((el) => { for (let i = 0; i < 2; i++) for (const type of ['pointerdown', 'pointerup']) el.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: 'touch' })); });
  await expect.poll(async () => (await first(page)).shiftV).toBe(0);
  await page.evaluate(() => (window as any).__pjx.app.store.commit('Lock', (d: any) => { d.projectors[0].aimLock = [0, 1, 0]; }));
  await expect(page.getByRole('tab', { name: 'Pan' })).toBeDisabled();
});

test('the screen follows the selection: its own buttons, the inspector and the tools come and go, and all step back under a finger', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('pjx:defaults', JSON.stringify({ padStyle: 'modern' })));
  await freshPreset(page); await page.evaluate(() => { (window as any).__pjx.overlay.value = null; });
  const pick = (f: string) => page.evaluate((f) => { const { app } = (window as any).__pjx, p = app.store.project.value; app.actions.select(f === 'none' ? [] : f === 'two' ? p.projectors.slice(0, 2).map((x: any) => x.id) : [p[f][0].id]); }, f);
  const bar = page.getByRole('group', { name: 'For the selection' }), can = (name: string) => bar.getByRole('button', { name, exact: true }), inspector = page.getByRole('region', { name: 'Inspector' }), move = page.locator('.toolbar').getByRole('radio', { name: 'Move', exact: true });
  await pick('none'); await expect(bar).toHaveCount(0); await expect(inspector).toBeHidden(); await expect(move).toBeHidden();
  await pick('projectors'); await expect(can('Solo')).toBeVisible(); await expect(inspector).toBeVisible(); await expect(move).toBeVisible(); expect(await missing(page)).toEqual([]);
  await pick('surfaces'); await expect(can('Line')).toBeVisible(); await expect(can('Solo')).toHaveCount(0);
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.duplicateSelection(); }); await pick('surfaces');
  const n = () => page.evaluate(() => (window as any).__pjx.app.store.project.value.surfaces.length), was = await n(); await can('Duplicate').tap(); expect(await n()).toBe(was + 1); await can('Delete').tap(); expect(await n()).toBe(was);
  await expect(inspector).toBeHidden(); // nothing left selected
  await pick('surfaces'); await page.getByRole('button', { name: 'Inspector', exact: true }).tap(); await pick('none'); await pick('surfaces'); await expect(inspector).toBeHidden(); // closed by hand: stays closed
  await page.getByRole('button', { name: 'Inspector', exact: true }).tap(); await expect(inspector).toBeVisible();
  const seen = (what: string) => page.locator(what).evaluate((e) => +getComputedStyle(e).opacity), panels = ['aside.left', 'aside.right', '.mtitle', '.toolbar'];
  await page.mouse.move(620, 170); await page.mouse.down(); await page.mouse.move(660, 190, { steps: 4 }); // clear of the wall and its handles
  for (const what of panels) await expect.poll(() => seen(what), what).toBeCloseTo(0.12, 2);
  await page.evaluate(() => { (window as any).__pjx.handles.dispatchEvent({ type: 'dragging-changed', value: true }); }); await expect.poll(() => seen('aside.right')).toBe(1); // a handle in hand: its figures stay
  await page.evaluate(() => { (window as any).__pjx.handles.dispatchEvent({ type: 'dragging-changed', value: false }); });
  await page.mouse.up(); for (const what of panels) await expect.poll(() => seen(what), what).toBe(1);
  await page.getByRole('tab', { name: 'Layers' }).tap(); await expect(page.locator('.tabs span:visible')).toHaveText(['Layers']);
});

for (const [w, h] of [[1376, 1032], [1194, 834], [1032, 1376], [820, 1180], [744, 1133]]) test(`Modern at ${w} x ${h}: no bar lies on another`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: h });
  await page.addInitScript(() => localStorage.setItem('pjx:defaults', JSON.stringify({ padStyle: 'modern' })));
  await freshPreset(page); await modern(page); await expect(page.locator('.lens-ring')).toBeVisible();
  const hits = () => page.evaluate(() => {
    const all = [...document.querySelectorAll('.mtools > *, .history, .lens-ring, .pad-follow, .toolbar, .legend, .cube-stage, .cube-rail, .report-strip, .pane > .field, .pane-look, aside')].map((e) => [e.className, e.getBoundingClientRect()] as const).filter(([, r]) => r.width && r.height), out: string[] = [];
    all.forEach(([a, x], i) => { if (x.left < -1 || x.right > innerWidth + 1 || x.bottom > innerHeight + 1) out.push(`${a} outside`); all.slice(i + 1).forEach(([b, y]) => { if (Math.min(x.right, y.right) - Math.max(x.left, y.left) > 2 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 2) out.push(`${a} / ${b}`); }); });
    return out;
  });
  await expect.poll(hits).toEqual([]);
  await page.getByRole('button', { name: 'Map', exact: true }).tap(); await expect(page.getByRole('dialog', { name: 'Project map' })).toBeVisible(); await page.getByRole('button', { name: 'Close the map' }).tap();
  await page.getByRole('toolbar', { name: 'Tools' }).getByRole('button', { name: 'Settings', exact: true }).tap(); await expect(page.getByRole('dialog', { name: 'Settings' })).toBeVisible(); await page.evaluate(() => { (window as any).__pjx.overlay.value = null; });
  await listsOpen(page); await modern(page);
  for (const mode of ['pixels', 'brightness']) { await page.evaluate((m) => (window as any).__pjx.app.store.commit('Map', (d: any) => { d.settings.mode = m; }), mode); await expect.poll(hits, mode).toEqual([]); }
  await page.evaluate(() => (window as any).__pjx.app.store.commit('Map', (d: any) => { d.settings.mode = 'coverage'; }));
  await page.locator('.toolbar').getByRole('radio', { name: 'Measure', exact: true }).tap(); await expect.poll(hits, 'measuring').toEqual([]);
  await page.locator('.toolbar').getByRole('radio', { name: 'Measure', exact: true }).tap(); // pressed again: off
  await page.evaluate(() => { (window as any).__pjx.RUN.report(); }); await expect(page.locator('.report-strip')).toBeVisible(); await expect.poll(hits, 'report').toEqual([]);
  await page.getByRole('button', { name: 'Close the report' }).tap();
  await page.evaluate(() => { (window as any).__pjx.app.vp.layout.value = 'two'; }); await expect.poll(hits, 'split view').toEqual([]);
});

for (const [w, h] of [[1690, 1230], [1376, 1032], [1194, 834], [1032, 1376], [820, 1180], [744, 1133]]) test(`Modern at ${w} x ${h}: a shared project's notes leave the name and the maps free`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: h });
  await freshPreset(page); await page.evaluate(() => { const { app, overlay } = (window as any).__pjx; overlay.value = null; app.store.rename('Opera house opening night'); });
  const put = (note: any, live?: any) => page.evaluate(([n, l]) => { const { driveNote, liveNote } = (window as any).__pjx; driveNote.value = n && { ...n, turn: { ...n.turn, go() {} } }; liveNote.value = l ?? null; }, [note, live]);
  const bad = () => page.evaluate(() => {
    const at = (e: Element) => e.getBoundingClientRect(), all = [...document.querySelectorAll('.mtools > *, .mtitle > *')].filter((e) => at(e).width && !e.matches('.grow')), out: string[] = [];
    all.forEach((a, i) => { const x = at(a); if (x.right > innerWidth + 1) out.push(`${a.className} outside`); if ((a as HTMLElement).matches('.drive-note, .btn') && a.scrollWidth > a.clientWidth + 1) out.push(`${a.className} cut`); all.slice(i + 1).forEach((b) => { const y = at(b); if (!a.contains(b) && Math.min(x.right, y.right) - Math.max(x.left, y.left) > 1 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 1) out.push(`${a.className} / ${b.className}`); }); });
    if (at(document.querySelector('.mtitle .project-name')!).width < 100) out.push('no room for the name');
    return out;
  });
  const turn = (label: string, help: string) => ({ label, help });
  for (const [note, live] of [
    [{ text: 'Saved to Shared folder 12:45', tone: 'ok', turn: turn('Release edit', 'drive.release') }],
    [{ text: 'Saved to Shared folder 12:45', tone: 'ok', turn: turn('Release edit', 'drive.release') }, { text: 'Live starts with your first change', tone: 'wait' }],
    [{ text: 'Looking only: Ana Cruz has it open', tone: 'look', turn: turn('Ask to edit', 'drive.ask') }],
  ] as any[]) {
    await put(note, live); await expect.poll(bad, note.text).toEqual([]);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${w}-${note.turn.label}${live ? '-live' : ''}.png` });
    if (live) expect((await page.locator('.live-note').boundingBox())!.width).toBeGreaterThan(55); // it says Live, not only a dot
    await page.getByRole('button', { name: note.turn.label, exact: true }).tap({ trial: true });
    await modern(page); await expect.poll(bad, `${note.text}, inspector open`).toEqual([]); // a projector selected
    if (process.env.SHOTS && !live) await page.screenshot({ path: `${process.env.SHOTS}/${w}-${note.turn.label}-sel.png` });
    await page.evaluate(() => (window as any).__pjx.app.actions.select([]));
  }
  await page.getByRole('toolbar', { name: 'Tools' }).getByRole('button', { name: 'Project', exact: true }).tap(); await expect(page.locator('.menu-list .drive-note')).toHaveText('Looking only: Ana Cruz has it open'); // the words behind the dot
  await page.keyboard.press('Escape'); await put(null); await expect.poll(bad).toEqual([]);
  if (w === 1690) await expect(page.getByRole('radiogroup', { name: 'Analysis' })).toBeVisible();
});

test('a finger or the Pencil on a handle: the stage keeps its size and the item stays under it, also on another handle than the last one', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'real touches need Chromium');
  await freshPreset(page);
  await page.evaluate(() => { const { app, overlay } = (window as any).__pjx; overlay.value = null;
    app.store.commit('set', (d: any) => { d.projectors = []; d.surfaces = []; d.settings.snap.on = false; });
    app.actions.addSurface('floor', { name: 'Floor plan', params: { width: 20, depth: 10 } }); app.store.commit('set', (d: any) => { d.surfaces[0].position = [0, 0, 0]; });
    app.vp.applyView({ id: 'v', name: 'v', kind: 'persp', position: [0, 20, 0.01], target: [0, 0, 0], up: [0, 1, 0], zoom: 1, mode: 'coverage' }); });
  await page.waitForTimeout(800);
  const cdp = await page.context().newCDPSession(page), canvas = page.locator('.viewport canvas'), size = await canvas.boundingBox();
  const finger = (type: 'Start' | 'Move' | 'End', ...p: number[]) => cdp.send('Input.dispatchTouchEvent', { type: `touch${type}`, touchPoints: type === 'End' ? [] : [{ x: p[0], y: p[1] }] });
  const pen = (type: 'Start' | 'Move' | 'End', x: number, y: number) => cdp.send('Input.dispatchMouseEvent', { type: ({ Start: 'mousePressed', Move: 'mouseMoved', End: 'mouseReleased' } as const)[type], x, y, button: 'left', buttons: type === 'End' ? 0 : 1, clickCount: 1, pointerType: 'pen' });
  for (const use of [finger, pen]) {
    // on the square of the floor's plane, after the up arrow was the last handle held
    const g = await page.evaluate(async () => { const { app, handles, THREE } = (window as any).__pjx, r = app.vp.pad.getBoundingClientRect(), frame = () => new Promise((f) => setTimeout(f, 200));
      app.store.commit('set', (d: any) => { d.surfaces[0].position = [0, 0, 0]; }); await frame();
      const at = [];
      const v = new THREE.Vector3().project(app.vp.camera), x = r.left + (v.x + 1) / 2 * r.width, y = r.top + (1 - v.y) / 2 * r.height;
      for (let d = 20; d < 160; d += 4) for (let a = 0; a < 360; a += 5) { const px = x + d * Math.cos(a * Math.PI / 180), py = y + d * Math.sin(a * Math.PI / 180);
        handles.pointerHover({ x: (px - r.left) / r.width * 2 - 1, y: 1 - (py - r.top) / r.height * 2, button: 0 }); if (handles.axis === 'XZ') at.push([px, py]); }
      handles.axis = 'Y'; app.vp.invalidate(); await frame(); handles.axis = null; app.vp.invalidate(); await frame();
      return at[at.length >> 1]; });
    await use('Start', g[0], g[1]); for (let i = 1; i <= 5; i++) { await use('Move', g[0] + i * 12, g[1] + i * 6); await page.waitForTimeout(60); }
    expect(await canvas.boundingBox()).toEqual(size);
    const off = await page.evaluate(([dx, dy]) => { const { app, THREE } = (window as any).__pjx, r = app.vp.pad.getBoundingClientRect(), o = new THREE.Vector3().project(app.vp.camera), v = new THREE.Vector3(...app.store.project.value.surfaces[0].position).project(app.vp.camera);
      return Math.hypot((v.x - o.x) / 2 * r.width - dx, (o.y - v.y) / 2 * r.height - dy); }, [60, 30]);
    await use('End', g[0] + 60, g[1] + 30);
    expect(off).toBeLessThan(2); // pixels between the finger's way and the floor's
  }
});
