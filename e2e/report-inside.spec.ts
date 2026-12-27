// A dome lit on its inside: views from outside are drawn as an X-ray in the report, so the projection shows.
import { test, expect } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { freshPreset, toolBtn } from './helpers';

test('report views show the projection inside a dome', async ({ page, context }) => {
  test.setTimeout(300_000);
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await freshPreset(page);
  await page.evaluate(() => {
    const { app } = (window as any).__pjx;
    app.actions.addSurface('dome');
    app.store.commit('Dome', (d: any) => {
      d.surfaces = d.surfaces.filter((s: any) => s.kind === 'dome');
      Object.assign(d.surfaces[0], { position: [0, 0, 0], params: { ...d.surfaces[0].params, radius: 6 } }); delete d.surfaces[0].parentId;
      d.projectors = Array.from({ length: 6 }, (_, i) => { const a = i * Math.PI / 3, { aimLock, parentId, ...x } = structuredClone(d.projectors[0]);
        return { ...x, id: `p${i}`, name: `PJ ${i + 1}`, position: [1.5 * Math.sin(a), 2.4, 1.5 * Math.cos(a)], pan: a + Math.PI, tilt: 0, roll: 0, shiftH: 0, shiftV: 0, throwRatio: 0.7, pattern: 'globe-degrees' }; });
      d.seats = []; d.measurements = [];
    });
    const { vp } = app; vp.setView('persp'); vp.camera.position.set(0, 9, 15); vp.orbit.target.set(0, 2, 0); vp.orbit.update();
  });
  const look = () => page.evaluate(() => JSON.stringify((window as any).__pjx.app.vp.currentView()));
  const before = await look();
  await toolBtn(page, 'Report').click();
  const [tab] = await Promise.all([context.waitForEvent('page'), page.getByRole('button', { name: 'Open report' }).click()]);
  const fig = tab.locator('.grid4 figure');
  await expect(fig).toHaveCount(4, { timeout: 170_000 });
  if (process.env.SHOTS) for (let i = 0; i < 4; i++) writeFileSync(`${process.env.SHOTS}/${test.info().project.name}-${i}.jpg`, Buffer.from((await fig.nth(i).locator('img').getAttribute('src'))!.split(',')[1], 'base64'));
  if (process.env.SHOTS) { await tab.setViewportSize({ width: 1240, height: 900 }); await tab.locator('.sheet', { has: tab.locator('.grid4') }).screenshot({ path: `${process.env.SHOTS}/${test.info().project.name}-page.png` }); }
  for (const name of ['Plan', 'Elevation']) {
    const f = fig.filter({ hasText: name });
    await expect(f).toContainText(/X-ray, the light is inside · Avg \d+ lux \(estimate\)/);
    // share of the picture with colour in it: none on a bare grey shell
    const share = await f.locator('img').evaluate((im: HTMLImageElement) => {
      const c = Object.assign(document.createElement('canvas'), { width: 140, height: 90 }), g = c.getContext('2d')!; g.drawImage(im, 0, 0, 140, 90);
      const d = g.getImageData(0, 0, 140, 90).data; let n = 0;
      for (let i = 0; i < d.length; i += 4) if (Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) > 40) n++;
      return n / (140 * 90);
    });
    expect(share, name).toBeGreaterThan(0.03);
  }
  expect(await look()).toBe(before); // the 3D view is as it was, not in X-ray
  expect(await page.evaluate(() => (window as any).__pjx.app.vp.scene.background !== null)).toBe(true);
  expect(await page.evaluate(() => (window as any).__pjx.app.store.selection.value.length)).toBe(1); // the dome is still selected
  expect(errors).toEqual([]);
});
