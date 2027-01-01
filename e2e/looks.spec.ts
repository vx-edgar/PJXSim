// Coverage looks: picked in Settings only, drawn the same by both renderers, and never in the projector's colour.
import { test, expect, type Page } from '@playwright/test';
import { freshPreset, openSettings, closeSettings } from './helpers';

const LOOKS = ['aurora', 'soft', 'ice', 'lagoon', 'glow', 'blueprint', 'hologram', 'halftone', 'champagne', 'pearl', 'projector'];
// Average colour of a patch of wall, lit by one projector.
const patch = (page: Page, mode = 'coverage') => page.evaluate(async (mode) => {
  const { app } = (window as any).__pjx;
  const img = new Image(); img.src = app.vp.snapshot({ kind: 'persp', name: 'x', position: [-1, 2, 5], target: [-1, 2, 0], up: [0, 1, 0], zoom: 1, mode }, 400, 300); await img.decode();
  const c = document.createElement('canvas'); c.width = 400; c.height = 300; const g = c.getContext('2d')!; g.drawImage(img, 0, 0);
  const d = g.getImageData(100, 60, 60, 60).data, s = [0, 0, 0];
  for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) s[k] += d[i + k] / (d.length / 4);
  return s;
}, mode);

test('Settings lists the looks, the pick shows at once and stays; the test pattern panel has none of them', async ({ page }) => {
  await freshPreset(page);
  const first = await patch(page);
  await openSettings(page, 'Coverage look');
  const group = page.getByRole('radiogroup', { name: 'Coverage look' });
  await expect(group.getByRole('radio')).toHaveCount(11);
  await expect(group.getByRole('radio', { name: 'Aurora' })).toHaveAttribute('aria-checked', 'true');
  await group.getByRole('radio', { name: 'Champagne' }).click();
  await closeSettings(page);
  const gold = await patch(page);
  expect(gold[0]).toBeGreaterThan(gold[2] + 40); expect(first[2]).toBeGreaterThan(first[0] + 40);
  // a projector's colour changes nothing
  await page.evaluate(() => (window as any).__pjx.app.store.commit('c', (d: any) => { for (const x of d.projectors) x.color = '#00ff00'; }));
  (await patch(page)).forEach((v, i) => expect(Math.abs(v - gold[i])).toBeLessThan(2));
  await page.evaluate(() => { const a = (window as any).__pjx.app; a.actions.select([a.store.project.value.projectors[0].id]); });
  await page.locator('.inspector').getByRole('button', { name: 'Image', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Image', exact: true }).getByRole('radio', { name: 'Champagne' })).toHaveCount(0);
  await page.reload(); // kept in this browser
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('pjx:defaults')!).look)).toBe('champagne');
});

test('both renderers draw every look alike', async ({ browser }, info) => {
  test.skip(info.project.name !== 'chromium', 'opens both renderers itself');
  const shots = await Promise.all(['webgl', 'webgpu'].map(async (renderer) => {
    const page = await (await browser.newContext()).newPage(), out: number[][] = [];
    await page.addInitScript((r) => { localStorage.setItem('pjx:forceWebGL', '1'); if (!localStorage.getItem('pjx:defaults')) localStorage.setItem('pjx:defaults', JSON.stringify({ renderer: r })); }, renderer);
    await freshPreset(page);
    for (const look of LOOKS) {
      await openSettings(page, 'Coverage look');
      await page.locator('.looks button').nth(LOOKS.indexOf(look)).click();
      await closeSettings(page);
      out.push(await patch(page));
    }
    return out;
  }));
  LOOKS.forEach((l, i) => shots[0][i].forEach((v, k) => expect(Math.abs(v - shots[1][i][k]), `${l} ${shots[0][i]} / ${shots[1][i]}`).toBeLessThan(6)));
});

test('Map colours: Ember paints Brightness, its legend and the histogram, alike in both renderers, and stays', async ({ browser }, info) => {
  test.skip(info.project.name !== 'chromium', 'opens both renderers itself');
  const shots = await Promise.all(['webgl', 'webgpu'].map(async (renderer) => {
    const page = await (await browser.newContext()).newPage();
    await page.addInitScript((r) => { localStorage.setItem('pjx:forceWebGL', '1'); if (!localStorage.getItem('pjx:defaults')) localStorage.setItem('pjx:defaults', JSON.stringify({ renderer: r })); }, renderer);
    await freshPreset(page);
    await page.evaluate(() => (window as any).__pjx.app.store.commit('m', (d: any) => { d.settings.mode = 'brightness'; d.settings.ranges.brightness = [0, 1e6]; }));
    const cold = await patch(page, 'brightness'); // everything at the low end: blue
    await openSettings(page, 'Map colours');
    const group = page.getByRole('radiogroup', { name: 'Map colours' });
    await expect(group.getByRole('radio', { name: 'Rainbow' })).toHaveAttribute('aria-checked', 'true');
    await group.getByRole('radio', { name: 'Ember' }).click();
    await closeSettings(page);
    const warm = await patch(page, 'brightness'); // dark red
    expect(cold[2]).toBeGreaterThan(cold[0] + 40); expect(warm[0]).toBeGreaterThan(warm[2] + 20);
    await expect(page.locator('.legend .bands li').last()).toHaveAttribute('style', /74, ?16, ?32/);
    await page.evaluate(() => (window as any).__pjx.app.store.commit('m', (d: any) => { d.settings.steps = 0; }));
    await expect(page.locator('.legend .histogram stop').first()).toHaveAttribute('stop-color', 'rgb(74,16,32)');
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('pjx:defaults')!).ramp)).toBe('ember');
    return warm;
  }));
  shots[0].forEach((v, k) => expect(Math.abs(v - shots[1][k]), `${shots}`).toBeLessThan(6));
});

test('Map colours: Ember from before 1.8.4 goes back to Rainbow once; chosen again, it stays', async ({ page }) => {
  await page.goto('/'); await page.evaluate(() => localStorage.setItem('pjx:defaults', JSON.stringify({ ramp: 'ember', backdrop: 30 })));
  const kept = () => page.evaluate(() => { const d = JSON.parse(localStorage.getItem('pjx:defaults')!); return [d.ramp, d.backdrop]; });
  await page.goto('/?a'); await expect.poll(kept).toEqual(['rainbow', 30]);
  await freshPreset(page); await openSettings(page, 'Map colours');
  await page.getByRole('radiogroup', { name: 'Map colours' }).getByRole('radio', { name: 'Ember' }).click(); await expect.poll(kept).toEqual(['ember', 30]);
  await page.goto('/?b'); await page.waitForFunction(() => !!(window as any).__pjx); expect(await kept()).toEqual(['ember', 30]);
});

test('Scene background: the slider makes the view darker or brighter, the pictures follow, it stays, and Use default goes back', async ({ page }) => {
  await freshPreset(page);
  const corner = () => page.evaluate(async () => { // looking away from everything
    const img = new Image(); img.src = (window as any).__pjx.app.vp.snapshot({ kind: 'persp', name: 'x', position: [0, 50, 50], target: [0, 100, 100], up: [0, 1, 0], zoom: 1, mode: 'coverage' }, 100, 100); await img.decode();
    const c = document.createElement('canvas'); c.width = c.height = 100; const g = c.getContext('2d')!; g.drawImage(img, 0, 0); return g.getImageData(50, 50, 1, 1).data[0];
  });
  expect(Math.abs(await corner() - 26)).toBeLessThan(3);
  await openSettings(page, 'Scene background');
  const slider = page.getByRole('slider', { name: 'Scene background' });
  await slider.fill('60'); expect(Math.abs(await corner() - 153)).toBeLessThan(3);
  await slider.fill('0'); expect(await corner()).toBeLessThan(3);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('pjx:defaults')!).backdrop)).toBe(0);
  await page.getByRole('button', { name: 'Use default' }).click(); await expect(slider).toHaveValue('10');
  expect(Math.abs(await corner() - 26)).toBeLessThan(3);
});

test('the grid keeps in sight on a black and on a white background', async ({ page }) => {
  await freshPreset(page); await openSettings(page, 'Scene background');
  const slider = page.getByRole('slider', { name: 'Scene background' });
  const line = () => page.evaluate(() => { let c: any; (window as any).__pjx.app.vp.scene.traverse((o: any) => { if (o.type === 'GridHelper') c = o.geometry.attributes.color; }); return Math.round(255 * (1.055 * c.getX(0) ** (1 / 2.4) - 0.055)); }); // the first line, as grey on screen
  expect(await line()).toBe(39);
  await slider.fill('0'); expect(await line()).toBe(39);
  await slider.fill('50'); expect(await line()).toBe(115);
  await slider.fill('100'); expect(await line()).toBe(216);
});

test('Floor grid: the squares and the whole grid take the size typed, in the chosen unit, and stay', async ({ page }) => {
  await freshPreset(page);
  const grid = () => page.evaluate(() => { const g = (window as any).__pjx.app.vp.scene.children.find((o: any) => o.type === 'GridHelper').geometry; g.computeBoundingBox(); return [g.boundingBox.max.x - g.boundingBox.min.x, g.attributes.position.count / 4 - 1]; });
  expect(await grid()).toEqual([60, 60]);
  await openSettings(page, 'Floor grid');
  const cell = page.getByLabel('Square size'), size = page.getByLabel('Total size');
  await expect(cell).toHaveValue('1');
  await cell.fill('0.5'); await cell.press('Enter'); await size.fill('20'); await size.press('Enter');
  expect(await grid()).toEqual([20, 40]); await expect(page.getByText('40 × 40 squares')).toBeVisible();
  await cell.fill('0'); await cell.press('Enter'); await expect(cell).toHaveValue('0.5'); expect(await grid()).toEqual([20, 40]);
  expect(await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('pjx:defaults')!); return [d.gridCell, d.gridSize]; })).toEqual([0.5, 20]);
});

test('beams are seen over a dark, a grey and a light background, and over the coverage colours', async ({ page }) => {
  const seen = async (clip: { x: number; y: number; width: number; height: number }) => { // how many points clearly change when Beams goes on
    const shot = async (on: boolean) => { await page.evaluate((on) => { const { app, RUN } = (window as any).__pjx; if (JSON.parse(localStorage.getItem('pjx:defaults')!).beams !== on) RUN.beams(); app.vp.invalidate(); }, on); await page.waitForTimeout(1000); return (await page.screenshot({ clip, scale: 'css' })).toString('base64'); };
    return page.evaluate(async (pngs) => {
      const [a, b] = await Promise.all(pngs.map(async (s) => { const i = new Image(); i.src = `data:image/png;base64,${s}`; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d')!; g.drawImage(i, 0, 0); return g.getImageData(0, 0, i.width, i.height).data; }));
      let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.max(...[0, 1, 2].map((k) => Math.abs(a[i + k] - b[i + k]))) > 50) n++; return n;
    }, [await shot(false), await shot(true)]);
  };
  await freshPreset(page);
  for (const backdrop of [10, 54, 90]) {
    await page.evaluate((backdrop) => localStorage.setItem('pjx:defaults', JSON.stringify({ ...JSON.parse(localStorage.getItem('pjx:defaults')!), backdrop, beams: false })), backdrop); await freshPreset(page);
    const [air, wall] = await page.evaluate(() => {
      const { app, THREE } = (window as any).__pjx, { vp } = app; app.actions.select([]);
      vp.orbit.object.position.set(9, 7, 17); vp.orbit.target.set(0, 1.5, 3); vp.orbit.update(); vp.camera.updateMatrixWorld(); vp.invalidate();
      const r = document.querySelector('.viewport canvas')!.getBoundingClientRect(), s = app.store.project.value.surfaces[0].position, p = app.store.project.value.projectors[1].position;
      const box = (v: number[], size: number) => { const q = new THREE.Vector3(...v).project(vp.camera); return { x: Math.round(r.x + (q.x + 1) / 2 * r.width - size / 2), y: Math.round(r.y + (1 - q.y) / 2 * r.height - size / 2), width: size, height: size }; };
      return [box(p.map((x: number, k: number) => x + (s[k] - x) * 0.25), 120), box([s[0] + 1.5, s[1], s[2]], 120)];
    });
    expect(await seen(air), `background ${backdrop} %`).toBeGreaterThan(60); expect(await seen(wall), `coverage, background ${backdrop} %`).toBeGreaterThan(60);
  }
});
