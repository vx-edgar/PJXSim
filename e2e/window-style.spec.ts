import { test, expect, type Page } from '@playwright/test';
import { count, freshPreset, openSettings, settingsRow, listsOpen } from './helpers';

const missing = (page: Page) => page.evaluate(() => {
  const { controlName, helpFor } = (window as any).__pjx;
  return [...document.querySelectorAll('[data-help],button,select,input,textarea,label.f,label.check,[role=menuitem],[role=tab],[role=radio]')]
    .filter((e) => e.getClientRects().length && !helpFor(e)?.known).map((e) => controlName(e).id ?? controlName(e).name);
});
// The desktop app, its Rust side played here: the choice is there only.
const desktop = (page: Page) => page.addInitScript(() => {
  const w = window as any; let id = 0; w.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener() {} };
  w.__TAURI_INTERNALS__ = { metadata: { currentWindow: { label: 'main' }, currentWebview: { label: 'main', windowLabel: 'main' } }, transformCallback: () => ++id, unregisterCallback() {},
    invoke: async (cmd: string) => (cmd === 'take_opened' || cmd.includes('|get_all_') ? [] : cmd.includes('is_visible') ? true : null) };
});
const settings = (page: Page) => page.evaluate(() => (window as any).__pjx.app.store.project.value.settings);
const menu = (page: Page, name: string) => page.getByRole('navigation', { name: 'Menus' }).getByRole('button', { name, exact: true });

// Modern chosen in the Settings of a computer of that kind.
async function modern(page: Page, platform: string, look: string) {
  await page.addInitScript((p) => Object.defineProperty(navigator, 'platform', { get: () => p }), platform);
  await desktop(page); await page.goto('/'); await page.waitForFunction(() => (window as any).__pjx);
  await page.evaluate(() => { (window as any).__pjx.overlay.value = 'wizard'; }); await page.getByRole('button', { name: 'Create project' }).click(); // Home is a window of its own there
  await expect(page.locator('.modern')).toHaveCount(0); // Classic unless chosen
  await openSettings(page, 'Window style');
  await page.getByRole('radio', { name: 'Modern' }).click();
  await expect(page.locator(`.app.modern.${look}`)).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Tools' })).toHaveCount(0);
  expect(await missing(page)).toEqual([]);
  await page.getByRole('button', { name: 'Close settings' }).click();
  expect(await missing(page)).toEqual([]);
}
const act = (page: Page, f: string) => page.evaluate((x) => { const a = (window as any).__pjx.app, p = a.store.project.value; new Function('a', 'p', x)(a, p); }, f);

test('Modern on a Mac: chosen in Settings, everything works from its menus, and Classic comes back', async ({ page }) => {
  await modern(page, 'MacIntel', 'mac');

  // every menu has help on every line; the mouse over the next name opens that one
  await menu(page, 'File').click();
  for (const name of ['File', 'Edit', 'View', 'Insert', 'Analysis', 'Arrange', 'Help']) {
    await menu(page, name).hover();
    await expect(menu(page, name)).toHaveAttribute('aria-expanded', 'true');
    expect(await missing(page), name).toEqual([]);
  }
  await page.keyboard.press('Escape'); await expect(page.locator('.menubar .menu-list')).toHaveCount(0);

  // Insert adds and closes; Undo takes it back
  const seats = await count(page, 'Seats');
  await menu(page, 'Insert').click(); await page.locator('.tiles').getByRole('button', { name: 'Seat', exact: true }).click();
  await expect.poll(() => count(page, 'Seats')).toBe(seats + 1);
  await expect(page.locator('.menubar .menu-list')).toHaveCount(0);
  await menu(page, 'Edit').click(); await page.getByRole('menuitem', { name: 'Undo' }).click();
  await expect.poll(() => count(page, 'Seats')).toBe(seats);

  // the arrow keys go through a menu, and do not nudge the selection
  await page.evaluate(() => { const a = (window as any).__pjx.app; a.actions.select([a.store.project.value.projectors[0].id]); });
  const at = () => page.evaluate(() => (window as any).__pjx.app.store.project.value.projectors[0].position), before = await at();
  await menu(page, 'Edit').click(); await page.keyboard.press('ArrowRight'); await expect(menu(page, 'View')).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('ArrowDown'); await expect(page.getByRole('menuitemradio', { name: '3D', exact: true })).toBeFocused();
  await page.keyboard.press('Escape'); expect(await at()).toEqual(before);
  await expect(page.locator('.inspector [data-section=Lens]')).toBeVisible();
  for (const name of ['Throw ratio', 'Shift horizontal', 'Shift vertical']) { const row = page.locator('.inspector [data-section=Lens] .slider').filter({ hasText: name }); await expect(row.getByRole('slider')).toBeVisible(); await expect(row.locator('output')).toBeVisible(); }

  const lists = await listsOpen(page);
  for (const name of ['Layout: One view', 'Through lens', 'From seat', 'Saved views', 'Options and zones']) expect(lists).toContain(name);

  // nothing of every day is only in a menu; the maps are one click
  const tools = page.getByRole('toolbar', { name: 'Tools' });
  const was = (await settings(page)).blend;
  for (const name of ['Dashboard', 'Open', 'Save', 'Undo', 'Redo', 'Map', 'Report', 'Share', 'Settings']) await expect(tools.getByRole('button', { name, exact: true })).toBeVisible();
  for (const name of ['Grid', 'Ruler', 'Beams', 'X-ray', 'Boxy', 'Simplify', 'Shadows']) await expect(page.locator('.centre').getByRole('button', { name, exact: true })).toBeVisible();
  await expect(page.locator('.centre').getByRole('button', { name: 'Check clearance' })).toBeVisible();
  await tools.getByRole('button', { name: 'Map', exact: true }).click(); await expect(page.getByRole('dialog', { name: 'Project map' })).toBeVisible(); await page.getByRole('button', { name: 'Close the map' }).click();
  const pill = page.getByRole('toolbar', { name: 'Selection' }), names = pill.getByRole('button'), COPY = ['Line', 'Circle', 'Symmetry', 'Duplicate']; // what the selection can do, only while there is one
  await act(page, 'a.actions.select([])'); await expect(pill).toHaveCount(0);
  await act(page, 'a.actions.select([p.projectors[0].id])'); await expect(names).toHaveText(['Through lens', 'Solo', 'Lock aim', ...COPY]); expect(await missing(page)).toEqual([]);
  await pill.getByRole('button', { name: 'Solo' }).click(); await expect(pill.getByRole('button', { name: 'Solo' })).toHaveAttribute('aria-pressed', 'true'); await pill.getByRole('button', { name: 'Solo' }).click();
  await pill.getByRole('button', { name: 'Line' }).click(); await expect(page.getByRole('dialog', { name: 'Array spread' })).toBeVisible(); await page.getByRole('button', { name: 'Cancel' }).click();
  await act(page, 'a.actions.select([p.projectors[0].id, p.surfaces[0].id])'); await expect(names).toHaveText(['Group', 'Anchor', 'Component', ...COPY]);
  await pill.getByRole('button', { name: 'Group' }).click(); await expect(names).toHaveText(['Edit group', 'Ungroup', 'Component', ...COPY]);
  await pill.getByRole('button', { name: 'Component' }).click(); await expect(names).toHaveText(['Edit component', 'Place a copy', 'Explode', ...COPY]); expect(await missing(page)).toEqual([]);
  await pill.getByRole('button', { name: 'Place a copy' }).click(); await expect(names.filter({ hasText: 'Make unique' })).toBeVisible();
  await act(page, "a.store.undo(); a.store.undo(); a.store.undo(); a.actions.select([a.store.project.value.projectors[0].id]); a.actions.addEffector('line', 'x', 'start')"); await expect(names).toHaveText(['Bake', ...COPY]); expect(await missing(page)).toEqual([]);
  await act(page, 'a.store.undo()');
  await page.getByRole('tab', { name: 'Assets' }).click(); await page.locator('.left .tiles').getByRole('button', { name: 'Seat', exact: true }).click(); await expect.poll(() => count(page, 'Seats')).toBe(seats + 1); // new things have a tab beside Scene and Layers
  expect(await missing(page)).toEqual([]); await page.getByRole('tab', { name: 'Scene' }).click();
  await page.getByRole('button', { name: 'Simulate blend' }).click(); expect((await settings(page)).blend).toBe(!was);
  await page.keyboard.press('ControlOrMeta+,'); await expect(page.getByRole('dialog', { name: 'Settings' })).toBeVisible(); await page.getByRole('button', { name: 'Close settings' }).click();
  await page.setViewportSize({ width: 1280, height: 800 }); // one row each in a small window
  for (const [bar, most] of [['.mtools', 60], ['.viewbar', 40], ['.toolbar', 42]] as const) { const b = (await page.locator(bar).boundingBox())!; expect(b.height, bar).toBeLessThanOrEqual(most); expect(b.x + b.width, bar).toBeLessThanOrEqual(1280); }
  await page.setViewportSize({ width: 1700, height: 900 });
  await tools.getByRole('radio', { name: 'Brightness' }).click(); expect((await settings(page)).mode).toBe('brightness');

  // the panels hide and come back, and the picture fills the window
  await tools.getByRole('button', { name: 'Right panel' }).click(); await expect(page.locator('aside.right')).toBeHidden();
  await tools.getByRole('button', { name: 'Right panel' }).click(); await expect(page.locator('aside.right')).toBeVisible();
  expect((await page.locator('.viewport canvas').boundingBox())!.width).toBe(1700); // under the panels

  await page.reload();
  await expect(page.locator('.app.modern.mac')).toBeVisible(); // kept
  await page.getByRole('toolbar', { name: 'Tools' }).getByRole('button', { name: 'Settings' }).click();
  await settingsRow(page, 'Window style'); await page.getByRole('radio', { name: 'Classic' }).click();
  await expect(page.locator('.modern')).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'Tools' })).toBeVisible();
});

test('Modern on Windows: Classic\'s places, named buttons that follow the selection, and Classic comes back', async ({ page }) => {
  await modern(page, 'Win32', 'win'); await page.setViewportSize({ width: 1600, height: 900 });
  const tools = page.getByRole('toolbar', { name: 'Tools' }), b = (name: string) => tools.getByRole('button', { name, exact: true }), words = tools.locator('.btn .word');
  const LEFT = ['File', 'Dashboard', 'Open', 'Save', 'Settings'], MIDDLE = ['Anchor', 'Group', 'Component', 'Line', 'Circle', 'Symmetry', 'Duplicate'], RIGHT = ['Report', 'Share', 'Guide'];

  // nothing selected: what needs a selection is grey, and stands in the middle of the window
  await act(page, 'a.actions.select([])'); await expect(words).toHaveText([...LEFT, ...MIDDLE, ...RIGHT]);
  for (const name of MIDDLE.slice(1)) await expect(b(name)).toBeDisabled();
  const first = (await b('Anchor').boundingBox())!, last = (await b('Duplicate').boundingBox())!; expect(Math.abs((first.x + last.x + last.width) / 2 - 800)).toBeLessThan(3);
  await act(page, 'a.actions.select([p.projectors[0].id])'); await expect(words).toHaveText([...LEFT, ...MIDDLE, 'Through lens', 'Solo', 'Lock aim', ...RIGHT]); expect(await missing(page)).toEqual([]);
  await b('Solo').click(); await expect(b('Solo')).toHaveAttribute('aria-pressed', 'true'); await b('Solo').click();
  await act(page, 'a.actions.select([p.projectors[0].id, p.surfaces[0].id])'); await b('Group').click(); await expect(b('Ungroup')).toBeVisible(); expect(await missing(page)).toEqual([]);
  await act(page, 'a.store.undo()');

  const lists = await listsOpen(page); for (const name of ['File', 'Layout: One view', 'Through lens', 'From seat', 'Saved views']) expect(lists).toContain(name);
  for (const name of ['Grid', 'Ruler', 'Beams', 'X-ray', 'Boxy', 'Simplify', 'Shadows']) await expect(page.locator('.centre').getByRole('button', { name, exact: true })).toBeVisible();
  await page.getByRole('radio', { name: 'Brightness' }).click(); expect((await settings(page)).mode).toBe('brightness');
  const seats = await count(page, 'Seats'); await page.getByRole('tab', { name: 'Add' }).click(); await page.locator('.left .tiles').getByRole('button', { name: 'Seat', exact: true }).click(); await expect.poll(() => count(page, 'Seats')).toBe(seats + 1);
  await page.getByRole('tab', { name: 'Scene' }).click();

  // the handles of the panels, as in Classic
  const handle = page.locator('.grab.at-right'); await handle.click(); await expect(page.locator('aside.right')).toBeHidden(); await handle.click(); await expect(page.locator('aside.right')).toBeVisible();

  await act(page, 'a.actions.select([p.projectors[0].id])');
  for (const width of [1280, 1100]) { await page.setViewportSize({ width, height: 800 }); for (const [bar, most] of [['.mtools', 60], ['.toolbar', 50]] as const) { const r = (await page.locator(bar).boundingBox())!; expect(r.height, bar).toBeLessThanOrEqual(most); expect(r.x + r.width, bar).toBeLessThanOrEqual(width); } expect(await page.locator('.mtools').evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true); }

  await page.reload(); await expect(page.locator('.app.modern.win')).toBeVisible(); // kept
  await b('Settings').click(); await settingsRow(page, 'Window style'); await page.getByRole('radio', { name: 'Classic' }).click();
  await expect(page.locator('.modern')).toHaveCount(0); await expect(page.getByRole('navigation', { name: 'Tools' })).toBeVisible();
});

test(`the web on a computer is always Classic, also with an account that chose Modern on the desktop`, async ({ browser }) => {
  const page = await (await browser.newContext({ viewport: { width: 1180, height: 820 }, storageState: undefined })).newPage();
  await page.addInitScript(() => localStorage.setItem('pjx:defaults', JSON.stringify({ windowStyle: 'modern' })));
  await freshPreset(page);
  await page.evaluate(() => { (window as any).__pjx.overlay.value = 'defaults'; });
  await expect(page.getByRole('button', { name: 'Interface size', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Window style', exact: true })).toHaveCount(0);
  await expect(page.locator('.modern')).toHaveCount(0);
  await page.getByRole('radio', { name: 'Airy' }).click();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('pjx:defaults')!).windowStyle)).toBe('modern'); // the desktop keeps its own
});
