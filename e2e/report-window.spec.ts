// The report beside the stage: the panel on the right and the page strip under the 3D view. Page pictures, preview, page order, page edit.
import { test, expect, type Page } from '@playwright/test';
import { freshPreset, toolBtn, report, closeSettings, panel, strip, layout, reportRow, pickPage, viewportCentre } from './helpers';

const project = (page: Page) => page.evaluate(() => { const p = (window as any).__pjx.app.store.project.value; return { views: p.views, report: p.report }; });
const opened = async (page: Page, name: RegExp | string) => (await Promise.all([page.context().waitForEvent('page'), page.getByRole('button', { name }).click()]))[0];
const unhelped = (page: Page) => page.evaluate(() => { const { helpFor, controlName } = (window as any).__pjx; return [...document.querySelectorAll(':is(.report-panel, .report-strip) :is(button, select, input, textarea)')].filter((e) => !helpFor(e)?.tip || helpFor(e).tip === helpFor(e).name).map((e) => controlName(e).name); });

test('the report stands beside the stage: orbit, add the view on screen, preview one page', async ({ page }) => {
  await freshPreset(page); await expect(page.locator('.inspector')).toBeVisible();
  await report(page); await expect(panel(page)).toBeVisible(); await expect(page.locator('.inspector')).toBeHidden();

  const camera = () => page.evaluate(() => (window as any).__pjx.app.vp.camera.position.toArray());
  const before = await camera(), at = await viewportCentre(page);
  await page.mouse.move(at.x, at.y); await page.mouse.down({ button: 'right' }); await page.mouse.move(at.x + 40, at.y + 25, { steps: 5 }); await page.mouse.up({ button: 'right' });
  await page.waitForTimeout(400); const here = await camera(); expect(here).not.toEqual(before);
  await reportRow(page, 'Views'); await panel(page).getByRole('button', { name: 'Snapshot this view' }).click();
  const [v] = (await project(page)).views;
  v.position.forEach((x: number, i: number) => expect(x).toBeCloseTo(here[i], 1));
  await expect(panel(page).getByRole('checkbox', { name: 'View 1' })).toBeChecked();
  await expect(panel(page).locator('.report-views img')).toHaveJSProperty('naturalWidth', 320); expect(await unhelped(page)).toEqual([]);

  const views = await opened(page, 'Preview Views');
  await expect(views.locator('.sheet')).toHaveCount(1, { timeout: 30_000 }); await expect(views.locator('.sheet')).toContainText('View 1');
  const [w, h, iw, ih] = await views.evaluate(() => { const r = document.querySelector('.sheet')!.getBoundingClientRect(); return [r.width, r.height, innerWidth, innerHeight]; });
  expect(Math.min(Math.abs(w - iw), Math.abs(h - ih))).toBeLessThan(20); // fills the window one way
  (await camera()).forEach((x: number, i: number) => expect(x).toBeCloseTo(here[i], 1)); // the pictures leave the view alone

  // Settings open over it, and it is still there after; Home closes it, and the inspector is back
  await toolBtn(page, 'Settings').click(); await closeSettings(page); await expect(panel(page)).toBeVisible();
  await toolBtn(page, 'Dashboard').click(); await expect(panel(page)).toHaveCount(0); await expect(strip(page)).toHaveCount(0);
});

test('page pictures: one for each page, how many sheets there are, and they follow a tick and the paper', async ({ page }) => {
  await freshPreset(page); await report(page);
  const pics = strip(page).locator('iframe'), sheets = async () => parseInt(await panel(page).locator('footer .muted').innerText()) || 0;
  await expect(pics).toHaveCount(11, { timeout: 60_000 }); const all = await sheets(); expect(all).toBeGreaterThan(10);
  await expect(strip(page).locator('.strip-page').first().frameLocator('iframe').locator('.sheet')).toContainText('Projectors used');
  expect(await page.locator('#app').getAttribute('inert')).toBeNull(); await expect(page.locator('.report-maker')).toHaveCount(0);
  await strip(page).getByRole('checkbox', { name: 'Light and pixels' }).uncheck(); await expect.poll(sheets).toBeLessThan(all); await expect(pics).toHaveCount(11); // the page stays in the strip
  await reportRow(page, 'Settings'); await page.getByRole('radio', { name: 'Portrait' }).click();
  await expect.poll(async () => { const b = (await strip(page).locator('.page-pic-in').first().boundingBox())!; return b.height > b.width; }, { timeout: 60_000 }).toBe(true);
});

test('brightness, contrast, pixels and sharpness have a tick each', async ({ page }) => {
  await freshPreset(page); await page.evaluate(() => (window as any).__pjx.app.store.commit('dim', (d: any) => { d.settings.ambient = 5; }));
  await report(page); await pickPage(page, 'Light and pixels');
  for (const name of ['Brightness', 'Pixel size and stretch', 'Sharpness']) await panel(page).getByRole('checkbox', { name }).uncheck();
  const one = await opened(page, 'Preview Light and pixels');
  await expect(one.locator('.sheet')).toHaveCount(1, { timeout: 30_000 }); await expect(one.locator('.sheet h2')).toHaveText('Contrast in ambient light (estimate)'); await one.close();
  await panel(page).getByRole('checkbox', { name: 'Contrast' }).uncheck(); await expect(strip(page).getByRole('checkbox', { name: 'Light and pixels' })).not.toBeChecked();
  const full = await opened(page, 'Preview Light and pixels'); await expect(full.locator('.sheet')).toHaveCount(4, { timeout: 30_000 }); // not in the report: the eye shows all of it
});

test('clicking a page selects it; only its tick includes it', async ({ page }) => {
  await freshPreset(page); await report(page);
  for (const [kind, name] of [['Technical', 'Power and signal'], ['Presentation', 'Pixel density']] as const) {
    await layout(page, kind);
    const box = strip(page).getByRole('checkbox', { name, exact: true }); await expect(box).toBeChecked();
    await pickPage(page, name); await expect(box).toBeChecked(); await expect(panel(page).getByRole('button', { name: `This page: ${name}` })).toBeVisible();
    await box.click(); await expect(box).not.toBeChecked();
  }
});

test('a folded right panel opens for the report and folds again after it', async ({ page }) => {
  await freshPreset(page); await page.getByRole('button', { name: 'Right panel handle' }).click(); await expect(page.locator('aside.right')).toBeHidden();
  await report(page); await expect(panel(page)).toBeVisible();
  await page.getByRole('button', { name: 'Close the report' }).click(); await expect(page.locator('aside.right')).toBeHidden();
});

test('drag the pages into order; dropping one where it was changes nothing', async ({ page }) => {
  await freshPreset(page); await report(page); await layout(page, 'Presentation');
  const row = (name: string) => strip(page).locator('.strip-page', { hasText: name }), names = () => strip(page).getByRole('checkbox').evaluateAll((a) => a.slice(0, 5).map((x) => x.getAttribute('aria-label')!));
  await expect(strip(page).locator('iframe').first()).toBeVisible({ timeout: 60_000 });
  const drag = async (name: string, to: string, x: number) => { const a = (await row(name).boundingBox())!, b = (await row(to).boundingBox())!;
    await page.mouse.move(a.x + 60, a.y + 40); await page.mouse.down(); await page.mouse.move(b.x + b.width * x, b.y + 40, { steps: 6 }); await page.waitForTimeout(60); await page.mouse.up(); };
  const was = await names(); expect(was[0]).toBe('Cover');
  await drag(was[3]!, was[1]!, 0.2); expect(await names()).toEqual([was[0], was[3], was[1], was[2], was[4]]);
  await expect(strip(page).getByRole('checkbox', { name: was[3]!, exact: true })).toBeChecked(); // moved, not ticked off
  const pages = JSON.stringify((await project(page)).report.pages);
  await drag(was[1]!, was[1]!, 0.9); expect(JSON.stringify((await project(page)).report.pages)).toBe(pages);
  await page.getByRole('button', { name: 'Undo', exact: true }).click(); expect(await names()).toEqual(was);
});

test('views in the report: drag into order, Alt + arrows, rename', async ({ page }) => {
  await freshPreset(page); for (let i = 0; i < 4; i++) await page.keyboard.press('Shift+V');
  await report(page); await reportRow(page, 'Views');
  const names = async () => (await project(page)).views.map((v: any) => v.name), pic = (n: string) => panel(page).getByRole('button', { name: `Go to ${n}`, exact: true });
  await expect(panel(page).locator('.report-views img')).toHaveCount(4);
  const drag = async (n: string, to: string, x: number) => { await pic(to).scrollIntoViewIfNeeded(); const a = (await pic(n).boundingBox())!, b = (await pic(to).boundingBox())!;
    await page.mouse.move(a.x + 40, a.y + 50); await page.mouse.down(); await page.mouse.move(b.x + b.width * x, b.y + 50, { steps: 6 }); await page.waitForTimeout(60); await page.mouse.up(); };
  await drag('View 4', 'View 1', 0.2); expect(await names()).toEqual(['View 4', 'View 1', 'View 2', 'View 3']); // up a row
  await drag('View 4', 'View 1', 0.8); expect(await names()).toEqual(['View 1', 'View 4', 'View 2', 'View 3']); // sideways
  await drag('View 1', 'View 3', 0.8); expect(await names()).toEqual(['View 4', 'View 2', 'View 3', 'View 1']); // down a row
  await pic('View 1').focus(); await page.keyboard.press('Alt+ArrowLeft'); await expect.poll(names).toEqual(['View 4', 'View 2', 'View 1', 'View 3']);
  await panel(page).getByRole('button', { name: 'Rename view View 2' }).click(); await page.getByLabel('View name', { exact: true }).fill('Hero'); expect(await unhelped(page)).toEqual([]); await page.keyboard.press('Enter');
  expect(await names()).toEqual(['View 4', 'Hero', 'View 1', 'View 3']); await expect(panel(page).getByRole('checkbox', { name: 'Hero' })).toBeChecked(); expect(await unhelped(page)).toEqual([]);
  const views = await opened(page, 'Preview Views'), sheet = views.locator('.sheet').first(); await expect(sheet).toContainText('Hero', { timeout: 30_000 });
  const text = await sheet.innerText(), at = (await names()).map((n: string) => text.toLowerCase().indexOf(n.toLowerCase())); expect(at).toEqual([...at].sort((a, b) => a - b)); await views.close();
  await page.keyboard.press('ControlOrMeta+z'); expect(await names()).toEqual(['View 4', 'View 2', 'View 1', 'View 3']);
});

test('a page with nothing to show is not in the strip; the Pages row says why', async ({ page }) => {
  await freshPreset(page); await page.evaluate(() => (window as any).__pjx.app.store.commit('dark', (d: any) => { d.settings.ambient = 0; }));
  await report(page); await layout(page, 'Presentation'); await reportRow(page, 'Pages');
  const none = panel(page).locator('.report-none'), box = strip(page).getByRole('checkbox', { name: 'Contrast in ambient light' });
  await expect(none).toContainText('needs ambient light'); await expect(box).toHaveCount(0);
  await page.evaluate(() => (window as any).__pjx.app.store.commit('dim', (d: any) => { d.settings.ambient = 5; }));
  await expect(none).not.toContainText('ambient light'); await expect(none).toContainText('no glass'); await expect(box).toBeChecked();
  await expect((await opened(page, 'Preview Contrast in ambient light')).locator('.pg')).toHaveCount(1, { timeout: 30_000 });
});

test('edit the standard pages: title, note, points, picture, views left off, reset', async ({ page }) => {
  await freshPreset(page);
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.store.commit('v', (d: any) => { d.settings.ambient = 5; d.views = ['Street', 'Balcony'].map((name, i) => ({ id: `v${i}`, name, mode: 'coverage', ...app.vp.currentView() }));
    d.assets.logo = { format: 'image/svg+xml', fileName: 'l.svg', data: btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 20"><path fill="#f00" d="M0 0h100v20H0z"/></svg>') }; d.logoAssetId = 'logo'; }); });
  await report(page);
  await layout(page, 'Presentation');
  const edit = (name: string) => pickPage(page, name), editor = panel(page).getByRole('group', { name: 'Page', exact: true });
  await edit('Projection coverage');
  await editor.getByLabel('Page title').fill('Where it <b>lands</b>'); await editor.getByLabel('Page note').fill('n'.repeat(300)); await editor.getByLabel('Points (one per line)').fill('First point\nSecond point');
  await editor.getByLabel('Picture', { exact: true }).selectOption({ label: 'Balcony' }); await expect(editor.getByLabel('Colours')).toHaveCount(0);
  await expect(editor.locator('.thumb')).toHaveJSProperty('naturalWidth', 480);
  expect(await unhelped(page)).toEqual([]);
  const one = await opened(page, 'Preview Projection coverage');
  await expect(one.locator('.pg')).toHaveCount(1, { timeout: 30_000 }); await expect(one.locator('h2')).toHaveText('Where it <b>lands</b>'); await expect(one.locator('.body li')).toHaveText(['First point', 'Second point']);
  await expect(one.locator('.pnote')).toHaveText('n'.repeat(220));
  await edit('Views (standard and saved)');
  for (const name of ['Plan', 'Street', '3D view, brightness']) await editor.getByRole('checkbox', { name, exact: true }).uncheck();
  await edit('Cover'); await editor.getByLabel('Client', { exact: true }).fill('Example Events');
  // a long note on every page that takes one: nothing is pushed off (a last margin of 17 px runs over with or without a note), and the note keeps clear of the title block
  await page.evaluate(() => (window as any).__pjx.app.store.commit('n', (d: any) => { for (const x of d.report.pages) (x.edit ??= {}).note = 'A note with quite a few words in it. '.repeat(6); }));
  const tab = await opened(page, 'Open report');
  await expect(tab.locator('.pg')).toHaveCount(16, { timeout: 30_000 });
  await expect(tab.locator('.cover')).toContainText('Prepared for Example Events'); await expect(tab.locator('.views h5')).toHaveText(['1 3D view', '2 Elevation', '3 Balcony']);
  expect(await tab.locator('.pg .body').evaluateAll((all) => all.filter((x) => x.scrollHeight > x.clientHeight + 18 || x.scrollWidth > x.clientWidth + 1).map((x) => x.parentElement!.querySelector('h2')!.textContent))).toEqual([]);
  expect(await tab.locator('.pg:has(.pnote)').evaluateAll((all) => all.filter((x) => x.querySelector('.pnote')!.getBoundingClientRect().bottom > x.querySelector('header')!.getBoundingClientRect().top).length)).toBe(0);
  await edit('Projection coverage'); await editor.getByRole('button', { name: 'Reset' }).click();
  expect((await project(page)).report.pages.find((x: any) => x.id === 'coverage').edit).toEqual({});
});

test('the Technical report on Letter, upright: the PDF has that paper and nothing runs off a page', async ({ page }) => {
  await freshPreset(page);
  await report(page);
  await reportRow(page, 'Settings'); await page.getByLabel('Paper size').selectOption('letter'); await page.getByRole('radio', { name: 'Portrait' }).click();
  expect((await project(page)).report).toMatchObject({ paper: 'letter', portrait: true });
  expect(await unhelped(page)).toEqual([]); await reportRow(page, 'Pages'); await expect(panel(page).getByText('Letter portrait')).toBeVisible();
  const tab = await opened(page, 'Open report'), sheets = tab.locator('.sheet');
  await expect(sheets.first()).toBeVisible({ timeout: 30_000 }); await tab.waitForLoadState();
  expect(await sheets.evaluateAll((all) => all.filter((x) => { const s = x.querySelector(':scope > section')!; return s.scrollHeight > s.clientHeight + 1 || s.scrollWidth > s.clientWidth + 1; }).map((x) => x.querySelector('h2')!.textContent))).toEqual([]);
  if (test.info().project.name === 'chromium') {
    const pdf = (await tab.pdf({ preferCSSPageSize: true })).toString('latin1');
    expect((pdf.match(/\/Type\s*\/Page[^s]/g) ?? []).length).toBe(await sheets.count());
    const [w, h] = pdf.match(/\/MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)/)!.slice(1).map(Number);
    expect(w).toBeCloseTo(612, -1); expect(h).toBeCloseTo(792, -1);
  }
});

test('disclaimers: a general one on the first page, one that fits on every page with simulated results, none on the makers\' data', async ({ page }) => {
  await freshPreset(page);
  await page.evaluate(() => (window as any).__pjx.app.store.commit('a', (d: any) => { d.settings.ambient = 5; }));
  await report(page);
  const tab = await opened(page, 'Open report'), says = (t: Page, sel: string, title: string) => t.locator(sel, { has: t.locator('h2', { hasText: title }) }).first().locator('.sim-note');
  await expect(tab.locator('.sheet').first().locator('.sim-note')).toHaveText(/^General disclaimer: .*structural engineer/, { timeout: 30_000 });
  await expect(says(tab, '.sheet', 'Brightness (estimate)')).toContainText('Simulated: brightness'); await expect(says(tab, '.sheet', 'Contrast in ambient light')).toContainText('Simulated: contrast'); await expect(says(tab, '.sheet', 'Pixel size')).toContainText('Simulated: pixel');
  await expect(says(tab, '.sheet', 'Loads')).toHaveCount(0); await expect(tab.getByText('General disclaimer')).toHaveCount(1);
  expect(await tab.evaluate(async () => { await document.fonts.ready; return [...document.fonts].map((f) => f.status); })).toEqual(['loaded']);
  await layout(page, 'Presentation'); await strip(page).getByRole('checkbox', { name: 'Cover', exact: true }).uncheck();
  const pres = await opened(page, 'Open report');
  await expect(pres.locator('.pg').first().locator('.sim-note')).toHaveText(/^General disclaimer: /, { timeout: 30_000 }); // also without a cover
  await expect(says(pres, '.pg', 'Projected illuminance')).toContainText('Simulated: brightness'); await expect(says(pres, '.pg', 'Projector and lens')).toHaveCount(0);
});
