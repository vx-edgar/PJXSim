import { test, expect } from '@playwright/test';
import { freshPreset } from './helpers';

test.use({ hasTouch: true, isMobile: true });
for (const [w, h] of [[1376, 1032], [1194, 834], [1032, 1376], [820, 1180], [744, 1133]]) test(`lens ring in Classic on an iPad, ${w} x ${h}: slides, locks and lies on nothing`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: h }); await freshPreset(page);
  const act = (f: string) => page.evaluate((x) => { const a = (window as any).__pjx.app; return new Function('a', x)(a); }, f), ring = page.locator('.lens-ring');
  await act('a.actions.select([])'); await expect(ring).toHaveCount(0);
  await act('a.actions.select([a.store.project.value.projectors[0].id])'); await expect(ring).toHaveCount(1); await expect(ring).toBeVisible();
  const zoom = () => act('return a.store.project.value.projectors[0].throwRatio'), from = await zoom(), dial = (await ring.getByRole('slider').boundingBox())!, x = dial.x + dial.width / 2, y = dial.y + 30;
  const slide = async () => { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x - 60, y, { steps: 4 }); await page.mouse.up(); };
  await slide(); await expect.poll(zoom).toBeGreaterThan(from);
  await ring.getByRole('button', { name: 'Lock projector' }).tap(); await expect(ring).toHaveClass(/locked/); const held = await zoom(); await slide(); expect(await zoom()).toBe(held);
  await ring.getByRole('button', { name: 'Unlock projector' }).tap(); await expect(ring).not.toHaveClass(/locked/);

  const hits = () => page.evaluate(() => {
    const own = document.querySelector('.lens-ring')!.getBoundingClientRect(), stage = document.querySelector('.viewport-wrap')!.getBoundingClientRect();
    const on = [...document.querySelectorAll('.legend, .clearance-panel, .cube-stage, .cube-rail, .seat-stick, .toolbar, .viewbar, .centre-foot, aside')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.height && Math.min(r.right, own.right) - Math.max(r.left, own.left) > 1 && Math.min(r.bottom, own.bottom) - Math.max(r.top, own.top) > 1; }).map((e) => e.className);
    return own.left < stage.left || own.right > stage.right || own.bottom > stage.bottom ? [...on, 'outside'] : on;
  });
  const maps = async (when: string) => { for (const mode of ['coverage', 'brightness', 'pixels']) { await act(`a.store.commit('Map', (d) => { d.settings.mode = '${mode}'; })`); await expect.poll(hits, `${mode}, ${when}`).toEqual([]); } };
  await maps('panels open');
  await act("a.actions.addSeat(); a.vp.setView({ seat: a.store.project.value.seats[0].id }); a.actions.select([a.store.project.value.projectors[0].id])");
  await expect(page.getByRole('button', { name: 'Look around' })).toBeVisible(); await maps('from a seat');
  await act("a.vp.setView('persp')");
  for (const name of w > h ? ['Left panel handle', 'Right panel handle'] : ['Side panel handle']) { await page.getByRole('button', { name, exact: true }).tap(); await maps(`${name} tapped`); }
});
