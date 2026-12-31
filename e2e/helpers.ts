import { expect, type Page } from '@playwright/test';

export async function freshPreset(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'From a preset' }).click();
  await page.getByRole('button', { name: 'Create project' }).click();
  await expect(page.locator('.outliner')).toContainText('Screen wall');
}
// Items of one kind on the current design option (what the scene list shows).
export const count = (page: Page, group: 'Surfaces' | 'Projectors' | 'Seats' | 'Measurements') => page.evaluate((g) => {
  const p = (window as any).__pjx.app.store.project.value;
  return ({ Surfaces: p.surfaces, Projectors: p.projectors, Seats: p.seats, Measurements: p.measurements } as any)[g].length as number;
}, group);
export async function viewportCentre(page: Page) {
  const b = (await page.locator('.viewport canvas').boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}
// A button of the tool strip under the title bar.
export const toolBtn = (page: Page, name: string) => page.getByRole('navigation', { name: 'Tools' }).getByRole('button', { name, exact: true });
// Save as and Save a copy are in the list that opens when the mouse rests on Save.
export async function saveMenu(page: Page, name: string) {
  await page.mouse.move(700, 500); await toolBtn(page, 'Save').hover(); // after a click on Save it opens only once the mouse has left
  await page.getByRole('menuitem', { name }).click();
}
// An item of the File menu, which opens first.
export async function fileItem(page: Page, name: string) {
  const item = page.getByRole('menuitem', { name, exact: true });
  if (!await item.count()) await toolBtn(page, 'File').click();
  return item;
}
export const report = async (page: Page) => (await fileItem(page, 'Report')).click();
// The report's panel (right) and page strip (under the 3D view); its layout, a row of the panel, a page.
export const panel = (page: Page) => page.getByRole('region', { name: 'Report', exact: true });
export const strip = (page: Page) => page.getByRole('group', { name: 'Pages of the report' });
export async function layout(page: Page, name: 'Technical' | 'Presentation') {
  await panel(page).getByRole('button', { name: 'Report layout' }).click(); await page.getByRole('menuitemradio', { name }).click();
}
export async function reportRow(page: Page, name: string) {
  const top = panel(page).getByRole('button', { name, exact: true });
  if (await top.getAttribute('aria-expanded') !== 'true') await top.click();
}
export const pickPage = (page: Page, name: string) => strip(page).getByRole('button', { name: `Select ${name}`, exact: true }).click();
export async function reportMore(page: Page, name: string | RegExp) {
  await panel(page).getByRole('button', { name: 'More of the report' }).click(); return page.getByRole('menuitem', { name });
}
// A button of the Add tab (Model, Projector, Surface, Structure, Seat); of Surface and Structure, a kind from its list.
export async function addItem(page: Page, tile: string, kind?: string) {
  await page.getByRole('tab', { name: 'Add' }).click();
  const button = page.locator('.tiles').getByRole('button', { name: tile, exact: true }), list = page.getByRole('group', { name: tile, exact: true });
  if (!kind || !await list.count()) await button.click();
  if (kind) await list.getByRole('button', { name: kind, exact: true }).click();
}
// A row under "From the library", opened.
export async function openLib(page: Page, row: string) {
  await page.getByRole('tab', { name: 'Add' }).click();
  const lib = page.locator('.library'), button = lib.getByRole('button', { name: row, exact: true });
  if (await button.getAttribute('aria-expanded') !== 'true') await button.click();
  return lib;
}
// Open Settings on one of its rows.
const PAGES = { Look: ['Interface size', 'Window style', 'Accent colour', 'Dimension colour', 'Scene background', 'Coverage look', 'Map colours'], View: ['Floor grid', 'Renderer'], Working: ['Units', 'Snapping', 'Autosave', 'Inspector sections'], Shortcuts: ['Tools', 'View', 'Analysis', 'Edit', 'Add', 'Arrange', 'File and app'], Sharing: ['Shared folder', 'Access codes', 'Claude connector'], About: ['Version', 'Open source licenses', 'Reset'] };
export async function settingsRow(page: Page, row: string) {
  const tab = Object.entries(PAGES).find(([, rows]) => rows.includes(row))![0];
  await page.getByRole('tab', { name: tab, exact: true }).click();
  const top = page.locator('.set-page').getByRole('button', { name: row, exact: true });
  if (await top.getAttribute('aria-expanded') !== 'true') await top.click();
}
export async function openSettings(page: Page, row: string) {
  await toolBtn(page, 'Settings').click();
  await settingsRow(page, row);
}
export const closeSettings = (page: Page) => page.getByRole('button', { name: 'Close settings' }).click();
// Choose a test pattern from the floating panel (opens it from the inspector when it is shut).
export async function pickPattern(page: Page, name: string) {
  const panel = page.getByRole('dialog', { name: 'Image', exact: true });
  if (!await panel.count()) await page.locator('.inspector').getByRole('button', { name: 'Image', exact: true }).click();
  await panel.getByRole('radio', { name, exact: true }).click();
}
// On a tablet: turns the rail's switch to 3D, ISO, World or Object.
export async function cubeItem(page: Page, name: '3D' | 'ISO' | 'World' | 'Object') {
  const it = page.getByRole('switch', { name: name === '3D' || name === 'ISO' ? 'ISO view' : 'Object handles', exact: true }), on = String(name === 'ISO' || name === 'Object');
  if (await it.getAttribute('aria-checked') !== on) await it.tap(); await expect(it).toHaveAttribute('aria-checked', on); await expect(it).toHaveText(name);
}
// An analysis mode of the view bar: a button, or in a narrow bar an item of its list.
export async function analysis(page: Page, name: 'Coverage' | 'Overlap' | 'Pixels' | 'Brightness' | 'Cameras') {
  const button = page.locator('.viewbar').getByRole('radio', { name, exact: true });
  if (await button.isVisible()) return button.click();
  await page.getByRole('button', { name: 'Analysis', exact: true }).click(); await page.getByRole('menuitem', { name: new RegExp(`${name}$`) }).click();
}

// Every list on the bars opens beside its button, whole inside the window with nothing over it; and the tick of Snap works.
export async function listsOpen(page: Page) {
  const buttons = page.locator('.menu:not(.hold-menu) > button[aria-expanded]:visible:enabled'), n = await buttons.count(), names: string[] = [];
  for (let i = 0; i < n; i++) {
    const b = buttons.nth(i), name = await b.evaluate((e) => e.getAttribute('aria-label') ?? e.textContent!); names.push(name);
    await b.click(); await expect(b, name).toHaveAttribute('aria-expanded', 'true');
    await expect.poll(() => b.evaluate((e) => {
      const l = e.parentElement!.querySelector('.menu-list')!, r = l.getBoundingClientRect(), b = e.getBoundingClientRect();
      const away = Math.max(r.left - b.right, b.left - r.right, r.top - b.bottom, b.top - r.bottom), spots = [0.05, 0.5, 0.95].flatMap((x) => [0.1, 0.5, 0.9].map((y) => [r.left + r.width * x, r.top + r.height * y]));
      return { near: away <= 12, covered: spots.filter(([x, y]) => !l.contains(document.elementFromPoint(x, y))).map((p) => p.map(Math.round)) };
    }), name).toEqual({ near: true, covered: [] });
    if (name === 'Snap') { const tick = page.locator('.menu-list input[type=checkbox]'), was = await tick.isChecked(); await tick.click(); await expect(tick).toBeChecked({ checked: !was }); await tick.click(); }
    await b.click(); await expect(b, name).toHaveAttribute('aria-expanded', 'false');
  }
  expect(names).toContain('Snap');
  return names;
}
