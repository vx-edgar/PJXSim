// The GPU colours must agree with the maths the stats and report use.
import { test, expect } from '@playwright/test';
import { freshPreset, viewportCentre, analysis } from './helpers';

test('brightness colour matches luxAt within 1 %', async ({ page }) => {
  await freshPreset(page);
  await analysis(page, 'Brightness');
  await page.locator('.legend').getByRole('button', { name: 'Scale' }).click();
  await page.locator('.legend').getByRole('combobox', { name: 'Colour steps' }).selectOption('0'); // smooth ramp for this check
  const c = await viewportCentre(page);
  await page.mouse.move(c.x, c.y);
  // The hover readout uses luxAt (CPU); its "Together" line, or the single projector's line, is the expected value.
  const readout = page.locator('.readout');
  await expect(readout).toBeVisible();
  const text = await readout.innerText();
  const lux = Number((text.match(/Together\s+(\d+) lx/) ?? text.match(/(\d+) lx/))![1]);
  expect(lux).toBeGreaterThan(0);
  // Squeeze the legend to ±1 % around it: inside the window the ramp shows a middle colour, outside it clamps to an end.
  const pixelAt = async (lo: number, hi: number) => {
    await page.getByLabel('Range low').fill(String(lo)); await page.getByLabel('Range low').press('Enter');
    await page.getByLabel('Range high').fill(String(hi)); await page.getByLabel('Range high').press('Enter');
    await page.mouse.move(c.x, c.y);
    await page.waitForTimeout(300);
    return page.evaluate(async ([x, y]) => {
      const cv = document.querySelector('.viewport canvas') as HTMLCanvasElement, r = cv.getBoundingClientRect();
      // a fresh frame: the WebGPU renderer does not keep its drawing buffer after the frame is shown
      const img = new Image(); img.src = (window as any).__pjx.app.vp.screenshot(); await img.decode();
      const s = document.createElement('canvas'); s.width = 1; s.height = 1;
      const g = s.getContext('2d')!; g.drawImage(img, ((x - r.left) / r.width) * cv.width, ((y - r.top) / r.height) * cv.height, 1, 1, 0, 0, 1, 1);
      return [...g.getImageData(0, 0, 1, 1).data.slice(0, 3)];
    }, [c.x, c.y]);
  };
  const [r, g, b] = await pixelAt(Math.round(lux * 0.99), Math.round(lux * 1.01));
  expect(g).toBeGreaterThan(r); // ramp middle is green: neither the blue low end nor the red high end
  expect(g).toBeGreaterThan(b);
  const [r2, , b2] = await pixelAt(Math.round(lux * 1.05), Math.round(lux * 1.1));
  expect(b2).toBeGreaterThan(r2); // 5 % above: clamps to the blue low end
});

test('ambient light leaves lux alone and weakens the contrast map', async ({ page }) => {
  await freshPreset(page);
  await analysis(page, 'Brightness');
  const c = await viewportCentre(page), legend = page.locator('.legend');
  // colour at the centre of the view, and the readout there
  const look = async () => {
    await page.mouse.move(c.x + 1, c.y); await page.mouse.move(c.x, c.y);
    await page.waitForTimeout(700);
    const text = await page.locator('.readout').innerText();
    const rgb = await page.evaluate(async ([x, y]) => {
      const cv = document.querySelector('.viewport canvas') as HTMLCanvasElement, r = cv.getBoundingClientRect();
      const img = new Image(); img.src = (window as any).__pjx.app.vp.screenshot(); await img.decode();
      const s = document.createElement('canvas'); s.width = 1; s.height = 1;
      const g = s.getContext('2d')!; g.drawImage(img, ((x - r.left) / r.width) * cv.width, ((y - r.top) / r.height) * cv.height, 1, 1, 0, 0, 1, 1);
      return [...g.getImageData(0, 0, 1, 1).data.slice(0, 3)].join();
    }, [c.x, c.y]);
    return { rgb, lux: text.match(/(\d+) lx/)?.[1], contrast: Number(text.match(/([\d.]+):1/)?.[1] ?? Infinity) };
  };
  const ambient = (name: string) => page.getByLabel('Ambient presets').selectOption({ label: name });
  const dark = await look(); await ambient('Retail / mall'); const mall = await look();
  expect(mall.lux).toBe(dark.lux); expect(mall.rgb).toBe(dark.rgb);
  await legend.getByRole('radio', { name: 'contrast' }).click();
  const mallMap = await look(); await ambient('Street at night'); const street = await look();
  expect(street.contrast).toBeGreaterThan(mallMap.contrast);
  expect(street.rgb).not.toBe(mallMap.rgb); // the map gets weaker in the brighter room
  await legend.getByRole('button', { name: 'Scale' }).click(); await expect(legend.getByLabel('Range high')).toHaveValue('16'); // a maximum of its own
  // Coverage: a white test picture fades towards the bare wall
  await page.evaluate(() => (window as any).__pjx.app.store.commit('x', (d: any) => { d.settings.ambient = 0; d.settings.mode = 'coverage'; for (const x of d.projectors) x.pattern = 'white'; }));
  const red = async () => Number((await look()).rgb.split(',')[0]);
  const clear = await red();
  await page.evaluate(() => (window as any).__pjx.app.store.commit('y', (d: any) => { d.settings.ambient = 5000; }));
  expect(await red()).toBeLessThan(clear - 20);
});

test('drag frame time with 16 projectors on a 200k-triangle mesh (logged)', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'timing logged once');
  await page.goto('/');
  await page.getByRole('button', { name: 'Empty project' }).click();
  await page.waitForFunction(() => !!(window as any).__pjx);
  const ms = await page.evaluate(async () => {
    const { app, THREE } = (window as any).__pjx;
    // 200k triangles: a 316 × 316 segment plane, saved as an OBJ asset the normal way.
    const geo = new THREE.PlaneGeometry(20, 10, 316, 316);
    const pos = geo.getAttribute('position'), idx = geo.getIndex();
    let obj = '';
    for (let i = 0; i < pos.count; i++) obj += `v ${pos.getX(i)} ${pos.getY(i) + 5} ${pos.getZ(i)}\n`;
    for (let i = 0; i < idx.count; i += 3) obj += `f ${idx.getX(i) + 1} ${idx.getX(i + 1) + 1} ${idx.getX(i + 2) + 1}\n`;
    await app.actions.importFiles([new File([obj], 'big.obj')]);
    for (let i = 0; i < 16; i++) app.actions.addProjector();
    const prj = app.store.project.value.projectors;
    const times: number[] = [];
    for (let f = 0; f < 30; f++) {
      const t0 = performance.now();
      app.store.commit('Move', (d: any) => { d.projectors[0].position[0] += 0.05; }, { merge: 'perf' });
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      times.push(performance.now() - t0);
    }
    return { triangles: idx.count / 3, projectors: prj.length, msPerFrame: times.slice(5).reduce((a, b) => a + b, 0) / 25 };
  });
  console.log('PERF', JSON.stringify(ms));
  test.info().annotations.push({ type: 'perf', description: JSON.stringify(ms) });
  expect(ms.projectors).toBe(16);
  expect(ms.triangles).toBeGreaterThan(190_000);
});

test('every legend folds to its title, and switching analysis opens it again', async ({ page }) => {
  await freshPreset(page);
  const legend = page.locator('.legend'), fold = legend.getByRole('button', { name: 'Fold legend' }), unfold = legend.getByRole('button', { name: 'Open legend' });
  for (const [mode, title, inside] of [['Coverage', 'Coverage', 'dimmer = less light'], ['Overlap', 'Overlap', '3+'], ['Cameras', 'What the cameras see', 'camera colour'], ['Pixels', 'Pixel size', 'Smaller is sharper'], ['Brightness', 'Brightness', 'contrast']] as const) {
    await analysis(page, mode);
    await expect(legend).toContainText(inside); // open, although the one before was left folded
    await fold.click();
    await expect(legend).toContainText(title); await expect(legend).not.toContainText(inside);
    await expect(unfold).toBeFocused();
  }
  await expect(legend).toContainText('estimate');
  await unfold.click(); await expect(legend).toContainText('contrast');
  // the five maps under Pixels keep their own arrow
  await analysis(page, 'Pixels');
  for (const kind of ['Stretch', 'Acuity']) { await legend.getByRole('radio', { name: kind }).click(); await fold.click(); await unfold.click(); await expect(legend.getByRole('radio', { name: kind })).toBeChecked(); }
});

test('stepped legend: bands with shares, a typed range spreads the scene over the steps', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'From a preset' }).click();
  await page.getByRole('button', { name: 'Create project' }).click();
  await analysis(page, 'Brightness');
  const rows = page.locator('.legend .bands li');
  await expect(rows).toHaveCount(9); // 8 steps, and what is above them
  await page.locator('.legend').getByRole('button', { name: 'Scale' }).click();
  await expect(page.locator('.legend .bands .pct').first()).toContainText('%');
  const lux = await page.evaluate(async () => (await (window as any).__pjx.computeStats()).stats.lux);
  await page.getByLabel('Range low').fill(lux.min.toFixed(1)); await page.getByLabel('Range low').press('Enter'); await page.getByLabel('Range high').fill(lux.max.toFixed(1)); await page.getByLabel('Range high').press('Enter');
  const shares = async () => (await page.locator('.legend .bands .pct').allInnerTexts()).filter((t) => parseFloat(t) > 0).length;
  await expect.poll(shares).toBeGreaterThan(1);
  await page.locator('.legend').getByRole('combobox', { name: 'Colour steps' }).selectOption('5');
  await expect(rows).toHaveCount(6);
  expect((await page.locator('.legend .bands .pct').allInnerTexts()).reduce((a, t) => a + parseFloat(t), 0)).toBeGreaterThan(96); // the rows are the whole lit surface
  await expect.poll(() => page.evaluate(() => (window as any).__pjx.app.vp.sync.steps())).toBe(5); // uniforms update on the next drawn frame
});

test('legend shares count only the surface the light lands on, not hidden faces right behind it', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Empty project' }).click();
  await page.waitForFunction(() => !!(window as any).__pjx);
  const area = await page.evaluate(async () => {
    const { app, computeStats } = (window as any).__pjx;
    app.actions.addSurface('wall'); app.actions.addSurface('wall');
    app.store.commit('Walls', (d: any) => { d.surfaces[1].position = [0, 0, -0.1]; }); // a second skin 10 cm behind, like a wall's inner face
    app.actions.addProjector();
    app.store.commit('Place', (d: any) => { Object.assign(d.projectors[0], { position: [0, 2, 6], pan: 0, tilt: 0, throwRatio: 1.5 }); }); // a 4 × 2.5 m image on the wall
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const s = (await computeStats()).stats;
    return s.lit.reduce((a: number, x: any) => a + x.area, 0);
  });
  expect(area).toBeGreaterThan(8.5);
  expect(area).toBeLessThan(11.5);
});

test('Brightness: the person sets the maximum, it never fits itself; nits follow lux, contrast has its own', async ({ page }) => {
  await freshPreset(page);
  await analysis(page, 'Brightness');
  const legend = page.locator('.legend'), high = page.getByLabel('Range high'), unit = (u: string) => legend.getByRole('radio', { name: u }).click();
  await legend.getByRole('button', { name: 'Scale' }).click();
  await expect(legend.getByRole('button', { name: 'Auto', exact: true })).toHaveCount(0); await expect(legend.getByRole('button', { name: 'Fit', exact: true })).toHaveCount(0);
  await expect(high).toHaveValue('500');
  await page.evaluate(() => (window as any).__pjx.app.store.commit('Brighter', (d: any) => d.projectors.forEach((p: any) => { p.lumens *= 3; })));
  await expect(legend.locator('.over .pct')).toContainText('%'); await page.waitForTimeout(1000);
  await expect(high).toHaveValue('500');
  const drawn = () => page.evaluate(() => (window as any).__pjx.app.vp.sync.range().join());
  await high.fill('1000'); await high.press('Enter'); await expect.poll(drawn).toBe('0,1000');
  await unit('nits'); await expect(high).toHaveValue('318'); await high.fill('159.155'); await high.press('Enter');
  await unit('contrast'); await expect(high).toHaveValue('16'); await expect.poll(drawn).toBe('0,16');
  await unit('nits'); await expect(high).toHaveValue('159'); await unit('lux'); await expect(high).toHaveValue('500');
  await legend.getByRole('button', { name: 'Disclaimer' }).click(); await expect(page.getByRole('dialog', { name: 'Disclaimer' })).toContainText('not a site measurement');
  await page.keyboard.press('Escape'); await expect(page.getByRole('dialog', { name: 'Disclaimer' })).toHaveCount(0);
});

test('one projector on a flat wall, panned by a tenth of a degree: one even colour', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Empty project' }).click();
  await page.waitForFunction(() => !!(window as any).__pjx);
  await page.evaluate(() => {
    const { app } = (window as any).__pjx; app.actions.addSurface('wall'); app.actions.addProjector();
    app.store.commit('Place', (d: any) => { Object.assign(d.projectors[0], { position: [0, 2, 6], pan: 0.1 * Math.PI / 180, tilt: 0, throwRatio: 1.5, lumens: 3000 }); });
  });
  await analysis(page, 'Brightness');
  const shares = async () => (await page.locator('.legend .bands .pct').allInnerTexts()).map(parseFloat);
  await expect.poll(async () => Math.max(...await shares())).toBeGreaterThan(98);
});

test('Pixels: the range follows the lit surfaces on its own (Auto), until a value is typed', async ({ page }) => {
  await freshPreset(page);
  await analysis(page, 'Pixels');
  const auto = page.locator('.legend').getByRole('button', { name: 'Auto', exact: true });
  await expect(auto).toHaveAttribute('aria-pressed', 'true');
  const range = async () => [+(await page.getByLabel('Range low').inputValue()), +(await page.getByLabel('Range high').inputValue())];
  await expect.poll(async () => (await range()).join()).not.toBe('0,6'); // fitted, not the stored default
  const [lo, hi] = await range(), stats = await page.evaluate(async () => (await (window as any).__pjx.computeStats()).stats.pixelMm);
  expect(lo).toBeLessThanOrEqual(stats.avg); expect(hi).toBeGreaterThanOrEqual(stats.avg);
  // the map is drawn again with the new range by itself, not at the next move of the mouse
  await expect.poll(() => page.evaluate(() => (window as any).__pjx.app.vp.sync.range().join())).toBe([lo, hi].join());
  // typing a value turns Auto off and keeps it
  await page.getByLabel('Range high').fill('9'); await page.getByLabel('Range high').press('Enter');
  await expect(auto).toHaveAttribute('aria-pressed', 'false');
  expect((await range())[1]).toBe(9);
});

test("a projector's case blocks another projector's light (shadow on the wall), never its own", async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Empty project' }).click();
  await page.waitForFunction(() => !!(window as any).__pjx);
  const shadow = (front: boolean) => page.evaluate(async (front) => {
    const { app, computeStats } = (window as any).__pjx;
    app.store.commit('Place', (d: any) => {
      Object.assign(d.projectors[0], { position: [0, 2, 6], pan: 0, tilt: 0, throwRatio: 1.5 });
      // the second one points up, so it lights nothing; it hangs in the first one's beam, or off to the side
      Object.assign(d.projectors[1], { position: front ? [0, 2, 3] : [8, 2, 3], pan: 0, tilt: 1.4, throwRatio: 1.5 });
    });
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return (await computeStats()).stats.shadowPct;
  }, front);
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.addSurface('wall'); app.actions.addProjector(); app.actions.addProjector(); });
  expect(await shadow(false)).toBeLessThan(0.5); // its own case doesn't shadow the first projector
  expect(await shadow(true)).toBeGreaterThan(1); // the case in the beam leaves a shadow
});

test("a projector's real case and lens (from the library) cast a shadow too", async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Empty project' }).click();
  await page.waitForFunction(() => !!(window as any).__pjx);
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.addSurface('wall'); app.actions.addProjector(); app.actions.addProjector(); });
  const shadow = (front: boolean) => page.evaluate(async (front) => {
    const { app, computeStats } = (window as any).__pjx;
    app.store.commit('Place', (d: any) => {
      Object.assign(d.projectors[0], { position: [0, 2, 6], pan: 0, tilt: 0, throwRatio: 1.5 });
      Object.assign(d.projectors[1], { position: front ? [0, 2, 3] : [8, 2, 3], pan: 0, tilt: 1.4, throwRatio: 1.5, body: [0, -0.02, 0.59],
        hardware: { body: { width: 0.6, height: 0.35, depth: 0.78, feet: 0.03, mountX: 0, mountY: 0.2, frontCuts: [0.05, 0.05, 0, 0] },
          lens: { barrel: [[0.18, 0.2]] }, fit: { protrusion: 0.2, nodal: 0 } } });
    });
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return (await computeStats()).stats.shadowPct;
  }, front);
  expect(await shadow(false)).toBeLessThan(0.5);
  expect(await shadow(true)).toBeGreaterThan(1);
});

test('a video on a surface has the same colour as an image of it', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => (window as any).__pjx);
  const seen = await page.evaluate(async () => {
    const { app, overlay } = (window as any).__pjx, { store, vp } = app;
    overlay.value = null;
    const c = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }), x = c.getContext('2d')!;
    const paint = () => { x.fillStyle = 'rgb(120,40,160)'; x.fillRect(0, 0, 64, 64); };
    paint();
    const png = c.toDataURL('image/png').split(',')[1];
    const rec = new MediaRecorder(c.captureStream(30), { mimeType: 'video/webm' }), parts: Blob[] = [];
    rec.ondataavailable = (e) => parts.push(e.data);
    const done = new Promise((r) => { rec.onstop = r; });
    rec.start(); const t = setInterval(paint, 30);
    await new Promise((r) => setTimeout(r, 1000)); rec.stop(); clearInterval(t); await done;
    await new Promise<void>((r, no) => { const q = indexedDB.open('keyval-store'); q.onupgradeneeded = () => q.result.createObjectStore('keyval'); q.onerror = no;
      q.onsuccess = () => { const tx = q.result.transaction('keyval', 'readwrite'); tx.objectStore('keyval').put(new Blob(parts, { type: 'video/webm' }), 'pjx:video:v.webm'); tx.oncomplete = () => r(); }; });
    app.actions.addSurface('wall'); app.actions.addProjector();
    const show = (content: object) => store.commit('content', (d: any) => {
      const s = d.surfaces[0], p = d.projectors[0];
      Object.assign(s, { position: [0, 0, 0], rotation: [0, 0, 0], params: { width: 4, height: 3 } }); delete s.image; delete s.video; Object.assign(s, content);
      Object.assign(p, { position: [0, 1.5, 6], pan: 0, tilt: 0, roll: 0, shiftH: 0, shiftV: 0, throwRatio: 1.5, pattern: 'surface' });
      d.assets.i1 = { format: 'image/png', fileName: 'i.png', data: png };
    });
    const pixel = async () => {
      vp.applyView({ kind: 'persp', position: [0.5, 1.9, 1.2], target: [0.5, 1.9, 0], up: [0, 1, 0], zoom: 1 });
      await new Promise((r) => setTimeout(r, 1500));
      const im = new Image(); im.src = vp.screenshot(); await im.decode();
      const k = Object.assign(document.createElement('canvas'), { width: im.width, height: im.height }), g = k.getContext('2d')!; g.drawImage(im, 0, 0);
      return [...g.getImageData(im.width / 2, im.height / 2, 1, 1).data];
    };
    show({ image: 'i1' }); const image = await pixel();
    show({ video: { name: 'v.webm' } }); const video = await pixel();
    return { image, video };
  });
  expect(seen.image[2], JSON.stringify(seen)).toBeGreaterThan(100); // the content is really on the wall
  for (const i of [0, 1, 2]) expect(Math.abs(seen.video[i] - seen.image[i]), JSON.stringify(seen)).toBeLessThanOrEqual(6);
});

test('the stretch map, its share and the readout agree on a wall 60 degrees off square', async ({ page }) => {
  await freshPreset(page);
  await page.evaluate(() => (window as any).__pjx.app.store.commit('x', (d: any) => { d.projectors = d.projectors.slice(0, 1); d.settings.mode = 'pixels'; }));
  await page.getByRole('radio', { name: 'Stretch' }).click();
  const c = await viewportCentre(page), legend = page.getByRole('group', { name: 'Pixel stretch scale' });
  // turns the wall under the projector, then reads the readout and the colour at the centre of the picture
  const at = async (degrees: number) => {
    await page.evaluate((a) => { const { app } = (window as any).__pjx; app.store.commit('turn', (d: any) => {
      const s = d.surfaces[0], q = d.projectors[0]; Object.assign(q, { pan: 0, tilt: 0, roll: 0, shiftH: 0, shiftV: 0, position: [s.position[0], s.position[1] + 1.5, s.position[2] + 8] }); s.rotation = [0, (a * Math.PI) / 180, 0]; }); app.vp.setView('front'); }, degrees);
    await page.waitForTimeout(900);
    await page.mouse.move(c.x + 3, c.y); await page.mouse.move(c.x, c.y); await page.waitForTimeout(400);
    const stretch = Number((await page.locator('.readout').innerText()).match(/Stretch\s*([\d.]+)/)![1]);
    const [r, g] = await page.evaluate(async ([x, y]) => {
      const cv = document.querySelector('.viewport canvas') as HTMLCanvasElement, b = cv.getBoundingClientRect();
      const img = new Image(); img.src = (window as any).__pjx.app.vp.screenshot(); await img.decode();
      const s = document.createElement('canvas'); s.width = s.height = 1;
      const k = s.getContext('2d')!; k.drawImage(img, ((x - b.left) / b.width) * cv.width, ((y - b.top) / b.height) * cv.height, 1, 1, 0, 0, 1, 1);
      return [...k.getImageData(0, 0, 1, 1).data];
    }, [c.x + 1, c.y + 1]);
    return { stretch, colour: g > r * 1.3 ? 'green' : g > r * 0.3 ? 'between' : 'red' };
  };
  const flat = await at(0), some = await at(55), steep = await at(65);
  expect(flat.stretch).toBeLessThan(1.1); expect(flat.colour).toBe('green');
  expect(some.stretch).toBeGreaterThan(1.6); expect(some.stretch).toBeLessThan(1.9); expect(some.colour).toBe('between');
  expect(steep.stretch).toBeGreaterThan(2.1); expect(steep.colour).toBe('red');
  await expect(legend).toContainText('%');
  await expect(page.locator('.stats')).toContainText('Pixel stretch');
  for (const kind of ['Size', 'Density']) { await page.locator('.legend').getByRole('radio', { name: kind }).click(); await expect(page.locator('.legend .ramp')).toBeVisible(); await expect(page.locator('.legend .bands')).toHaveCount(0); }
});

test('the sharpness map, the readout, the legend and the focus field follow the lens figures', async ({ page }) => {
  await freshPreset(page);
  const set = (lens: string, focus?: number) => page.evaluate(([lens, focus]) => { // a long lens square on the wall, 8 m away
    const { app, findModel } = (window as any).__pjx, m = findModel(lens ? 'panasonic-pt-mz20kl' : 'none'), l = m?.lenses.find((x: any) => x.name === lens);
    app.store.commit('x', (d: any) => { d.projectors = d.projectors.slice(0, 1); const s = d.surfaces[0], q = d.projectors[0]; d.settings.mode = 'pixels'; d.settings.pixelUnit = 'sharp'; delete q.pattern; delete q.aimLock;
      Object.assign(q, { pan: 0, tilt: 0, roll: 0, shiftH: 0, shiftV: 0, position: [s.position[0], s.position[1] + 1.5, s.position[2] + 8], focus, ref: { modelId: m?.id ?? null, lensId: l?.id ?? null } });
      if (l) Object.assign(q, { throwRatio: l.throwMin, resX: m.resX, resY: m.resY, limits: { ...q.limits, throwMin: l.throwMin, throwMax: l.throwMax } }); });
    app.vp.setView('front'); return app.store.project.value.projectors[0].id;
  }, [lens, focus] as [string, number | undefined]);
  const c = await viewportCentre(page), legend = page.getByRole('group', { name: 'Sharpness scale' });
  const look = async () => {
    await page.waitForTimeout(900);
    await page.mouse.move(c.x + 3, c.y); await page.mouse.move(c.x, c.y); await page.waitForTimeout(400);
    const text = await page.locator('.readout').innerText();
    const rgb = await page.evaluate(async ([x, y]) => {
      const cv = document.querySelector('.viewport canvas') as HTMLCanvasElement, b = cv.getBoundingClientRect();
      const img = new Image(); img.src = (window as any).__pjx.app.vp.screenshot(); await img.decode();
      const s = document.createElement('canvas'); s.width = s.height = 1;
      const k = s.getContext('2d')!; k.drawImage(img, ((x - b.left) / b.width) * cv.width, ((y - b.top) / b.height) * cv.height, 1, 1, 0, 0, 1, 1);
      return [...k.getImageData(0, 0, 1, 1).data];
    }, [c.x + 14, c.y + 14]);
    return { pct: Number(text.match(/Sharpness\s*(\d+) %/)?.[1]), text, r: rgb[0], g: rgb[1], b: rgb[2] };
  };
  const id = await set('ET-EMT750');
  const auto = await look();
  expect(auto.pct).toBe(100); expect(auto.g).toBeGreaterThan(auto.r * 2); // on the image centre: green
  await expect(legend).toContainText('Average 100 %');
  await set('ET-EMT750', 7.2);
  const half = await look(); // a little in front of the wall: between green and red
  expect(half.pct).toBeGreaterThan(20); expect(half.pct).toBeLessThan(80); expect(half.r).toBeGreaterThan(110); expect(half.g).toBeGreaterThan(90);
  await set('ET-EMT750', 4);
  const off = await look();
  expect(off.pct).toBe(0); expect(off.r).toBeGreaterThan(off.g * 2); // red
  // the inspector: back to the image centre by its tick, then a typed distance
  await page.evaluate((i) => (window as any).__pjx.app.actions.select([i]), id);
  const tick = page.getByRole('checkbox', { name: 'Focus on the image centre' });
  await expect(tick).not.toBeChecked(); await expect(page.getByText(/Sharp \(70 % or better\) from/)).toBeVisible();
  await tick.click(); await expect(tick).toBeChecked();
  expect(await page.evaluate(() => (window as any).__pjx.app.store.project.value.projectors[0].focus ?? null)).toBeNull();
  const field = page.getByLabel('Focus distance'); await field.fill('6.5'); await field.press('Enter');
  expect(await page.evaluate(() => (window as any).__pjx.app.store.project.value.projectors[0].focus)).toBe(6.5);
  await set(''); // a lens nobody published figures for: said so, never guessed
  const none = await look();
  expect(none.text).toContain('no lens figures'); expect(Math.abs(none.r - none.g)).toBeLessThan(12);
  await expect(legend).toContainText('no lens figures from the maker');
});

test('behind the tab of a report the figures wait for no timer, and stay the same', async ({ page }) => {
  await freshPreset(page);
  const [seen, hidden, waits, node] = await page.evaluate(async () => {
    const { app, computeStats } = (window as any).__pjx, r = app.vp.renderer, ids = app.store.project.value.surfaces.map((s: any) => s.id), read = r.readRenderTargetPixelsAsync; let waits = 0;
    const figures = async () => { const { lit, ...s } = (await computeStats(ids)).stats; return { ...s, points: lit.length }; };
    const seen = await figures();
    app.store.commit('same again', (d: any) => { d.name += ' 2'; }); // else the first answer is given again
    r.readRenderTargetPixelsAsync = (...a: any[]) => { waits++; return read.apply(r, a); };
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    return [seen, await figures(), waits, !!r.isWebGPURenderer] as const;
  });
  expect(seen.points).toBeGreaterThan(0); expect(hidden).toEqual(seen);
  if (!node) expect(waits).toBe(0); // the async read waits on a timer, and a hidden tab's run once a second
});

test("the report's table: every surface has the figures it has by itself, and the light is drawn once for all", async ({ page }) => {
  await freshPreset(page);
  const [table, alone, reads, projectors, node, way] = await page.evaluate(async () => {
    const { app, computeStats, eachSurface } = (window as any).__pjx, r = app.vp.renderer, read = r.readRenderTargetPixelsAsync;
    app.actions.addSurface('scaffold-tower');
    app.store.commit('six walls', (d: any) => { const w = d.surfaces.find((s: any) => s.kind !== 'scaffold-tower'); for (let i = 0; i < 5; i++) { const s = JSON.parse(JSON.stringify(w)); s.id = `w${i}`; s.position[0] += i - 2; s.position[2] -= 0.3 * (i + 1); if (i === 1) s.gain = 0.5; if (i === 2) s.through = 0.6; d.surfaces.push(s); } });
    await app.vp.sync.whenLoaded();
    const ids = app.store.project.value.surfaces.filter((s: any) => s.kind !== 'scaffold-tower').map((s: any) => s.id), of = ({ lit, ...s }: any) => ({ ...s, points: lit.length }); let reads = 0, steps = 0;
    r.readRenderTargetPixelsAsync = (...a: any[]) => { reads++; return read.apply(r, a); };
    const all = await eachSurface(ids, async () => { steps++; }), once = reads;
    const alone = []; for (const id of ids) alone.push(of((await computeStats([id])).stats));
    // "is something between" against the ray that looks for the nearest thing
    const between = app.vp.sync.between(), way = [0, 0]; let seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 400; i++) {
      const a = [rnd() * 12 - 6, rnd() * 5, rnd() * 12 - 6], b = [rnd() * 12 - 6, rnd() * 5, rnd() * 12 - 6], d = b.map((x, k) => x - a[k]), hit = app.vp.probe(a, d), blocked = !!hit && hit.distance < Math.hypot(...d) - 0.02;
      if (between(a, b, 0.02) !== blocked) way[0]++; if (blocked) way[1]++;
    }
    return [ids.map((id: string) => of(all.get(id))), alone, once, steps === ids.length && app.actions.litProjectors().length, !!r.isWebGPURenderer, way] as const;
  });
  expect(table.length).toBe(6); expect(table.some((s: any) => s.points > 0 && s.shadowPct > 0)).toBe(true); expect(table).toEqual(alone);
  expect(way[0]).toBe(0); expect(way[1]).toBeGreaterThan(10);
  if (!node) expect(reads).toBeLessThan((projectors as number) * 6 * 3); // 7 for each projector, and some for the panel; surface by surface it was 5 for each projector and surface
});

test('above the maximum of the scale: dots in the map, and a row of their own in the legend', async ({ page }) => {
  await freshPreset(page);
  await analysis(page, 'Brightness');
  const legend = page.locator('.legend'), over = legend.locator('.over');
  await legend.getByRole('button', { name: 'Scale' }).click();
  const c = await viewportCentre(page), max = async (v: number) => { await page.getByLabel('Range high').fill(String(v)); await page.getByLabel('Range high').press('Enter'); await page.waitForTimeout(400); };
  // the lightness of a patch of the lit wall: even without dots, white points among the colour with them
  const spread = () => page.evaluate(async ([x, y]) => {
    const cv = document.querySelector('.viewport canvas') as HTMLCanvasElement, r = cv.getBoundingClientRect(), img = new Image(); img.src = (window as any).__pjx.app.vp.screenshot(); await img.decode();
    const s = Object.assign(document.createElement('canvas'), { width: 24, height: 24 }), g = s.getContext('2d')!; g.drawImage(img, Math.round(((x - r.left) / r.width) * cv.width), Math.round(((y - r.top) / r.height) * cv.height), 24, 24, 0, 0, 24, 24); // whole pixels: a dot is hardly more than one
    const d = g.getImageData(0, 0, 24, 24).data, green = Array.from({ length: 576 }, (_, i) => d[4 * i + 1]); return Math.max(...green) - Math.min(...green);
  }, [c.x + 30, c.y + 30]);
  await max(1e6); expect(await spread()).toBeLessThan(40); await expect(over).toContainText('0 %');
  await max(1); await expect(over).toContainText('> 1'); await expect(over).toContainText('100 %'); expect(await spread()).toBeGreaterThan(120);
  await legend.getByRole('radio', { name: 'contrast' }).click(); await expect(over).toContainText('> 16:1');
  await analysis(page, 'Pixels'); await expect(over).toContainText('>'); // a smooth scale says it below
});
