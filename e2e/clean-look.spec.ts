// The design review of 29 December 2026: maps keep their colours, an empty project says where to start, beam labels stay whole.
import { expect, test, type Page } from '@playwright/test';
import { analysis, count, freshPreset } from './helpers';

const shown = (page: Page) => page.evaluate(() => new Promise<{ tint: number; line: number }>((done) => { const { app } = (window as any).__pjx; app.vp.invalidate();
  requestAnimationFrame(() => requestAnimationFrame(() => { const n = { tint: 0, line: 0 }; app.vp.scene.traverse((o: any) => { if (o.userData.tintOf && o.visible) { let ring = false; o.traverse((c: any) => { ring ||= c.isInstancedMesh; }); n[ring ? 'line' : 'tint']++; } }); done(n); })); }));

test('a selected surface is tinted in Coverage; a map keeps the colours of its legend and has a blue outline round it', async ({ page }) => {
  await freshPreset(page);
  await page.locator('.outliner').getByText('Screen wall', { exact: true }).click();
  await expect.poll(() => shown(page)).toEqual({ tint: 1, line: 0 });
  for (const m of ['Brightness', 'Pixels', 'Overlap'] as const) { await analysis(page, m); await expect.poll(() => shown(page), m).toEqual({ tint: 0, line: 1 }); }
  // the middle of the wall is the same with and without the selection, and only the selection has the line's blue
  const look = () => page.evaluate(() => { const { app } = (window as any).__pjx, c = app.vp.renderer.domElement as HTMLCanvasElement; app.vp.render?.();
    const d = document.createElement('canvas'); d.width = c.width; d.height = c.height; const g = d.getContext('2d')!; g.drawImage(c, 0, 0); const p = g.getImageData(0, 0, c.width, c.height).data; let blue = 0;
    for (let i = 0; i < p.length; i += 4) if (Math.abs(p[i] - 0x3f) + Math.abs(p[i + 1] - 0xb7) + Math.abs(p[i + 2] - 0xff) < 12) blue++; return blue; });
  const on = await look(); await page.evaluate(() => (window as any).__pjx.app.actions.select([])); await expect.poll(async () => on - await look()).toBeGreaterThan(500);
});

test('an empty project offers the first step on the stage and shows its totals', async ({ page }) => {
  await page.goto('/'); await page.getByRole('button', { name: 'Empty project' }).click();
  const start = page.getByRole('group', { name: 'Start here' }), side = page.getByRole('region', { name: 'Inspector' });
  await start.getByRole('button', { name: 'Add a surface' }).click(); await page.getByRole('menuitem', { name: 'Dome' }).click();
  expect(await count(page, 'Surfaces')).toBe(1); await expect(start).toHaveCount(0);
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.addProjector(); app.store.commit('x', (d: any) => { d.projectors[0].lumens = 12000; d.name = 'My show'; }); app.actions.select([]); });
  await expect(side.getByRole('heading', { name: 'My show' })).toBeVisible();
  await expect(side).toContainText('Total light12,000 lm'); await expect(side).toContainText('Surfaces and models1');
});

test('a shift slider fills from 0 in the middle', async ({ page }) => {
  await freshPreset(page);
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.select([app.store.project.value.projectors[0].id]); });
  const s = page.getByRole('slider', { name: 'Shift horizontal' }), fill = () => s.evaluate((e: HTMLElement) => ['--from', '--at'].map((v) => Math.round(parseFloat(e.style.getPropertyValue(v)))));
  await s.fill('0'); expect(await fill()).toEqual([50, 50]);
  await s.press('ArrowLeft'); const [a, b] = await fill(); expect(a).toBeLessThanOrEqual(50); expect(b).toBe(50);
});

test('a beam label near the edge of the view moves in', async ({ page }) => {
  await freshPreset(page);
  const out = await page.evaluate(async () => { // slide the view until the labels' points reach its edges; each label's own box is worked out as it is drawn
    const { app, THREE } = (window as any).__pjx, { vp } = app, next = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    app.actions.select([app.store.project.value.projectors[0].id]); await next();
    let seen = 0; const cut: string[] = [];
    for (let i = 0; i < 24; i++) {
      vp.orbit.target.x += 0.25; vp.camera.position.x += 0.25; vp.orbit.update(); vp.invalidate(); await next();
      const cam = vp.camera; vp.scene.traverse((o: any) => {
        if (!o.isSprite || o.frustumCulled) return;
        const p = o.getWorldPosition(new THREE.Vector3()), v = p.clone().applyMatrix4(cam.matrixWorldInverse), n = p.clone().project(cam), P = cam.projectionMatrix.elements;
        const w = P[11] ? -v.z : 1, half = (o.scale.x * P[0]) / 2 / w; if (w <= 0 || Math.abs(n.x) > 1 || Math.abs(n.y) > 1) return;
        const mid = n.x + (0.5 - o.center.x) * 2 * half; if (o.center.x !== 0.5) seen++;
        if (Math.abs(mid) + half > 1.001) cut.push(`${i}: ${mid.toFixed(2)} ± ${half.toFixed(2)}`);
      });
    }
    return { seen, cut };
  });
  expect(out.cut).toEqual([]); expect(out.seen).toBeGreaterThan(0);
});

test('the Brightness card turns low and wide when it would cover over a fifth of the 3D view', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 }); await freshPreset(page); await analysis(page, 'Brightness');
  const card = page.getByRole('group', { name: 'Brightness scale' });
  await expect(card).not.toHaveClass(/low/); await expect(card.locator('.to').first()).toBeVisible();
  await page.setViewportSize({ width: 1366, height: 768 }); await expect(card).toHaveClass(/low/); await expect(card.locator('.to').first()).toBeHidden();
  await page.setViewportSize({ width: 1920, height: 1080 }); await expect(card).not.toHaveClass(/low/);
});
