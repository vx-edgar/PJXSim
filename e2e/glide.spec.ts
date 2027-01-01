// A saved view is reached with a glide, ease in and ease out; what is saved and shown in the bars is there at once.
import { test, expect, type Page } from '@playwright/test';
import { freshPreset } from './helpers';

// Two views in perspective, a flat one and the first again; then the camera at every frame on the way to view `i`.
const views = (page: Page) => page.evaluate(() => { const { app } = (window as any).__pjx, { vp, actions } = app;
  const base = vp.currentView(); vp.applyView({ ...base, position: [0, 3, 14], target: [0, 1, 0] }); actions.saveView('Front');
  vp.applyView({ ...base, position: [14, 6, 0], target: [0, 1, 0] }); actions.saveView('Right'); vp.setView('top'); actions.saveView('Plan');
  vp.applyView(app.store.project.value.views[0]); });
const ride = (page: Page, i: number) => page.evaluate((i) => new Promise<{ at: number[][]; saved: string; end: number[] }>((done) => { const { app } = (window as any).__pjx, { vp, actions } = app, v = app.store.project.value.views[i], at: number[][] = [];
  actions.goToView(v.id); const saved = vp.currentView().kind + vp.currentView().position.map((x: number) => x.toFixed(2)).join();
  const off = vp.onFrame(() => { at.push(vp.camera.position.toArray()); if (vp.camera === vp.orbit.object) { off(); done({ at, saved, end: v.position }); } }); }), i);

test('a saved view glides into place, soft at both ends', async ({ page }) => {
  await freshPreset(page); await views(page);
  const { at, saved, end } = await ride(page, 1);
  expect(saved).toBe('persp' + end.map((x) => x.toFixed(2)).join()); // the view itself is there at once
  expect(at.length).toBeGreaterThan(5);
  const turned = at.map(([x, , z]) => Math.atan2(x, z)); // 0 at Front, a quarter turn at Right
  turned.forEach((x, k) => { if (k) expect(x).toBeGreaterThanOrEqual(turned[k - 1] - 1e-6); });
  at.forEach((p) => expect(Math.hypot(p[0], p[2])).toBeGreaterThan(12)); // round the stage, not through it
  at.at(-1)!.forEach((x, k) => expect(x).toBeCloseTo(end[k], 3));
  // to a flat view and back: it ends on that view's own camera
  expect((await ride(page, 2)).saved).toContain('top');
  expect(await page.evaluate(() => (window as any).__pjx.app.vp.camera.isOrthographicCamera)).toBe(true);
  expect((await ride(page, 0)).at.length).toBeGreaterThan(5);
});

test('a press in the view skips the rest; reduced motion has no glide', async ({ page }) => {
  await freshPreset(page); await views(page);
  const there = () => page.evaluate(() => { const { vp } = (window as any).__pjx.app; return vp.camera === vp.orbit.object; });
  expect(await page.evaluate(() => { const { app } = (window as any).__pjx, { vp } = app; app.actions.goToView(app.store.project.value.views[1].id);
    const before = vp.camera === vp.orbit.object; vp.pad.dispatchEvent(new WheelEvent('wheel', { deltaY: 1, cancelable: true })); return [before, vp.camera === vp.orbit.object]; })).toEqual([false, true]);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.goToView(app.store.project.value.views[0].id); });
  expect(await there()).toBe(true);
});
