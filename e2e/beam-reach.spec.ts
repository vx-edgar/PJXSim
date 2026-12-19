import { test, expect } from '@playwright/test';
import { freshPreset } from './helpers';

// A saved project opens with its model loading in the background: the beam must reach the model then,
// not only after the projector is moved.
test('beam reaches a model that loads after the project opens', async ({ page }) => {
  await freshPreset(page);
  // a 40 × 40 m quad in mm, 1 m in front of the screen wall
  const obj = 'v -20000 -20000 1000\nv 20000 -20000 1000\nv 20000 20000 1000\nv -20000 20000 1000\nf 1 2 3 4\n';
  await page.evaluate((o) => (window as any).__pjx.app.actions.importFiles([new File([o], 'front.obj')]), obj);
  await page.waitForFunction(() => (window as any).__pjx.app.vp.sync.modelsLoaded() > 0);
  const reach = () => page.evaluate(() => {
    const { app } = (window as any).__pjx, id = app.store.project.value.projectors[0].id;
    return app.vp.sync.centreOf(id)?.distance ?? null;
  });
  await page.evaluate(() => (window as any).__pjx.app.store.commit('t', (d: any) => { const m = d.surfaces.find((s: any) => s.kind === 'model'); m.position = [0, 0, 0]; m.rotation = [0, 0, 0]; m.model.upAxis = 'y'; }));
  const before = await reach();
  expect(before).toBeLessThan(await page.evaluate(() => { const { app } = (window as any).__pjx; return app.store.project.value.projectors[0].position[2]; })); // hits the quad, in front of the wall
  await page.waitForTimeout(1500); // autosave
  await page.reload();
  await page.waitForFunction(() => (window as any).__pjx?.app.vp.sync.modelsLoaded() > 0);
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.select([app.store.project.value.projectors[0].id]); });
  expect(await reach()).toBeCloseTo(before!, 3);
});
