import { expect, test, type Page } from '@playwright/test';
import { freshPreset, viewportCentre } from './helpers';

// Locked (Edgar): a click finds the item and shows it in the Scene list, without colour over it, and nothing changes it but Unlock.
const LOOK = process.env.LOCK_SHOTS; // a folder: pictures
const data = (page: Page) => page.evaluate(() => { const p = (window as any).__pjx.app.store.project.value; return JSON.stringify([p.surfaces, p.projectors]); });
const act = (page: Page, code: string) => page.evaluate((c) => new Function('app', c)((window as any).__pjx.app), code);
const tints = (page: Page) => page.evaluate(() => { let n = 0; (window as any).__pjx.app.vp.scene.traverse((o: any) => { if (o.userData.tintOf) n++; }); return n; });

test('a locked wall: selected by a click with no colour over it, its fields are off, Unlock brings them back', async ({ page }) => {
  await freshPreset(page); await act(page, "app.actions.select([])");
  const c = await viewportCentre(page), bar = page.locator('.locked-bar');
  await page.mouse.click(c.x, c.y); await expect(page.locator('.inspector h3')).toHaveText('Screen wall'); expect(await tints(page)).toBeGreaterThan(0); await expect(bar).toHaveCount(0);
  await act(page, "app.actions.setLocked(true); app.actions.select([])"); await page.mouse.click(c.x, c.y + 1); await expect(page.locator('.inspector h3')).toHaveText('Screen wall');
  expect(await tints(page)).toBe(0); await expect(page.getByRole('treeitem', { selected: true })).toHaveText(/Screen wall/); await expect(bar).toBeVisible();
  if (LOOK) await page.screenshot({ path: `${LOOK}/locked-wall.png` });
  const was = await data(page), x = page.locator('.inspector').getByRole('spinbutton', { name: 'X m', exact: true }).first(), b = (await x.boundingBox())!;
  await expect(x).toBeDisabled();
  await page.mouse.move(b.x + 20, b.y + b.height / 2); await page.mouse.down(); await page.mouse.move(b.x + 90, b.y, { steps: 6 }); await page.mouse.up(); // dragging a number
  await page.mouse.click(b.x + 20, b.y + b.height / 2, { button: 'right' }); // its default
  await page.keyboard.press('Delete'); expect(await data(page)).toBe(was);
  await bar.getByRole('button', { name: 'Unlock' }).click(); await expect(bar).toHaveCount(0); await expect(x).toBeEnabled();
  expect(await tints(page)).toBeGreaterThan(0);
});

test('a locked projector: shift pad, aim and slider resets leave it alone; a group or layer that holds the lock is unlocked with it', async ({ page }) => {
  await freshPreset(page);
  await act(page, "const p = app.store.project.value.projectors[0]; app.store.commit('shift', (d) => { d.projectors[0].shiftV = 10; }); app.actions.setLocked(true, [p.id]); app.actions.select([p.id])");
  const was = await data(page), pad = page.getByRole('slider', { name: 'Shift pad' });
  await expect(page.locator('.locked-bar')).toBeVisible(); await pad.scrollIntoViewIfNeeded(); await pad.click({ position: { x: 40, y: 30 }, force: true }); await pad.press('ArrowRight');
  await page.locator('.inspector .slider').first().click({ button: 'right', force: true });
  await act(page, "const id = app.store.selection.value[0]; app.actions.aimPointTo(id, [0, 0, 0]); app.actions.setAimLock(true, [id]); app.actions.aimSelectedAt([0, 0, 0])");
  expect(await data(page)).toBe(was);
  await act(page, "const id = app.store.selection.value[0]; app.actions.setLocked(false); app.actions.addNode('group'); const g = app.store.selection.value[0]; app.actions.setLocked(true, [g]); app.actions.select([id])");
  await page.locator('.locked-bar').getByRole('button', { name: 'Unlock' }).click(); await expect(page.locator('.locked-bar')).toHaveCount(0);
  expect(await page.evaluate(() => (window as any).__pjx.app.store.project.value.nodes.some((n: any) => n.locked))).toBe(false);
});

test('what is picked in the view comes into sight in the Scene list; a closed folder stays closed and lights up', async ({ page }) => {
  await freshPreset(page);
  await act(page, "app.store.commit('many', (d) => { for (let i = 0; i < 60; i++) d.surfaces.push({ ...structuredClone(d.surfaces[0]), id: 'w' + i, name: 'Wall ' + i, parentId: undefined, visible: false }); }); app.actions.select([])");
  const row = page.getByRole('treeitem', { name: /Wall 55/ }); await expect(row).not.toBeInViewport();
  await act(page, "app.actions.setLocked(true, ['w55']); app.actions.select(['w55'])"); await expect(row).toBeInViewport({ ratio: 0.9 }); await expect(row).toHaveClass(/\bon\b/);
  await act(page, "app.actions.select(['w1']); app.store.commit('in', (d) => { d.nodes.push({ id: 'A', name: 'Rig', type: 'anchor', visible: true, position: [0, 0, 0], rotation: [0, 0, 0] }); d.surfaces.find((s) => s.id === 'w55').parentId = 'A'; })");
  await page.getByRole('button', { name: 'Close Rig' }).click(); await act(page, "app.actions.select(['w55'])");
  const rig = page.getByRole('treeitem', { name: /Rig/ }); await expect(rig).toHaveClass(/\bon\b/); await expect(rig).toBeInViewport({ ratio: 0.9 }); await expect(rig).toHaveAttribute('aria-expanded', 'false'); await expect(row).toHaveCount(0);
});
