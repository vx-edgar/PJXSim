// Only Panasonic comes with the app: another brand is a line with a Download button, its projectors boxes of their true size until then.
import { test, expect, type Page } from '@playwright/test';
import { freshPreset, openLib } from './helpers';

const points = (page: Page) => page.evaluate(async () => { const { app } = (window as any).__pjx; await app.vp.sync.whenDrawn(); const g = app.vp.sync.exportRoots().projectors.at(-1)[1].userData.box.geometry; return (g.index ?? g.getAttribute('position')).count as number; }); // corners of all triangles
const addChristie = (page: Page) => page.evaluate(() => { const { app, findModel } = (window as any).__pjx; app.actions.addProjector(findModel('christie-eclipse-g3')); app.refreshHandles(); });

test('a brand is a download: boxes before, real shapes after, kept for the next start without internet', async ({ page }) => {
  const asked: string[] = []; page.on('request', (r) => { if (r.url().includes('christie-meshes')) asked.push(r.url()); });
  await freshPreset(page);
  const lib = await openLib(page, 'Projectors'), get = lib.getByRole('button', { name: 'Download Christie' });
  await expect(get).toContainText('28 models'); await expect(get).toContainText('MB');
  await expect(lib.locator('.series', { hasText: 'Eclipse' })).toHaveCount(0);
  await addChristie(page); // as in a project made where the brand is
  expect(await points(page)).toBe(36); // a box
  const says = page.locator('.toast', { hasText: 'Christie is not downloaded' });
  await expect(says).toBeVisible(); expect(asked).toEqual([]);
  const lux = () => page.evaluate(async () => (await (window as any).__pjx.computeStats()).stats.lux), before = await lux();
  expect(before.avg).toBeGreaterThan(0);
  await says.getByRole('button', { name: 'Download' }).click();
  await expect(get).toHaveCount(0); await expect(says).toHaveCount(0);
  await expect(lib.locator('.series', { hasText: 'Eclipse' })).toHaveCount(1);
  expect(await points(page)).toBeGreaterThan(10_000);
  expect(await lux()).toEqual(before);
  expect(asked).toHaveLength(1);
  await page.evaluate(() => (window as any).__pjx.app.flushAutosave());
  await page.route('**/christie-meshes*', (r) => r.abort());
  await page.reload();
  await expect.poll(() => points(page).catch(() => 0)).toBeGreaterThan(10_000);
  expect(asked).toHaveLength(1);
});

test('without internet a download says so and can be tried again', async ({ page }) => {
  await freshPreset(page);
  const lib = await openLib(page, 'Projectors'), get = lib.getByRole('button', { name: 'Download Epson' });
  await page.context().setOffline(true); await get.click();
  await expect(page.locator('.toast', { hasText: 'needs internet' })).toBeVisible();
  await page.context().setOffline(false); await get.click();
  await expect(get).toHaveCount(0);
});

test('a search names the brands that have a match', async ({ page }) => {
  await freshPreset(page);
  await openLib(page, 'Projectors');
  await page.getByLabel('Search projectors').fill('Griffyn');
  await expect(page.getByRole('button', { name: 'Download Christie' })).toContainText('2 matches');
});
