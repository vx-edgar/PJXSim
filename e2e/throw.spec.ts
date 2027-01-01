// The throw calculator on the Dashboard: lenses, the size warning, the finder, dragging, and the same set-up in 3D.
import { test, expect, type Page } from '@playwright/test';

const open = async (page: Page) => { await page.goto('/'); await page.getByRole('button', { name: 'Throw calculator' }).click(); await expect(page.locator('.throw-row.on')).toBeVisible(); };
const calc = (page: Page) => page.getByRole('dialog', { name: 'Throw calculator' });
const type = async (page: Page, name: string, v: string) => { const f = page.locator('.throw-in').getByLabel(name); await f.fill(v); await f.press('Enter'); };
const choose = async (page: Page, name: string) => { await page.getByLabel('Search projectors').fill(name); await page.locator('.throw-found button').first().click(); await expect(page.locator('.throw-model')).toContainText(name); };
const missing = (page: Page) => page.evaluate(() => { const { controlName, helpFor } = (window as any).__pjx;
  return [...document.querySelectorAll('.throwcalc :is([data-help],button,input:not([data-help] input),label.f,label.check,[role=radio])')].filter((e) => e.getClientRects().length && !helpFor(e)?.known).map((e) => controlName(e).name); });
const outside = (page: Page) => page.evaluate(() => [...document.querySelectorAll('.throwcalc :is(header button, .field, .seg button, .throw-facts b, .throw-row, .throw-hit, .throw-warn .btn)')].filter((e) => { const r = e.getBoundingClientRect(); return r.left < -1 || r.right > innerWidth + 1; }).map((e) => e.textContent));

test('a lens that fits, then an image too big for it, put right with one press, and the same in 3D', async ({ page }) => {
  await open(page);
  await expect(page.locator('.throw-model')).toContainText('PT-RZ14K'); await expect(page.locator('.throw-row.on')).toContainText('Fits'); await expect(page.locator('.throw-warn')).toHaveCount(0);
  expect(await missing(page)).toEqual([]);
  await choose(page, 'PT-RQ35K2'); await type(page, 'Width', '15.8'); await page.getByRole('radio', { name: /^ET-D3LEU100,/ }).click();
  await expect(page.locator('.throw-warn')).toContainText('goes up to 600" on this projector. Yours is 734"'); expect(await missing(page)).toEqual([]);
  await page.getByRole('button', { name: 'Use the largest image, 600"' }).click();
  await expect(page.locator('.throw-facts')).toContainText('600"'); await expect(page.locator('.throw-facts .bad')).toHaveCount(await page.locator('.throw-warn').count());
  if (await page.locator('.throw-warn').count()) await page.locator('.throw-warn .btn').first().click(); // the lens shift, if it is past its limit too
  await expect(page.locator('.throw-row.on')).toContainText('Fits');
  await page.getByRole('button', { name: 'Open in 3D' }).click(); await expect(calc(page)).toHaveCount(0);
  const made = await page.evaluate(() => { const { projectors: [p], surfaces: [s], settings } = (window as any).__pjx.app.store.project.value; return { model: p.model, lens: p.lensName, diag: Math.hypot(s.params.width, s.params.height), ratio: p.throwRatio, ambient: settings.ambient }; });
  expect(made).toMatchObject({ model: 'PT-RQ35K2', ambient: 20 }); expect(made.lens).toContain('ET-D3LEU100'); expect(made.diag).toBeCloseTo(15.24, 2); expect(made.ratio).toBeCloseTo(0.37, 2);
  await expect.poll(() => page.evaluate(() => { const { app } = (window as any).__pjx, p = app.store.project.value.projectors[0]; return app.store.selection.value.includes(p.id); })).toBe(true);
});

test('dragging the projector changes its distance, and the bars stay on the scale of the drawing', async ({ page }) => {
  await open(page);
  const at = await page.locator('[data-help="throw.projector"]').boundingBox(), dist = () => page.locator('.throw-in').getByLabel('Distance').inputValue(), was = +await dist();
  await page.mouse.move(at!.x + 30, at!.y + at!.height / 2); await page.mouse.down(); await page.mouse.move(at!.x - 70, at!.y + at!.height / 2, { steps: 5 }); await page.mouse.up();
  await expect.poll(async () => +await dist()).toBeLessThan(was - 1);
  const line = await page.locator('.throw-at').boundingBox(), lens = await page.locator('[data-help="throw.projector"] rect').nth(2).boundingBox(); expect(Math.abs(line!.x + line!.width / 2 - lens!.x)).toBeLessThan(2);
  await expect(page.locator('.throw-warn')).toContainText('Too close for this lens'); await page.getByRole('button', { name: /^Use ET-/ }).click(); await expect(page.locator('.throw-warn')).toHaveCount(0);
});

test('any projector: every brand, fewer with more light, and one press opens it', async ({ page }) => {
  await open(page); await page.getByRole('radio', { name: 'Any projector' }).click();
  const hits = page.locator('button.throw-hit'); await expect(hits.first()).toBeVisible(); const all = await hits.count(); expect(all).toBeGreaterThan(50); expect(await missing(page)).toEqual([]);
  await type(page, 'At least', '1000'); await expect.poll(() => hits.count()).toBeLessThan(all);
  await page.getByLabel('Panasonic').uncheck(); await expect(hits.filter({ hasText: 'Panasonic' })).toHaveCount(0);
  const name = await hits.first().locator('b').textContent(); await hits.first().click(); await expect(page.locator('.throw-model')).toContainText(name!); await expect(page.locator('.throw-row.on')).toContainText('Fits');
});

test('nothing outside the window at any size', async ({ page }) => {
  await open(page);
  for (const [width, height] of [[1440, 900], [1032, 1376], [900, 600], [640, 480]]) { await page.setViewportSize({ width, height }); await page.waitForTimeout(150);
    for (const which of ['Any projector', 'One projector']) { await page.getByRole('radio', { name: which }).click(); expect(await outside(page), `${width} ${which}`).toEqual([]); } }
});

test('the Dashboard window of the desktop app: no project there, the figures still change', async ({ page }) => {
  await page.addInitScript(() => { const w = window as any; let id = 0; w.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener() {} }; w.sent = [];
    w.__TAURI_INTERNALS__ = { metadata: { currentWindow: { label: 'home' }, currentWebview: { label: 'home', windowLabel: 'home' } }, transformCallback: () => ++id, unregisterCallback() {}, invoke: async (cmd: string, args: unknown) => { w.sent.push([cmd, args]); return null; } }; });
  await page.goto('/#home'); await page.getByRole('button', { name: 'Throw calculator' }).click(); await expect(page.locator('.throw-row.on')).toContainText('Fits');
  await type(page, 'Width', '3'); await expect(page.locator('.throw-facts')).toContainText('139"');
  await page.locator('.throw-in').getByLabel('Distance').focus(); await page.keyboard.press('ArrowUp'); await expect(page.locator('.throw-in').getByLabel('Distance')).toHaveValue('12');
  await page.getByRole('button', { name: 'Open in 3D' }).click();
  await expect.poll(() => page.evaluate(() => JSON.stringify((window as any).sent))).toContain('"kind":"throw"');
});
