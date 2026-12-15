import { test, expect } from '@playwright/test';
import { freshPreset, count, viewportCentre } from './helpers';

test('first launch shows the start screen', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Plan a projection' })).toBeVisible();
});

test('preset, library, layer and undo', async ({ page }) => {
  await freshPreset(page);
  expect(await count(page, 'Projectors')).toBe(2);
  await page.getByRole('button', { name: /PT-RZ17K/ }).first().click();
  await page.getByRole('button', { name: /PT-MZ14KL/ }).first().click();
  expect(await count(page, 'Projectors')).toBe(4);
  await page.getByRole('button', { name: /^Option:/ }).click();
  await page.getByRole('menuitem', { name: 'New empty option' }).click();
  expect(await count(page, 'Projectors')).toBe(0);
  await page.keyboard.press('ControlOrMeta+z');
  expect(await count(page, 'Projectors')).toBe(4);
});

test('select by click, drag to move, Delete key, undo', async ({ page }) => {
  await freshPreset(page);
  const c = await viewportCentre(page);
  await page.mouse.click(c.x, c.y);
  await expect(page.locator('.inspector h3')).toHaveText('Screen wall');
  const x0 = await page.locator('.inspector .xyz input').first().inputValue();
  await page.mouse.move(c.x, c.y); await page.mouse.down();
  await page.mouse.move(c.x + 60, c.y, { steps: 8 }); await page.mouse.up();
  await expect.poll(async () => page.locator('.inspector .xyz input').first().inputValue()).not.toBe(x0);
  await page.keyboard.press('Delete');
  expect(await count(page, 'Surfaces')).toBe(0);
  await page.keyboard.press('ControlOrMeta+z');
  expect(await count(page, 'Surfaces')).toBe(1);
});

for (const f of ['box.obj', 'box.glb', 'box.dae', 'box.fbx', 'box.skp']) {
  test(`import ${f} from the Add menu`, async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Empty project' }).click();
    await page.getByRole('button', { name: 'Add' }).click();
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('menuitem', { name: /3D model/ }).click()]);
    await chooser.setFiles(`tests/fixtures/${f}`);
    await expect(page.locator('.toast').filter({ hasText: `Imported ${f}` })).toBeVisible();
    expect(await count(page, 'Surfaces')).toBeGreaterThan(0);
  });
}

test('a broken SketchUp file explains what to do', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Empty project' }).click();
  await page.getByRole('button', { name: 'Add' }).click();
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('menuitem', { name: /3D model/ }).click()]);
  await chooser.setFiles('tests/fixtures/corrupt.skp');
  await expect(page.locator('.toast').filter({ hasText: 'COLLADA' })).toBeVisible();
});

test('refresh keeps the project (autosave)', async ({ page }) => {
  await freshPreset(page);
  await page.getByRole('button', { name: /PT-RZ17K/ }).first().click();
  await page.waitForTimeout(1200); // autosave debounce
  await page.reload();
  await expect(page.locator('.outliner')).toContainText('Screen wall');
  expect(await count(page, 'Projectors')).toBe(3);
});

test('example sprinkle panel follows the project and its notes undo', async ({ page }) => {
  await freshPreset(page);
  const panel = page.locator('section[aria-label="Example sprinkle"]');
  await expect(panel).toContainText('2 projectors, 100,000 lm total');
  const notes = panel.getByLabel('Notes for the report');
  await notes.fill('Check rigging points'); await notes.blur();
  await page.keyboard.press('ControlOrMeta+z');
  await expect(notes).toHaveValue('');
});

test('lens limits: typing a zoom outside the lens shows a warning and clamps', async ({ page }) => {
  await freshPreset(page);
  await page.locator('.outliner .row-main', { hasText: 'PJ 1' }).click();
  const throwField = page.getByLabel('Throw', { exact: true });
  await throwField.fill('9'); await throwField.press('Enter');
  await expect(page.locator('.inspector .warn')).toContainText('Kept inside the lens range');
  expect(Number(await throwField.inputValue())).toBeLessThan(9);
});

test('a box in front of the wall casts a shadow in the stats', async ({ page }) => {
  await freshPreset(page);
  await expect(page.locator('.stats')).toContainText('In shadow0%');
  await page.evaluate(() => {
    const { app } = (window as any).__pjx;
    app.actions.addSurface('box');
    app.store.commit('Move', (d: any) => { const b = d.surfaces.at(-1); b.position = [d.projectors[0].position[0], 1.5, d.projectors[0].position[2] / 2]; });
    app.actions.select([]);
  });
  await expect.poll(async () => Number((await page.locator('.meter.bad .meter-value').innerText()).replace('%', '')), { timeout: 10_000 }).toBeGreaterThan(0);
});
