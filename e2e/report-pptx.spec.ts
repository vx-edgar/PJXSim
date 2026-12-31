// The Presentation report as PowerPoint: one slide for each page, with texts and tables that can be edited.
import { readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { freshPreset, report, layout, strip, reportMore } from './helpers';

// The files in a zip without compression, as src/report/pptx.ts writes it.
function unzip(b: Buffer) {
  const out: Record<string, Buffer> = {};
  for (let at = 0; b.readUInt32LE(at) === 0x04034b50;) { const size = b.readUInt32LE(at + 18), name = b.readUInt16LE(at + 26), from = at + 30 + name; out[b.toString('utf8', at + 30, from)] = b.subarray(from, from + size); at = from + size; }
  return out;
}
async function saved(page: Page) {
  const item = await reportMore(page, 'Save as PowerPoint');
  const [file] = await Promise.all([page.waitForEvent('download', { timeout: 120_000 }), item.click()]);
  expect(file.suggestedFilename()).toMatch(/-presentation\.pptx$/);
  if (process.env.PPTX_OUT) await file.saveAs(`${process.env.PPTX_OUT}/${test.info().title.replace(/\W+/g, '-')}-${Date.now()}.pptx`);
  const files = unzip(readFileSync(await file.path()));
  return { files, slides: Object.keys(files).filter((x) => /slides\/slide\d+\.xml$/.test(x)).map((x) => files[x].toString()) };
}

// The text stands inside the slide.
function inside(all: string) {
  for (const [, x, y, w, h] of all.matchAll(/txBox="1".*?<a:off x="(-?\d+)" y="(-?\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"/g)) { expect(+x).toBeGreaterThanOrEqual(0); expect(+x + +w).toBeLessThanOrEqual(12192000 + 30000); expect(+y).toBeGreaterThanOrEqual(-10000); expect(+y + +h).toBeLessThanOrEqual(6858000 + 20000); }
}

for (const [style, theme] of [['sheet', 'dark'], ['classic', 'light']]) test(`PowerPoint of the presentation, ${style} ${theme}`, async ({ page }) => {
  test.setTimeout(180_000);
  await freshPreset(page);
  await page.evaluate(([s, t]) => (window as any).__pjx.app.store.commit('Look', (d: any) => { d.settings.ambient = 50; d.report = { layout: 'presentation', style: { presentation: s }, theme: { presentation: t }, text: { title: 'Fort & <Tower>', client: 'Example Events' } }; }), [style, theme]);
  await report(page); await strip(page).getByRole('checkbox', { name: 'Thank you' }).uncheck();
  const { files, slides } = await saved(page), on = await page.evaluate(() => (window as any).__pjx.app.store.project.value.report.pages.filter((x: any) => x.on && x.id !== 'glass' && x.id !== 'metal').length); // neither in this project: those pages stay out
  expect(slides.length).toBeGreaterThanOrEqual(on);
  expect(slides[0]).toContain('Fort &amp; &lt;Tower&gt;'); expect(slides[0]).toContain('Prepared for Example Events');
  const all = slides.join('');
  expect(all).toContain('<a:tbl>'); expect(all).toContain('<a:buChar char="•"/>'); expect(all).not.toMatch(/NaN|undefined|Infinity/); expect(all).not.toContain('Thank you');
  for (const s of slides) expect(s.match(/type="title"/g) ?? []).toHaveLength(1);
  inside(all);
  expect(await page.evaluate((x) => new DOMParser().parseFromString(x, 'text/xml').querySelector('parsererror')?.textContent ?? '', slides[0])).toBe('');
  expect(Object.keys(files).filter((x) => x.startsWith('ppt/media/')).length).toBeGreaterThan(5);
});

test('PowerPoint of a full project: a logo, many projectors, pages of your own', async ({ page }) => {
  test.setTimeout(240_000);
  await freshPreset(page);
  await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 300; c.height = 100; const g = c.getContext('2d')!; g.fillStyle = '#e33'; g.fillRect(0, 0, 300, 100);
    (window as any).__pjx.app.store.commit('Many', (d: any) => {
      const base = structuredClone(d.projectors), long = Array.from({ length: 30 }, (_, i) => (i % 3 ? `- Point ${i} of the concept, with the site team` : `Paragraph ${i} of the concept, which tells the client what the show looks like from the square and why the projectors stand where they stand.`)).join('\n');
      d.projectors = Array.from({ length: 16 }, (_, i) => ({ ...structuredClone(base[i % base.length]), id: `m${i}`, name: `PJ ${i + 1}`, lensName: `Lens ${i % 5}`, throwRatio: 1.2 + (i % 9) / 10 }));
      d.projectors.forEach((x: any, i: number) => { x.position[0] += (i % 6) * 1.5; x.position[2] += Math.floor(i / 6) * 2; });
      d.assets.logo = { format: 'image/png', fileName: 'logo.png', data: c.toDataURL().split(',')[1] }; d.logoAssetId = 'logo';
      const own = (id: string, kind: string, text = '') => ({ id, on: true, own: { kind, title: `My ${kind}`, text, pictures: [{}, { view: 'plan' }, { mode: 'brightness' }, { mode: 'pixels' }] } });
      d.report = { layout: 'presentation', text: { title: 'A very long project name for a festival on the waterfront, opening night' }, pages: [...['cover', 'equipment', 'positioning', 'coverage', 'thanks'].map((id) => ({ id, on: true })), own('o1', 'text', long), own('o2', 'mixed', 'A short note\n- one\n- two'), own('o3', 'two'), own('o4', 'four'), own('o5', 'table', 'Item | Qty\nTruss | 4\nCable | 120 m'), own('o6', 'picture')] };
    });
  });
  await report(page);
  const { slides } = await saved(page), all = slides.join('');
  for (const x of ['PJ 16', 'Point 29', 'My four', 'Truss', '120 m', 'Thank you']) expect(all).toContain(x);
  expect(all).not.toMatch(/NaN|undefined|Infinity/); inside(all);
});
