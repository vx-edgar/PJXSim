// Coverage looks: picked in Settings only, drawn the same by both renderers, and never in the projector's colour.
import { test, expect, type Page } from '@playwright/test';
import { freshPreset, openSettings } from './helpers';

const LOOKS = ['aurora', 'soft', 'ice', 'lagoon', 'glow', 'blueprint', 'hologram', 'halftone', 'champagne', 'pearl', 'projector'];
// Average colour of a patch of wall, lit by one projector.
const patch = (page: Page) => page.evaluate(async () => {
  const { app } = (window as any).__pjx;
  const img = new Image(); img.src = app.vp.snapshot({ kind: 'persp', name: 'x', position: [-1, 2, 5], target: [-1, 2, 0], up: [0, 1, 0], zoom: 1, mode: 'coverage' }, 400, 300); await img.decode();
  const c = document.createElement('canvas'); c.width = 400; c.height = 300; const g = c.getContext('2d')!; g.drawImage(img, 0, 0);
  const d = g.getImageData(100, 60, 60, 60).data, s = [0, 0, 0];
  for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) s[k] += d[i + k] / (d.length / 4);
  return s;
});

test('Settings lists the looks, the pick shows at once and stays; the test pattern panel has none of them', async ({ page }) => {
  await freshPreset(page);
  const first = await patch(page);
  await openSettings(page, 'Coverage look');
  const group = page.getByRole('radiogroup', { name: 'Coverage look' });
  await expect(group.getByRole('radio')).toHaveCount(11);
  await expect(group.getByRole('radio', { name: 'Aurora' })).toHaveAttribute('aria-checked', 'true');
  await group.getByRole('radio', { name: 'Champagne' }).click();
  await page.getByRole('button', { name: 'Done' }).click();
  const gold = await patch(page);
  expect(gold[0]).toBeGreaterThan(gold[2] + 40); expect(first[2]).toBeGreaterThan(first[0] + 40);
  // a projector's colour changes nothing
  await page.evaluate(() => (window as any).__pjx.app.store.commit('c', (d: any) => { for (const x of d.projectors) x.color = '#00ff00'; }));
  (await patch(page)).forEach((v, i) => expect(Math.abs(v - gold[i])).toBeLessThan(2));
  await page.evaluate(() => { const a = (window as any).__pjx.app; a.actions.select([a.store.project.value.projectors[0].id]); });
  await page.locator('.inspector').getByRole('button', { name: 'Image', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Image', exact: true }).getByRole('radio', { name: 'Champagne' })).toHaveCount(0);
  await page.reload(); // kept in this browser
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('pjx:defaults')!).look)).toBe('champagne');
});

test('both renderers draw every look alike', async ({ browser }, info) => {
  test.skip(info.project.name !== 'chromium', 'opens both renderers itself');
  const shots = await Promise.all(['webgl', 'webgpu'].map(async (renderer) => {
    const page = await (await browser.newContext()).newPage(), out: number[][] = [];
    await page.addInitScript((r) => { localStorage.setItem('pjx:forceWebGL', '1'); if (!localStorage.getItem('pjx:defaults')) localStorage.setItem('pjx:defaults', JSON.stringify({ renderer: r })); }, renderer);
    await freshPreset(page);
    for (const look of LOOKS) {
      await openSettings(page, 'Coverage look');
      await page.locator('.looks button').nth(LOOKS.indexOf(look)).click();
      await page.getByRole('button', { name: 'Done' }).click();
      out.push(await patch(page));
    }
    return out;
  }));
  LOOKS.forEach((l, i) => shots[0][i].forEach((v, k) => expect(Math.abs(v - shots[1][i][k]), `${l} ${shots[0][i]} / ${shots[1][i]}`).toBeLessThan(6)));
});
