// Presentation layout: picked and filled in the Report dialog, kept with the project, opens as dark 16:9 pages with saved views.
import { test, expect } from '@playwright/test';
import { freshPreset, toolBtn } from './helpers';

test('presentation report', async ({ page, context }) => {
  await freshPreset(page);
  await page.getByRole('button', { name: 'Saved views' }).click();
  await page.getByLabel('New view name').fill('Guest arrival');
  await page.getByRole('button', { name: 'Save current view' }).click();
  await page.keyboard.press('Escape');
  await toolBtn(page, 'Report').click();
  await page.getByRole('radio', { name: /Presentation/ }).click();
  await page.getByLabel('Client', { exact: true }).fill('Example Events');
  await page.getByRole('checkbox', { name: 'Thank you' }).uncheck();
  await page.getByRole('button', { name: 'Move summary up' }).click();
  const rep = await page.evaluate(() => (window as any).__pjx.app.store.project.value.report);
  expect(rep.layout).toBe('presentation');
  expect(rep.text.client).toBe('Example Events');
  expect(rep.pages.find((x: any) => x.id === 'thanks').on).toBe(false);
  expect(rep.pages.findIndex((x: any) => x.id === 'summary')).toBe(rep.pages.findIndex((x: any) => x.id === 'audience') - 1);

  const [tab] = await Promise.all([context.waitForEvent('page'), page.getByRole('button', { name: 'Open report' }).click()]);
  await tab.waitForLoadState();
  await expect(tab.locator('.cover')).toContainText('Prepared for Example Events');
  await expect(tab.locator('.vlist')).toContainText(['Guest arrival']);
  await expect(tab.locator('.planbox svg circle').first()).toBeVisible();
  await expect(tab.locator('.scale .band')).toHaveCount(8);
  await expect(tab.getByText('Thank you', { exact: true })).toHaveCount(0);
  if (test.info().project.name === 'chromium') {
    const pdf = await tab.pdf({ preferCSSPageSize: true, printBackground: true });
    expect((pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length).toBe(await tab.locator('.pg').count());
  }
});

test('logo on both layouts, and off again', async ({ page, context }) => {
  await freshPreset(page);
  await toolBtn(page, 'Report').click();
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Add a logo…' }).click()]);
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
  await toolBtn(page, 'Report').click();
  await page.getByRole('radio', { name: /Presentation/ }).click();
  const pres = await open();
  await expect(pres.locator('.cover .logo')).toBeVisible();
  expect(await bg(pres)).toBe('rgb(255, 255, 255)'); // a black see-through logo: white plate on dark pages
  await expect(pres.locator('.pg:not(.bare) > .logo')).toHaveCount(await pres.locator('.pg:not(.bare)').count());
  await toolBtn(page, 'Report').click();
  await page.getByRole('checkbox', { name: 'Show logo' }).uncheck();
  await expect((await open()).locator('.logo')).toHaveCount(0);
});

test('claude.ai preview: no pop-up, the report is saved as a page', async ({ page }) => {
  await page.addInitScript(() => { (window as any).claude = { use: async (n: string) => (n === 'downloads' ? { save: async (r: any) => { (window as any).__saved = r; return { status: 'saved' }; } } : null) }; window.open = () => null; });
  await freshPreset(page);
  await toolBtn(page, 'Report').click();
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
  const open = async () => { await toolBtn(page, 'Report').click(); await page.getByRole('button', { name: 'Open report' }).click(); };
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
