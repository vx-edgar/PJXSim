import { test, expect } from '@playwright/test';
import { freshPreset, viewportCentre } from './helpers';

const cam = (page: import('@playwright/test').Page) => page.evaluate(() => {
  const { app } = (window as any).__pjx;
  return { pos: app.vp.camera.position.toArray() as number[], target: app.vp.orbit.target.toArray() as number[] };
});

test('typing in a parameter field moves the item in the 3D view before Enter', async ({ page }) => {
  await freshPreset(page);
  await page.locator('.outliner .row-main', { hasText: 'PJ 1' }).click();
  const x = page.locator('.inspector .group-block').filter({ has: page.locator('h4', { hasText: /^Position$/ }) }).locator('input').first();
  await x.click(); await x.fill('3.25'); // no Enter, no blur
  await expect.poll(() => page.evaluate(() => {
    const { app } = (window as any).__pjx;
    const id = app.store.selection.value[0];
    return app.store.project.value.projectors.find((p: any) => p.id === id).position[0];
  })).toBeCloseTo(3.25, 1);
  await x.press('Enter');
  await page.keyboard.press('ControlOrMeta+z'); // one undo step for the whole typing
  expect(Number(await x.inputValue())).not.toBe(3.25);
});

test('W A S D fly the camera, G hides the grid, middle mouse pans', async ({ page }) => {
  await freshPreset(page);
  const before = await cam(page);
  await page.locator('.viewport canvas').hover();
  await page.keyboard.down('w'); await page.waitForTimeout(400); await page.keyboard.up('w');
  const after = await cam(page);
  const d = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  expect(d(before.pos, after.pos)).toBeGreaterThan(0.5);
  expect(d(before.target, after.target)).toBeGreaterThan(0.5); // moves with the camera, not towards it

  const grid = () => page.evaluate(() => (window as any).__pjx.app.vp.scene.children.find((o: any) => o.type === 'GridHelper').visible);
  expect(await grid()).toBe(true);
  await page.keyboard.press('g');
  expect(await grid()).toBe(false);
  await page.getByRole('button', { name: 'Grid' }).click();
  expect(await grid()).toBe(true);

  const c = await viewportCentre(page), t0 = (await cam(page)).target;
  await page.mouse.move(c.x, c.y); await page.mouse.down({ button: 'middle' });
  await page.mouse.move(c.x + 120, c.y, { steps: 8 }); await page.mouse.up({ button: 'middle' });
  await page.waitForTimeout(300);
  expect(d(t0, (await cam(page)).target)).toBeGreaterThan(0.2);
});

test('a big imported model is framed whole', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Empty project' }).click();
  // 150 000 mm = a 150 m building, much bigger than the default view
  const s = 150000, h = 40000, v = [[0, 0, 0], [s, 0, 0], [s, h, 0], [0, h, 0], [0, 0, s], [s, 0, s], [s, h, s], [0, h, s]];
  const obj = v.map((p) => `v ${p.join(' ')}`).join('\n') + '\nf 1 2 3 4\nf 5 6 7 8\nf 1 2 6 5\nf 4 3 7 8\nf 1 4 8 5\nf 2 3 7 6\n';
  await page.getByRole('button', { name: 'Add' }).click();
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('menuitem', { name: /3D model/ }).click()]);
  await chooser.setFiles({ name: 'building.obj', mimeType: 'text/plain', buffer: Buffer.from(obj) });
  await expect(page.locator('.toast').filter({ hasText: 'Imported building.obj' })).toBeVisible();
  await page.waitForTimeout(300);
  const inside = await page.evaluate(() => {
    const { app, THREE } = (window as any).__pjx;
    const box = app.vp.sceneBox(), cam = app.vp.camera;
    cam.updateMatrixWorld();
    const out = [];
    for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
      const p = new THREE.Vector3(x, y, z).project(cam);
      out.push(Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1 && p.z > -1 && p.z < 1);
    }
    return { all: out.every(Boolean), size: box.getSize(new THREE.Vector3()).x };
  });
  expect(inside.size).toBeGreaterThan(100);
  expect(inside.all).toBe(true);
});
