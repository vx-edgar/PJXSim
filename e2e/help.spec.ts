import { test, expect, type Page } from '@playwright/test';
import { freshPreset, toolBtn, addItem, closeSettings, fileItem, settingsRow } from './helpers';

// Every visible control has tooltip + Info text (data-help id or its name in src/ui/help-text.ts).
const missing = (page: Page) => page.evaluate(() => {
  const sel = '[data-help],button,select,input,textarea,label.f,label.check,[role=menuitem],[role=tab],[role=radio]';
  const { controlName, helpFor } = (window as any).__pjx;
  return [...document.querySelectorAll(sel)].filter((e) => e.getClientRects().length && !helpFor(e)?.known)
    .map((e) => { const n = controlName(e); return (n.group ? `${n.group} › ` : '') + n.name; });
});

test('every control has help, the Info panel explains it, and Home and the guide open', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('dialog', { name: 'Dashboard' })).toBeVisible();
  expect(await missing(page)).toEqual([]);
  await freshPreset(page);
  expect(await missing(page)).toEqual([]);
  await page.evaluate(() => { const a = (window as any).__pjx.app; a.actions.select([a.store.project.value.projectors[0].id]); });
  expect(await missing(page)).toEqual([]);
  await page.locator('.inspector').getByLabel('Projectors in the stack').fill('2'); await page.keyboard.press('Enter');
  await page.locator('.inspector').getByRole('button', { name: 'Image', exact: true }).click();
  expect(await missing(page)).toEqual([]);
  await page.keyboard.press('Escape');
  await page.evaluate(() => { const a = (window as any).__pjx.app; a.actions.select([a.store.project.value.surfaces[0].id]); });
  expect(await missing(page)).toEqual([]);

  await page.evaluate(() => { const a = (window as any).__pjx.app; a.actions.addSurface('floor', { name: 'Floor plan', plan: 'x' }); });
  expect(await missing(page)).toEqual([]);

  await toolBtn(page, 'Save').hover(); await expect(page.getByRole('menuitem', { name: 'Save a copy' })).toBeVisible();
  expect(await missing(page)).toEqual([]);

  await expect(page.locator('.info-body')).toHaveCount(0); // folded until asked for
  await page.locator('.info-head').click();
  await page.locator('.inspector label.f', { hasText: 'Width' }).first().hover();
  await expect(page.locator('.info')).toContainText('Width');
  await (await fileItem(page, 'Export 3D')).click(); expect(await missing(page)).toEqual([]); // the File menu with its longest part open
  await (await fileItem(page, 'Report')).hover();
  await expect(page.locator('.tip')).toHaveText('Report (PDF) and CSV', { timeout: 3000 });
  await expect(page.locator('.info')).toContainText('photometric pages');
  await page.keyboard.press('Escape');
  await addItem(page, 'Surface'); expect(await missing(page)).toEqual([]); await addItem(page, 'Structure'); expect(await missing(page)).toEqual([]);
  await page.getByRole('button', { name: 'Snap', exact: true }).click(); expect(await missing(page)).toEqual([]); await page.keyboard.press('Escape');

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

  await toolBtn(page, 'Dashboard').click();
  await expect(page.locator('.home')).toContainText('Flat wall');
  await page.getByRole('searchbox', { name: 'Search projects' }).fill('zzz');
  await expect(page.locator('.home-empty')).toContainText('No project matches');
});

test('Settings: five tabs, rows that open one at a time, each with help; it reopens where it was', async ({ page }) => {
  await freshPreset(page);
  await toolBtn(page, 'Settings').click();
  const tabs = page.getByRole('dialog', { name: 'Settings' }).getByRole('tab'), panel = page.getByRole('tabpanel'), rows = panel.locator('.set-top');
  await expect(tabs).toHaveText(['Look', 'View', 'Working', 'Shortcuts', 'Sharing', 'About']);
  for (const name of await tabs.allTextContents()) {
    await tabs.filter({ hasText: name }).click();
    await expect(panel).toHaveAccessibleName(name);
    for (let i = 0; i < await rows.count(); i++) {
      if (await rows.nth(i).getAttribute('aria-expanded') !== 'true') await rows.nth(i).click();
      await expect(panel.locator('.set-top[aria-expanded=true]')).toHaveCount(1);
      const row = await rows.nth(i).getAttribute('aria-label');
      if (row === 'Open source licenses') { // the parts and their texts, opened one at a time
        await panel.getByText('three-bvh-csg').click();
        await expect(panel).toContainText('Permission is hereby granted'); await expect(panel).toContainText('MakeHuman');
      }
      expect(await missing(page), `${name} › ${row}`).toEqual([]);
    }
  }
  await tabs.last().click(); await page.keyboard.press('ArrowLeft'); // from the last tab
  await expect(tabs.filter({ hasText: 'Sharing' })).toBeFocused(); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft');
  await expect(tabs.filter({ hasText: 'Working' })).toBeFocused();
  await settingsRow(page, 'Snapping'); await expect(panel).toContainText('Move step');
  await closeSettings(page);
  await toolBtn(page, 'Settings').click();
  await expect(panel).toHaveAccessibleName('Working'); await expect(panel).toContainText('Move step');
});
