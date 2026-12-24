import { test, expect, type Page } from '@playwright/test';
import { freshPreset, toolBtn } from './helpers';

// Every visible control has tooltip + Info text (data-help id or its name in src/ui/help-text.ts).
const missing = (page: Page) => page.evaluate(() => {
  const sel = '[data-help],button,select,input,textarea,label.f,label.check,[role=menuitem],[role=tab],[role=radio]';
  const { controlName, helpFor } = (window as any).__pjx;
  return [...document.querySelectorAll(sel)].filter((e) => e.getClientRects().length && !helpFor(e)?.known)
    .map((e) => { const n = controlName(e); return (n.group ? `${n.group} › ` : '') + n.name; });
});

test('every control has help, the Info panel explains it, and Home and the guide open', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('dialog', { name: 'Home' })).toBeVisible();
  expect(await missing(page)).toEqual([]);
  await freshPreset(page);
  expect(await missing(page)).toEqual([]);
  await page.evaluate(() => { const a = (window as any).__pjx.app; a.actions.select([a.store.project.value.projectors[0].id]); });
  expect(await missing(page)).toEqual([]);
  await page.locator('.inspector').getByLabel('Projectors in the stack').fill('2'); await page.keyboard.press('Enter');
  await page.locator('.inspector').getByRole('button', { name: 'Test pattern' }).click();
  expect(await missing(page)).toEqual([]);
  await page.keyboard.press('Escape');
  await page.evaluate(() => { const a = (window as any).__pjx.app; a.actions.select([a.store.project.value.surfaces[0].id]); });
  expect(await missing(page)).toEqual([]);

  await page.locator('.inspector label.f', { hasText: 'Width' }).first().hover();
  await expect(page.locator('.info')).toContainText('Width');
  await toolBtn(page, 'Report').hover();
  await expect(page.locator('.tip')).toHaveText('Report (PDF) and CSV', { timeout: 3000 });
  await expect(page.locator('.info')).toContainText('photometric pages');

  await page.keyboard.press('F1');
  await expect(page.getByRole('dialog', { name: 'User guide' })).toContainText('Your first plan in five minutes');
  await page.getByRole('searchbox', { name: 'Search the guide' }).fill('throw ratio');
  await page.locator('.guide-hit', { hasText: 'Projector and lens settings' }).click();
  await expect(page.locator('.guide-page h1')).toHaveText('Projector and lens settings');
  // a section under the open chapter, and a link to a section of another chapter
  await page.locator('.guide-sub', { hasText: 'Several projectors at once' }).click();
  await expect(page.locator('#several-projectors-at-once')).toBeInViewport();
  await page.locator('.guide-page').getByRole('link', { name: 'selection dropdown' }).click();
  await expect(page.locator('.guide-page h1')).toHaveText('Selecting and the Scene list');
  await expect(page.locator('#select-every-item-of-a-type')).toBeInViewport();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'User guide' })).toHaveCount(0);

  await toolBtn(page, 'Home').click();
  await expect(page.locator('.home')).toContainText('Flat wall');
  await page.getByRole('searchbox', { name: 'Search projects' }).fill('zzz');
  await expect(page.locator('.home-empty')).toContainText('No project matches');
});
