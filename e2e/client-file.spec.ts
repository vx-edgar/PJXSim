// The client file: one HTML page with the live stage, for looking only (src/share/, src/viewer/).
import { test, expect, type Page } from '@playwright/test';
import { freshPreset } from './helpers';

const project = (page: Page) => page.evaluate(() => (window as any).__pjx.app.store.project.value);

test('star a saved view', async ({ page }) => {
  await freshPreset(page);
  await page.evaluate(() => { const { actions } = (window as any).__pjx.app; actions.saveView('One'); actions.saveView('Two'); });
  const menu = async () => { if (!await page.getByLabel('New view name').count()) await page.getByRole('button', { name: 'Saved views' }).click(); };
  const star = (n: string) => page.getByRole('button', { name: `Default view ${n}` });
  await menu(); await star('Two').click(); await menu();
  await expect(star('Two')).toHaveAttribute('aria-pressed', 'true'); await expect(star('One')).toHaveAttribute('aria-pressed', 'false');
  const id = (await project(page)).views[1].id;
  expect((await project(page)).defaultViewId).toBe(id);
  await page.evaluate((v) => { const { actions } = (window as any).__pjx.app; actions.renameView(v, 'Three'); actions.updateView(v); }, id);
  expect((await project(page)).defaultViewId).toBe(id);
  await page.evaluate(() => (window as any).__pjx.app.flushAutosave());
  await page.reload(); await page.waitForFunction(() => (window as any).__pjx?.app.store.project.value.views.length === 2);
  expect((await project(page)).defaultViewId).toBe(id);
  const run = (fn: string) => page.evaluate(([f, v]) => (window as any).__pjx.app.actions[f](v), [fn, id]);
  await run('setDefaultView'); expect((await project(page)).defaultViewId).toBeUndefined();
  await run('setDefaultView'); await run('deleteView'); expect((await project(page)).defaultViewId).toBeUndefined();
});

test('orbitView is always a 3D camera and changes nothing', async ({ page }) => {
  await freshPreset(page);
  const seen = await page.evaluate(() => {
    const { app } = (window as any).__pjx, { vp } = app, out: any[] = [];
    const lens = { lens: app.store.project.value.projectors[0].id }, persp = JSON.stringify(vp.orbitView().position);
    const look = (what: string) => { const v = JSON.stringify(vp.view.value), c = vp.camera.position.toArray().join(); const o = vp.orbitView();
      out.push([what, o.kind, JSON.stringify(o.position) === persp, v === JSON.stringify(vp.view.value) && c === vp.camera.position.toArray().join()]); };
    vp.setView('top'); look('top'); vp.setView(lens); look('lens'); vp.setView('persp'); vp.setLayout('four'); vp.setPaneView(0, 'top'); look('four'); vp.setLayout('one'); vp.setView('iso'); out.push(['iso', vp.orbitView().kind]);
    return out;
  });
  expect(seen).toEqual([['top', 'persp', true, true], ['lens', 'persp', true, true], ['four', 'persp', true, true], ['iso', 'iso']]);
});
