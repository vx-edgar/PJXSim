import { expect, test, type Page } from '@playwright/test';
import { freshPreset } from './helpers';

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
