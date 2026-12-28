// The progress bars: each long job shows one, a bar that can tell how far it is moves, and it goes away at the end.
import { test, expect, type Page } from '@playwright/test';
import { freshPreset, toolBtn } from './helpers';
import { FakeDrive } from './fake-drive';

const shot = (page: Page, name: string) => process.env.SHOT ? page.screenshot({ path: `${process.env.SHOT}/${name}.png` }) : null;
// Every state of every bar on the page, as `text|percent`; also what comes and goes between two looks of the test.
const watch = (page: Page) => page.evaluate(() => {
  const w = window as any; w.bars = [];
  new MutationObserver(() => { for (const b of document.querySelectorAll('[role=progressbar]')) { const s = `${b.getAttribute('aria-label')}|${b.getAttribute('aria-valuenow') ?? ''}`; if (w.bars.at(-1) !== s) w.bars.push(s); } }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-valuenow'] });
});
const seen = (page: Page): Promise<string[]> => page.evaluate(() => (window as any).bars);
const percents = (all: string[], text: string) => all.filter((x) => x.startsWith(text)).map((x) => +x.split('|')[1]);
const bar = (page: Page) => page.getByRole('progressbar');
// Imports OBJs of n x n squares.
const importFiles = (page: Page, names: string[], n: number) => page.evaluate(([names, n]) => {
  const out: string[] = [];
  for (let y = 0; y <= n; y++) for (let x = 0; x <= n; x++) out.push(`v ${x / n * 8} ${Math.sin(x / 9) * Math.cos(y / 7) + 1} ${y / n * 8}`);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const a = y * (n + 1) + x + 1; out.push(`f ${a} ${a + 1} ${a + n + 2} ${a + n + 1}`); }
  return (window as any).__pjx.app.actions.importFiles(names.map((x) => new File([out.join('\n')], x)));
}, [names, n] as const);
// An upload that stops at 42 % until go() is called.
const slowUpload = (page: Page) => page.addInitScript(() => {
  const w = window as any;
  w.XMLHttpRequest = class { upload: any = {}; h: any = {}; open(m: string, u: string) { this.h.m = m; this.h.u = u; } setRequestHeader(k: string, v: string) { (this.h.all ??= {})[k] = v; } status = 0; responseText = ''; onload: any; onerror: any;
    async send(body: Blob) { for (const loaded of [10, 42]) { await new Promise((r) => setTimeout(r, 50)); this.upload.onprogress({ loaded, total: 100 }); }
      if (w.wait) await new Promise<void>((r) => { w.go = r; });
      try { const r = await fetch(this.h.u, { method: this.h.m, headers: this.h.all, body }); this.status = r.status; this.responseText = await r.text(); this.upload.onprogress({ loaded: 100, total: 100 }); this.onload(); } catch { this.onerror(); } } };
});

test('importing a model, opening its project and exporting it show a bar that goes away', async ({ page }) => {
  await freshPreset(page); await watch(page);
  await importFiles(page, ['Old Town Hall.obj'], 60); await expect(page.locator('.import-check')).toBeVisible();
  expect((await seen(page)).join()).toContain('Importing Old Town Hall.obj…'); await expect(bar(page)).toHaveCount(0);

  await page.evaluate(() => { (window as any).bars.length = 0; const { app } = (window as any).__pjx; void app.actions.export3d('glb', false); });
  await expect.poll(async () => (await seen(page)).join()).toContain('Writing GLB…'); await expect(bar(page)).toHaveCount(0);

  await page.evaluate(() => (window as any).__pjx.app.flushAutosave()); await page.reload(); // the project opens again behind Home
  await expect.poll(() => page.evaluate(() => (window as any).__pjx?.app.vp.sync.modelsLoaded())).toBe(1); await expect(bar(page)).toHaveCount(0);
});

test('several files: the bar tells which one', async ({ page }) => {
  await freshPreset(page); await watch(page);
  await importFiles(page, ['a.obj', 'b.obj'], 20);
  await expect.poll(async () => (await seen(page)).filter((x) => x.startsWith('Importing'))).toEqual(['Importing a.obj (1 of 2)…|0', 'Importing b.obj (2 of 2)…|50']); await expect(bar(page)).toHaveCount(0);
});

for (const layout of ['technical', 'presentation'] as const) test(`${layout} report: the bar moves in the new tab and in the app, and the report takes its place`, async ({ page, context }) => {
  await freshPreset(page); await watch(page);
  await page.evaluate(() => { // the tab's bar, state by state
    const w = window as any, open = w.open.bind(w); w.tab = [];
    w.open = (...a: any[]) => { const t = open(...a); new t.MutationObserver(() => { const s = t.document.querySelector('[role=progressbar]')?.getAttribute('aria-valuenow'); if (s && w.tab.at(-1) !== +s) w.tab.push(+s); }).observe(t.document, { subtree: true, childList: true, attributes: true }); return t; };
  });
  await toolBtn(page, 'Report').click(); await page.getByRole('radio', { name: layout === 'technical' ? /Technical/ : /Presentation/ }).click();
  const [tab] = await Promise.all([context.waitForEvent('page'), page.getByRole('button', { name: 'Open report' }).click()]);
  await expect(tab.getByRole('button', { name: /Print/ })).toBeVisible({ timeout: 40_000 });
  const inTab: number[] = await page.evaluate(() => (window as any).tab), inApp = percents(await seen(page), 'Making the report');
  for (const x of [inTab, inApp]) { expect(x.length).toBeGreaterThan(3); expect(x).toEqual([...x].sort((a, b) => a - b)); expect(x.at(-1)!).toBeLessThanOrEqual(100); }
  await expect(bar(page)).toHaveCount(0); await expect(tab.getByRole('progressbar')).toHaveCount(0);
  await expect(page.locator('#app')).not.toHaveAttribute('inert'); // the app takes input again
});

test('a report tab closed half way: no report, no message, and the app goes on', async ({ page, context }) => {
  await freshPreset(page);
  await toolBtn(page, 'Report').click();
  await page.evaluate(() => { const w = window as any, open = w.open.bind(w); w.open = (...a: any[]) => { const t = open(...a); setTimeout(() => t.close(), 0); return t; }; });
  await page.getByRole('button', { name: 'Open report' }).click();
  await expect(page.getByRole('button', { name: 'Open report' })).toBeEnabled({ timeout: 30_000 }); await expect(page.locator('.toast')).toHaveCount(0); await expect(page.locator('#app')).not.toHaveAttribute('inert');
  expect(context.pages()).toHaveLength(1);
});

test('shared folder: the upload shows how far it is in the left corner, and Release edit has a bar until it is handed over', async ({ browser }) => {
  const drive = new FakeDrive(), context = await browser.newContext({ viewport: { width: 1440, height: 900 }, baseURL: 'http://localhost:4173/', deviceScaleFactor: process.env.SHOT ? 2 : 1 }), page = await context.newPage(), rename = (n: string) => page.evaluate((x) => (window as any).__pjx.app.store.commit('Rename surface', (d: any) => { d.surfaces[0].name = x; }), n);
  await drive.connect(context, 'Ana Cruz', true); await slowUpload(page);
  await page.goto('/'); await page.getByRole('button', { name: 'Sign in with Google' }).click(); await expect(page.locator('.drive-state')).toContainText('Up to date');
  await page.getByRole('button', { name: 'From a preset' }).click(); await page.getByRole('button', { name: 'Create project' }).click(); await expect(page.locator('.outliner')).toContainText('Screen wall');
  await page.keyboard.press('Control+s'); await page.getByLabel('Name', { exact: true }).fill('Museum'); await page.getByRole('button', { name: 'Shared folder' }).click();
  await expect(page.locator('.drive-note')).toContainText('Saved to Shared folder'); await expect(bar(page)).toHaveCount(0);

  await page.evaluate(() => { (window as any).wait = true; }); await rename('One'); await page.keyboard.press('Control+s');
  const work = page.locator('.toast.work'); await expect(work).toContainText('Uploading Museum…42%'); await page.waitForTimeout(600);
  const at = (await work.boundingBox())!; expect(at.x).toBeLessThan(20); expect(at.y + at.height).toBeGreaterThan(820); // the bottom left corner
  await shot(page, 'upload');
  await page.evaluate(() => (window as any).go()); await expect(page.locator('.drive-note')).toContainText('Saved to Shared folder'); expect(drive.named('Museum.pjx')!.data.toString()).toContain('"One"');

  await rename('Two'); await page.getByRole('button', { name: 'Release edit' }).click();
  await expect(work).toContainText('Releasing: uploading…'); await expect(work.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '38'); await page.waitForTimeout(600); await shot(page, 'release');
  await page.evaluate(() => (window as any).go()); await expect(page.locator('.drive-note')).toContainText('Free to edit'); await expect(work).toHaveCount(0);
  expect(drive.named('Museum.pjx')!.data.toString()).toContain('"Two"');
  await context.close();
});
