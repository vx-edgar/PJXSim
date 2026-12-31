// Presentation layout: picked and filled in the Report dialog, kept with the project, opens as 16:9 pages with saved views.
import { test, expect, type Locator } from '@playwright/test';
import { freshPreset, viewportCentre, report, layout, strip, reportRow, pickPage, reportMore, panel } from './helpers';

test('presentation report', async ({ page, context }) => {
  await freshPreset(page);
  await page.getByRole('button', { name: 'Saved views' }).click();
  await page.getByLabel('New view name').fill('Guest arrival');
  await page.getByRole('button', { name: 'Save current view' }).click();
  await page.keyboard.press('Escape');
  await report(page);
  await layout(page, 'Presentation');
  await page.getByLabel('Client', { exact: true }).fill('Example Events');
  await strip(page).getByRole('checkbox', { name: 'Thank you' }).uncheck();
  await page.getByRole('button', { name: 'Select Technical summary' }).focus(); await page.keyboard.press('Alt+ArrowUp');
  const rep = await page.evaluate(() => (window as any).__pjx.app.store.project.value.report);
  expect(rep.layout).toBe('presentation');
  expect(rep.text.client).toBe('Example Events');
  expect(rep.pages.find((x: any) => x.id === 'thanks').on).toBe(false);
  expect(rep.pages.findIndex((x: any) => x.id === 'summary')).toBe(rep.pages.findIndex((x: any) => x.id === 'audience') - 1);

  const [tab] = await Promise.all([context.waitForEvent('page'), page.getByRole('button', { name: 'Open report' }).click()]);
  await tab.waitForLoadState();
  await expect(tab.locator('.cover')).toContainText('Prepared for Example Events', { timeout: 30_000 });
  await expect(tab.locator('.views')).toContainText(['Guest arrival']);
  await expect(tab.locator('.planbox svg circle').first()).toBeVisible();
  await expect(tab.locator('.pg', { has: tab.getByRole('heading', { name: 'Projected illuminance' }) }).locator('table.scale tr')).toHaveCount(9);
  await expect(tab.getByText('Thank you', { exact: true })).toHaveCount(0);
  if (test.info().project.name === 'chromium') {
    const pdf = await tab.pdf({ preferCSSPageSize: true, printBackground: true });
    expect((pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length).toBe(await tab.locator('.pg').count());
  }
});

test('one throw ratio per projector, before the lens range, in both layouts', async ({ page, context }) => {
  await freshPreset(page);
  const used = await page.evaluate(() => {
    const { app } = (window as any).__pjx;
    app.store.commit('Zoom', (d: any) => { d.projectors[0].throwRatio += 0.1; });
    return app.store.project.value.projectors.map((x: any) => [x.name, `${x.throwRatio.toFixed(2)}:1`]) as [string, string][];
  });
  const open = async () => (await Promise.all([context.waitForEvent('page'), page.getByRole('button', { name: 'Open report' }).click()]))[0];
  await report(page);
  const tech = await open(), lenses = tech.locator('section', { has: tech.getByRole('heading', { name: 'Projectors and lenses' }) });
  await expect(lenses.locator('th').nth(5)).toHaveText('Throw used', { timeout: 30_000 });
  await expect(lenses.locator('th').nth(6)).toHaveText('Throw range');
  expect(new Set(used.map(([, t]) => t)).size).toBe(2);
  for (const [name, t] of used) await expect(lenses.locator('table').first().locator('tr', { hasText: name })).toContainText(t);
  await report(page);
  await layout(page, 'Presentation');
  const pres = await open(), card = pres.locator('.card', { hasText: 'Throw ratio range' }).first();
  await expect(card.locator('tr').nth(0)).toHaveText(`Throw ratio used${used.map((u) => u.join(' · ')).join(' ')}`, { timeout: 30_000 });
  await expect(card.locator('tr').nth(1)).toContainText('Throw ratio range');
});

test('the starred view is the main picture of both layouts', async ({ page, context }) => {
  await freshPreset(page);
  await page.evaluate(() => {
    const { app } = (window as any).__pjx, vp = app.vp;
    const at = (id: string, name: string, k: string, mode: string) => { vp.setView(k); return { id, name, mode, ...vp.currentView() }; };
    const views = [at('v1', 'One', 'front', 'coverage'), at('v2', 'Two', 'top', 'brightness')];
    vp.setView('iso');
    app.store.commit('Views', (d: any) => { d.views = views; });
  });
  const pic = async (kind: 'Technical' | 'Presentation', sel: string) => {
    await report(page);
    await layout(page, kind);
    const [tab] = await Promise.all([context.waitForEvent('page'), page.getByRole('button', { name: 'Open report' }).click()]);
    await expect(tab.getByRole('button', { name: 'Print or save as PDF' })).toBeVisible({ timeout: 30_000 });
    const src = await tab.locator(sel).getAttribute('src'), alt = await tab.locator(sel).getAttribute('alt');
    const all = await tab.locator('.grid4 img, .views img').evaluateAll((els) => els.map((e) => (e as HTMLImageElement).src));
    await tab.close();
    return { src, alt, all };
  };
  const tech = () => pic('Technical', '.summary .hero img'), pres = () => pic('Presentation', '.cover .cr img');
  // the cover with its picture chosen by hand: the same page, so the same picture to the byte
  const cover = (view?: string) => page.evaluate((v) => (window as any).__pjx.app.store.commit('Cover', (d: any) => { d.report = { ...d.report, pages: [{ id: 'cover', on: true, edit: v ? { picture: { view: v } } : {} }] }; }), view);
  await cover('std:3d'); const plain = await pres(); await cover('v2'); const two = await pres(); await cover();
  let t = await tech(), p = await pres();
  expect(t.alt).toBe('One'); expect(p.src).toBe(plain.src); // no star: the first view, and the 3D view on screen
  await page.evaluate(() => (window as any).__pjx.app.actions.setDefaultView('v2'));
  t = await tech(); p = await pres();
  expect(t.alt).toBe('Two'); expect(p.src).toBe(two.src); expect(two.src).not.toBe(plain.src);
  expect(t.all[1]).not.toBe(t.all[0]);
});

test('logo on both layouts, and off again', async ({ page, context }) => {
  await freshPreset(page);
  await report(page);
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), reportRow(page, 'Settings').then(() => page.getByRole('button', { name: 'Add a logo…' }).click())]);
  await chooser.setFiles({ name: 'acme.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="100"><rect x="20" y="20" width="260" height="60"/></svg>') });
  await expect(page.getByAltText('acme.svg')).toBeVisible();
  const open = async () => {
    const [tab] = await Promise.all([context.waitForEvent('page'), page.getByRole('button', { name: 'Open report' }).click()]);
    await expect(tab.getByRole('button', { name: 'Print or save as PDF' })).toBeVisible({ timeout: 30_000 });
    return tab;
  };
  const tech = await open();
  await expect(tech.locator('header .logo')).toHaveCount(await tech.locator('.sheet').count());
  const bg = (t: typeof tech) => t.locator('.logo').first().evaluate((e) => getComputedStyle(e).backgroundColor);
  expect(await bg(tech)).toBe('rgba(0, 0, 0, 0)'); // as it is on white pages
  await report(page);
  await layout(page, 'Presentation');
  const pres = await open();
  await expect(pres.locator('.cover .logo')).toBeVisible();
  expect(await bg(pres)).toBe('rgb(255, 255, 255)'); // a black see-through logo: white plate on dark pages
  await expect(pres.locator('.pg:not(:has(.cover, .thanks)) > header .logo')).toHaveCount(await pres.locator('.pg:not(:has(.cover, .thanks))').count()); // those two show it large
  await report(page);
  await reportRow(page, 'Settings'); await page.getByRole('checkbox', { name: 'Show logo' }).uncheck();
  await expect((await open()).locator('.logo')).toHaveCount(0);
});

test('claude.ai preview: no pop-up, the report is saved as a page', async ({ page }) => {
  await page.addInitScript(() => { (window as any).claude = { use: async (n: string) => (n === 'downloads' ? { save: async (r: any) => { (window as any).__saved = r; return { status: 'saved' }; } } : null) }; window.open = () => null; });
  await freshPreset(page);
  await report(page);
  await page.getByRole('button', { name: 'Open report' }).click();
  await expect(page.locator('.toast').filter({ hasText: 'Open the saved report file' })).toBeVisible({ timeout: 30_000 });
  const f = await page.evaluate(() => (window as any).__saved);
  expect(f.filename).toMatch(/-report\.html$/);
  await page.setContent(f.data); // the saved file stands on its own
  await expect(page.locator('table.used tr.total')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Print or save as PDF' })).toBeVisible();
});

test('claude.ai preview installed as an app: the report opens in the default browser, or is saved when not allowed', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as any; w.__calls = [];
    const desktop = {
      os: { tmpdir: async () => { if (w.__deny) throw new Error('EPERM: denied'); return 'C:\\Users\\x\\Temp'; } },
      fs: { writeFile: async (p: string, d: string) => { w.__calls.push(['write', p, d.includes('table class="used"')]); } },
      shell: { openPath: async (p: string) => { w.__calls.push(['open', p]); } },
    };
    w.claude = { use: async (n: string) => (n === 'desktop' ? desktop : n === 'downloads' ? { save: async (r: any) => { w.__calls.push(['save', r.filename]); return { status: 'saved' }; } } : null) };
  });
  await freshPreset(page);
  const open = async () => { await report(page); await page.getByRole('button', { name: 'Open report' }).click(); };
  const calls = () => page.evaluate(() => (window as any).__calls);
  await open();
  await expect.poll(async () => (await calls()).length, { timeout: 30_000 }).toBe(2);
  const [write, opened] = await calls();
  expect(write[1]).toMatch(/^C:\\Users\\x\\Temp\\[\w-]+-report\.html$/);
  expect(write[2]).toBe(true);
  expect(opened).toEqual(['open', write[1]]);
  await page.evaluate(() => { (window as any).__deny = true; (window as any).__calls = []; });
  await open();
  await expect.poll(calls, { timeout: 30_000 }).toEqual([['save', expect.stringMatching(/-report\.html$/)]]);
});

test('contrast: a page in both reports and a cursor line, only with an ambient light set', async ({ page, context }) => {
  await freshPreset(page);
  const open = async (kind: 'Technical' | 'Presentation') => {
    await report(page);
    await layout(page, kind);
    const [tab] = await Promise.all([context.waitForEvent('page'), page.getByRole('button', { name: 'Open report' }).click()]);
    await tab.waitForLoadState();
    if (await page.getByRole('button', { name: 'Open report' }).count()) await page.keyboard.press('Escape');
    return tab;
  };
  const c = await viewportCentre(page);
  await page.mouse.move(c.x, c.y);
  await expect(page.locator('.readout')).toContainText('dark room');
  let tab = await open('Technical');
  await expect(tab.getByRole('heading', { name: /^Contrast/ })).toHaveCount(0);
  await tab.close();
  await page.evaluate(() => (window as any).__pjx.app.store.commit('x', (d: any) => { d.settings.ambient = 500; d.settings.brightnessUnit = 'contrast'; }));
  tab = await open('Technical');
  await expect(tab.getByRole('heading', { name: 'Contrast in ambient light (estimate)' })).toHaveCount(1, { timeout: 30_000 });
  await expect(tab.locator('table.scale caption')).toHaveText([/^Brightness · lux/, /^Contrast in 500 lx/, /^Pixel size/, /^Pixel stretch/, /^Sharpness/]); // lux keeps its own page
  await expect(tab.locator('table.by-column th', { hasText: 'Contrast, estimate' }).first()).toBeAttached();
  await expect(tab.getByRole('heading', { name: 'Focus of each lens (estimate)' }).first()).toBeAttached();
  await expect(tab.locator('tr', { hasText: 'image centre' }).first()).toContainText(/mm, F\d\.\d\d.*100%/);
  const cap = tab.locator('.grid4 figcaption');
  await expect(cap.filter({ hasText: 'Plan' })).toContainText('No lit surface faces this view'); // the wall is edge-on
  await tab.emulateMedia({ media: 'print' });
  expect(await tab.locator('.sheet:has(.grid4)').evaluateAll((l) => l.map((x) => x.querySelector('.grid4')!.getBoundingClientRect().bottom - x.querySelector('footer')!.getBoundingClientRect().top).every((d) => d < 0))).toBe(true); // captions clear the footer
  const facing = cap.filter({ hasNotText: 'Plan' });
  expect(await facing.count()).toBeGreaterThan(1);
  for (const c of await facing.all()) await expect(c).toContainText(/Avg \d+ lux · contrast [\d.]+:1 in 500 lx ambient \(estimate\)/);
  await tab.close();
  tab = await open('Presentation');
  await expect(tab.locator('.pg', { hasText: 'On-target contrast' })).toHaveCount(1, { timeout: 30_000 });
  await tab.close();
  await page.mouse.move(c.x + 3, c.y); await page.mouse.move(c.x, c.y);
  await expect(page.locator('.readout')).toContainText(/Contrast in 500 lx ambient\s*[\d.]+:1/);
});

test('technical report: details, pass or fail, plan and section', async ({ page, context }) => {
  await freshPreset(page);
  await report(page);
  for (const [k, v] of [['Client', 'Example Events'], ['Document no.', 'EX-001'], ['Lit, at least', '100'], ['Average brightness, at least', '1']]) { const f = page.getByLabel(k, { exact: true }); await f.fill(v); await f.press('Tab'); }
  expect(await page.evaluate(() => (window as any).__pjx.app.store.project.value.report.targets)).toEqual({ lit: 100, lux: 1 });
  const [tab] = await Promise.all([context.waitForEvent('page'), page.getByRole('button', { name: 'Open report' }).click()]);
  const checks = tab.locator('table.checks');
  await expect(tab.locator('header').first()).toContainText('Example Events', { timeout: 30_000 });
  await expect(tab.locator('.sheet').nth(1).locator('header')).toContainText(/EX-001.*Rev 00.*2 of/);
  await expect(checks.locator('tr', { hasText: 'Surfaces lit' })).toContainText('FAIL');
  await expect(checks.locator('tr', { hasText: 'Average brightness' })).toContainText('PASS');
  await expect(tab.locator('.drawings .drawing svg .zero')).toHaveCount(2); await expect(tab.locator('.strip .drawing svg .zero')).toHaveCount(2); // and small on page 1
  // the width of the wall is on the plan as a dimension
  const width = await page.evaluate(() => (window as any).__pjx.app.store.project.value.surfaces[0].params.width as number);
  await expect(tab.locator('.drawing').first().getByText(`${width.toFixed(2)} m`)).toBeVisible();
});

test('technical report on a stepped facade: faces, nine points, lens room, power and approval', async ({ page, context }) => {
  await freshPreset(page);
  await page.evaluate(() => (window as any).__pjx.app.store.commit('step', (d: any) => { // two wings, the right one 2 m nearer
    const w = d.surfaces[0], half = w.params.width / 2; w.name = 'Left wing'; w.params.width = half; w.position = [-half / 2, 0, 0];
    d.surfaces.push({ ...JSON.parse(JSON.stringify(w)), id: 'right', name: 'Right wing', position: [half / 2, 0, 2] });
  }));
  await report(page);
  for (const [k, v] of [['Average brightness, at least', '1'], ['Light loss to allow', '20'], ['Evenness of 9 points, at least', '10'], ['Average pixel size, at most', '0.1'], ['What changed', 'Right wing moved']]) { if (k === 'What changed') { const tick = strip(page).getByRole('checkbox', { name: 'Approval', exact: true }); await expect(tick).not.toBeChecked(); await tick.check(); await pickPage(page, 'Approval'); } const f = page.getByLabel(k, { exact: true }); await f.fill(v); await f.press('Tab'); }
  const [tab] = await Promise.all([context.waitForEvent('page'), page.getByRole('button', { name: 'Open report' }).click()]);
  const sheet = (title: string) => tab.locator('.sheet', { has: tab.getByRole('heading', { name: title, exact: true }) }).first();
  const faces = sheet('Faces');
  await expect(faces.locator('tr', { hasText: 'A Left wing' })).toBeVisible({ timeout: 30_000 });
  await expect(faces.locator('tr', { hasText: 'B Right wing' })).toContainText('2.00');
  const checks = tab.locator('table.checks');
  await expect(checks.locator('th')).toHaveText(['Item', 'Target', 'Average', 'Weakest face', 'Result']);
  await expect(checks.locator('tr', { hasText: 'Pixel size' }).locator('td.fail')).toHaveCount(2); // the average and the weakest face
  await expect(checks.locator('tr', { hasText: '20% light loss' })).toContainText('PASS');
  await expect(checks.locator('tr', { hasText: 'Evenness' })).toContainText('PASS');
  await expect(sheet('To close before approval').locator('.close')).toContainText('Pixels are larger than the target');
  await expect(sheet('Design against site').locator('.nine')).toHaveCount(2);
  await expect(sheet('Room left in each lens').locator('.room')).not.toHaveCount(0);
  await expect(sheet('Loads').locator('tr.total')).toContainText('W');
  await expect(sheet('Revisions')).toContainText('Right wing moved');
  // nothing runs off a page
  await expect(tab.locator('html')).toHaveAttribute('data-laid-out', 'yes');
  expect(await tab.locator('.sheet > section').evaluateAll((l) => l.filter((x) => x.scrollHeight > x.clientHeight + 1).map((x) => `${x.querySelector('h2')?.textContent} ${x.scrollHeight - x.clientHeight}`))).toEqual([]);
});

test('points to measure that go on on a next page have the drawing with the marks again', async ({ page, context }) => {
  await freshPreset(page);
  await page.evaluate(() => (window as any).__pjx.app.store.commit('steps', (d: any) => { // twelve strips, each its own face
    const w = d.surfaces[0], wide = w.params.width / 12;
    d.surfaces = Array.from({ length: 12 }, (_, i) => ({ ...JSON.parse(JSON.stringify(w)), id: `s${i}`, name: `Strip ${i + 1}`, params: { ...w.params, width: wide }, position: [(i - 5.5) * wide, 0, i * 0.6] }));
  }));
  for (const portrait of [false, true]) {
    await page.evaluate((o) => (window as any).__pjx.app.store.commit('Paper', (d: any) => { d.report = { ...d.report, portrait: o }; }), portrait);
    await report(page);
    const [tab] = await Promise.all([context.waitForEvent('page'), page.getByRole('button', { name: 'Open report' }).click()]);
    await expect(tab.locator('html')).toHaveAttribute('data-laid-out', 'yes', { timeout: 60_000 });
    const pages = tab.locator('.sheet', { has: tab.locator('.nine') }), count = await pages.count();
    expect(count).toBeGreaterThan(1);
    for (let i = 0; i < count; i++) { await expect(pages.nth(i).locator('.drawing img')).toBeVisible(); await expect(pages.nth(i).locator('.drawing .spot')).not.toHaveCount(0); }
    expect(await tab.locator('.nine').count()).toBeGreaterThan(6);
    expect(await tab.locator('.sheet > section').evaluateAll((l) => l.filter((x) => x.scrollHeight > x.clientHeight + 1).length)).toBe(0);
    await tab.close();
  }
});

test('a dome next to a wall counts in the average and as a face of its own', async ({ page, context }) => {
  await freshPreset(page);
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.addSurface('dome'); app.actions.addProjector(); app.store.commit('beside', (d: any) => { // the wall stays, the dome stands 15 m to the right with a projector of its own
    Object.assign(d.surfaces.at(-1), { position: [15, 0, 0] }); Object.assign(d.projectors.at(-1), { position: [15, 2, 16], pan: 0, tilt: 0, roll: 0, throwRatio: 1.5, shiftH: 0, shiftV: 0, lumens: 30000 }); }); });
  await report(page);
  const f = page.getByLabel('Average brightness, at least', { exact: true }); await f.fill('1'); await f.press('Tab');
  const [tab] = await Promise.all([context.waitForEvent('page'), page.getByRole('button', { name: 'Open report' }).click()]);
  await expect(tab.locator('table.checks th').nth(2)).toHaveText('Average', { timeout: 30_000 });
  await expect(tab.locator('.summary')).toContainText('A dome counts all the way round');
  const lux = async (sel: string) => parseFloat((await tab.locator('table.checks tr', { hasText: 'Brightness' }).locator(sel).innerText()));
  expect(await lux('td:nth-child(3)')).toBeGreaterThan(await lux('td:nth-child(4)'));
});

test('technical report on a dome lit inside and outside: each side on its own', async ({ page, context }) => {
  await freshPreset(page);
  await page.evaluate(() => (window as any).__pjx.app.store.commit('dome', (d: any) => { // one projector in the middle looking up, one far in front, square on the seam's axis
    const w = d.surfaces[0], q = JSON.parse(JSON.stringify(d.projectors[0])), at = (id: string, name: string, position: number[], pan: number, tilt: number, throwRatio: number) => ({ ...JSON.parse(JSON.stringify(q)), id, name, position, pan, tilt, roll: 0, shiftH: 0, shiftV: 0, throwRatio, stack: undefined, parentId: undefined });
    d.surfaces = [{ ...w, kind: 'dome', name: 'Dome', position: [0, 0, 0], rotation: [0, 0, 0], params: { radius: 5 } }];
    d.projectors = [at('in', 'IN', [0, 0.5, 0], 0, Math.PI / 2, 0.8), at('out', 'OUT', [-20, 2, 0], -Math.PI / 2, 0, 1.6)];
    d.settings.ambient = 1; d.settings.blend = true;
  }));
  await report(page);
  await strip(page).getByRole('checkbox', { name: 'Surfaces', exact: true }).check();
  const [tab] = await Promise.all([context.waitForEvent('page'), page.getByRole('button', { name: 'Open report' }).click()]);
  const sheet = (title: string) => tab.locator('.sheet', { has: tab.getByRole('heading', { name: title, exact: true }) }).first();
  const both = sheet('Inside and outside').locator('table.sides');
  await expect(both.locator('th')).toHaveText(['', 'A Dome, inside', 'B Dome, outside'], { timeout: process.env.CI ? 90_000 : 30_000 }); // the slowest report to make; GitHub's machines take three to four times longer (playwright.config.ts)
  await expect(both.locator('tr', { hasText: 'Content size' })).toContainText(/Domemaster [\d,]+ × [\d,]+ px.*360° × 90° map/);
  await expect(both.locator('tr', { hasText: 'Lit' }).first()).not.toContainText('100%');
  await expect(tab.locator('.kpis').first()).not.toContainText('lit'); // no average over both sides
  await expect(sheet('A Dome, inside, looking straight up from the middle').locator('svg.ball')).toHaveCount(2);
  await expect(sheet('B Dome, outside, from the four sides').locator('svg.ball')).toHaveCount(10);
  const lands = sheet('Dome, section through both rigs');
  await expect(lands.locator('tr', { hasText: 'OUT' })).toContainText('outside');
  await expect(lands.locator('tr', { hasText: 'OUT' }).locator('td').nth(4)).toHaveText(/^15\./); // the near skin: it used to shine through the seam to the far one
  await expect(sheet('Projector schedule').locator('tr', { hasText: 'Distance' }).locator('td').nth(1)).toHaveText(/^15\./);
  await expect(tab.getByRole('heading', { name: 'Blend', exact: true })).toHaveCount(0);
  await expect(sheet('Design against site').locator('table.site')).toHaveCount(2);
  await expect(sheet('Surfaces').locator('table.surfaces tr')).toHaveText([/^Surface/, /^Dome, inside/, /^Dome, outside/]);
  await expect(tab.locator('html')).toHaveAttribute('data-laid-out', 'yes');
  expect(await tab.locator('.sheet > section').evaluateAll((l) => l.filter((x) => x.scrollHeight > x.clientHeight + 1).map((x) => `${x.querySelector('h2')?.textContent} ${x.scrollHeight - x.clientHeight}`))).toEqual([]);
  expect(await page.evaluate(() => (window as any).__pjx.app.vp.sync.objectFor((window as any).__pjx.app.store.project.value.surfaces[0].id) && (window as any).__pjx.app.vp.probe([0, 2, 0], [0, 0, 1])?.distance)).toBeCloseTo(4.58, 1); // the dome is whole again after its cut-open picture
});

test('pages of your own: six templates, a saved view in another analysis, a picture, rename, duplicate, delete, my default', async ({ page, context }) => {
  await freshPreset(page);
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.store.commit('v', (d: any) => { d.views = [{ id: 'v1', name: 'From the street', mode: 'coverage', ...app.vp.currentView() }]; }); });
  await report(page);
  await layout(page, 'Presentation');
  await reportRow(page, 'Pages'); await page.getByRole('checkbox', { name: 'All pages' }).uncheck(); // only the new ones
  const add = async (name: string) => { await strip(page).getByRole('button', { name: 'Add a page' }).click(); await page.getByRole('menuitem', { name, exact: true }).click(); }, editor = page.getByRole('group', { name: 'Page', exact: true });
  await add('Full picture');
  await editor.getByLabel('Page title').fill('The big idea');
  await editor.getByLabel('Picture', { exact: true }).selectOption({ label: 'From the street' });
  await editor.getByLabel('Colours').selectOption('stretch');
  await editor.getByLabel('Caption').fill('Seen from the taxi stand');
  await expect(editor.locator('.thumb')).toHaveJSProperty('naturalWidth', 480);
  // every control explains itself
  expect(await page.evaluate(() => { const { helpFor, controlName } = (window as any).__pjx; return [...document.querySelectorAll(':is(.report-panel, .report-strip) :is(button, select, input, textarea)')].filter((e) => !helpFor(e)?.known).map((e) => controlName(e).name); })).toEqual([]);
  await add('Compare two'); await add('Four pictures');
  await add('Picture and text');
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), editor.getByRole('button', { name: 'Your own picture' }).click()]);
  const big = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 3000; c.height = 1500; c.getContext('2d')!.fillRect(0, 0, 9, 9); return c.toDataURL('image/jpeg').split(',')[1]; });
  await chooser.setFiles({ name: 'render.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(big, 'base64') });
  await expect(editor.getByLabel('Picture', { exact: true })).toHaveValue('file');
  await editor.getByLabel('Page text').fill('First words\n- a point');
  await add('Table'); await editor.getByLabel('Table rows').fill('Item\tQty\nCable\t12');
  await add('Text'); await editor.getByLabel('Page text').fill('Closing words');
  await page.getByRole('button', { name: 'Duplicate page Text' }).click();
  await expect(editor.getByLabel('Page title')).toHaveValue('Text copy');
  await page.getByRole('button', { name: 'Delete page Text copy' }).click(); await expect(strip(page).getByRole('checkbox', { name: 'Text copy' })).toHaveCount(0);

  const [tab] = await Promise.all([context.waitForEvent('page'), page.getByRole('button', { name: 'Open report' }).click()]);
  await expect(tab.locator('.pg')).toHaveCount(6, { timeout: 30_000 });
  await expect(tab.locator('.pg').nth(0)).toContainText('The big idea'); await expect(tab.locator('.pg').nth(0)).toContainText('Seen from the taxi stand'); await expect(tab.locator('.pg').nth(0)).toContainText('Pixel stretch');
  await expect(tab.locator('.pg').nth(1)).toContainText('(estimate)'); await expect(tab.locator('.pg').nth(1).locator('img')).toHaveCount(2);
  await expect(tab.locator('.pg').nth(2).locator('img')).toHaveCount(4);
  await expect(tab.locator('.pg').nth(3).locator('.li')).toHaveText('a point'); expect(await tab.locator('.pg').nth(3).locator('img').evaluate((x: HTMLImageElement) => x.naturalWidth)).toBe(1920);
  await expect(tab.locator('.pg').nth(4).locator('td')).toHaveText(['Cable', '12']);
  // nothing sticks out of its page (the big page number aside)
  expect(await tab.locator('.pg .body').evaluateAll((all) => all.filter((x) => x.scrollHeight > x.clientHeight + 1 || x.scrollWidth > x.clientWidth + 1).length)).toBe(0);

  // a new project starts with the pages, without this job's view and picture; deleting the page frees its picture
  await report(page);
  await (await reportMore(page, 'Save as my default')).click();
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('pjx:reportDesign')!).pages.filter((x: any) => x.own).map((x: any) => x.own));
  expect(kept.map((x: any) => x.title)).toEqual(['The big idea', 'Compare two', 'Four pictures', 'Picture and text', 'Table', 'Text']); expect(JSON.stringify(kept)).not.toContain('"v1"'); expect(JSON.stringify(kept)).not.toContain('asset');
  const files = () => page.evaluate(() => Object.values((window as any).__pjx.app.store.project.value.assets).map((a: any) => a.fileName));
  expect(await files()).toEqual(['render.jpg']);
  await pickPage(page, 'Picture and text'); await page.getByRole('button', { name: 'Delete page Picture and text' }).click(); expect(await files()).toEqual([]);
});

test('each layout is exported in the style chosen for it', async ({ page, context }) => {
  await freshPreset(page);
  await report(page);
  const open = async () => { const [t] = await Promise.all([context.waitForEvent('page'), page.getByRole('button', { name: 'Open report' }).click()]); await t.locator('.sheet, .pg').first().waitFor({ timeout: 60_000 }); return t; };
  const to = async (name: 'Technical' | 'Presentation') => { await layout(page, name); await reportRow(page, 'Settings'); }, style = (name: string) => page.getByRole('radiogroup', { name: 'Report style' }).getByRole('radio', { name });
  await to('Presentation'); await expect(style('Drawing sheet')).toBeChecked(); await style('Classic').click();
  const classic = await open();
  await expect(classic.locator('.pg').first()).toContainText('Simulation study');
  await expect(classic.locator('.scale .band').first()).toBeVisible(); // its upright colour scale, only in this style
  await to('Technical'); await expect(style('Drawing sheet')).toBeChecked();
  await expect((await open()).locator('.key').first()).toBeVisible();
  await style('Classic').click();
  const old = await open(), head = await old.locator('.sheet > header').first().boundingBox(), body = await old.locator('.sheet > section').first().boundingBox();
  expect(head!.y).toBeLessThan(body!.y);
});

// Edgar's rule: nothing outside its page, whatever the project holds. A long list goes on on a next page, in both layouts.
test('a project with a lot in it keeps everything inside the pages, light and dark', async ({ page, context }) => {
  test.setTimeout(240_000);
  await freshPreset(page);
  await page.evaluate(() => (window as any).__pjx.app.store.commit('Many', (d: any) => {
    const base = structuredClone(d.projectors), many = (n: number, t: string) => Array.from({ length: n }, (_, i) => `${t} ${i + 1}, with the site team and the client before the show`).join('\n');
    d.projectors = Array.from({ length: 16 }, (_, i) => ({ ...structuredClone(base[i % base.length]), id: `m${i}`, name: i % 5 ? `PJ ${i + 1}` : `Side ${i + 1} on the scaffold tower beside the northern gate`, lensName: `Lens ${i % 7}`, throwRatio: 1.2 + (i % 9) / 10 }));
    d.projectors.forEach((x: any, i: number) => { x.position[0] += (i % 6) * 1.5; x.position[2] += Math.floor(i / 6) * 2; });
    d.report = { text: { title: 'A very long project name for a festival on the waterfront, opening night, extended edition', client: 'Client', location: 'Old Town', objectives: many(14, 'Objective'), outstanding: many(24, 'Requirement'), assessment: many(20, 'Finding'), excluded: many(18, 'Left out') } };
  }));
  for (const [layout, style, theme, bg] of [['technical', 'sheet', 'dark', 'rgb(32, 32, 34)'], ['presentation', 'classic', 'light', 'rgb(255, 255, 255)']]) {
    await page.evaluate(([l, s, t]) => (window as any).__pjx.app.store.commit('Look', (d: any) => { d.report = { ...d.report, layout: l, style: { [l]: s }, theme: { [l]: t } }; }), [layout, style, theme]);
    await report(page); if (layout === 'technical') await strip(page).getByRole('checkbox', { name: 'Approval', exact: true }).check();
    const [tab] = await Promise.all([context.waitForEvent('page'), page.getByRole('button', { name: 'Open report' }).click()]);
    await expect(tab.locator('html')).toHaveAttribute('data-laid-out', 'yes', { timeout: 60_000 });
    const pages = tab.locator('.sheet, .pg');
    await expect(pages.first()).toHaveCSS('background-color', bg);
    const outside = await pages.evaluateAll((all) => all.flatMap((pg, i) => {
      const area = pg.querySelector(':scope > .body, :scope > section')!, a = area.getBoundingClientRect(), out: string[] = [];
      const walk = document.createTreeWalker(area, NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n; n = walk.nextNode()) {
        if (!n.textContent!.trim() || n.parentElement!.closest('svg')) continue;
        const r = document.createRange(); r.selectNodeContents(n);
        for (const q of r.getClientRects()) if (q.bottom > a.bottom + 1.5 || q.right > a.right + 1.5 || q.top < a.top - 1.5 || q.left < a.left - 1.5) out.push(`${i + 1}: ${n.textContent!.trim().slice(0, 40)}`);
      }
      for (const e of area.querySelectorAll('img, table, .card')) { const q = e.getBoundingClientRect(); if (q.bottom > a.bottom + 1.5 || q.right > a.right + 1.5) out.push(`${i + 1}: ${e.tagName}`); }
      return out;
    }));
    expect(outside, `${layout} ${style} ${theme}`).toEqual([]);
    const text = (await tab.locator('body').innerText()).toLowerCase(); // and nothing got lost on the way
    if (layout === 'technical') for (const i of [1, 18]) expect(text).toContain(`left out ${i},`); else for (const w of ['objective 14,', 'requirement 24,', 'finding 20,']) expect(text).toContain(w);
    if (layout === 'technical') await expect(tab.locator('.pno').last()).toHaveText(String(await pages.count()));
    await tab.close();
  }
});

test('technical report: Surfaces is a page of its own, off until it is ticked, with a word about the time', async ({ page, context }) => {
  await freshPreset(page);
  await page.evaluate(() => (window as any).__pjx.app.store.commit('parts', (d: any) => { for (let i = 0; i < 45; i++) d.surfaces.push({ ...JSON.parse(JSON.stringify(d.surfaces[0])), scale: [0.1, 0.1, 0.1], id: `part${i}`, name: `Part ${i}`, position: [i % 9, 0, -1 - i / 10] }); }));
  await report(page);
  const tick = strip(page).getByRole('checkbox', { name: 'Surfaces', exact: true }), time = /adds (a few seconds|about .*) to making the report: it works out each of the 46 surfaces/;
  await expect(tick).not.toBeChecked(); await expect(strip(page).getByRole('checkbox', { name: 'Faces', exact: true })).toBeChecked();
  const open = async () => { const [tab] = await Promise.all([context.waitForEvent('page'), page.getByRole('button', { name: 'Open report' }).click()]); await expect(tab.locator('html')).toHaveAttribute('data-laid-out', 'yes', { timeout: 90_000 }); return tab; };
  let tab = await open(); await expect(tab.locator('table.surfaces')).toHaveCount(0); await expect(tab.getByRole('heading', { name: 'Faces', exact: true }).first()).toBeVisible(); await tab.close();
  await tick.check(); await expect(page.locator('.toast', { hasText: time })).toBeVisible();
  await pickPage(page, 'Surfaces'); await expect(panel(page).locator('.warn')).toHaveText(time);
  await page.screenshot({ path: 'test-results/report-surfaces.jpg', quality: 85 });
  tab = await open(); await expect(tab.locator('table.surfaces tr:has(td:nth-child(5))')).toHaveCount(46);
});

// Is the border's amber in each picture of the page?
const amber = (page: Locator) => page.locator('.shots img').evaluateAll((l) => l.map((x) => {
  const i = x as HTMLImageElement, c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = i.naturalWidth; c.height = i.naturalHeight; g.drawImage(i, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let k = 0; k < d.length; k += 4) if (Math.abs(d[k] - 255) < 20 && Math.abs(d[k + 1] - 176) < 20 && Math.abs(d[k + 2] - 32) < 40) n++;
  return n > 200;
}));

test('projection on metal: the largest of several is the example, with a border round it; none without metal', async ({ page, context }) => {
  await freshPreset(page);
  const open = async () => { const [tab] = await Promise.all([context.waitForEvent('page'), page.getByRole('button', { name: 'Open report' }).click()]); await expect(tab.locator('html[data-laid-out=yes]')).toHaveCount(1, { timeout: 60_000 }); return tab; };
  await report(page);
  await expect(strip(page).getByRole('checkbox', { name: 'Projection on metal' })).toHaveCount(0);
  await page.evaluate(() => (window as any).__pjx.app.store.commit('Metal', (d: any) => {
    const w = d.surfaces[0], plate = (id: string, x: number, width: number) => ({ ...w, id, name: id, position: [x, 0, w.position[2]], params: { ...w.params, width, height: 2 }, fabric: 'Matt aluminium', gain: 0.7 });
    d.surfaces = [plate('Small plate', -1.2, 0.8), plate('Large plate', 0.6, 2)];
  }));
  const sheets = (await open()).locator('.sheet[data-page=metal]');
  await expect(sheets).toHaveCount(1); await expect(sheets).toContainText('the largest: Large plate'); await expect(sheets).toContainText('In the mirrored beam'); await expect(sheets.getByRole('row', { name: /^Front projection on/ })).toContainText('Large plate, 1 of 2');
  await expect(sheets.getByRole('row', { name: /^In the hot spot/ })).toContainText(/[1-9][\d,]*\s?nits/); expect(await amber(sheets)).toEqual([true, true, true, true]);
  await layout(page, 'Presentation');
  await expect((await open()).locator('.pg[data-page=metal] .shots img')).toHaveCount(4);
  await page.evaluate(() => (window as any).__pjx.app.store.commit('No metal', (d: any) => { for (const x of d.surfaces) delete x.fabric; }));
  await expect((await open()).locator('.pg[data-page=metal]')).toHaveCount(0);
});

test('projection on glass: one page for all of it, with several pictures, in both layouts; none without glass', async ({ page, context }) => {
  await freshPreset(page);
  const open = async () => { const [tab] = await Promise.all([context.waitForEvent('page'), page.getByRole('button', { name: 'Open report' }).click()]); await expect(tab.locator('html[data-laid-out=yes]')).toHaveCount(1, { timeout: 60_000 }); return tab; };
  await report(page);
  await expect(strip(page).getByRole('checkbox', { name: 'Projection on glass' })).toHaveCount(0);
  await page.evaluate(() => (window as any).__pjx.app.store.commit('Glass', (d: any) => {
    const w = d.surfaces[0], pane = (id: string, x: number, more: any) => ({ ...w, id, name: id, position: [x, 0, w.position[2]], params: { ...w.params, width: 1.5, height: 2 }, ...more });
    d.surfaces = [pane('Door', -1, { fabric: 'Clear glass', gain: 0.05, through: 0.87 }), pane('Window', 1, { fabric: 'Frosted glass', gain: 0.08, through: 0.09 }), { ...w, position: [0, 0, w.position[2] - 3] }];
  }));
  const tech = await open(), sheets = tech.locator('.sheet[data-page=glass]');
  await expect(sheets).toHaveCount(1); await expect(sheets).toContainText('Clear glass: Door'); await expect(sheets).toContainText('It is set to front projection here'); await expect(sheets).toContainText('Clear glass: where the rest lands'); await expect(sheets).toContainText('Sharpness'); await expect(sheets).toContainText(/Pixels on it: \d/);
  await expect(sheets.first()).toContainText('Downsides'); await expect(sheets.first().getByRole('row', { name: /^Light on it, estimate/ }).first()).toContainText(/[1-9][\d,]*\s?lux/);
  const src = await sheets.first().locator('.shots img').evaluateAll((l) => l.map((x) => (x as HTMLImageElement).src)); expect(new Set(src).size).toBe(4);
  await expect(sheets).toContainText('2 surfaces in a border'); expect(await amber(sheets)).toEqual([true, true, true, true]);
  await layout(page, 'Presentation');
  const pres = await open(), pages = pres.locator('.pg[data-page=glass]');
  await expect(pages).toHaveCount(1); await expect(pages).toContainText('Frosted glass'); await expect(pages.locator('.shots img')).toHaveCount(4);
  await page.evaluate(() => (window as any).__pjx.app.store.commit('No glass', (d: any) => { for (const x of d.surfaces) delete x.through; }));
  await expect((await open()).locator('.pg[data-page=glass]')).toHaveCount(0);
});
