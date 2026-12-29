import { test, expect, type Page } from '@playwright/test';
import { freshPreset } from './helpers';

const at = (page: Page, p: number[]) => page.evaluate((q) => {
  const { app } = (window as any).__pjx, cam = app.vp.camera, r = app.vp.pad.getBoundingClientRect(); cam.updateMatrixWorld();
  const v = cam.position.clone().set(...(q as [number, number, number])).project(cam);
  return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
}, p);
const marks = async (page: Page) => (await page.locator('.rulers output').allTextContents()).map(Number);
const setView = async (page: Page, v: string) => { await page.evaluate((k) => (window as any).__pjx.app.vp.setView(k), v); await page.waitForTimeout(300); };

test('rulers read the project’s own X, Y and Z in flat views, in the chosen unit', async ({ page }) => {
  await freshPreset(page);
  const button = page.getByRole('button', { name: 'Ruler', exact: true });
  await expect(page.locator('.rulers')).toHaveCount(0);
  await button.click(); await expect(button).toHaveAttribute('aria-pressed', 'true');
  // scene point (Y up) and what the two rulers must say (Z up)
  for (const [view, point, want] of [['front', [1.5, 2.5, 0], [1.5, 2.5]], ['top', [1.5, 0, 2], [1.5, -2]], ['back', [-1.5, 1, 0], [-1.5, 1]], ['side', [0, 1, 2], [-2, 1]]] as const) {
    await setView(page, view);
    const s = await at(page, [...point]); await page.mouse.move(s.x, s.y, { steps: 3 });
    await expect.poll(async () => (await marks(page)).every((m, i) => Math.abs(m - want[i]) < 0.03), { message: view }).toBe(true);
  }
  await expect(page.locator('.ruler-unit')).toHaveText('m'); await expect(page.locator('.ruler-note')).toBeHidden();
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.vp.setView('front'); });
  await page.getByRole('navigation', { name: 'Tools' }).getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('tab', { name: 'Working', exact: true }).click();
  const units = page.locator('.set-page').getByRole('button', { name: 'Units', exact: true });
  if (await units.getAttribute('aria-expanded') !== 'true') await units.click();
  await page.locator('.set-page').getByText('mm', { exact: true }).last().click();
  await expect(page.locator('.ruler-unit')).toHaveText('mm');
});

test('the crosshair fills the view in place of the pointer, and goes with the ruler', async ({ page }) => {
  await freshPreset(page);
  await page.getByRole('button', { name: 'Ruler', exact: true }).click(); await setView(page, 'front');
  const pad = page.locator('.view-pad'), b = (await pad.boundingBox())!, cross = page.locator('.big-cross');
  await page.mouse.move(b.x + 200, b.y + 300, { steps: 2 });
  await expect(cross).toBeVisible();
  expect(await pad.evaluate((e) => getComputedStyle(e).cursor)).toBe('none');
  expect((await cross.locator('.x').boundingBox())!.width).toBeCloseTo(b.width, 0); expect((await cross.locator('.y').boundingBox())!.height).toBeCloseTo(b.height, 0);
  // Measure snaps to the wall's corner and takes the big crosshair with it
  await page.keyboard.press('t'); await page.waitForTimeout(400);
  await page.evaluate(() => { const { vp } = (window as any).__pjx.app; vp.camera.zoom *= 0.6; vp.camera.updateProjectionMatrix(); vp.invalidate(); }); // the whole wall in view
  const c = await at(page, [-5, 4, 0]); await page.mouse.move(c.x + 5, c.y + 5, { steps: 3 });
  await expect.poll(async () => (await marks(page)).map((m) => +m.toFixed(1))).toEqual([-5, 4]);
  await page.keyboard.press('m');
  await page.mouse.move(b.x + 200, b.y - 60); await expect(cross).toBeHidden();
  await page.getByRole('button', { name: 'Ruler', exact: true }).click();
  await expect(page.locator('.rulers')).toHaveCount(0); expect(await pad.evaluate((e) => getComputedStyle(e).cursor)).not.toBe('none');
});

test('3D: sizes are true at the selected item, and 0 is at its middle', async ({ page }) => {
  await freshPreset(page);
  await page.getByRole('button', { name: 'Ruler', exact: true }).click();
  const view = () => page.evaluate(() => (window as any).__pjx.app.vp.view.value);
  await expect(page.locator('.ruler-note')).toHaveText('Sizes true facing you'); expect(await view()).toBe('iso'); // on: 3D turns to ISO
  await page.getByRole('button', { name: 'Ruler', exact: true }).click(); await expect.poll(view).toBe('persp'); // off: back
  await setView(page, 'top'); await page.getByRole('button', { name: 'Ruler', exact: true }).click(); await page.waitForTimeout(300); expect(await view()).toBe('top');
  await setView(page, 'persp');
  await expect(page.locator('.ruler-note')).toContainText('Sizes true at');
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.select([app.store.project.value.surfaces[0].id]); });
  await expect(page.locator('.ruler-note')).toHaveText('Sizes true at Screen wall');
  const s = await at(page, [0, 2, 0]); await page.mouse.move(s.x, s.y, { steps: 3 });
  await expect.poll(async () => (await marks(page)).every((m) => Math.abs(m) < 0.03)).toBe(true);
  for (const v of ['lens', 'seat']) { // no error, whatever is straight ahead
    await page.evaluate((k) => { const { app } = (window as any).__pjx, p = app.store.project.value; app.actions.select([]); if (k === 'seat' && !p.seats.length) app.actions.addSeat(); app.vp.setView({ [k]: app.store.project.value[k === 'lens' ? 'projectors' : 'seats'][0].id }); }, v);
    await expect(page.locator('.ruler-note')).toContainText('Sizes true at');
  }
});
