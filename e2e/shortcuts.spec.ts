import { test, expect, type Page } from '@playwright/test';
import { closeSettings, freshPreset, openSettings, settingsRow, cubeItem } from './helpers';

const row = (page: Page, name: string) => page.locator('.key-row').filter({ has: page.getByRole('button', { name: new RegExp(`^${name}: `) }) });
const change = async (page: Page, name: string, key: string) => { await row(page, name).locator('.key-top').click(); await page.keyboard.press(key); };
const tool = (page: Page, name: string) => page.getByRole('radiogroup', { name: 'Tool' }).getByRole('radio', { name });
const mode = (page: Page) => page.evaluate(() => (window as any).__pjx.app.store.project.value.settings.mode);

test('every shortcut has something to do', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => (window as any).__pjx);
  const { lines, run } = await page.evaluate(() => { const { KEY_GROUPS, RUN } = (window as any).__pjx; return { lines: Object.values(KEY_GROUPS).flat().map((l: any) => l[0]), run: Object.keys(RUN) }; });
  expect(run.sort()).toEqual(lines.sort());
});

test('a new key is checked: free, taken or kept by the browser; it works at once and after a restart', async ({ page }) => {
  await freshPreset(page);
  await openSettings(page, 'Analysis');
  await change(page, 'Overlap', '2'); await expect(row(page, 'Overlap')).toContainText('Free. Saved.');
  await settingsRow(page, 'Tools');
  // kept by the browser: refused, and the next key counts
  await change(page, 'Measure', 'Control+t'); await expect(row(page, 'Measure')).toContainText('opens a tab in the browser');
  await page.keyboard.press('w'); await expect(row(page, 'Measure')).toContainText('flies the camera');
  await page.keyboard.press('Escape'); await expect(row(page, 'Measure').locator('kbd')).toHaveText('T'); await expect(page.getByRole('dialog', { name: 'Settings' })).toBeVisible();
  // taken: asks; Cancel leaves both, Use it here moves it
  await change(page, 'Move', 'r'); await expect(row(page, 'Move')).toContainText('Rotate uses R.');
  await page.getByRole('button', { name: 'Cancel' }).click(); await expect(row(page, 'Move').locator('kbd')).toHaveText('M');
  await change(page, 'Move', 'r'); await expect(page.getByRole('button', { name: 'Use it here' })).toBeFocused(); await page.keyboard.press('Enter');
  await expect(row(page, 'Move').locator('kbd')).toHaveText('R'); await expect(row(page, 'Rotate')).toContainText('Add');
  await change(page, 'Tape', 'Backspace'); await expect(row(page, 'Tape')).toContainText('No key.');
  // find by name and by key
  const find = page.getByRole('searchbox', { name: 'Find a shortcut' });
  await find.fill('wall'); await expect(page.locator('.key-row')).toHaveCount(1);
  await find.press('Control+s'); await expect(page.locator('.key-row')).toHaveCount(1); await expect(row(page, 'Save')).toBeVisible();
  await closeSettings(page);
  await page.evaluate(() => (window as any).__pjx.app.flushAutosave());

  await page.reload(); await page.locator('.continue').click(); await expect(page.getByRole('dialog', { name: 'Home' })).toHaveCount(0);
  await tool(page, 'Scale').click(); await page.locator('body').click({ position: { x: 720, y: 5 } });
  await page.keyboard.press('m'); await expect(tool(page, 'Scale')).toBeChecked();
  await page.keyboard.press('r'); await expect(tool(page, 'Move')).toBeChecked();
  await page.keyboard.press('2'); expect(await mode(page)).toBe('overlap');
  // a letter in a field is text
  await page.getByLabel('Project name').fill('x'); await page.keyboard.press('2'); await expect(page.getByLabel('Project name')).toHaveValue('x2');
  // the tooltip shows the key of now
  await tool(page, 'Move').hover(); await expect(page.locator('.tip')).toHaveText(/·\s+R$/); await tool(page, 'Rotate').hover(); await expect(page.locator('.tip')).toHaveText('Rotate with handles');

  await openSettings(page, 'Tools'); await page.getByRole('button', { name: 'Reset shortcuts' }).click();
  await expect(row(page, 'Rotate').locator('kbd')).toHaveText('R'); await expect(row(page, 'Tape').locator('kbd')).toHaveText(['⇧', 'T']);
});

test('Escape shuts a menu at once, also before the screen has drawn it', async ({ page }) => {
  await freshPreset(page);
  await page.evaluate(async () => {
    const file = [...document.querySelectorAll<HTMLElement>('.actionbar button')].find((x) => x.textContent === 'File')!; file.click();
    for (let i = 0; i < 1000 && !document.querySelector('[role=menu]'); i++) await Promise.resolve(); // drawn into the page, not yet on screen
    if (!document.querySelector('[role=menu]')) throw new Error('no menu'); window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  });
  await expect(page.getByRole('menu')).toHaveCount(0);
});

test('the built-in keys of the analysis, the view and World / Object work', async ({ page }) => {
  await freshPreset(page);
  const press = (k: string) => page.keyboard.press(k), on = (name: string) => page.getByRole('button', { name, exact: true }).first();
  const far = () => page.evaluate(() => { const w = window as any, { camera, orbit } = w.__pjx.app.vp; w.at ??= orbit.target.clone(); return camera.position.distanceTo(w.at); }); // to one fixed spot
  for (const [k, m] of [['Shift+Digit2', 'overlap'], ['Shift+Digit3', 'pixels'], ['Shift+Digit4', 'brightness'], ['Shift+Digit1', 'coverage']]) { await press(k); expect(await mode(page)).toBe(m); }
  const blend = () => page.evaluate(() => (window as any).__pjx.app.store.project.value.settings.blend), was = await blend(); await press('Shift+Digit6'); expect(await blend()).toBe(!was);
  for (const [k, name] of [['Shift+Digit5', 'Shadows'], ['x', 'X-ray']]) { const before = await on(name).getAttribute('aria-pressed'); await press(k); await expect(on(name)).not.toHaveAttribute('aria-pressed', before!); }
  const world = async () => { const at = await (await cubeItem(page, 'World')).getAttribute('aria-checked'); await page.keyboard.press('Escape'); return at; }, at = await world(); await press('Backslash'); expect(await world()).not.toBe(at);
  const start = await far(); await press('Shift+Equal'); await expect.poll(far).toBeLessThan(start); // + as typed on the main keys
  await press('NumpadAdd'); const near = await far(); await press('Minus'); await expect.poll(far).toBeGreaterThan(near);
  for (const k of ['Control+f', 'Shift+F']) { const now = await far(); await press(k); await expect.poll(far).not.toBeCloseTo(now, 2); }
});
