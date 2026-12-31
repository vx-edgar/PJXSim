import { test, expect, type Page } from '@playwright/test';
import { freshPreset } from './helpers';

const PICK = (page: Page) => page.evaluate(() => { const a = (window as any).__pjx, m = a.findModel('panasonic-pt-rq45k'); a.app.actions.addProjector(m); });
const last = (page: Page) => page.evaluate(() => { const p = (window as any).__pjx.app.store.project.value.projectors.at(-1); return { lens: p.lensName, pos: p.position }; });
const field = (page: Page) => page.locator('.inspector').getByRole('combobox', { name: 'Lens', exact: true });

test('lens list: shortest throw first, the range of each on one scale, picked by mouse or keys', async ({ page }) => {
  await freshPreset(page); await PICK(page);
  const list = page.getByRole('listbox', { name: 'Lens' }), rows = list.getByRole('option'), before = await last(page);
  await page.locator('.lens-select').click();
  await expect(rows.first()).toContainText('ET-D75LE95'); await expect(rows.nth(-2)).toContainText('ET-D3LET80'); await expect(rows.last()).toContainText('Custom lens');
  await expect(list.locator('[aria-selected=true]')).toContainText(before.lens);
  // the dashed line is the zoom now, so it crosses the bar of the lens in use; the list stays inside the window
  const on = list.locator('.lens-row.on'), bar = (await on.locator('.bar').boundingBox())!, now = (await on.locator('.now').boundingBox())!, box = (await list.boundingBox())!;
  expect(now.x).toBeGreaterThanOrEqual(bar.x - 1); expect(now.x).toBeLessThanOrEqual(bar.x + bar.width + 1);
  expect(box.x).toBeGreaterThanOrEqual(0); expect(box.x + box.width).toBeLessThanOrEqual(1432); expect(box.y + box.height).toBeLessThanOrEqual(900);
  await rows.filter({ hasText: 'ET-D3LET30' }).click();
  await expect(list).toHaveCount(0); expect((await last(page)).lens).toBe('ET-D3LET30');
  // keys: the arrows walk the list and leave the projector where it is
  await field(page).focus(); await page.keyboard.press('ArrowDown'); await expect(list).toBeVisible();
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter');
  expect(await last(page)).toEqual({ lens: 'ET-D3LET40', pos: before.pos }); await expect(field(page)).toBeFocused();
  await page.keyboard.press('Enter'); await page.keyboard.press('Escape'); await expect(list).toHaveCount(0); expect((await last(page)).lens).toBe('ET-D3LET40');
  // a press outside shuts it; several projectors have the same list
  await page.locator('.lens-select').click(); await page.mouse.click(500, 450); await expect(list).toHaveCount(0);
  await page.getByLabel('What clicks select').selectOption('projector'); await page.locator('.lens-select').click(); await expect(list).toBeVisible();
});

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 1180, height: 820 } });
  test('lens list: a tap opens it, a tap picks', async ({ page }) => {
    await freshPreset(page); await PICK(page);
    await page.locator('.lens-select').tap();
    const row = page.getByRole('listbox', { name: 'Lens' }).getByRole('option').filter({ hasText: 'ET-D3LET30' });
    expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await row.tap(); expect((await last(page)).lens).toBe('ET-D3LET30');
  });
});
