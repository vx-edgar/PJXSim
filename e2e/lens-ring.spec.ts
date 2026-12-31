import { test, expect } from '@playwright/test';
import { freshPreset } from './helpers';

test('lens ring on a computer: the wheel turns the value picked on top, Ctrl fine, Shift coarse, one Undo a turn', async ({ page }) => {
  await freshPreset(page);
  const first = () => page.evaluate(() => { const p = (window as any).__pjx.app.store.project.value.projectors[0]; return { zoom: p.throwRatio, h: p.shiftH, pan: p.pan * 180 / Math.PI, max: p.limits.throwMax }; });
  const act = (f: string) => page.evaluate((x) => { const a = (window as any).__pjx.app; new Function('a', x)(a); }, f), pick = (n: number) => act(`a.actions.select(a.store.project.value.projectors.slice(0, ${n}).map((p) => p.id))`);
  const ring = page.locator('.lens-ring'), roll = async (dy: number, key?: string) => { if (key) await page.keyboard.down(key); await page.mouse.wheel(0, dy); if (key) await page.keyboard.up(key); };
  await pick(0); await expect(ring).toHaveCount(0); await pick(2); await expect(ring).toHaveCount(0); await pick(1); await expect(ring).toBeVisible();

  const from = Math.round((await first()).zoom * 100) / 100, camera = () => page.evaluate(() => (window as any).__pjx.app.vp.camera.position.toArray()), eye = await camera(); // the ring rounds to its ticks
  await ring.getByRole('tab', { name: 'Zoom' }).click(); // the mouse stays there: the wheel works over the values too
  await roll(-100); await expect.poll(async () => (await first()).zoom).toBeCloseTo(from + 0.01, 6);
  await roll(-100, 'Control'); await expect.poll(async () => (await first()).zoom).toBeCloseTo(from + 0.011, 6); await expect(ring.getByRole('tab', { name: 'Zoom' })).toContainText(`${(from + 0.011).toFixed(3)}:1`);
  await roll(-100, 'Shift'); await expect.poll(async () => (await first()).zoom).toBeCloseTo(Math.round((from + 0.111) * 100) / 100, 6);
  await page.waitForTimeout(700); await act('a.store.undo()'); await expect.poll(async () => (await first()).zoom).toBeCloseTo(from, 2); // the whole turn
  for (let i = 0; i < 9; i++) await roll(-100, 'Shift'); await expect.poll(async () => { const p = await first(); return p.max - p.zoom; }).toBeCloseTo(0, 6); // ends where the lens ends
  expect(await camera()).toEqual(eye); // and the view stayed

  await ring.getByRole('tab', { name: 'Pan' }).click(); const pan = (await first()).pan, dial = (await ring.getByRole('slider').boundingBox())!;
  await page.mouse.move(dial.x + dial.width / 2, dial.y + 30); await roll(100); await expect.poll(async () => (await first()).pan).toBeCloseTo(Math.round(pan * 2) / 2 - 0.5, 4);
  await act("a.store.commit('Lock', (d) => { d.projectors[0].aimLock = { x: 0, y: 0, z: 0 }; })"); await expect(ring.getByRole('tab', { name: 'Pan' })).toBeDisabled(); const locked = (await first()).pan;
  await roll(100); expect((await first()).pan).toBe(locked);
  await ring.getByRole('tab', { name: 'Shift H' }).click(); await roll(-100); await expect.poll(async () => (await first()).h).toBeCloseTo(1, 6);

  // a right-click puts a value back, also one that is not picked, as one step for Undo; a locked aim stays
  await ring.getByRole('tab', { name: 'Shift H' }).click({ button: 'right' }); await expect.poll(async () => (await first()).h).toBe(0);
  await act('a.store.undo()'); await expect.poll(async () => (await first()).h).toBeCloseTo(1, 6);
  await ring.getByRole('tab', { name: 'Zoom' }).click({ button: 'right' }); await expect(ring.getByRole('tab', { name: 'Zoom' })).toHaveAttribute('aria-selected', 'true');
  await expect.poll(() => page.evaluate(() => { const p = (window as any).__pjx.app.store.project.value.projectors[0]; return p.throwRatio - Math.min(p.limits.throwMax, Math.max(p.limits.throwMin, 1.5)); })).toBe(0);
  await act("a.store.commit('Free', (d) => { delete d.projectors[0].aimLock; d.projectors[0].pan = 0.3; d.projectors[0].tilt = -0.0001; })"); await expect(ring.getByRole('tab', { name: 'Tilt' })).toHaveText('0.0°Tilt'); // no -0.0
  await ring.getByRole('tab', { name: 'Pan' }).click(); await ring.getByRole('slider').click({ button: 'right' }); await expect.poll(async () => (await first()).pan).toBe(0);
  await ring.getByRole('tab', { name: 'Shift H' }).click(); await roll(-100); await expect.poll(async () => (await first()).h).toBeCloseTo(2, 6);

  // its lock: the ring stays, faded, and unlocks also what a group or a layer holds
  const isLocked = () => page.evaluate(() => !!(window as any).__pjx.app.store.project.value.projectors[0].locked), h = (await first()).h;
  await ring.getByRole('button', { name: 'Lock projector' }).click(); expect(await isLocked()).toBe(true); await expect(ring).toHaveClass(/locked/);
  await ring.getByRole('tab', { name: 'Shift H' }).hover(); await roll(-100); await ring.getByRole('tab', { name: 'Shift H' }).click({ button: 'right' }); expect((await first()).h).toBe(h);
  await ring.getByRole('button', { name: 'Unlock projector' }).click(); expect(await isLocked()).toBe(false); await expect(ring).not.toHaveClass(/locked/);
  await act("a.actions.addViewLayer(); a.store.commit('On it', (d) => { const l = d.viewLayers.at(-1); l.locked = true; d.projectors[0].viewLayerId = l.id; })"); await expect(ring).toHaveClass(/locked/);
  await ring.getByRole('button', { name: 'Unlock projector' }).click(); await expect(ring).not.toHaveClass(/locked/); await ring.getByRole('tab', { name: 'Shift H' }).hover(); await roll(-100); await expect.poll(async () => (await first()).h).toBeCloseTo(h + 1, 6);

  // no legend lies on it, whatever the map and the window
  for (const width of [1280, 1440, 1700, 2200]) for (const mode of ['coverage', 'brightness', 'pixels']) {
    await page.setViewportSize({ width, height: 900 }); await act(`a.store.commit('Map', (d) => { d.settings.mode = '${mode}'; })`);
    await expect.poll(() => page.evaluate(() => { const [a, b] = ['.lens-ring', '.legend'].map((s) => document.querySelector(s)!.getBoundingClientRect()); return a.right <= b.left || b.right <= a.left || b.bottom <= a.top; }), `${mode} at ${width}`).toBe(true);
  }
  await page.getByRole('radio', { name: 'Measure', exact: true }).click(); await expect(ring).toHaveCount(0);
});
