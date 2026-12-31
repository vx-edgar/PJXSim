import { expect, test, type Page } from '@playwright/test';
import { freshPreset } from './helpers';

test.use({ hasTouch: true, isMobile: true, viewport: { width: 1376, height: 1032 } });
type XY = [number, number];

// A wall in the middle, a projector on each side of it, and a view that holds all three with room around them.
async function stage(page: Page) {
  await page.addInitScript(() => localStorage.setItem('pjx:defaults', JSON.stringify({ padStyle: 'modern' })));
  await freshPreset(page); await page.waitForTimeout(800);
  const ids: string[] = await page.evaluate(() => {
    const { app, overlay } = (window as any).__pjx; overlay.value = null;
    app.store.commit('set', (d: any) => { d.projectors = d.projectors.slice(0, 2); d.surfaces = d.surfaces.slice(0, 1); d.seats = []; d.cameras = []; d.measurements = [];
      Object.assign(d.surfaces[0], { position: [0, 0, 0], rotation: [0, 0, 0] }); d.surfaces[0].params.width = 6; delete d.surfaces[0].parentId;
      d.projectors.forEach((p: any, i: number) => { p.position = [i ? 5 : -5, 1, 2]; delete p.parentId; }); });
    app.vp.applyView({ id: 'v', name: 'v', kind: 'persp', position: [-2, 3, 24], target: [-2, 1, 0], up: [0, 1, 0], zoom: 1, mode: 'coverage' }); app.actions.select([]);
    const p = app.store.project.value; return [p.surfaces[0].id, p.projectors[0].id, p.projectors[1].id];
  });
  await page.waitForTimeout(500);
  const cdp = await page.context().newCDPSession(page);
  // a first move sent together with its start: on a slow machine half a second between the two would be a press and hold
  const touch = (type: 'Start' | 'Move' | 'End', ...points: XY[]) => cdp.send('Input.dispatchTouchEvent', { type: `touch${type}`, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
  const pen = (type: 'mousePressed' | 'mouseMoved' | 'mouseReleased', [x, y]: XY) => cdp.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, pointerType: 'pen' });
  return { ids, touch, pen,
    at: (x: number, y: number, z: number): Promise<XY> => page.evaluate(([x, y, z]) => { const { app } = (window as any).__pjx, c = app.vp.camera, r = app.vp.pad.getBoundingClientRect(), v = c.position.clone().set(x, y, z).project(c); return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height]; }, [x, y, z]) as Promise<XY>,
    picked: (): Promise<string[]> => page.evaluate(() => (window as any).__pjx.app.store.selection.value),
    eye: (): Promise<number[]> => page.evaluate(() => { const c = (window as any).__pjx.app.vp.camera; return [...c.position.toArray(), ...c.quaternion.toArray()].map((v: number) => +v.toFixed(4)); }) };
}

test('Select on the iPad: finger or Pencil draws a marquee, to the right all inside, to the left what it touches; pressed again the view turns', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'real touches need Chromium');
  const { ids: [wall, left, right], touch, pen, at, picked, eye } = await stage(page), box = page.locator('.marquee');
  const select = page.getByRole('radio', { name: 'Select only' }), a = await at(-6.5, 4, 2), b = await at(-0.5, -0.6, 2), still = await eye(); // round the left projector and into the wall
  await expect(select).toBeVisible(); await select.tap(); await expect(select).toHaveAttribute('aria-checked', 'true');

  await Promise.all([touch('Start', a), touch('Move', [a[0] + 60, a[1] + 40])]); await touch('Move', b); await expect(box).toBeVisible(); await expect(box).not.toHaveClass(/touching/);
  await touch('End'); await expect(box).toHaveCount(0); expect(await picked()).toEqual([left]); // the wall sticks out
  await Promise.all([touch('Start', b), touch('Move', a)]); await expect(box).toHaveClass(/touching/); await touch('End'); expect((await picked()).sort()).toEqual([wall, left].sort());
  await Promise.all([pen('mousePressed', a), pen('mouseMoved', [a[0] + 60, a[1] + 40])]); await pen('mouseMoved', b); await expect(box).toBeVisible(); await pen('mouseReleased', b); expect(await picked()).toEqual([left]);
  expect(await eye()).toEqual(still); // none of it moved the view

  await page.evaluate(() => (window as any).__pjx.app.actions.select([])); await expect(page.getByRole('region', { name: 'Inspector' })).toBeHidden(); // it lies over the right one
  const r = await at(5, 1, 2); await touch('Start', r); await touch('End'); expect(await picked()).toEqual([right]); // a tap still picks
  await Promise.all([touch('Start', a), touch('Move', b)]); await touch('Start', b, [b[0] + 80, b[1]]); await expect(box).toHaveCount(0); await touch('Move', b, [b[0] + 160, b[1]]); await touch('End');
  expect(await picked()).toEqual([right]); expect(await eye()).not.toEqual(still); // a second finger: a pinch, which picks nothing

  await select.tap(); await expect(select).toHaveAttribute('aria-checked', 'false');
  const from = await eye(); await Promise.all([touch('Start', a), touch('Move', [a[0] + 60, a[1] + 40])]); await expect(box).toHaveCount(0); await touch('Move', [a[0] + 120, a[1] + 60]); await touch('End'); expect(await eye()).not.toEqual(from);
});

test('the marquee keeps to the filter, locked items and groups, and adds while Select several is on', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'real touches need Chromium');
  const { ids: [wall, left, right], touch, at, picked } = await stage(page);
  await page.getByRole('radio', { name: 'Select only' }).tap();
  const all: XY[] = [await at(-6.5, 5, 2), await at(6.5, -2, 2)], half: XY[] = [await at(-6.5, 4, 2), await at(-0.5, -0.6, 2)];
  const drag = async ([a, b]: XY[]) => { await Promise.all([touch('Start', a), touch('Move', b)]); await touch('End'); return (await picked()).sort(); };
  const set = (code: string) => page.evaluate((c) => new Function('d', 'app', c)(null, (window as any).__pjx.app), code);
  await page.getByLabel('What clicks select').selectOption('projector'); expect(await drag([...all].reverse())).toEqual([left, right].sort());
  await page.getByLabel('What clicks select').selectOption('all');
  await set(`app.actions.setLocked(true, ['${wall}'])`); expect(await drag([...all].reverse())).toEqual([left, right].sort());
  await page.getByRole('button', { name: 'Select several' }).tap(); await set(`app.actions.select(['${right}'])`); expect(await drag(half)).toEqual([left, right].sort());
  await page.getByRole('button', { name: 'Select several' }).tap();
  await set(`app.actions.select(['${left}', '${right}']); app.actions.addNode('group'); app.actions.select([])`);
  expect(await drag(half)).toEqual([]); // only half of the group is inside
  expect(await drag([...half].reverse())).toHaveLength(1); expect(await picked()).not.toContain(left); // touched: the whole group
});
