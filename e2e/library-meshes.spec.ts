// A brand's 3D shapes are read when one is first drawn, not at the start; the real case then takes the plain one's place.
import { test, expect } from '@playwright/test';
import { freshPreset } from './helpers';

test('the 3D shapes of a brand come in with its first projector', async ({ page }) => {
  const asked: string[] = []; page.on('request', (r) => { if (r.url().includes('-meshes.json')) asked.push(r.url().split('/').pop()!); });
  let go = () => {}; const held = new Promise<void>((r) => { go = r; });
  await page.route('**/library/panasonic-meshes.json', async (r) => { await held; await r.continue(); });
  await page.goto('/');
  await expect(page.locator('.outliner')).toBeAttached();
  expect(asked).toEqual([]);
  await freshPreset(page);
  const points = () => page.evaluate(() => (window as any).__pjx.app.vp.sync.exportRoots().projectors.map(([, g]: any) => g.userData.box.geometry.getAttribute('position').count));
  const plain = await points();
  const ready = page.evaluate(() => (window as any).__pjx.app.vp.sync.whenDrawn());
  go(); await ready;
  const real = await points();
  expect(real).toHaveLength(plain.length);
  real.forEach((n: number, i: number) => expect(n).toBeGreaterThan(plain[i] * 5));
  expect([...new Set(asked)]).toEqual(['panasonic-meshes.json']);
  expect(asked).toHaveLength(1);
});
