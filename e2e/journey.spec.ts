// The whole phase 1 path in one run, as Edgar would click it.
import { test, expect } from '@playwright/test';
import { count, viewportCentre } from './helpers';

test('full journey', async ({ page, context }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.stack ?? e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/');
  await page.getByRole('button', { name: 'New from a preset…' }).click();
  await page.getByLabel('Height (m)').fill('3');
  await page.getByRole('button', { name: 'Create project' }).click();
  expect(await count(page, 'Projectors')).toBe(2);

  for (const mode of ['Overlap', 'Pixel size', 'Brightness', 'Sharpness', 'Coverage']) {
    await page.getByRole('radio', { name: mode }).click();
    await page.waitForTimeout(150);
  }

  // measure two points on the wall
  const c = await viewportCentre(page);
  await page.keyboard.press('m');
  await page.mouse.click(c.x - 80, c.y); await page.mouse.click(c.x + 80, c.y);
  await page.keyboard.press('Escape');
  expect(await count(page, 'Measurements')).toBe(1);

  // seat and the sharpness view
  await page.getByRole('button', { name: 'Add' }).click();
  await page.getByRole('menuitem', { name: 'Seat' }).click();
  await page.getByRole('radio', { name: 'Sharpness' }).click();
  await expect(page.locator('.legend')).toContainText('Sharpness from seat');

  // duplicate the design option
  await page.getByRole('button', { name: /^Option:/ }).click();
  await page.getByRole('menuitem', { name: 'Duplicate this option' }).click();
  await expect(page.getByRole('button', { name: /^Option:/ })).toContainText('Option A copy');
  expect(await count(page, 'Projectors')).toBe(2);

  // save file, reopen it, same project
  await page.getByRole('button', { name: 'Project', exact: true }).click();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: /Save file/ }).click()]);
  const saved = await (await import('node:fs/promises')).readFile((await dl.path())!, 'utf8');
  const before = await page.evaluate(() => JSON.stringify((window as any).__pjx.app.store.project.value));
  await page.getByRole('button', { name: 'Project', exact: true }).click();
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('menuitem', { name: 'Open file…' }).click()]);
  await chooser.setFiles({ name: 'p.pjx.json', mimeType: 'application/json', buffer: Buffer.from(saved) });
  await expect(page.locator('.toast').filter({ hasText: 'Opened' })).toBeVisible();
  const after = await page.evaluate(() => JSON.stringify((window as any).__pjx.app.store.project.value));
  expect(after).toBe(before);

  // saved view preset for the report
  await page.getByRole('radio', { name: 'Brightness' }).click();
  await page.getByRole('button', { name: 'Saved views' }).click();
  await page.getByLabel('New view name').fill('Stage left');
  await page.getByRole('button', { name: 'Save current view' }).click();
  expect((await page.evaluate(() => (window as any).__pjx.app.store.project.value.views)).map((v: any) => [v.name, v.mode])).toEqual([['Stage left', 'brightness']]);

  // full CSV: every projector parameter plus measurements at the image centre
  await page.getByRole('button', { name: 'Project', exact: true }).click();
  await page.getByRole('menuitem', { name: /Report \(PDF\)/ }).click();
  const [csv] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download CSV' }).click()]);
  expect(csv.suggestedFilename()).toMatch(/\.csv$/);
  const text = (await import('node:fs')).readFileSync(await csv.path(), 'utf8').split('\n');
  const cols = text[0].split(','), row1 = text[1].split(',');
  expect(Number(row1[cols.indexOf('throw_distance_m')])).toBeGreaterThan(0);

  // multi-page report: every sheet prints as exactly one A4 page
  const [rep] = await Promise.all([context.waitForEvent('page'), page.getByRole('button', { name: 'Open report' }).click()]);
  await rep.waitForLoadState();
  await expect(rep.locator('h1').first()).toBeVisible();
  const sheets = await rep.locator('.sheet').count();
  expect(sheets).toBeGreaterThanOrEqual(5); // summary, views, 2 photometric, schedule, lenses, lens views...
  await expect(rep.locator('table.scale')).toHaveCount(2);
  if (test.info().project.name === 'chromium') {
    const pdf = await rep.pdf({ preferCSSPageSize: true });
    const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length;
    expect(pages).toBe(sheets);
  }

  // refresh: the project is restored and listed in Recent
  await page.waitForTimeout(1200);
  await page.reload();
  await expect.poll(() => page.evaluate(() => (window as any).__pjx?.app.store.project.value.measurements.length)).toBe(1);
  await page.getByRole('button', { name: 'Project', exact: true }).click();
  await page.getByRole('menuitem', { name: 'New or recent…' }).click();
  await expect(page.locator('.recent')).toContainText('Flat wall');

  expect(errors.filter((e) => !/GPU stall|GL Driver/.test(e))).toEqual([]);
});
