// Blend: overlapping images fade into each other, so the overlap is no brighter than a single image.
import { test, expect } from '@playwright/test';
import { freshPreset } from './helpers';

test('Blend on removes the hotspot where two images overlap', async ({ page }) => {
  await freshPreset(page);
  await page.getByRole('radio', { name: 'Brightness' }).click();
  // the screen-space point in the middle of the overlap: between the two lenses' image centres, on the wall
  const at = await page.evaluate(() => {
    const a = (window as any).__pjx.app, vp = a.vp, THREE = vp.camera.constructor.prototype; void THREE;
    const pr = a.store.project.value.projectors, x = (pr[0].position[0] + pr[1].position[0]) / 2;
    const v = vp.camera.position.clone().set(x, 2, 0).project(vp.camera), r = vp.renderer.domElement.getBoundingClientRect();
    return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height };
  });
  const together = async () => {
    await page.mouse.move(at.x + 1, at.y); await page.mouse.move(at.x, at.y);
    const t = await page.locator('.readout').innerText();
    return Number(t.match(/Together\s+(\d+) lx/)![1]);
  };
  const raw = await together();
  await page.getByRole('button', { name: 'Simulate blend' }).click();
  await page.waitForTimeout(200);
  const blended = await together();
  expect(blended).toBeLessThan(raw * 0.6); // about one image's worth instead of two
  expect(blended).toBeGreaterThan(raw * 0.4);
});
