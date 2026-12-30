// Resolution and Aspect ratio of a projector: with Quad Pixel Drive or native, and an image that uses part of the chip.
import { test, expect } from '@playwright/test';
import { freshPreset } from './helpers';

test('projector: pick its output resolution and the shape of its image', async ({ page }) => {
  await freshPreset(page);
  await page.evaluate(() => { const a = (window as any).__pjx.app; a.actions.select([a.store.project.value.projectors[0].id]); });
  const i = page.locator('.inspector'), first = () => page.evaluate(() => {
    const a = (window as any).__pjx.app, { resX, resY, throwRatio, lumens, chip } = a.store.project.value.projectors[0];
    return { res: `${resX}x${resY}`, throwRatio, lumens, chip };
  });
  await i.getByLabel('Model', { exact: true }).fill('RQ35K2'); await page.keyboard.press('Enter');
  const res = i.getByRole('combobox', { name: 'Resolution', exact: true }), shape = i.getByRole('combobox', { name: 'Aspect ratio', exact: true }), was = await first();
  await expect(res.locator('option')).toHaveText(['4K, Quad Pixel Drive on', 'WUXGA, native resolution']);
  await expect(shape.locator('option')).toHaveText(['16:10 (3840 × 2400)', '16:9 (3840 × 2160)', '4:3 (3200 × 2400)']);
  await res.selectOption('WUXGA, native resolution');
  expect(await first()).toEqual({ ...was, res: '1920x1200' });
  await shape.selectOption('4:3 (1600 × 1200)');
  const cut = await first();
  expect(cut.res).toBe('1600x1200'); expect(cut.lumens).toBe(was.lumens); expect(cut.chip).toBeCloseTo(5 / 6, 6); expect(cut.throwRatio).toBeCloseTo(was.throwRatio * 1.2, 6);
  await expect(i.getByText('Uses 83 % of the chip')).toBeVisible();
  await res.selectOption('4K, Quad Pixel Drive on'); // the shape stays
  expect((await first()).res).toBe('3200x2400');
  await shape.selectOption('16:10 (3840 × 2400)');
  const back = await first(); expect(back.res).toBe(was.res); expect(back.throwRatio).toBeCloseTo(was.throwRatio, 9); expect(back.chip).toBeUndefined();
  // all of them at once, and a model with one resolution
  await page.evaluate(() => { const a = (window as any).__pjx.app; a.actions.select(a.store.project.value.projectors.map((p: any) => p.id)); });
  await i.getByLabel('Model', { exact: true }).fill('MZ20KL'); await page.keyboard.press('Enter');
  await expect(res).toBeDisabled(); await expect(res.locator('option')).toHaveText(['WUXGA, native resolution']);
  await shape.selectOption('16:9 (1920 × 1080)');
  expect(await page.evaluate(() => (window as any).__pjx.app.store.project.value.projectors.every((p: any) => p.resY === 1080 && p.chip))).toBe(true);
});
