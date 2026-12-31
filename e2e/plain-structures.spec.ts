// Trusses and scaffolds are drawn as plain boxes while something moves (showPlain in src/scene/sync.ts).
import { test, expect, type Page } from '@playwright/test';
import { freshPreset } from './helpers';

const KINDS: [string, string, Record<string, number>, number[]][] = [
  ['S', 'scaffold-tower', { width: 2.07, depth: 2.07, height: 5, deck: 0.61, bays: 3 }, [-3, 0, 5]], ['G', 'goal-post', { span: 6, height: 4, plate: 0, plateSize: 0.8 }, [5, 0, 4]],
  ['C', 'truss-circle', { diameter: 4, parts: 4 }, [4, 5, 1]], ['T', 'truss-tower', { height: 4, plate: 1, plateSize: 0.71 }, [1.5, 0, 6]]];
async function stage(page: Page) {
  await freshPreset(page);
  await page.evaluate(async (kinds) => {
    const { app } = (window as any).__pjx;
    app.store.commit('structures', (d: any) => { for (const [id, kind, params, position] of kinds) d.surfaces.push({ id, name: id, kind, visible: true, position, rotation: [0, 0, 0], params, ...(id === 'S' ? { levels: [2, 4] } : {}) }); });
    app.actions.select(['S']); app.vp.frame();
  }, KINDS);
  await page.evaluate(() => (window as any).__pjx.app.vp.sync.whenDrawn()); // a projector's 3D shape that arrives late is not in the first picture
  await page.waitForTimeout(1200);
}
const shot = (page: Page) => page.locator('.viewport canvas').first().screenshot();
// What each drawing of the view and of the shadow maps holds.
const watch = (page: Page) => page.evaluate(() => {
  const { app } = (window as any).__pjx, R = app.vp.renderer, was = R.render.bind(R), seen = (window as any).SEEN = { view: [] as number[], maps: [] as number[] };
  R.render = (s: any, c: any) => {
    was(s, c); if (s !== app.vp.scene || (!s.overrideMaterial && R.getRenderTarget())) return; // not the figures' own drawings, which come when they are ready
    const n = app.vp.sync.objectFor('S').children[0].geometry.index.count / 3; // as just drawn
    seen[s.overrideMaterial ? 'maps' : 'view'].push(n);
  };
});

test('trusses and scaffolds are plain boxes while the view turns or an item moves, and come back the same', async ({ page }) => {
  await stage(page); await watch(page);
  const full = await page.evaluate(() => { const { app } = (window as any).__pjx; app.vp.invalidate(); return app.vp.sync.objectFor('S').children[0].geometry.index.count / 3; });
  await expect.poll(() => page.evaluate(() => (window as any).SEEN.view.at(-1))).toBe(full); // the still picture: on a slow machine it comes later than any fixed wait
  const before = await shot(page);
  await page.screenshot({ path: 'test-results/plain/still.png' });
  const during = await page.evaluate(async () => {
    const { app } = (window as any).__pjx, S = (window as any).SEEN, frame = () => new Promise((r) => requestAnimationFrame(r)), full: boolean[] = [], view: number[] = [];
    for (let i = 0; i < 8; i++) { // the first drawing after each step: where drawing is slow the next one is already a still picture
      const n = S.view.length;
      app.store.commit('Move', (d: any) => { d.surfaces.find((s: any) => s.id === 'S').position[0] += i < 4 ? 0.1 : -0.1; }, { merge: 'm' }); do await frame(); while (S.view.length === n); view.push(S.view[n]);
      full.push(app.vp.sync.objectFor('S').children[0].geometry.index.count > 100); // clicks, snaps, figures and exports, between two drawings
    }
    app.store.commit('Move', (d: any) => { d.surfaces.find((s: any) => s.id === 'S').position[0] = -3; }, { merge: 'm' });
    return { view, maps: [...S.maps], full };
  });
  expect(during.view).toEqual(Array(8).fill(12)); // one box
  expect(during.maps.length).toBeGreaterThan(0);
  expect(new Set(during.maps)).toEqual(new Set([full])); // the shadows keep the real shape
  expect(during.full).not.toContain(false);
  await page.waitForTimeout(1500);
  await expect.poll(async () => (await shot(page)).equals(before)).toBe(true);

  await page.evaluate(() => { (window as any).SEEN.view.length = 0; });
  const b = (await page.locator('.viewport canvas').first().boundingBox())!, x = b.x + b.width / 2, y = b.y + b.height * 0.9;
  await page.mouse.move(x, y); await page.mouse.down({ button: 'right' });
  for (let i = 1; i <= 6; i++) { await page.mouse.move(x + i * 5, y); await page.evaluate(() => new Promise((r) => requestAnimationFrame(r))); }
  await page.screenshot({ path: 'test-results/plain/moving.png' });
  const n = await page.evaluate(async () => { const S = (window as any).SEEN, { vp } = (window as any).__pjx.app, from = S.view.length; vp.invalidate(); do await new Promise((r) => requestAnimationFrame(r)); while (S.view.length === from); const turning = S.view[from]; vp.screenshot(); return [turning, S.view.at(-1)]; });
  expect(await page.evaluate(() => (window as any).SEEN.view[0])).toBe(12); // turned, not only told to draw
  expect(n).toEqual([12, full]); // a picture taken meanwhile has the real one
  await page.mouse.up({ button: 'right' });
  await page.waitForTimeout(1500);
  await expect.poll(() => page.evaluate(() => (window as any).SEEN.view.at(-1))).toBe(full);
});

test('Simplify off: structures stay in full while something moves', async ({ page }) => {
  await stage(page);
  const button = page.getByRole('button', { name: 'Simplify', exact: true });
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  const during = () => page.evaluate(async () => {
    const S = (window as any).SEEN, { vp } = (window as any).__pjx.app, n = S.view.length;
    vp.camera.position.x += 0.2; vp.invalidate();
    do await new Promise((r) => requestAnimationFrame(r)); while (S.view.length === n);
    return S.view[n];
  });
  await watch(page);
  expect(await during()).toBe(12); // one box
  await button.click(); await page.waitForTimeout(1200);
  expect(await during()).toBeGreaterThan(100);
  await page.reload();
  await expect(button).toHaveAttribute('aria-pressed', 'false'); // kept
});
