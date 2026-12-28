// The report window floats over the stage: drag it, orbit behind it, add the view on screen, preview one page, edit the standard pages.
import { test, expect, type Page } from '@playwright/test';
import { freshPreset, toolBtn } from './helpers';

const project = (page: Page) => page.evaluate(() => { const p = (window as any).__pjx.app.store.project.value; return { views: p.views, report: p.report }; });
const win = (page: Page) => page.getByRole('dialog', { name: 'Report' });
const opened = async (page: Page, name: RegExp | string) => (await Promise.all([page.context().waitForEvent('page'), win(page).getByRole('button', { name }).click()]))[0];

test('drag it, orbit behind it, snapshot the view, preview only the page worked on', async ({ page }) => {
  await freshPreset(page);
  await toolBtn(page, 'Report').click();
  const was = (await win(page).boundingBox())!;
  await page.mouse.move(was.x + 120, was.y + 14); await page.mouse.down(); await page.mouse.move(was.x - 380, was.y + 74, { steps: 5 }); await page.mouse.up();
  const now = (await win(page).boundingBox())!;
  expect([now.x - was.x, now.y - was.y].map(Math.round)).toEqual([-500, 60]);

  const camera = () => page.evaluate(() => (window as any).__pjx.app.vp.camera.position.toArray());
  const before = await camera(), at = { x: now.x + now.width + 60, y: 480 };
  await page.mouse.move(at.x, at.y); await page.mouse.down({ button: 'right' }); await page.mouse.move(at.x + 40, at.y + 25, { steps: 5 }); await page.mouse.up({ button: 'right' });
  await page.waitForTimeout(400); const here = await camera();
  expect(here).not.toEqual(before); await expect(win(page)).toBeVisible();
  await win(page).getByRole('button', { name: 'Snapshot this view' }).click();
  const [v] = (await project(page)).views;
  v.position.forEach((x: number, i: number) => expect(x).toBeCloseTo(here[i], 1));
  await expect(win(page).getByRole('checkbox', { name: 'View 1' })).toBeChecked();
  await expect(win(page).locator('.report-views img')).toHaveJSProperty('naturalWidth', 320);
  (await camera()).forEach((x: number, i: number) => expect(x).toBeCloseTo(here[i], 1)); // its small picture leaves the view alone

  const views = await opened(page, 'Preview page: Views');
  await expect(views.locator('.sheet')).toHaveCount(1, { timeout: 30_000 }); await expect(views.locator('.sheet')).toContainText('View 1');
  const [w, h, iw, ih] = await views.evaluate(() => { const r = document.querySelector('.sheet')!.getBoundingClientRect(); return [r.width, r.height, innerWidth, innerHeight]; });
  expect(Math.min(Math.abs(w - iw), Math.abs(h - ih))).toBeLessThan(20); // fills the window one way
  await expect(win(page).getByRole('button', { name: 'Open report' })).toBeEnabled();
  const lenses = await opened(page, 'Preview Projectors and lenses list');
  await expect(lenses.locator('.sheet h2')).toHaveText(['Projectors and lenses'], { timeout: 30_000 });
  await expect(win(page).getByRole('button', { name: 'Preview page: Projectors and lenses list' })).toBeEnabled();
  await expect((await opened(page, 'Preview Structures: truss')).getByText('no truss or scaffold')).toBeVisible({ timeout: 30_000 });

  // Settings open over it, and it is still there after; Home closes it
  await toolBtn(page, 'Settings').click(); await page.getByRole('dialog', { name: 'Settings' }).getByRole('button', { name: 'Done' }).click(); await expect(win(page)).toBeVisible();
  await toolBtn(page, 'Home').click(); await expect(win(page)).toHaveCount(0);
});

test('resize it by any edge or corner; the size is remembered, a double-click puts it back', async ({ page }) => {
  await freshPreset(page); await toolBtn(page, 'Report').click();
  const box = async () => { const b = (await win(page).boundingBox())!; return [b.x, b.y, b.x + b.width, b.y + b.height].map(Math.round); };
  const drag = async (x: number, y: number, dx: number, dy: number) => { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx, y + dy, { steps: 4 }); await page.mouse.up(); };
  const near = async (want: number[]) => (await box()).forEach((v, i) => expect(Math.abs(v - want[i])).toBeLessThan(3));
  const [l, t, r, b] = await box(), my = (t + b) / 2;
  await drag(l + 3, my, -150, 0); await near([l - 150, t, r, b]);
  await drag(l - 145, t + 5, 60, 40); await near([l - 90, t + 40, r, b]);
  await drag(r - 5, b - 5, -100, -90); const small = [l - 90, t + 40, r - 100, b - 90]; await near(small);
  await drag(small[2] - 3, my, -2000, 0); expect(await box().then((x) => x[2] - x[0])).toBe(320); // not too small to use
  await drag(l - 90 + 317, my, 5000, 0); expect((await box())[2]).toBeLessThanOrEqual(page.viewportSize()!.width);
  const [x0, y0, x1, y1] = await box();
  await page.reload(); await page.locator('.continue').click();
  await toolBtn(page, 'Report').click(); const again = await box();
  expect(Math.abs(again[2] - again[0] - (x1 - x0))).toBeLessThan(3); expect(Math.abs(again[3] - again[1] - (y1 - y0))).toBeLessThan(3);
  expect(again[0]).toBeGreaterThanOrEqual(0); expect(again[3]).toBeLessThanOrEqual(page.viewportSize()!.height);
  await page.mouse.dblclick(again[2] - 3, (again[1] + again[3]) / 2); await near([l, t, r, b]);
});

test('clicking a page selects it; only its checkbox includes it', async ({ page }) => {
  await freshPreset(page); await toolBtn(page, 'Report').click();
  for (const [layout, name] of [['Technical', 'Surface table'], ['Presentation', 'Pixel density']]) {
    await win(page).getByRole('radio', { name: new RegExp(layout) }).click();
    const box = win(page).getByRole('checkbox', { name, exact: true }); await expect(box).toBeChecked();
    await win(page).getByRole('button', { name: `Select ${name}` }).click();
    await expect(box).toBeChecked(); await expect(win(page).getByRole('button', { name: `Preview page: ${name}` })).toBeVisible();
    await box.click(); await expect(box).not.toBeChecked();
  }
});

test('drag the pages into order; dropping one where it was changes nothing', async ({ page }) => {
  await freshPreset(page); await toolBtn(page, 'Report').click(); await win(page).getByRole('radio', { name: /Presentation/ }).click();
  const row = (name: string) => win(page).locator('.page-list li', { hasText: name }), names = () => win(page).locator('.page-list .pick').evaluateAll((a) => a.slice(0, 5).map((x) => x.firstChild!.textContent));
  const drag = async (name: string, to: string, y: number) => { await row(name).scrollIntoViewIfNeeded(); const a = (await row(name).boundingBox())!, b = (await row(to).boundingBox())!;
    await page.mouse.move(a.x + 80, a.y + a.height / 2); await page.mouse.down(); await page.mouse.move(b.x + 80, b.y + b.height * y, { steps: 6 }); await page.waitForTimeout(60); await page.mouse.up(); };
  const was = await names(); expect(was[0]).toBe('Cover');
  await drag(was[3]!, was[1]!, 0.2); expect(await names()).toEqual([was[0], was[3], was[1], was[2], was[4]]);
  await expect(win(page).getByRole('checkbox', { name: was[3]!, exact: true })).toBeChecked(); // moved, not ticked off
  const pages = JSON.stringify((await project(page)).report.pages);
  await drag(was[1]!, was[1]!, 0.9); expect(JSON.stringify((await project(page)).report.pages)).toBe(pages);
  await page.getByRole('button', { name: 'Undo', exact: true }).click(); expect(await names()).toEqual(was);
});

test('a page with nothing to show says why, in the list and in its preview', async ({ page }) => {
  await freshPreset(page); await page.evaluate(() => (window as any).__pjx.app.store.commit('dark', (d: any) => { d.settings.ambient = 0; }));
  await toolBtn(page, 'Report').click(); await win(page).getByRole('radio', { name: /Presentation/ }).click();
  const row = win(page).locator('.page-list li', { hasText: 'Contrast in ambient light' }), eye = 'Preview Contrast in ambient light';
  await expect(row).toContainText('needs ambient light');
  await expect((await opened(page, eye)).getByText('Set it on the stage')).toBeVisible({ timeout: 30_000 });
  await page.evaluate(() => (window as any).__pjx.app.store.commit('dim', (d: any) => { d.settings.ambient = 5; }));
  await expect(row).not.toContainText('needs ambient light');
  await expect((await opened(page, eye)).locator('.pg')).toHaveCount(1, { timeout: 30_000 });
});

test('edit the standard pages: title, note, points, picture, views left off, reset', async ({ page }) => {
  await freshPreset(page);
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.store.commit('v', (d: any) => { d.settings.ambient = 5; d.views = ['Street', 'Balcony'].map((name, i) => ({ id: `v${i}`, name, mode: 'coverage', ...app.vp.currentView() }));
    d.assets.logo = { format: 'image/svg+xml', fileName: 'l.svg', data: btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 20"><path fill="#f00" d="M0 0h100v20H0z"/></svg>') }; d.logoAssetId = 'logo'; }); });
  await toolBtn(page, 'Report').click();
  await win(page).getByRole('radio', { name: /Presentation/ }).click();
  const edit = (name: string) => win(page).getByRole('button', { name: `Edit page ${name}` }).click(), editor = win(page).getByRole('group', { name: 'Page', exact: true });
  await edit('Projection coverage');
  await editor.getByLabel('Page title').fill('Where it <b>lands</b>'); await editor.getByLabel('Page note').fill('n'.repeat(300)); await editor.getByLabel('Points (one per line)').fill('First point\nSecond point');
  await editor.getByLabel('Picture', { exact: true }).selectOption({ label: 'Balcony' }); await expect(editor.getByLabel('Colours')).toHaveCount(0);
  await expect(editor.locator('.thumb')).toHaveJSProperty('naturalWidth', 480);
  expect(await page.evaluate(() => { const { helpFor, controlName } = (window as any).__pjx; return [...document.querySelectorAll('.page-edit :is(button,select,input,textarea),.report-win :is(.snap,.preview,.pat-head,.shot,[data-help])')].filter((e) => !helpFor(e)?.tip || helpFor(e).tip === helpFor(e).name).map((e) => controlName(e).name); })).toEqual([]);
  const one = await opened(page, /^Preview page: /);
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
  await win(page).getByRole('button', { name: 'Edit page Projection coverage' }).click(); await editor.getByRole('button', { name: 'Reset' }).click();
  expect((await project(page)).report.pages.find((x: any) => x.id === 'coverage').edit).toEqual({});
});

test('the Technical report on Letter, upright: the PDF has that paper and nothing runs off a page', async ({ page }) => {
  await freshPreset(page);
  await toolBtn(page, 'Report').click();
  await win(page).getByLabel('Paper size').selectOption('letter'); await win(page).getByRole('radio', { name: 'Portrait' }).click();
  await expect(win(page).getByText('Letter portrait pages.')).toBeVisible();
  expect((await project(page)).report).toMatchObject({ paper: 'letter', portrait: true });
  expect(await page.evaluate(() => { const { helpFor } = (window as any).__pjx; return [...document.querySelectorAll('.report-opts :is(select, [data-help="report.orientation"])')].map((e) => helpFor(e)?.name); })).toEqual(['Paper size', 'Orientation', 'Orientation']);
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
  await toolBtn(page, 'Report').click();
  const tab = await opened(page, 'Open report'), says = (t: Page, sel: string, title: string) => t.locator(sel, { has: t.locator('h2', { hasText: title }) }).first().locator('.sim-note');
  await expect(tab.locator('.sheet').first().locator('.sim-note')).toHaveText(/^General disclaimer: /, { timeout: 30_000 });
  await expect(says(tab, '.sheet', 'Brightness (estimate)')).toContainText('Simulated: brightness'); await expect(says(tab, '.sheet', 'Contrast in ambient light')).toContainText('Simulated: contrast'); await expect(says(tab, '.sheet', 'Pixel size')).toContainText('Simulated: pixel');
  await expect(says(tab, '.sheet', 'Loads')).toHaveCount(0); await expect(tab.getByText('General disclaimer')).toHaveCount(1);
  expect(await tab.evaluate(async () => { await document.fonts.ready; return [...document.fonts].map((f) => f.status); })).toEqual(['loaded']);
  await win(page).getByRole('radio', { name: /Presentation/ }).click(); await win(page).getByRole('checkbox', { name: 'Cover', exact: true }).uncheck();
  const pres = await opened(page, 'Open report');
  await expect(pres.locator('.pg').first().locator('.sim-note')).toHaveText(/^General disclaimer: /, { timeout: 30_000 }); // also without a cover
  await expect(says(pres, '.pg', 'Projected illuminance')).toContainText('Simulated: brightness'); await expect(says(pres, '.pg', 'Projector and lens')).toHaveCount(0);
});
