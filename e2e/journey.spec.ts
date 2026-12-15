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
  await page.getByRole('button', { name: 'Project' }).click();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: /Save file/ }).click()]);
  const saved = await (await import('node:fs/promises')).readFile((await dl.path())!, 'utf8');
  const before = await page.evaluate(() => JSON.stringify((window as any).__pjx.app.store.project.value));
  await page.getByRole('button', { name: 'Project' }).click();
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('menuitem', { name: 'Open file…' }).click()]);
  await chooser.setFiles({ name: 'p.pjx.json', mimeType: 'application/json', buffer: Buffer.from(saved) });
  await expect(page.locator('.toast').filter({ hasText: 'Opened' })).toBeVisible();
  const after = await page.evaluate(() => JSON.stringify((window as any).__pjx.app.store.project.value));
  expect(after).toBe(before);

  // equipment CSV
  await page.getByRole('button', { name: 'Project' }).click();
  const [csv] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: /Equipment list/ }).click()]);
  expect(csv.suggestedFilename()).toMatch(/\.csv$/);

  // report fits one A4 landscape page
  await page.getByRole('button', { name: 'Project' }).click();
  const [rep] = await Promise.all([context.waitForEvent('page'), page.getByRole('menuitem', { name: /One-page report/ }).click()]);
  await rep.waitForLoadState();
  await expect(rep.locator('h1')).toBeVisible();
  if (test.info().project.name === 'chromium') {
    const pdf = await rep.pdf({ preferCSSPageSize: true });
    const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length;
    expect(pages).toBe(1);
  }

  // refresh: the project is restored and listed in Recent
  await page.waitForTimeout(1200);
  await page.reload();
  expect(await count(page, 'Measurements')).toBe(1);
  await page.getByRole('button', { name: 'Project' }).click();
  await page.getByRole('menuitem', { name: 'New or recent…' }).click();
  await expect(page.locator('.recent')).toContainText('Flat wall');

  expect(errors.filter((e) => !/GPU stall|GL Driver/.test(e))).toEqual([]);
});
