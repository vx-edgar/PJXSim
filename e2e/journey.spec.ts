// The whole phase 1 path in one run, as Edgar would click it.
import { test, expect } from '@playwright/test';
import { count, viewportCentre, toolBtn, report, addItem, fileItem, reportMore, analysis } from './helpers';

test('full journey', async ({ page, context }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.stack ?? e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/');
  await page.getByRole('button', { name: 'From a preset' }).click();
  await page.getByLabel('Height (m)').fill('3');
  await page.getByRole('button', { name: 'Create project' }).click();
  expect(await count(page, 'Projectors')).toBe(2);

  for (const mode of ['Overlap', 'Pixels', 'Density', 'Stretch', 'Sharpness', 'Acuity', 'Brightness', 'Coverage'] as const) {
    await (mode === 'Overlap' || mode === 'Pixels' || mode === 'Brightness' || mode === 'Coverage' ? analysis(page, mode) : page.getByRole('radio', { name: mode }).click());
    await page.waitForTimeout(150);
  }

  // measure two points on the wall
  const c = await viewportCentre(page);
  await page.keyboard.press('t');
  await page.mouse.click(c.x - 80, c.y); await page.mouse.click(c.x + 80, c.y);
  await page.keyboard.press('Escape');
  expect(await count(page, 'Measurements')).toBe(1);

  // seat and the Acuity map
  await addItem(page, 'Seat');
  await analysis(page, 'Pixels');
  await page.getByRole('radio', { name: 'Acuity' }).click();
  await expect(page.locator('.legend')).toContainText('Acuity from seat');

  // duplicate the design option
  await page.getByRole('button', { name: /^Option:/ }).click();
  await page.getByRole('menuitem', { name: 'Duplicate this option' }).click();
  await expect(page.getByRole('button', { name: /^Option:/ })).toContainText('Option A copy');
  expect(await count(page, 'Projectors')).toBe(2);

  // save file, reopen it, same project
  const [dl] = await Promise.all([page.waitForEvent('download'), toolBtn(page, 'Save').click()]);
  expect(dl.suggestedFilename()).toMatch(/^[\w-]+\.pjx$/);
  const saved = await (await import('node:fs/promises')).readFile((await dl.path())!, 'utf8');
  const before = await page.evaluate(() => JSON.stringify((window as any).__pjx.app.store.project.value));
  for (const name of ['new.pjx', 'older.pjx.json']) { // files saved before .pjx still open
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), (await fileItem(page, 'Open')).click()]);
    await chooser.setFiles({ name, mimeType: '', buffer: Buffer.from(saved) });
    await expect(page.locator('.toast').filter({ hasText: `Opened ${name}` })).toBeVisible();
    const after = await page.evaluate(() => JSON.stringify((window as any).__pjx.app.store.project.value));
    expect(after).toBe(before);
  }

  // saved view preset for the report
  await analysis(page, 'Brightness');
  await page.getByRole('button', { name: 'Saved views' }).click();
  await page.getByLabel('New view name').fill('Stage left');
  await page.getByRole('button', { name: 'Save current view' }).click();
  expect((await page.evaluate(() => (window as any).__pjx.app.store.project.value.views)).map((v: any) => [v.name, v.mode])).toEqual([['Stage left', 'brightness']]);

  // full CSV: every projector parameter plus measurements at the image centre
  await report(page);
  const [csv] = await Promise.all([page.waitForEvent('download'), reportMore(page, 'Projectors as CSV').then((x) => x.click())]);
  expect(csv.suggestedFilename()).toMatch(/\.csv$/);
  const text = (await import('node:fs')).readFileSync(await csv.path(), 'utf8').split('\n');
  const cols = text[0].split(','), row1 = text[1].split(',');
  expect(Number(row1[cols.indexOf('throw_distance_m')])).toBeGreaterThan(0);

  // multi-page report: every sheet prints as exactly one A4 page
  const [rep] = await Promise.all([context.waitForEvent('page'), page.getByRole('button', { name: 'Open report' }).click()]);
  await rep.waitForLoadState();
  await expect(rep.locator('h1').first()).toBeVisible({ timeout: 30_000 });
  const sheets = await rep.locator('.sheet').count();
  expect(sheets).toBeGreaterThanOrEqual(5); // summary, views, 2 photometric, schedule, lenses, lens views...
  await expect(rep.locator('table.used tr.total')).toContainText('Total');
  await expect(rep.locator('table.scale')).toHaveCount(5);
  if (test.info().project.name === 'chromium') {
    const pdf = await rep.pdf({ preferCSSPageSize: true });
    const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length;
    expect(pages).toBe(sheets);
  }

  // refresh: the app opens on Home with the project restored behind it and listed in Recent
  await page.waitForTimeout(1200);
  await page.reload();
  await expect.poll(() => page.evaluate(() => (window as any).__pjx?.app.store.project.value.measurements.length)).toBe(1);
  await expect(page.locator('.home')).toContainText('Flat wall');

  // duplicate it from Home: the copy comes first and opens as its own project, the original stays listed
  const originalId = await page.evaluate(() => (window as any).__pjx.app.store.project.value.id);
  await page.locator('.home').getByRole('button', { name: 'Duplicate', exact: true }).click();
  await expect(page.locator('.continue-name')).toHaveText('Flat wall copy');
  await expect(page.locator('.recent-name', { hasText: /^Flat wall$/ })).toHaveCount(1);
  await page.locator('.continue .eyebrow').click(); // anywhere on the card opens it
  await expect(page.getByLabel('Project name')).toHaveValue('Flat wall copy');
  expect(await page.evaluate(() => (window as any).__pjx.app.store.project.value.id)).not.toBe(originalId);

  expect(errors.filter((e) => !/GPU stall|GL Driver/.test(e))).toEqual([]);
});
