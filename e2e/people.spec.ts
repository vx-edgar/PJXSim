// People from the Library: they cast shadows, show more detail close up, and the view can take their eyes.
import { test, expect } from '@playwright/test';
import { openLib } from './helpers';

test('a person: shadow, detail by distance, view from their eyes', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?debug');
  await page.getByRole('button', { name: 'From a preset' }).click();
  await page.getByRole('button', { name: 'Create project' }).click();
  await page.waitForFunction(() => !!(window as any).__pjx);
  const lit = () => page.evaluate(async () => { const { app, computeStats } = (window as any).__pjx; void computeStats; app.actions.select([]); await new Promise((r) => setTimeout(r, 1500)); for (let i = 0; i < 200 && (document.querySelector('.stats .updating') || !document.querySelector('.stats .meter-value')); i++) await new Promise((r) => setTimeout(r, 100)); return Number(document.querySelector('.stats .meter-value')?.textContent?.replace('%', '')); });
  const centre = () => page.evaluate(() => { const { app } = (window as any).__pjx; return app.vp.sync.centreOf(app.store.project.value.projectors[0].id)?.point; });
  const before = await lit(), plus = await centre();
  await openLib(page, 'People');
  await page.locator('.library').getByRole('button', { name: 'Man, standing', exact: true }).click();
  await page.waitForFunction(() => (window as any).__pjx.app.vp.sync.peopleDetails().length === 1);
  // in the beam: less of the screen is lit, and the + stays on the screen behind
  await page.evaluate(() => { const { app } = (window as any).__pjx, p = app.store.project.value, s = p.surfaces.at(-1), j = p.projectors[0];
    app.store.commit('Move', (d: any) => { d.surfaces.find((x: any) => x.id === s.id).position = [j.position[0], 0, 1.5]; }); });
  expect(await lit()).toBeLessThan(before);
  expect(await centre()).toEqual(plus);

  const detail = (z: number) => page.evaluate(async (z) => { const { app } = (window as any).__pjx, s = app.store.project.value.surfaces.at(-1); app.vp.setView('persp');
    app.vp.camera.position.set(s.position[0], 1, s.position[2] + z); app.vp.orbit.target.set(s.position[0], 0.9, s.position[2]); app.vp.orbit.update(); app.vp.invalidate();
    await new Promise((r) => setTimeout(r, 1500)); return app.vp.sync.peopleDetails()[0]; }, z);
  expect(await detail(2.5)).toBe('near/man-standing');
  expect(await detail(8)).toBe('mid/man-standing');
  expect(await detail(40)).toBe('far/man-standing');

  await page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.select([app.store.project.value.surfaces.at(-1).id]); });
  const insp = page.locator('.inspector');
  await insp.getByRole('radio', { name: 'Seated' }).click();
  await insp.getByRole('button', { name: 'View from this person' }).click();
  await page.waitForTimeout(500);
  await expect.poll(() => page.evaluate(() => { const { app } = (window as any).__pjx; app.vp.invalidate(); return { y: +app.vp.camera.position.y.toFixed(2), own: app.vp.sync.objectFor(app.store.project.value.surfaces.at(-1).id).children[0].visible }; })).toEqual({ y: 1.24, own: false }); // polled, asking for a new picture: the figures draw the scene from the lenses in between, and leave the person shown
  expect(await page.evaluate(() => { const { controlName, helpFor } = (window as any).__pjx;
    return [...document.querySelectorAll('.inspector :is(button,select,input,label.f,label.check), .library :is(button,summary)')].filter((e) => e.getClientRects().length && !helpFor(e)?.known).map((e) => { const n = controlName(e); return `${n.group} › ${n.name}`; }); })).toEqual([]);
  expect(errors).toEqual([]);
});

test('a selected seat does not tint the view from its own eyes, with or without the mouse on it', async ({ page }) => {
  await page.goto('/?debug');
  await page.getByRole('button', { name: 'From a preset' }).click();
  await page.getByRole('button', { name: 'Create project' }).click();
  await page.waitForFunction(() => !!(window as any).__pjx);
  await page.evaluate(async () => { const { app } = (window as any).__pjx; if (!app.store.project.value.seats.length) app.actions.addSeat(); app.actions.select([]); await app.vp.sync.whenDrawn(); app.vp.setView({ seat: app.store.project.value.seats[0].id }); });
  await page.mouse.move(400, 1); await page.waitForTimeout(800);
  // the average colour of the whole stage
  const colour = () => page.evaluate(async () => { const { app } = (window as any).__pjx; app.vp.invalidate(); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const d = document.createElement('canvas'); d.width = d.height = 32; const x = d.getContext('2d')!; x.drawImage(app.vp.renderer.domElement, 0, 0, 32, 32); const p = x.getImageData(0, 0, 32, 32).data, s = [0, 0, 0]; p.forEach((v, i) => { if (i % 4 < 3) s[i % 4] += v / 1024; }); return s; });
  const plain = await colour(), off = (c: number[]) => Math.max(...c.map((v, i) => Math.abs(v - plain[i])));
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.select([app.store.project.value.seats[0].id]); }); await page.waitForTimeout(400);
  if (process.env.HOVER_SHOTS) await page.screenshot({ path: `${process.env.HOVER_SHOTS}/seat-view.png` });
  expect(off(await colour())).toBeLessThan(2);
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.select([]); app.vp.sync.showHover({ id: app.store.project.value.seats[0].id, locked: false, inside: true }); });
  expect(off(await colour())).toBeLessThan(2);
});
