// Check clearance: projectors too close together get a warning, in the panel and the scene list.
import { test, expect } from '@playwright/test';
import { freshPreset } from './helpers';

test('check clearance warns about projectors too close together, and clears when moved apart', async ({ page }) => {
  await freshPreset(page);
  const move = (x: number) => page.evaluate((x) => { const a = (window as any).__pjx.app; a.store.commit('m', (d: any) => { d.projectors[1].position = [x, 2, 9.5]; d.projectors[0].position = [-2.3, 2, 9.5]; }); }, x);
  await move(-1.5);
  await page.getByRole('button', { name: 'Check clearance' }).click();
  const panel = page.getByRole('region', { name: 'Clearance check' });
  await expect(panel.locator('li')).toHaveCount(2);
  await expect(panel).toContainText('PJ 1 right');
  await expect(page.locator('.tree .warn-inline')).toHaveCount(2);
  await move(2.3);
  await expect(panel).toContainText('have their space');
  await expect(page.locator('.tree .warn-inline')).toHaveCount(0);
  await page.getByRole('button', { name: 'Close clearance check' }).click();
  await expect(panel).toHaveCount(0);
});
