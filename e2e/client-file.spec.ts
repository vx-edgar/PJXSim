// The share preview: one HTML page with the live stage, for looking only (src/share/, src/viewer/).
import { test, expect, type Browser, type Page } from '@playwright/test';
import { readFileSync, statSync } from 'node:fs';
import { freshPreset, fileItem } from './helpers';

const project = (page: Page) => page.evaluate(() => (window as any).__pjx.app.store.project.value);

test('star a saved view', async ({ page }) => {
  await freshPreset(page);
  await page.evaluate(() => { const { actions } = (window as any).__pjx.app; actions.saveView('One'); actions.saveView('Two'); });
  const menu = async () => { if (!await page.getByLabel('New view name').count()) await page.getByRole('button', { name: 'Saved views' }).click(); };
  const star = (n: string) => page.getByRole('button', { name: `Default view ${n}` });
  await menu(); await star('Two').click(); await menu();
  await expect(star('Two')).toHaveAttribute('aria-pressed', 'true'); await expect(star('One')).toHaveAttribute('aria-pressed', 'false');
  const id = (await project(page)).views[1].id;
  expect((await project(page)).defaultViewId).toBe(id);
  await page.evaluate((v) => { const { actions } = (window as any).__pjx.app; actions.renameView(v, 'Three'); actions.updateView(v); }, id);
  expect((await project(page)).defaultViewId).toBe(id);
  await page.evaluate(() => (window as any).__pjx.app.flushAutosave());
  await page.reload(); await page.waitForFunction(() => (window as any).__pjx?.app.store.project.value.views.length === 2);
  expect((await project(page)).defaultViewId).toBe(id);
  const run = (fn: string) => page.evaluate(([f, v]) => (window as any).__pjx.app.actions[f](v), [fn, id]);
  await run('setDefaultView'); expect((await project(page)).defaultViewId).toBeUndefined();
  await run('setDefaultView'); await run('deleteView'); expect((await project(page)).defaultViewId).toBeUndefined();
});

test('orbitView is always a 3D camera and changes nothing', async ({ page }) => {
  await freshPreset(page);
  const seen = await page.evaluate(() => {
    const { app } = (window as any).__pjx, { vp } = app, out: any[] = [];
    const lens = { lens: app.store.project.value.projectors[0].id }, persp = JSON.stringify(vp.orbitView().position);
    const look = (what: string) => { const v = JSON.stringify(vp.view.value), c = vp.camera.position.toArray().join(); const o = vp.orbitView();
      out.push([what, o.kind, JSON.stringify(o.position) === persp, v === JSON.stringify(vp.view.value) && c === vp.camera.position.toArray().join()]); };
    vp.setView('top'); look('top'); vp.setView(lens); look('lens'); vp.setView('persp'); vp.setLayout('four'); vp.setPaneView(0, 'top'); look('four'); vp.setLayout('one'); vp.setView('iso'); out.push(['iso', vp.orbitView().kind]);
    return out;
  });
  expect(seen).toEqual([['top', 'persp', true, true], ['lens', 'persp', true, true], ['four', 'persp', true, true], ['iso', 'iso']]);
});

// ---- the file itself ----
type Show = { file: string; colours: number[][] };
// A pixel of the picture `vp` draws for a view, at these places (0–1 across and down).
const pixels = (page: Page, key: string, view: object, at: number[][]) => page.evaluate(async ([key, view, at]) => {
  const vp = key === '__pjx' ? (window as any).__pjx.app.vp : (window as any).__viewer.vp;
  const im = new Image(); im.src = vp.snapshot(view, 700, 450); await im.decode();
  const c = Object.assign(document.createElement('canvas'), { width: 700, height: 450 }), g = c.getContext('2d')!; g.drawImage(im, 0, 0);
  return (at as number[][]).map(([x, y]) => [...g.getImageData(x * 700, y * 450, 1, 1).data.slice(0, 3)]);
}, [key, view, at] as const);
const FRONT = { kind: 'persp', position: [3, 2, 13], target: [3, 2, 0], up: [0, 1, 0], zoom: 1, mode: 'coverage' };
const SPOTS = [[0.32, 0.41], [0.45, 0.42], [0.65, 0.5]]; // two on the image, one on the still half of the video

// A wall with an image, one with a video, two overlapping library projectors (one a stack of 2) on the first, one on the second,
// a person, an imported model and a hidden wall.
async function buildShow(page: Page) {
  await page.goto('/');
  await page.waitForFunction(() => (window as any).__pjx);
  await page.evaluate(async (front) => {
    const { app, overlay, findModel } = (window as any).__pjx, { store, vp, actions } = app;
    overlay.value = null;
    const c = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }), x = c.getContext('2d')!;
    let n = 0; const paint = () => { x.fillStyle = 'rgb(120,40,160)'; x.fillRect(0, 0, 32, 64); x.fillStyle = `hsl(${n++ * 25},90%,50%)`; x.fillRect(32, 0, 32, 64); };
    paint(); const png = c.toDataURL('image/png').split(',')[1];
    const rec = new MediaRecorder(c.captureStream(30), { mimeType: 'video/webm' }), parts: Blob[] = [], done = new Promise((r) => { rec.onstop = r; });
    rec.ondataavailable = (e) => parts.push(e.data); rec.start(); const t = setInterval(paint, 60);
    await new Promise((r) => setTimeout(r, 1200)); rec.stop(); clearInterval(t); await done;
    await new Promise<void>((r) => { const q = indexedDB.open('keyval-store'); q.onupgradeneeded = () => q.result.createObjectStore('keyval');
      q.onsuccess = () => { const tx = q.result.transaction('keyval', 'readwrite'); tx.objectStore('keyval').put(new Blob(parts, { type: 'video/webm' }), 'pjx:video:v.webm'); tx.oncomplete = () => r(); }; });
    const obj = 'o box\nv 0 0 0\nv 1 0 0\nv 1 1 0\nv 0 1 0\nf 1 2 3 4\n';
    await actions.importFiles([new File([obj], 'box.obj')]);
    const m = findModel('panasonic-pt-rq35k2') ?? findModel(store.project.value.projectors[0]?.ref.modelId);
    actions.addProjector(m ?? undefined); actions.addProjector(m ?? undefined); actions.addProjector();
    for (let i = 0; i < 3; i++) actions.addSurface('wall');
    actions.addPerson('man-standing');
    store.commit('Set up', (d: any) => {
      const [a, b, hidden] = d.surfaces.filter((s: any) => s.kind === 'wall'), [p, q, r] = d.projectors, person = d.surfaces.find((s: any) => s.kind === 'person');
      d.assets.i1 = { format: 'image/png', fileName: 'i.png', data: png };
      Object.assign(a, { name: 'Image wall', position: [0, 0, 0], rotation: [0, 0, 0], params: { width: 6, height: 4 }, image: 'i1' });
      Object.assign(b, { name: 'Video wall', position: [7, 0, 0], rotation: [0, 0, 0], params: { width: 4, height: 3 }, video: { name: 'v.webm' } });
      b.gain = 0.5;
      Object.assign(hidden, { name: 'Secret wall', visible: false, position: [0, 0, 2] });
      const lens = { pan: 0, tilt: 0, roll: 0, shiftH: 0, shiftV: 0, throwRatio: 1.5, pattern: 'surface' };
      Object.assign(p, { ...lens, position: [-1, 2, 7] }); Object.assign(q, { ...lens, position: [1, 2, 7], stack: { units: 2, side: 'top' } }); Object.assign(r, { ...lens, position: [7, 1.5, 7], throwRatio: 2, patternOptions: { border: true, borderWidth: 40 } });
      Object.assign(person, { position: [0, 0, 2], rotation: [0, 0, 0] });
      d.surfaces.find((s: any) => s.kind === 'model').position = [-6, 0, 0];
      d.surfaces.push({ ...JSON.parse(JSON.stringify(a)), id: 'ledge', name: 'Ledge', image: undefined, position: [2.45, 2.2, 0.11], params: { width: 0.9, height: 0.5 } }); // 11 cm off the wall: a shallow shadow
      const look = { grid: false, beams: false, proxy: false, wire: false, scale: 'off', blend: true };
      d.views = [{ ...front, id: 'v1', name: 'Front', look }, { ...front, id: 'v2', name: 'Plan', kind: 'top', position: [3, 100, 0], target: [3, 0, 0], up: [0, 0, -1], look }, { ...front, id: 'v3', name: 'Lux look', mode: 'brightness', position: [3, 3, 16], look: { ...look, beams: true, wire: true } }];
      d.defaultViewId = 'v1'; d.name = '</script>"Show & co'; d.settings.blend = true; d.settings.ambient = 5; d.settings.ranges.brightness = [0, 6500];
    });
    document.querySelector<HTMLElement>('.import-check button')?.click();
    await vp.sync.whenLoaded(); vp.setView('persp'); vp.applyView(front); vp.showGrid.value = false; vp.scaleRef.value = 'off';
    await new Promise((r) => setTimeout(r, 800));
  }, FRONT);
}
// without the shared folder, a file is the only choice
const makeFile = async (page: Page) => { await (await fileItem(page, 'Share preview')).click(); await page.getByRole('button', { name: 'Save the file' }).click(); };
async function saveFile(page: Page, to: string) {
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 180_000 }), makeFile(page)]);
  await d.saveAs(to);
  return d.suggestedFilename();
}
async function open(browser: Browser, file: string, options: object = {}) {
  const context = await browser.newContext({ offline: true, viewport: { width: 1440, height: 900 }, ...options }), page = await context.newPage(), bad: string[] = [];
  page.on('pageerror', (e) => bad.push(e.message)); page.on('request', (r) => { if (!/^(file|data|blob|about):/.test(r.url())) bad.push(r.url()); });
  await page.goto(`file://${file}`);
  return { page, bad, context };
}
const ready = (page: Page) => page.waitForFunction(() => (window as any).__viewer, null, { timeout: 40_000 });
const btn = (page: Page, name: string) => page.getByRole('group', { name: 'Show' }).getByRole('button', { name, exact: true });
const camera = (page: Page) => page.evaluate(() => (window as any).__viewer.vp.camera.position.toArray() as number[]);
const drag = async (page: Page, dx: number) => { await page.mouse.move(700, 600); await page.mouse.down(); await page.mouse.move(700 + dx, 600, { steps: 5 }); await page.mouse.up(); await page.waitForTimeout(900); };

test.describe('the file', () => {
  let show: Show;
  test.beforeAll(async ({ browser }, info) => { // made once per worker, through the button
    test.setTimeout(400_000); // a file takes 9 seconds here, half a minute on GitHub; minutes again means the stage draws while the figures are read (vp.rest)
    const page = await browser.newPage({ baseURL: 'http://localhost:4173/', viewport: { width: 1440, height: 900 } });
    await buildShow(page);
    const colours = await pixels(page, '__pjx', FRONT, SPOTS), file = info.outputPath('show.pjxV.html');
    const name = await saveFile(page, file);
    expect(name).toBe('__script__Show & co.pjxV.html');
    await expect(page.locator('.toast', { hasText: /Share preview ready: [\d.]+ MB/ })).toBeVisible();
    expect((await project(page)).surfaces.some((s: any) => s.name === 'Secret wall')).toBe(true); // the project itself is untouched
    show = { file, colours };
    await page.close();
  });

  test('opens from disk with no network, and looks like the stage', async ({ browser }) => {
    const { page, bad, context } = await open(browser, show.file);
    await ready(page);
    await expect(page.getByRole('heading', { name: '</script>"Show & co' })).toBeVisible(); await expect(page).toHaveTitle('</script>"Show & co');
    const seen = await pixels(page, '__viewer', FRONT, SPOTS);
    seen.forEach((c, i) => c.forEach((v, k) => expect(Math.abs(v - show.colours[i][k]), `${JSON.stringify(seen)} ${JSON.stringify(show.colours)}`).toBeLessThanOrEqual(6)));
    expect(seen[0][2]).toBeGreaterThan(60); // light on it, not a dark wall
    expect(await page.evaluate(() => (window as any).__viewer.vp.sync.material.uniforms.uStripes.value)).toBe(0); // blocked places stay plain, though the project shows the stripes
    const parts = await page.evaluate(() => { const { store, vp } = (window as any).__viewer, p = store.project.value; let model = 0, big = 0;
      vp.sync.objectFor(p.surfaces.find((s: any) => s.kind === 'model').id).traverse((o: any) => { if (o.isMesh) model++; });
      vp.scene.traverse((o: any) => { if (o.isMesh && o.geometry.attributes.position?.count > 5000) big++; });
      return { model, big, people: vp.sync.peopleDetails(), text: JSON.stringify(p) }; });
    expect(parts.model).toBeGreaterThan(0); expect(parts.big).toBeGreaterThan(0); expect(parts.people.length).toBe(1); expect(parts.text).not.toContain('Secret');
    expect(bad).toEqual([]);
    await context.close();
  });

  test('look, don’t touch: orbit, slide, reset, nothing edited', async ({ browser }) => {
    const { page, bad, context } = await open(browser, show.file);
    await ready(page);
    const start = await camera(page); start.forEach((v, i) => expect(v).toBeCloseTo(FRONT.position[i], 6));
    await page.evaluate(() => { (window as any).was = JSON.stringify((window as any).__viewer.store.project.value.surfaces); });
    await page.mouse.click(500, 420); for (const k of ['Delete', 'Control+z', 'm', 'Control+d']) await page.keyboard.press(k);
    await drag(page, 200);
    const turned = await camera(page), far = (a: number[], b: number[]) => Math.hypot(...a.map((v, i) => v - b[i]));
    expect(far(turned, start)).toBeGreaterThan(1);
    expect(await page.evaluate(() => (window as any).was === JSON.stringify((window as any).__viewer.store.project.value.surfaces))).toBe(true);
    await btn(page, 'Views').click(); await page.getByRole('button', { name: 'Plan' }).click();
    await drag(page, 150);
    const flat = await page.evaluate(() => { const { vp, THREE } = (window as any).__viewer; return { v: vp.view.value, down: vp.camera.getWorldDirection(new THREE.Vector3()).y }; });
    expect(flat.v).toBe('top'); expect(flat.down).toBeCloseTo(-1, 3);
    await btn(page, 'Lux').click(); await btn(page, 'Reset view').click();
    await expect.poll(async () => far(await camera(page), start)).toBeLessThan(0.001); // it glides there
    await expect(btn(page, 'Lux')).toHaveAttribute('aria-pressed', 'false');
    expect(bad).toEqual([]);
    await context.close();
  });

  test('Lux and Pixel density: the number agrees with the colour under the pointer', async ({ browser }) => {
    const { page, bad, context } = await open(browser, show.file);
    await ready(page);
    const tip = page.locator('.v-tip');
    // where a wall point is on screen
    const at = (p: number[]) => page.evaluate((p) => { const { vp, THREE } = (window as any).__viewer, v = new THREE.Vector3(...p).project(vp.camera), b = vp.pad.getBoundingClientRect(); return [b.left + (v.x + 1) / 2 * b.width, b.top + (1 - v.y) / 2 * b.height]; }, p);
    const read = async (p: number[]) => { const [x, y] = await at(p); await page.mouse.move(x + 3, y); await page.mouse.move(x, y); await page.waitForTimeout(1200); return { text: await tip.innerText(), x, y }; };
    const colour = (x: number, y: number) => page.evaluate(async ([x, y]) => { const vp = (window as any).__viewer.vp, r = vp.renderer.domElement.getBoundingClientRect(), im = new Image(); im.src = vp.screenshot(); await im.decode();
      const c = Object.assign(document.createElement('canvas'), { width: im.width, height: im.height }), g = c.getContext('2d')!; g.drawImage(im, 0, 0);
      return [...g.getImageData((x - r.left) / r.width * im.width, (y - r.top) / r.height * im.height, 1, 1).data.slice(0, 3)]; }, [x, y]);
    // the colour step of the scale this value belongs to
    const step = (v: number) => page.locator('.legend .bands li').evaluateAll((all, v) => { for (const li of all) { const t = li.querySelector('.range')!.textContent!.replace(/,/g, ''), n = t.match(/[\d.]+/g)!.map(Number);
      if (t.startsWith('>') ? v > n[0] : t.startsWith('≥') ? v >= n[0] : t.startsWith('<') ? v < n[0] : v >= n[0] && v < n[1]) return getComputedStyle(li).getPropertyValue('--c').match(/\d+/g)!.map(Number); } return []; }, v);
    const near = (a: number[], b: number[]) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));

    await btn(page, 'Lux').click();
    await expect(page.getByRole('group', { name: 'Brightness scale' })).toContainText('estimate'); expect(await page.locator('.legend input, .legend select, .legend button').count()).toBe(0);
    await expect(page.locator('.legend .hist-plot svg')).toBeVisible();
    await expect(page.locator('.legend .over')).toContainText('> 6,500'); // the maximum set in the project
    const share = async () => (await page.locator('.legend .pct').allInnerTexts()).map((x) => parseInt(x)), sum = (await share()).reduce((a, b) => a + b, 0);
    expect(sum).toBeGreaterThanOrEqual(97); expect(sum).toBeLessThanOrEqual(103);
    const curve = () => page.locator('.legend .hist-plot path').first().getAttribute('d'), blended = await curve();
    await btn(page, 'Edge blending').click(); expect(await curve()).not.toBe(blended); await btn(page, 'Edge blending').click(); // the overlap is brighter without it
    const values: number[] = [];
    for (const p of [[-2, 0.9, 0], [0.4, 3.2, 0], [2, 1, 0]]) { // one projector, the overlap, one projector
      const { text, x, y } = await read(p), v = Number(text.match(/^(\d+) lux/)![1]); values.push(v);
      expect(text).toContain('estimate'); expect(v).toBeGreaterThan(5);
      expect(near(await colour(x, y), await step(v)), `${text}: ${await colour(x, y)} / ${await step(v)}`).toBeLessThan(60);
    }
    // the person's shadow from the left projector falls to the right of them on the wall, where only the right one still shines
    const dim = await read([0.36, 1, 0]); expect(Number(dim.text.match(/^(\d+) lux/)![1])).toBeLessThan(values[1] * 0.8);
    expect((await read([-2.5, 3.8, 0])).text).toBe('No projection here');
    // just off the wall: the thin shadow the picture shows is a shadow for the number too
    const camera = (p: number[], t: number[]) => page.evaluate(([p, t]) => (window as any).__viewer.vp.applyView({ kind: 'persp', position: p, target: t, up: [0, 1, 0], zoom: 1 }), [p, t]).then(() => page.waitForTimeout(400)); // drawn once, so places on screen are true
    await camera([3.1, 2.4, 1.2], [2.9, 2.4, 0]);
    const thin = await read([2.914, 2.4, 0]), lit = await read([2.96, 2.4, 0]);
    expect(near(await colour(thin.x, thin.y), await colour(lit.x, lit.y))).toBeGreaterThan(40); expect(lit.text).toMatch(/^\d+ lux/); expect(thin.text).toBe('No projection here');
    await camera([3, 2, 13], [3, 2, 0]);
    await btn(page, 'Pixel density').click();
    await expect(btn(page, 'Lux')).toHaveAttribute('aria-pressed', 'false'); await expect(tip).toHaveCount(0);
    expect((await read([-2, 0.9, 0])).text).toMatch(/^\d+\.\d mm\s+pixel pitch · \d+ px\/m$/);
    await btn(page, 'Pixel density').click(); await expect(page.locator('.legend')).toHaveCount(0);
    // Nits: lux x gain / pi, coloured on its own scale
    await btn(page, 'Nits').click(); await expect(btn(page, 'Lux')).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('.legend .scale-unit')).toHaveText('nits');
    for (const [p, gain] of [[[-2, 0.9, 0], 1], [[6.5, 1, 0], 0.5]] as const) {
      const { text, x, y } = await read([...p]), [, v, lux, g] = text.match(/^(\d+) nits\s+estimate · (\d+) lux, gain ([\d.]+)$/)!.map(Number);
      expect(g).toBe(gain); expect(Math.abs(v - lux * gain / Math.PI)).toBeLessThan(1);
      expect(near(await colour(x, y), await step(v)), text).toBeLessThan(60);
    }
    // Contrast: follows the ambient light
    await btn(page, 'Contrast').click(); await expect(btn(page, 'Lux')).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('.legend')).toContainText('Contrast'); await expect(page.getByRole('group', { name: 'Ambient light' })).toBeVisible();
    const place = (n: RegExp) => page.getByRole('group', { name: 'Ambient light' }).getByRole('button', { name: n }), at11 = async () => (await read([0.4, 3.2, 0])).text;
    const show5 = await at11(), n = Number(show5.match(/^([\d.]+):1/)![1]); expect(Math.abs(n - (values[1] + 5) / 5)).toBeLessThan(1); expect(show5).toContain('strong');
    await place(/^Retail/).click(); expect(Number((await at11()).match(/^([\d.]+):1/)![1])).toBeLessThan(n / 2);
    await place(/^Blackout/).click(); expect(await at11()).toContain('dark room');
    await btn(page, 'Lux').click(); expect(await at11()).toMatch(/^\d+ lux/); await btn(page, 'Lux').click();
    await page.evaluate(() => (window as any).__viewer.store.commit('m', (d: any) => { d.settings.mode = 'acuity'; })); // a look with nothing to judge from asks a client for nothing
    await expect(page.locator('.legend')).toBeVisible(); await expect(page.locator('.legend')).not.toContainText('Add a'); await page.evaluate(() => (window as any).__viewer.store.commit('m', (d: any) => { d.settings.mode = 'coverage'; }));
    await page.mouse.move(600, 400); await page.waitForTimeout(300); await expect(tip).toHaveCount(0);
    expect(bad).toEqual([]);
    await context.close();
  });

  test('ambient light: a brighter place washes the picture out and lowers the contrast, not the lux', async ({ browser }) => {
    const { page, bad, context } = await open(browser, show.file);
    await ready(page);
    const panel = page.getByRole('group', { name: 'Ambient light' }), slider = panel.getByRole('slider'), place = (n: RegExp) => panel.getByRole('button', { name: n });
    await expect(panel).toHaveCount(0); await btn(page, 'Ambient light').click();
    await expect(panel).toContainText('5 lux'); // as in the project
    const spread = async () => { const c = (await pixels(page, '__viewer', FRONT, [SPOTS[1]]))[0]; return Math.max(...c) - Math.min(...c); };
    const ratio = async () => Number((await panel.innerText()).match(/contrast ([\d.]+):1/)![1]);
    await place(/Blackout/).click(); await expect(panel).not.toContainText('contrast'); const dark = await spread();
    await place(/^Street/).click(); const street = await spread(), r1 = await ratio();
    await slider.focus(); await page.keyboard.press('End');
    await expect(panel).toContainText(/750 lux · Retail/); const mall = await spread(), r2 = await ratio();
    expect(street).toBeLessThan(dark); expect(mall).toBeLessThan(street - 20); expect(r2).toBeLessThan(r1);
    // the projectors' own lux stays, only the contrast beside it drops
    await btn(page, 'Lux').click();
    const read = async () => { await page.mouse.move(705, 440); await page.mouse.move(700, 440); await page.waitForTimeout(1200); return page.locator('.v-tip').innerText(); };
    const bright = await read(); await place(/^Street/).click(); const low = await read();
    expect(low.match(/^\d+ lux/)![0]).toBe(bright.match(/^\d+ lux/)![0]); expect(low).toMatch(/contrast [\d.]+:1/); expect(low).not.toBe(bright);
    expect(bad).toEqual([]);
    await context.close();
  });

  test('switches, views, equipment, report and play', async ({ browser }) => {
    const { page, bad, context } = await open(browser, show.file);
    await ready(page);
    const picture = () => page.evaluate(() => (window as any).__viewer.vp.screenshot().length as number);
    await expect(btn(page, 'Edge blending')).toHaveAttribute('aria-pressed', 'true'); await expect(btn(page, 'Beams')).toHaveAttribute('aria-pressed', 'false');
    // video: moves, then stands still
    const frame = () => pixels(page, '__viewer', FRONT, [[0.76, 0.5]]);
    const a = String(await frame()); await expect.poll(async () => String(await frame()), { intervals: [400] }).not.toBe(a);
    await btn(page, 'Pause').click(); await page.waitForTimeout(400); const still = String(await frame()); await page.waitForTimeout(700); expect(String(await frame())).toBe(still);
    for (const n of ['Edge blending', 'Beams', 'X-ray']) { const on = await btn(page, n).getAttribute('aria-pressed'), was = await picture(); await btn(page, n).click(); await expect(btn(page, n)).toHaveAttribute('aria-pressed', on === 'true' ? 'false' : 'true'); await page.waitForTimeout(300); expect(await picture(), n).not.toBe(was); }
    await btn(page, 'Play').click(); await expect(btn(page, 'Pause')).toBeVisible();

    await btn(page, 'Views').click();
    const views = page.getByRole('group', { name: 'Saved views' }).getByRole('button');
    await expect(views).toHaveText(['Front ★', 'Plan', 'Lux look']);
    await views.nth(2).focus(); await page.keyboard.press('Enter');
    for (const n of ['Lux', 'Beams', 'X-ray']) await expect(btn(page, n)).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(async () => (await camera(page))[2]).toBeCloseTo(16, 6); // it glides there

    await btn(page, 'Equipment').click();
    const rows = await page.locator('.v-eq tr').allInnerTexts();
    await btn(page, 'Equipment').click();
    await btn(page, 'Report').click();
    const report = page.frameLocator('iframe[title="Technical report"]');
    await expect(report.getByText(/^1 of/).first()).toBeVisible(); await expect(report.getByRole('button', { name: /Print or save as PDF/ })).toBeVisible();
    const used = await report.locator('table.used tr').allInnerTexts(), cells = (r: string[]) => r.map((x) => x.split(/\t|\n/).map((v) => v.trim()).filter(Boolean));
    expect(cells(rows)).toEqual(cells(used)); expect(cells(rows).at(-1)![1]).toBe('4'); // the stack counts as 2
    await page.keyboard.press('Escape'); await expect(page.getByRole('dialog')).toHaveCount(0);
    await btn(page, 'Report').click(); await page.getByRole('button', { name: 'Close' }).click(); await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.getByRole('button', { name: 'Licenses' }).click(); await expect(page.getByRole('dialog', { name: 'Open source licenses' })).toContainText(/three [\d.]+ \(MIT\)[^]*Permission is hereby granted/);
    await page.keyboard.press('Escape'); await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(bad).toEqual([]);
    await context.close();
  });

  test('projector border and ID: as in the project at first, then the client\'s own switch', async ({ browser }) => {
    const { page, bad, context } = await open(browser, show.file);
    await ready(page); await btn(page, 'Pause').click();
    const marks = (k: string) => page.evaluate((k) => (window as any).__viewer.store.project.value.projectors.map((p: any) => !!p.patternOptions?.[k]), k), picture = () => page.evaluate(() => (window as any).__viewer.vp.screenshot().length as number);
    const border = btn(page, 'Projector border'), id = btn(page, 'Projector ID'), press = async (b: typeof border, on: boolean) => { const was = await picture(); await b.click(); await expect(b).toHaveAttribute('aria-pressed', String(on)); await page.waitForTimeout(300); expect(await picture()).not.toBe(was); };
    await expect(border).toHaveAttribute('aria-pressed', 'true'); await expect(id).toHaveAttribute('aria-pressed', 'false');
    await press(border, false); expect(await marks('border')).toEqual([false, false, false]);
    await press(border, true); expect(await marks('border')).toEqual([false, false, true]); // back to the one that has it in the project
    await press(id, true); expect(await marks('showId')).toEqual([true, true, true]); // none has it there: all of them
    await btn(page, 'Lux').click(); await expect(id).toHaveAttribute('aria-pressed', 'false'); // a map draws no images
    await id.click(); await expect(btn(page, 'Lux')).toHaveAttribute('aria-pressed', 'false'); await expect(id).toHaveAttribute('aria-pressed', 'true');
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/both.png` });
    await page.setViewportSize({ width: 1100, height: 700 }); await expect(btn(page, 'Reset view')).toBeInViewport({ ratio: 1 }); // a mouse can't swipe the bar
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/small.png` });
    await press(id, false); expect(await marks('border')).toEqual([false, false, true]);
    expect(bad).toEqual([]);
    await context.close();
  });

  test('on a narrow touch screen every button can be reached, and a tap reads the lux', async ({ browser }) => {
    const { page, context } = await open(browser, show.file, { viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true });
    await ready(page);
    const bar = page.getByRole('group', { name: 'Show' }); await btn(page, 'Reset view').scrollIntoViewIfNeeded(); await expect(btn(page, 'Reset view')).toBeInViewport();
    expect((await bar.boundingBox())!.width).toBeLessThanOrEqual(390);
    await btn(page, 'Lux').tap(); await page.touchscreen.tap(150, 370);
    await expect(page.locator('.v-tip')).toContainText(/lux|No projection/);
    await context.close();
  });

  test('with scripts off it shows the picture and says what to do', async ({ browser }) => {
    const { page, context } = await open(browser, show.file, { javaScriptEnabled: false });
    await expect(page.getByText('Open this file in Chrome, Edge, Firefox or Safari on a computer to look around in 3D.')).toBeVisible();
    expect((await page.locator('#poster img').boundingBox())!.width).toBeGreaterThan(1000);
    await context.close();
  });
});

test('two files keep their own look, in the same browser', async ({ page, browser }, info) => {
  test.setTimeout(700_000); // two files
  await buildShow(page);
  const files: string[] = [];
  for (const on of [true, false]) { // no saved views: the stage's own look
    await page.evaluate((on) => { const { app } = (window as any).__pjx; app.store.commit('v', (d: any) => { d.views = []; delete d.defaultViewId; for (const s of d.surfaces) delete s.video; }); const l = app.vp.orbitView(); app.vp.applyView({ ...l, look: { ...l.look, beams: on, grid: !on } }); }, on);
    files.push(info.outputPath(`${on}.html`)); await saveFile(page, files.at(-1)!);
  }
  const { page: one, context } = await open(browser, files[0]); await ready(one);
  await expect(btn(one, 'Beams')).toHaveAttribute('aria-pressed', 'true'); await expect(btn(one, 'Views')).toHaveCount(0); await expect(btn(one, 'Pause')).toHaveCount(0);
  const v = await one.evaluate(() => (window as any).__viewer.vp.orbitView()), off = [0, 1, 2].map((i) => v.position[i] - v.target[i]); // no star: 3D from the front, wherever the stage was turned to
  expect(v.kind).toBe('persp'); expect(Math.abs(off[0])).toBeLessThan(0.01); expect(off[2]).toBeGreaterThan(3); expect(off[1] / off[2]).toBeCloseTo(0.15);
  const two = await context.newPage(); await two.goto(`file://${files[1]}`); await ready(two);
  await expect(btn(two, 'Beams')).toHaveAttribute('aria-pressed', 'false'); expect(await two.evaluate(() => (window as any).__viewer.vp.showGrid.value)).toBe(true); expect(await one.evaluate(() => (window as any).__viewer.vp.showGrid.value)).toBe(false);
  await context.close();
});

test('big pictures are made smaller, and see-through ones stay see-through', async ({ page }, info) => {
  test.setTimeout(400_000);
  await buildShow(page);
  await page.evaluate(() => {
    const c = Object.assign(document.createElement('canvas'), { width: 3200, height: 1600 }), g = c.getContext('2d')!, d = g.createImageData(1600, 1600);
    const words = new Uint32Array(d.data.buffer); for (let i = 0; i < words.length; i++) words[i] = 0xff000000 | (Math.random() * 0xffffff);
    g.putImageData(d, 0, 0); // noise on the left, nothing on the right: about 8 MB as PNG
    (window as any).__pjx.app.store.commit('big', (p: any) => { p.assets.i1.data = c.toDataURL('image/png').split(',')[1]; });
  });
  const file = info.outputPath('big.pjxV.html'); await saveFile(page, file);
  expect(statSync(file).size).toBeLessThan(10e6);
  await page.goto(`file://${file}`); await ready(page);
  expect(await page.evaluate(async () => {
    const a = (window as any).__viewer.store.project.value.assets.i1, im = new Image(); im.src = `data:${a.format};base64,${a.data}`; await im.decode();
    const c = Object.assign(document.createElement('canvas'), { width: im.naturalWidth, height: im.naturalHeight }), g = c.getContext('2d')!; g.drawImage(im, 0, 0);
    return [c.width, c.height, g.getImageData(100, 100, 1, 1).data[3], g.getImageData(c.width - 100, 100, 1, 1).data[3]];
  })).toEqual([2048, 1024, 255, 0]);
});

test('a big video travels as a small copy; the one in the project stays', async ({ page, browser }, info) => {
  test.setTimeout(400_000);
  await freshPreset(page);
  const was = await page.evaluate(async () => {
    const c = Object.assign(document.createElement('canvas'), { width: 2560, height: 1440 }), x = c.getContext('2d')!;
    const paint = () => { for (let i = 0; i < 4000; i++) { x.fillStyle = `hsl(${Math.random() * 360},80%,50%)`; x.fillRect(Math.random() * 2560, Math.random() * 1440, 40, 40); } };
    const rec = new MediaRecorder(c.captureStream(30), { mimeType: 'video/webm', videoBitsPerSecond: 80e6 }), parts: Blob[] = [], done = new Promise((r) => { rec.onstop = r; });
    paint(); const t = setInterval(paint, 60);
    // until it is big, not for a set time: a busy machine records a single frame in 1.5 s, and one frame has little to save
    await new Promise<void>((r) => { let got = 0; rec.ondataavailable = (e) => { parts.push(e.data); if ((got += e.data.size) > 4e6) r(); }; rec.start(100); }); rec.stop(); clearInterval(t); await done;
    const file = new Blob(parts, { type: 'video/webm' });
    await new Promise<void>((r) => { const q = indexedDB.open('keyval-store'); q.onupgradeneeded = () => q.result.createObjectStore('keyval');
      q.onsuccess = () => { const tx = q.result.transaction('keyval', 'readwrite'); tx.objectStore('keyval').put(file, 'pjx:video:big.webm'); tx.oncomplete = () => r(); }; });
    (window as any).__pjx.app.store.commit('v', (d: any) => { d.surfaces[0].video = { name: 'big.webm' }; for (const p of d.projectors) p.pattern = 'surface'; });
    const v = document.createElement('video'); v.muted = true; v.src = URL.createObjectURL(file); await v.play(); v.currentTime = 1e6; await new Promise((r) => { v.onended = v.onseeked = r; }); // a recording says how long it is only once its end was reached
    return { size: file.size, long: v.currentTime };
  });
  const file = info.outputPath('big.pjxV.html');
  await saveFile(page, file);
  const kept = await page.evaluate(() => new Promise<number>((r) => { const q = indexedDB.open('keyval-store'); q.onsuccess = () => { const g = q.result.transaction('keyval').objectStore('keyval').get('pjx:video:big.webm'); g.onsuccess = () => r(g.result.size); }; }));
  expect(kept).toBe(was.size);
  const text = readFileSync(file, 'utf8'), [, type, b64] = /data-video="big\.webm" data-type="([^"]+)">([^<]*)</.exec(text)!;
  console.log('SIZES', was.size, b64.length * 0.75, b64.length * 0.75 / was.size, was.long); expect(type).toBe('video/webm'); expect(b64.length * 0.75).toBeLessThan(was.size * 0.7);
  const { page: client, bad, context } = await open(browser, file);
  await ready(client);
  const size = await client.evaluate(async ([type, b64]) => { const v = document.createElement('video'); v.muted = true; v.src = `data:${type};base64,${b64}`; await v.play(); return [v.videoWidth, v.videoHeight, v.duration]; }, [type, b64]);
  expect(size.slice(0, 2)).toEqual([1920, 1080]); expect(Math.abs(size[2] - was.long)).toBeLessThan(0.15); await expect(btn(client, 'Pause')).toBeVisible();
  expect(bad).toEqual([]);
  await context.close();
});

test('equipment: structures by kind and size, their pieces folded below', async ({ page, browser }, info) => {
  test.setTimeout(400_000);
  await freshPreset(page);
  await page.evaluate(() => { const { actions, store } = (window as any).__pjx.app;
    for (let i = 0; i < 6; i++) actions.addSurface('scaffold-tower'); for (const k of ['truss-line', 'truss-line', 'truss-line', 'goal-post']) actions.addSurface(k);
    store.commit('Place', (d: any) => { d.surfaces.filter((s: any) => s.kind === 'scaffold-tower').forEach((s: any, i: number) => { s.position = [-10 + i * 4, 0, 6]; s.params.height = i < 5 ? 7.5 : 4; }); });
  });
  const file = info.outputPath('rig.pjxV.html'); await saveFile(page, file);
  const { page: client, bad, context } = await open(browser, file); await ready(client);
  await btn(client, 'Equipment').click();
  const eq = client.locator('.v-eq'), parts = eq.locator('details');
  for (const r of ['Layher tower 2.07 × 2.07 × 7.5 m 5', 'Layher tower 2.07 × 2.07 × 4.0 m 1', 'Truss line 6.0 m 3', 'Goal post 8.58 × 0.29 × 4.29 m 1']) await expect(eq.getByRole('row', { name: r, exact: true })).toBeVisible();
  await expect(parts.getByText('Base jack')).toBeHidden(); await client.screenshot({ path: 'test-results/structures/equipment-folded.png' });
  await parts.locator('summary').click(); await expect(parts.getByRole('row', { name: 'Base jack 24', exact: true })).toBeVisible();
  await client.screenshot({ path: 'test-results/structures/equipment-open.png' });
  await btn(client, 'Equipment').click(); await btn(client, 'Equipment').click(); await expect(parts.getByText('Base jack')).toBeVisible(); // as it was left
  expect(bad).toEqual([]);
  await context.close();
});

test('a video this machine does not have: no file, and its name', async ({ page }) => {
  await buildShow(page);
  await page.evaluate(() => (window as any).__pjx.app.store.commit('v', (d: any) => { d.surfaces.find((s: any) => s.video).video = { name: 'lost.mp4' }; }));
  let saved = false; page.on('download', () => { saved = true; });
  await makeFile(page);
  await expect(page.locator('.toast', { hasText: 'pick this video again first: lost.mp4' })).toBeVisible();
  expect(saved).toBe(false);
});

test('a save that was turned down is not called ready', async ({ page }) => {
  await freshPreset(page);
  await page.evaluate(() => { (window as any).claude = { use: async (k: string) => (k === 'downloads' ? { save: async () => { throw { code: 'declined' }; } } : undefined) }; });
  await makeFile(page);
  const making = page.locator('.toast', { hasText: 'Making the share preview' });
  await expect(making).toBeVisible(); await expect(making).toHaveCount(0, { timeout: 40_000 });
  expect(await page.locator('.toast').allInnerTexts()).toEqual([]);
});

test('a project opened in Top view: its own 3D camera, not the one of the project before', async ({ page }) => {
  await freshPreset(page);
  const d = await page.evaluate(async () => {
    const { store, vp } = (window as any).__pjx.app, p = store.project.value;
    vp.applyView({ kind: 'persp', position: [500, 5, 500], target: [490, 5, 490], up: [0, 1, 0], zoom: 1 }); vp.setView('top');
    store.load({ ...JSON.parse(JSON.stringify(p)), id: 'other' }); await vp.sync.whenLoaded(); vp.frameAll();
    return { top: vp.view.value, far: Math.hypot(...vp.orbitView().position) };
  });
  expect(d.top).toBe('top'); expect(d.far).toBeLessThan(100);
});

test('tick the dimensions a share includes: the others are nowhere in the page, and stay in the project', async ({ page }) => {
  test.setTimeout(180_000);
  await freshPreset(page);
  await page.evaluate(() => (window as any).__pjx.app.store.commit('Lines', (d: any) => { d.measurements = [{ id: 'q1', a: [0, 0, 0], b: [4, 0, 0], label: 'Stage width' }, { id: 'q2', a: [0, 0, 1], b: [0, 3, 1], label: 'Budget note' }, { id: 'q3', a: [1, 0, 0], b: [1, 2, 0], label: 'Switched off', visible: false }]; }));
  await (await fileItem(page, 'Share preview')).click();
  const box = (name: string) => page.getByRole('checkbox', { name, exact: true }), all = box('All dimensions');
  await expect(box('Stage width')).toBeChecked(); await expect(box('Switched off')).toHaveCount(0);
  await all.uncheck(); await expect(box('Stage width')).not.toBeChecked(); await all.check(); await expect(box('Budget note')).toBeChecked();
  await box('Budget note').uncheck(); expect(await all.evaluate((e: HTMLInputElement) => e.indeterminate)).toBe(true);
  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  await page.frameLocator('iframe[title="What your client will see"]').getByRole('button', { name: 'Reset view' }).waitFor({ timeout: 120_000 });
  const client = await page.frames().find((x) => x !== page.mainFrame())!.evaluate(() => JSON.stringify((window as any).__viewer.store.project.value));
  expect(client).toContain('Stage width'); expect(client).not.toContain('Budget note');
  await page.getByRole('button', { name: 'Back', exact: true }).click(); await expect(box('Budget note')).not.toBeChecked();
  expect((await project(page)).measurements).toHaveLength(3); expect(await page.locator('#app').getAttribute('inert')).toBeNull();
});
