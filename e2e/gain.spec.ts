// Gain of a surface: nits, stats and Coverage follow it, lux and contrast don't, on both renderers.
import { test, expect, type Page } from '@playwright/test';
import { freshPreset } from './helpers';

const lightness = (page: Page, mode: string, unit?: string) => page.evaluate(async ([mode, unit]) => {
  const { app } = (window as any).__pjx, img = new Image(), picked = app.store.selection.value;
  app.actions.select([]); // no blue tint
  img.src = app.vp.snapshot({ kind: 'persp', name: 'x', position: [0, 1.5, 6], target: [0, 1.5, 0], up: [0, 1, 0], zoom: 1, mode }, 400, 300, unit); app.actions.select(picked); await img.decode();
  const c = document.createElement('canvas'); c.width = 400; c.height = 300; const g = c.getContext('2d')!; g.drawImage(img, 0, 0);
  const of = (x: number) => { const d = g.getImageData(x, 140, 12, 12).data; return [0, 1, 2].map((k) => { let s = 0; for (let i = k; i < d.length; i += 4) s += d[i]; return s / (d.length / 4); }); };
  return { left: of(120), right: of(268) };
}, [mode, unit] as const);
const sum = (c: number[]) => c.reduce((a, b) => a + b, 0), apart = (a: number[], b: number[]) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));

for (const renderer of ['webgl', 'webgpu']) test(`gain changes nits and Coverage, not lux (${renderer})`, async ({ browser }, info) => {
  test.skip(info.project.name !== 'chromium', 'picks its own renderer');
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage(), errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript((r) => { localStorage.setItem('pjx:forceWebGL', '1'); localStorage.setItem('pjx:defaults', JSON.stringify({ renderer: r, sections: { multi: { shut: [] } } })); }, renderer);
  await freshPreset(page);
  // two walls side by side that share one material, one projector on both
  await page.evaluate(() => {
    const a = (window as any).__pjx.app;
    a.store.commit('two walls', (d: any) => {
      const w = d.surfaces[0]; w.params = { ...w.params, width: 4, height: 4 };
      d.surfaces = [{ ...w, id: 'l', name: 'Left', position: [-2, 0, 0] }, { ...w, id: 'r', name: 'Right', position: [2, 0, 0] }];
      d.projectors = [Object.assign(d.projectors[0], { position: [0, 1.5, 8], pan: 0, tilt: 0, roll: 0, shiftH: 0, shiftV: 0, throwRatio: 1.2, pattern: 'white' })]; delete d.projectors[0].aimLock;
      d.settings.ranges.brightness = [0, 1200]; d.settings.steps = 0; d.settings.ambient = 100;
    });
    a.actions.select(['r']);
  });
  await page.waitForTimeout(300);
  const level = await lightness(page, 'coverage');
  expect(apart(level.left, level.right)).toBeLessThan(8);
  const field = page.locator('.inspector').getByLabel('Gain', { exact: true });
  await expect(field).toHaveValue('1');
  await field.fill('0.3'); await field.press('Enter');
  await page.waitForTimeout(300);
  const cov = await lightness(page, 'coverage'), lux = await lightness(page, 'brightness', 'lux'), nits = await lightness(page, 'brightness', 'nits'), con = await lightness(page, 'brightness', 'contrast');
  expect(sum(cov.right)).toBeLessThan(sum(cov.left) * 0.8); expect(apart(cov.left, level.left)).toBeLessThan(6);
  expect(apart(lux.left, lux.right)).toBeLessThan(8); expect(apart(con.left, con.right)).toBeLessThan(8);
  expect(apart(nits.left, nits.right)).toBeGreaterThan(25);
  const s = await page.evaluate(async () => { const { computeStats } = (window as any).__pjx, of = async (id: string) => { const { lux, nits } = (await computeStats([id])).stats; return { lux: lux.avg, nits: nits.avg }; }; return { l: await of('l'), r: await of('r') }; });
  expect(s.r.nits / s.r.lux).toBeCloseTo(0.3 / Math.PI, 3); expect(s.l.nits / s.l.lux).toBeCloseTo(1 / Math.PI, 3); expect(s.r.lux / s.l.lux).toBeCloseTo(1, 1);
  // several at once
  await page.evaluate(() => (window as any).__pjx.app.actions.select(['l', 'r']));
  await expect(field).toHaveValue('');
  await field.fill('0.8'); await field.press('Enter');
  expect(await page.evaluate(() => (window as any).__pjx.app.store.project.value.surfaces.map((x: any) => x.gain))).toEqual([0.8, 0.8]);
  expect(errors.filter((e) => /shader|WebGL|GL_|TSL/i.test(e))).toEqual([]);
});

test('a roll-up screen starts with its maker\'s gain and offers its fabrics', async ({ page }) => {
  await freshPreset(page);
  await page.evaluate(() => (window as any).__pjx.app.actions.addSurface('screen'));
  const box = page.locator('.inspector'), fabric = box.getByLabel('Fabric'), gain = box.getByLabel('Gain', { exact: true });
  await expect(fabric).toHaveValue('Matte White'); await expect(gain).toHaveValue('1');
  await fabric.selectOption('Datalux'); await expect(gain).toHaveValue('1.5');
  await box.getByLabel('Screen size').selectOption('Projecta Elpro Concept 200x129'); await expect(fabric).toHaveValue('Datalux');
  await gain.fill('0.9'); await gain.press('Enter'); await expect(fabric).toHaveValue('');
  await box.getByLabel('Screen size').selectOption('Elite SKT100XHW-E12'); await expect(gain).toHaveValue('0.9'); // a typed gain stays
  await fabric.selectOption('MaxWhite Fiberglass'); await expect(gain).toHaveValue('1.1');
});

test('material: a group, then the slider set the gain; one undo step per slide, and typing a gain lets go of it', async ({ page }) => {
  await freshPreset(page);
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.select([app.store.project.value.surfaces[0].id]); });
  const box = page.locator('.inspector'), gain = box.getByLabel('Gain', { exact: true }), slide = box.getByRole('slider', { name: 'Material' });
  await expect(slide).toHaveCount(0);
  await box.getByRole('radio', { name: 'Facades' }).click();
  await expect(gain).toHaveValue('0.75'); await expect(slide).toHaveAttribute('aria-valuetext', 'White facade, gain 0.75');
  await slide.fill('1'); await expect(gain).toHaveValue('0.3'); await expect(slide).toHaveAttribute('aria-valuetext', 'Concrete, gain 0.3');
  await slide.evaluate((el: HTMLInputElement) => { for (const v of ['3', '5', '0']) { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); } el.dispatchEvent(new Event('change', { bubbles: true })); });
  await expect(gain).toHaveValue('0.1');
  await page.evaluate(() => (window as any).__pjx.app.store.undo()); await expect(slide).toHaveAttribute('aria-valuetext', 'Concrete, gain 0.3');
  await gain.fill('0.42'); await gain.press('Enter'); await expect(slide).toHaveCount(0);
  await page.evaluate(() => (window as any).__pjx.app.actions.addSurface('screen'));
  await expect(box.getByLabel('Fabric')).toBeVisible(); await expect(box.getByRole('radio', { name: 'Facades' })).toHaveCount(0);
});

for (const renderer of ['webgl', 'webgpu']) test(`glass sets gain and transparency, and passes light on (${renderer})`, async ({ browser }, info) => {
  test.skip(info.project.name !== 'chromium', 'picks its own renderer');
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage(), errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript((r) => { localStorage.setItem('pjx:forceWebGL', '1'); localStorage.setItem('pjx:defaults', JSON.stringify({ renderer: r, sections: { surface: { shut: [] } } })); }, renderer);
  await freshPreset(page);
  // a pane over the left half of the beam, 2 m in front of a wall
  await page.evaluate(() => {
    const a = (window as any).__pjx.app;
    a.store.commit('pane', (d: any) => {
      const w = d.surfaces[0]; w.params = { ...w.params, width: 8, height: 4 };
      d.surfaces = [{ ...w, id: 'back', name: 'Back', position: [0, 0, 0] }, { ...w, id: 'pane', name: 'Pane', params: { ...w.params, width: 3 }, position: [-1.5, 0, 2] }];
      d.projectors = [Object.assign(d.projectors[0], { position: [0, 1.5, 8], pan: 0, tilt: 0, roll: 0, shiftH: 0, shiftV: 0, throwRatio: 1.2, pattern: 'white' })]; delete d.projectors[0].aimLock;
      d.settings.ranges.brightness = [0, 1200]; d.settings.steps = 0;
    });
    a.actions.select(['pane']);
  });
  const pane = () => page.evaluate(() => { const { gain, through, fabric } = (window as any).__pjx.app.store.project.value.surfaces[1]; return { gain, through, fabric }; });
  const lux = () => page.evaluate(async () => { const { computeStats } = (window as any).__pjx, of = async (id: string) => (await computeStats([id])).stats.lux; return { back: await of('back'), pane: await of('pane') }; });
  // the wall behind, seen from between the two: left is behind the pane, right is in the open light
  const behind = () => page.evaluate(async () => {
    const { app } = (window as any).__pjx, img = new Image();
    img.src = app.vp.snapshot({ kind: 'persp', name: 'x', position: [0, 1.5, 1.9], target: [0, 1.5, 0], up: [0, 1, 0], zoom: 1, mode: 'coverage' }, 400, 300); await img.decode();
    const c = document.createElement('canvas'); c.width = 400; c.height = 300; const g = c.getContext('2d')!; g.drawImage(img, 0, 0);
    return [80, 300].map((x) => g.getImageData(x, 150, 1, 1).data[1]);
  });
  const box = page.locator('.inspector'), solid = await behind();
  await box.getByRole('radio', { name: 'Glass', exact: true }).click();
  expect(await pane()).toEqual({ gain: 0.05, through: 0.87, fabric: 'Clear glass' });
  await page.waitForTimeout(300);
  const clear = await behind(), clearLux = await lux();
  await box.getByRole('radio', { name: 'Perforated sticker' }).click();
  expect(await pane()).toEqual({ gain: 0.43, through: 0.44, fabric: 'Perforated sticker' });
  await expect(box.getByLabel('Transparency (%)')).toHaveValue('44');
  await page.waitForTimeout(300);
  const film = await behind(), filmLux = await lux();
  expect(solid[0]).toBeLessThan(film[0] - 40); expect(film[0]).toBeLessThan(clear[0] - 20); expect(clear[0]).toBeLessThan(clear[1]);
  expect(filmLux.back.min / clearLux.back.min).toBeCloseTo(0.44 / 0.87, 1); // what is behind it gets that share
  expect(filmLux.back.max / clearLux.back.max).toBeCloseTo(1, 1); expect(filmLux.pane.avg / clearLux.pane.avg).toBeCloseTo(1, 2);
  // the sticker itself: a white film from the projector's side, lit or not, and black from behind; the clear pane nearly nothing. Nothing stands behind it here.
  const look = async (glass: string, z: number, lit = true) => {
    await box.getByRole('radio', { name: glass }).click();
    await page.evaluate((lit) => (window as any).__pjx.app.store.commit('lamp', (d: any) => { d.surfaces[0].visible = false; d.projectors[0].visible = lit; d.settings.ambient = 100; }), lit); await page.waitForTimeout(300);
    return page.evaluate(async (z) => {
      const { app } = (window as any).__pjx, img = new Image();
      img.src = app.vp.snapshot({ kind: 'persp', name: 'x', position: [-1.5, 1.5, z], target: [-1.5, 1.5, 2], up: [0, 1, 0], zoom: 1, mode: 'coverage' }, 100, 100); await img.decode();
      const c = document.createElement('canvas'); c.width = c.height = 100; const g = c.getContext('2d')!; g.drawImage(img, 0, 0); return g.getImageData(50, 30, 1, 1).data[1];
    }, z);
  };
  const ghost = await look('Clear glass', 5), bare = await look('Clear glass', 5, false), image = await look('Perforated sticker', 5), white = await look('Perforated sticker', 5, false), black = await look('Perforated sticker', -1);
  expect(image).toBeGreaterThan(ghost + 60); expect(white).toBeGreaterThan(bare + 60); expect(image).toBeGreaterThan(black + 60);
  await page.evaluate(() => (window as any).__pjx.app.store.commit('lamp', (d: any) => { d.surfaces[0].visible = true; d.projectors[0].visible = true; }));
  // frosted: faint in front, bright from behind
  await box.getByRole('radio', { name: 'Frosted glass' }).click(); expect((await pane()).gain).toBe(0.08);
  await box.getByRole('radio', { name: 'Rear' }).click(); expect((await pane()).gain).toBe(0.75);
  // any other material stops the light again
  await box.getByRole('radio', { name: 'Facades' }).click(); expect((await pane()).through).toBeUndefined();
  expect(errors.filter((e) => /shader|WebGL|GL_|TSL/i.test(e))).toEqual([]);
});

for (const renderer of ['webgl', 'webgpu']) test(`frosted glass blurs what is behind it and shows a hot spot (${renderer})`, async ({ browser }, info) => {
  test.skip(info.project.name !== 'chromium', 'picks its own renderer');
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage(), errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); }); page.on('pageerror', (e) => errors.push(`shader ${e.message}`));
  await page.addInitScript((r) => { localStorage.setItem('pjx:forceWebGL', '1'); localStorage.setItem('pjx:defaults', JSON.stringify({ renderer: r })); }, renderer);
  await freshPreset(page);
  // a wall behind the glass that ends at x = 0, seen against the dark; then a projector behind the glass, aimed at the viewer
  const set = (gap: number, rear = false, halfGain?: number) => page.evaluate(([gap, rear, halfGain]) => { const a = (window as any).__pjx.app; a.store.commit('frosted', (d: any) => {
    const w = d.surfaces.find((x: any) => x.kind === 'wall'), p = d.projectors[0]; delete p.aimLock;
    d.surfaces = [{ ...w, id: 'pane', params: { ...w.params, width: 6, height: 4 }, position: [0, 0, 0], fabric: 'Frosted glass', gain: rear ? 0.75 : 0.08, through: 0.09, rear, halfGain }, { ...w, id: 'back', fabric: undefined, rear: undefined, through: undefined, halfGain: undefined, gain: 1, params: { ...w.params, width: rear ? 0.1 : 4, height: 4 }, position: [-2, 0, rear ? -20 : -gap] }];
    d.projectors = [Object.assign(p, { position: [0, 1.5, rear ? -5 : 50], pan: Math.PI, tilt: 0, roll: 0, shiftH: 0, shiftV: 0, throwRatio: 1, pattern: 'white' })]; d.settings.ambient = 0;
  }); a.actions.select([]); }, [gap, rear, halfGain] as const);
  const row = (mode = 'coverage', unit?: string) => page.evaluate(async ([mode, unit]) => {
    const { app } = (window as any).__pjx, img = new Image();
    img.src = app.vp.snapshot({ kind: 'persp', name: 'x', position: [0, 1.5, 4], target: [0, 1.5, 0], up: [0, 1, 0], zoom: 1, mode }, 400, 300, unit); await img.decode();
    const c = document.createElement('canvas'); c.width = 400; c.height = 300; const g = c.getContext('2d')!; g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 130, 400, 1).data; return Array.from({ length: 400 }, (_, i) => d[4 * i + 1]);
  }, [mode, unit] as const);
  // the hardest step from one pixel to the next where the wall ends
  const step = (r: number[]) => { expect(r[110]).toBeGreaterThan(r[290] + 15); return Math.max(...r.slice(150, 250).map((v, i) => v - r[151 + i])); };
  await set(0.05); await page.waitForTimeout(500); const near = step(await row());
  await set(1); await page.waitForTimeout(500); const far = step(await row());
  expect(near).toBeGreaterThan(2 * far);
  await set(0, true); await page.waitForTimeout(500);
  const spot = await row(), nits = await row('brightness', 'nits'); expect(spot[200]).toBeGreaterThan(spot[100] + 40); expect(Math.abs(nits[190] - nits[110])).toBeLessThan(25); // the map keeps the average
  await set(0, true, 60); await page.waitForTimeout(500); const wide = await row(); expect(wide[200] - wide[100]).toBeLessThan((spot[200] - spot[100]) / 2);
  expect(errors.filter((e) => /shader|WebGL|GL_|TSL/i.test(e))).toEqual([]);
});
