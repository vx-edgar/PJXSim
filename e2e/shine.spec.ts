// A silver or metallic surface seen from a seat: brighter where it mirrors a projector, dimmer beside it, so a blend no longer matches. Other views keep the gain from straight in front.
import { test, expect, type Page } from '@playwright/test';
import { freshPreset } from './helpers';

// two projectors side by side, blended over one 12 m wall; seats at the left, in the middle and at the right
const stage = (page: Page) => page.evaluate(() => {
  const a = (window as any).__pjx.app;
  a.store.commit('silver wall', (d: any) => {
    const w = d.surfaces[0], p = d.projectors[0]; delete p.aimLock;
    d.surfaces = [{ ...w, position: [0, 0, 0], rotation: [0, 0, 0], params: { ...w.params, width: 12, height: 4 } }];
    const at = (id: string, x: number) => ({ ...structuredClone(p), id, name: id, position: [x, 2, 9], pan: 0, tilt: 0, roll: 0, shiftH: 0, shiftV: 0, throwRatio: 1.3, pattern: 'white' });
    d.projectors = [at('L', -2.7), at('R', 2.7)];
    d.seats = [['left', -5], ['mid', 0], ['right', 5]].map(([id, x]) => ({ id, name: `Seat ${id}`, position: [x, 0, 9], eyeHeight: 1.6 }));
    d.settings.blend = true; d.settings.autoRange = false; d.settings.ranges.brightness = [0, 500 * Math.PI]; d.settings.steps = 0; d.settings.ambient = 0;
  });
  a.actions.select([]);
});
const material = (page: Page, gain: number, fabric?: string) => page.evaluate(([gain, fabric]) => (window as any).__pjx.app.store.commit('m', (d: any) => { d.surfaces[0].gain = gain; d.surfaces[0].fabric = fabric; }), [gain, fabric] as const);
// brightness of the picture under the left and the right image centre (the + itself is drawn in red)
const look = (page: Page, from: string | null, mode: string, unit?: string) => page.evaluate(async ([from, mode, unit]) => {
  const { app } = (window as any).__pjx, img = new Image(), x = from === 'left' ? -5 : from === 'right' ? 5 : 0;
  const view = from ? { kind: 'seat', seatId: from, position: [x, 1.6, 9], target: [0, 2, 0] } : { kind: 'persp', position: [0, 1.6, 9], target: [0, 2, 0] };
  img.src = app.vp.snapshot({ ...view, name: 'x', up: [0, 1, 0], zoom: 1, mode }, 600, 400, unit); await img.decode();
  const c = document.createElement('canvas'); c.width = 600; c.height = 400; const g = c.getContext('2d')!; g.drawImage(img, 0, 0);
  const cam = app.vp.shotCamera.clone(); cam.aspect = 1.5; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
  const of = (wx: number) => { const v = cam.position.clone().set(wx, 1.2, 0).project(cam), d = g.getImageData((v.x + 1) * 300 - 4, (1 - v.y) * 200 - 4, 8, 8).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return s / (d.length / 4); };
  return { l: of(-2.7), r: of(2.7) };
}, [from, mode, unit] as const);

for (const renderer of ['webgl', 'webgpu']) test(`a silver wall changes with the seat, a matte one doesn't (${renderer})`, async ({ browser }, info) => {
  test.skip(info.project.name !== 'chromium', 'picks its own renderer');
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage(), errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript((r) => { localStorage.setItem('pjx:forceWebGL', '1'); localStorage.setItem('pjx:defaults', JSON.stringify({ renderer: r })); }, renderer);
  await freshPreset(page); await stage(page);
  await material(page, 1, 'Matte white screen'); await page.waitForTimeout(400);
  const matte = await look(page, 'left', 'coverage'), even = await look(page, 'left', 'brightness', 'nits');
  expect(Math.abs(even.l - even.r)).toBeLessThan(12); expect(Math.abs(matte.l - matte.r)).toBeLessThan(12);
  await material(page, 2.4, 'Silver cinema screen'); await page.waitForTimeout(400);
  const left = await look(page, 'left', 'coverage'), right = await look(page, 'right', 'coverage'), straight = await look(page, null, 'coverage');
  expect(left.l).toBeGreaterThan(left.r * 1.15); expect(right.r).toBeGreaterThan(right.l * 1.15); // the image nearest the seat is the bright one
  expect(Math.abs(straight.l - straight.r)).toBeLessThan(12);
  const lux = await look(page, 'left', 'brightness', 'lux'), nits = await look(page, 'left', 'brightness', 'nits');
  expect(Math.abs(lux.l - lux.r)).toBeLessThan(12); expect(Math.abs(nits.l - nits.r)).toBeGreaterThan(25);
  expect(errors.filter((e) => /shader|WebGL|GL_|TSL/i.test(e))).toEqual([]);
});

test('the hover box gives the gain from the seat, and the inspector the half-gain angle', async ({ page }) => {
  await freshPreset(page); await stage(page); await material(page, 2.4, 'Silver cinema screen');
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.select([app.store.project.value.surfaces[0].id]); });
  const box = page.locator('.inspector'), half = box.getByLabel(/^Half-gain angle/), gain = box.getByLabel('Gain', { exact: true });
  await expect(half).toHaveValue('24');
  await gain.fill('1.8'); await gain.press('Enter'); await expect(half).toHaveValue('24'); // a typed gain keeps the angle
  await page.evaluate(() => (window as any).__pjx.app.vp.setView({ seat: 'left' }));
  const pad = (await page.locator('.viewport').first().boundingBox())!;
  await page.mouse.move(pad.x + pad.width / 2, pad.y + pad.height / 2); await page.mouse.move(pad.x + pad.width / 2 + 5, pad.y + pad.height / 2);
  await expect(page.locator('.readout')).toContainText('Gain from this seat');
  await half.fill('0'); await half.press('Enter');
  await page.mouse.move(pad.x + pad.width / 2, pad.y + pad.height / 2);
  await expect(page.locator('.readout')).not.toContainText('from this seat');
});
