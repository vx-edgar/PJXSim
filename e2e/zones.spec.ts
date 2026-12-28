// Zones: projects inside the project, each with its own scene and its own report (src/model/zones.ts).
import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { count, freshPreset, toolBtn } from './helpers';

const menu = (page: Page) => page.locator('.topbar').getByRole('button', { name: /^Zone/ });
const pick = async (page: Page, name: string | RegExp) => { await menu(page).click(); await page.getByRole('menuitem', { name }).click(); };
const camera = (page: Page) => page.evaluate(() => (window as any).__pjx.app.vp.camera.position.toArray().map((v: number) => +v.toFixed(2)));
const rename = async (page: Page, name: string) => { await pick(page, 'Rename zone…'); await page.getByLabel('Zone name').fill(name); await page.keyboard.press('Enter'); };

test('add, switch, undo; each zone keeps its scene and its camera', async ({ page }) => {
  await freshPreset(page);
  const projectors = await count(page, 'Projectors');
  await page.evaluate(() => { const { vp } = (window as any).__pjx.app; vp.camera.position.set(3, 4, 20); vp.orbit.update(); });
  const was = await camera(page);
  await pick(page, 'New zone with the same model');
  await expect(menu(page)).toHaveText('Zone: Zone 2'); expect(await count(page, 'Surfaces')).toBeGreaterThan(0); expect(await count(page, 'Projectors')).toBe(0);
  await expect.poll(() => camera(page)).not.toEqual(was);
  await rename(page, 'Lounge'); await expect(menu(page)).toHaveText('Zone: Lounge');
  await pick(page, /Zone 1/); expect(await count(page, 'Projectors')).toBe(projectors); await expect.poll(() => camera(page)).toEqual(was);
  await pick(page, 'New empty zone'); expect(await count(page, 'Surfaces')).toBe(0);
  await pick(page, 'Delete this zone'); await expect(menu(page)).toHaveText('Zone: Lounge');
  await page.getByRole('button', { name: 'Undo', exact: true }).click(); await expect(menu(page)).toHaveText('Zone: Zone 3');
  await page.evaluate(() => (window as any).__pjx.app.flushAutosave()); await page.reload();
  await expect(menu(page)).toHaveText('Zone: Zone 3'); await page.keyboard.press('Escape');
});

// Zone 1 as the preset made it, with a saved view; Lounge with one projector and no view.
async function twoZones(page: Page) {
  await freshPreset(page);
  await page.evaluate(() => (window as any).__pjx.app.actions.saveView('Front row'));
  await pick(page, 'New zone with the same model'); await rename(page, 'Lounge');
  await page.evaluate(() => { const { store } = (window as any).__pjx.app; store.commit('Add', (d: any) => { d.projectors.push({ ...structuredClone(d.zones[0].data.projectors[0]), id: 'lounge-pj', name: 'Lounge PJ' }); }); });
}

test('the report window picks the zone to work on', async ({ page }) => {
  await freshPreset(page); await toolBtn(page, 'Report').click();
  const win = page.getByRole('dialog', { name: 'Report' }), zone = win.getByLabel('Zone', { exact: true }), client = win.getByLabel('Client', { exact: true });
  await expect(zone).toHaveCount(0); await win.getByRole('button', { name: 'Close' }).click(); // one scene: nothing to choose
  await twoZones(page); await toolBtn(page, 'Report').click();
  await expect(zone.locator('option:checked')).toHaveText('Lounge'); await client.fill('Lounge client');
  await zone.selectOption({ label: 'Zone 1' });
  await expect(menu(page)).toHaveText('Zone: Zone 1'); await expect(client).not.toHaveValue('Lounge client'); await expect(win.getByRole('checkbox', { name: 'Front row' })).toBeVisible();
  await zone.selectOption({ label: 'Lounge' }); await expect(client).toHaveValue('Lounge client'); await expect(win.getByRole('checkbox', { name: 'Front row' })).toHaveCount(0);
});

test('one report for each zone, with its own projectors and views', async ({ page, context }) => {
  await twoZones(page);
  const before = await page.evaluate(() => JSON.stringify((window as any).__pjx.app.store.project.value)), at = await camera(page);
  for (const layout of ['Technical', 'Presentation']) {
    await toolBtn(page, 'Report').click(); await page.getByRole('radio', { name: new RegExp(layout) }).click();
    expect(await page.locator('.dialog-foot').evaluate((f) => [...f.children].every((b) => b.getBoundingClientRect().left >= f.getBoundingClientRect().left - 1)), 'no button is cut off').toBe(true);
    const [tab] = await Promise.all([context.waitForEvent('page'), page.getByRole('button', { name: 'Open all 2 zone reports' }).click()]);
    await expect(tab.getByRole('navigation', { name: 'Zones' }).getByRole('button')).toHaveText(['Zone 1', 'Lounge'], { timeout: 60_000 });
    const one = tab.frameLocator('iframe[title="Zone 1"]'), two = tab.frameLocator('iframe[title="Lounge"]');
    await expect(one.locator('body')).toContainText(/· Zone 1/i); await expect(one.locator('body')).toContainText('Front row'); await expect(one.locator('body')).toContainText('PJ 2'); await expect(one.locator('body')).not.toContainText('Lounge PJ');
    await expect(tab.locator('iframe[title="Lounge"]')).toBeHidden(); await tab.getByRole('button', { name: 'Lounge' }).click(); await expect(tab.locator('iframe[title="Lounge"]')).toBeVisible();
    await expect(two.locator('body')).toContainText('Lounge PJ'); await expect(two.locator('body')).not.toContainText('Front row'); expect(await tab.title()).toMatch(/· Lounge report$/);
    if (layout === 'Technical') for (const z of [one, two]) await expect(z.locator('h1, h2, h3').getByText('Approval', { exact: true })).toHaveCount(1); // every zone gets the whole report
    await tab.close();
  }
  expect(await camera(page)).toEqual(at);
  expect(JSON.parse(await page.evaluate(() => JSON.stringify((window as any).__pjx.app.store.project.value))).projectors).toEqual(JSON.parse(before).projectors);
});

test('a share preview shows only the ticked zones, each from its own view', async ({ page, browser }, info) => {
  test.skip(info.project.name === 'webkit', 'the file is opened in Chromium');
  await twoZones(page); await pick(page, 'New empty zone'); await rename(page, 'Hidden bar'); await pick(page, /Lounge/);
  await toolBtn(page, 'Share preview').click();
  await expect(page.getByRole('group', { name: 'Zones and options your client sees' }).getByRole('checkbox')).toHaveCount(3);
  await page.getByRole('checkbox', { name: 'Zone 1' }).check();
  const [file] = await Promise.all([page.waitForEvent('download', { timeout: 60_000 }), page.getByRole('button', { name: 'Save the file' }).click()]);
  const path = await file.path(); expect(readFileSync(path, 'utf8')).not.toContain('Hidden bar');
  const to = info.outputPath('zones.html'); await file.saveAs(to);
  const client = await browser.newPage(); await client.goto(`file://${to}`);
  await client.getByRole('button', { name: 'Zone: Zone 1' }).click({ timeout: 40_000 }); await client.getByRole('button', { name: 'Lounge', exact: true }).click();
  await expect(client.getByRole('button', { name: 'Zone: Lounge' })).toBeVisible(); await client.screenshot({ path: info.outputPath('client.png') }); await expect(client.getByRole('button', { name: 'Views', exact: true })).toHaveCount(0);
  await client.close();
});
