import { test, expect } from '@playwright/test';
import { freshPreset, pickPattern } from './helpers';

test('dome and globe patterns: offered only with a dome or globe, and shown only on it', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await freshPreset(page);
  const select = (kind: string) => page.evaluate((k) => { const { app } = (window as any).__pjx, p = app.store.project.value; app.actions.select([k === 'projector' ? p.projectors[0].id : p.surfaces.find((s: any) => s.kind === k).id]); }, kind);
  const field = page.locator('.inspector').getByRole('button', { name: 'Image', exact: true }), group = page.getByRole('dialog', { name: 'Image', exact: true }).getByRole('heading', { name: 'Dome and globe' });
  await select('projector'); await field.click(); await expect(page.getByRole('dialog', { name: 'Image', exact: true })).toBeVisible();
  await expect(group).toHaveCount(0); await pickPattern(page, 'Grid');

  // a globe in front of a wall, one projector on both
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.addSurface('sphere'); app.store.commit('Place', (d: any) => {
    d.projectors.splice(1); Object.assign(d.projectors[0], { position: [0, 2, 9], pan: 0, tilt: 0, shiftH: 0, shiftV: 0, throwRatio: 1 }); delete d.projectors[0].aimLock;
    const g = d.surfaces.find((s: any) => s.kind === 'sphere'), w = d.surfaces.find((s: any) => s.kind === 'wall'); delete g.parentId; Object.assign(g, { position: [0, 0.5, 0], params: { radius: 1.5 } }); Object.assign(w, { position: [0, 0, -3], params: { width: 10, height: 6 } });
  }); });
  await select('wall'); await field.click(); await expect(page.getByRole('dialog', { name: 'Image', exact: true })).toBeVisible(); await expect(group).toHaveCount(0); await pickPattern(page, 'Checkerboard'); // not for a wall's own content
  await select('projector'); await field.click(); await expect(group).toHaveCount(1);
  // the colour at a point of the scene, straight from the front
  const at = (...points: number[][]) => page.evaluate(async (points) => {
    const { app: { vp, actions } } = (window as any).__pjx; actions.select([]); vp.setView('persp'); vp.camera.position.set(0, 2, 8); vp.orbit.target.set(0, 2, 0); vp.orbit.update(); vp.invalidate();
    await new Promise((r) => setTimeout(r, 1200));
    const im = new Image(); im.src = vp.screenshot(); await im.decode();
    const c = Object.assign(document.createElement('canvas'), { width: im.width, height: im.height }), g = c.getContext('2d')!; g.drawImage(im, 0, 0); vp.camera.updateMatrixWorld();
    return points.map((q) => { const v = vp.camera.position.clone().set(...(q as [number, number, number])).project(vp.camera); return [...g.getImageData(((v.x + 1) / 2) * im.width, ((1 - v.y) / 2) * im.height, 1, 1).data].slice(0, 3); });
  }, points);
  const on = (az: number, el: number) => { const a = az * Math.PI / 180, e = el * Math.PI / 180; return [1.5 * Math.sin(a) * Math.cos(e), 2 + 1.5 * Math.sin(e), 1.5 * Math.cos(a) * Math.cos(e)]; };
  await pickPattern(page, 'Compass colours');
  const check = async (left: number, right: number) => { // wedge 12 is magenta, 2 orange
    const [magenta, orange] = await at(on(left, 7.5), on(right, 7.5));
    expect(magenta[2], `${magenta} ${orange}`).toBeGreaterThan(magenta[1] + 25);
    expect(orange[1], `${magenta} ${orange}`).toBeGreaterThan(orange[2] + 15);
  };
  await check(-30, 30);
  const [wall] = await at([-2.6, 3.8, -3]);
  expect(Math.max(...wall), String(wall)).toBeLessThan(12); // nothing on the wall
  // the same as the globe's own content, also on a mirrored copy
  await select('sphere'); await pickPattern(page, 'Compass colours'); await select('projector'); await pickPattern(page, 'Surface content');
  await check(-30, 30);
  await page.evaluate(() => (window as any).__pjx.app.store.commit('Flip', (d: any) => { d.surfaces.find((s: any) => s.kind === 'sphere').flip = [-1, 1, 1]; }));
  await check(-30, 30);
  expect(errors).toEqual([]);
});
