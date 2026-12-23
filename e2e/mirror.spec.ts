// Fold mirror: the inspector fields, the plate warning and Fit plate to beam.
import { test, expect } from '@playwright/test';
import { freshPreset } from './helpers';

test('fold mirror: on, warns when the plate is too small, Fit plate to beam fixes it', async ({ page }) => {
  await freshPreset(page);
  await page.locator('.scene-list, aside').getByText('PJ 1', { exact: true }).first().click();
  await page.getByLabel('Mirror in front of the lens').check();
  const lit = () => page.evaluate(() => { const a = (window as any).__pjx.app, p = a.store.project.value; return { real: p.projectors[0], f: a.actions.litProjectors(p)[0] }; });
  let s = await lit();
  expect(s.real.mirror.on).toBe(true);
  expect(s.f.lumens).toBeCloseTo(s.real.lumens * 0.95, 3); // reflectivity
  expect(s.f.position).not.toEqual(s.real.position); // the light comes from the mirrored lens
  await page.getByLabel('Plate width').fill('20'); await page.getByLabel('Plate width').press('Enter');
  await expect(page.getByText('The beam runs past the plate')).toBeVisible();
  await page.getByRole('button', { name: 'Fit plate to beam' }).click();
  await expect(page.getByText('The beam runs past the plate')).toHaveCount(0);
  s = await lit();
  expect(s.real.mirror.width).toBeGreaterThan(0.02);
});
