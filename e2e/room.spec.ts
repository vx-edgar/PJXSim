// Room sizes, a door that opens its wall, walls that take no light, motorized screens, and imported models' own UV maps.
import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

async function empty(page: Page) {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?debug');
  await page.getByRole('button', { name: 'Empty project' }).click();
  await page.waitForFunction(() => !!(window as any).__pjx);
  return errors;
}
const type = async (page: Page, name: string, v: string) => { const f = page.locator('.inspector').getByLabel(new RegExp(`^${name}( m)?$`)).first(); await f.fill(v); await f.press('Enter'); };
const project = (page: Page) => page.evaluate(() => (window as any).__pjx.app.store.project.value);
const stats = (page: Page) => page.evaluate(async () => { const { app } = (window as any).__pjx; app.actions.select([]); await new Promise((r) => setTimeout(r, 1500)); for (let i = 0; i < 200 && (document.querySelector('.stats .updating') || !document.querySelector('.stats .meter-value')); i++) await new Promise((r) => setTimeout(r, 100)); return Number(document.querySelector('.stats .meter-value')?.textContent?.replace('%', '')); });
const noHelp = (page: Page) => page.evaluate(() => { const { controlName, helpFor } = (window as any).__pjx;
  return [...document.querySelectorAll('.inspector :is(button,select,input,label.f,label.check), .library :is(button,summary)')].filter((e) => e.getClientRects().length && !helpFor(e)?.known).map((e) => { const n = controlName(e); return `${n.group} › ${n.name}`; }); });

test('a room from the Library: sizes, a door in its wall, and a wall that takes no light', async ({ page }) => {
  const errors = await empty(page);
  await page.getByRole('tab', { name: 'Library' }).click();
  const lib = page.locator('.library');
  await lib.getByRole('tab', { name: 'Surfaces' }).click();
  await lib.getByRole('button', { name: /^Room/ }).click();
  await type(page, 'Length', '14'); await type(page, 'Depth', '8'); await type(page, 'Wall height', '5');
  let p = await project(page);
  expect(p.nodes[0].room).toEqual({ width: 14, depth: 8, height: 5 });
  expect(p.surfaces.find((s: any) => s.roomPart === 'right')).toMatchObject({ position: [7, 0, 0], params: { width: 8, height: 5 } });
  expect(await noHelp(page)).toEqual([]);

  // a projector on the back wall lights it; unticked, the wall no longer counts and is drawn plain
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.addProjector();
    app.store.commit('Place', (d: any) => { Object.assign(d.projectors[0], { position: [0, 2, 3.5], pan: 0, tilt: 0, throwRatio: 0.8 }); }); });
  const lit = await stats(page);
  expect(lit).toBeGreaterThan(10);
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.select([app.store.project.value.nodes[0].id]); });
  await page.locator('.inspector').getByRole('checkbox', { name: 'Back wall' }).uncheck();
  p = await project(page);
  expect(p.surfaces.find((s: any) => s.roomPart === 'back').noLight).toBe(true);
  expect(await stats(page)).toBeLessThan(lit / 2);

  // the door is a tick in the room: in the front wall at first, then moved to the right wall; light passes through its opening
  await expect(lib.getByRole('button', { name: /^Door/ })).toHaveCount(0);
  const right = p.surfaces.find((s: any) => s.roomPart === 'right').id, insp = page.locator('.inspector');
  await page.evaluate((id) => (window as any).__pjx.app.actions.select([id]), p.nodes[0].id);
  await insp.getByRole('checkbox', { name: 'Door', exact: true }).check();
  await expect(insp.getByLabel('In wall')).toHaveValue(p.surfaces.find((s: any) => s.roomPart === 'front').id);
  await insp.getByLabel('In wall').selectOption(right);
  await expect(insp.getByLabel(/^Open by/)).toHaveValue('45');
  expect(await noHelp(page)).toEqual([]);
  const ray = () => page.evaluate(() => (window as any).__pjx.app.vp.sync.probe([0, 1, 0.3], [1, 0, 0])?.point[0] ?? null);
  expect(await ray()).toBeNull(); // the ray goes out through the doorway, past the leaf's open side
  await type(page, "From the wall's middle", '2.5');
  expect(await ray()).toBeCloseTo(7, 3); // the wall closed behind it
  await type(page, "From the wall's middle", '0');
  await insp.getByRole('checkbox', { name: 'Door', exact: true }).uncheck();
  expect(await ray()).toBeCloseTo(7, 3); // no door: a whole wall
  await insp.getByRole('checkbox', { name: 'Door', exact: true }).check();
  expect(await ray()).toBeNull();
  await type(page, 'Length', '10');
  expect((await project(page)).surfaces.find((s: any) => s.kind === 'door').position[0]).toBeCloseTo(5, 5);
  expect(errors).toEqual([]);
});

test('a motorized screen at a catalogue size: only its white area counts as lit', async ({ page }) => {
  const errors = await empty(page);
  await page.getByRole('tab', { name: 'Library' }).click();
  const lib = page.locator('.library');
  await lib.getByRole('tab', { name: 'Surfaces' }).click();
  await lib.getByText('Projecta Elpro Concept').click();
  expect(await noHelp(page)).toEqual([]);
  await lib.getByRole('button', { name: '300 × 191 cm' }).click();
  expect(await noHelp(page)).toEqual([]);
  let s = (await project(page)).surfaces[0];
  expect(s.params).toMatchObject({ width: 2.9, height: 1.81, caseLength: 3.131 });
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.addProjector();
    app.store.commit('Place', (d: any) => { Object.assign(d.projectors[0], { position: [0, 2, 8], pan: 0, tilt: 0, throwRatio: 1 }); }); });
  expect(await stats(page)).toBe(100); // the border and case are not counted as unlit area
  await page.evaluate(() => { const { app } = (window as any).__pjx; app.actions.select([app.store.project.value.surfaces[0].id]); });
  await page.locator('.inspector').getByLabel('Screen size').selectOption('Projecta Elpro Large Electrol 500x316');
  s = (await project(page)).surfaces[0];
  expect(s.params).toMatchObject({ width: 4.9, height: 3.06 });
  expect(errors).toEqual([]);
});

// Two 1 × 1 m quads side by side, facing the viewer. A maps to the picture's top right quarter; B to its bottom left, one tile over.
const QUADS = [{ name: 'A', x: -1, u: 0.5, v: 0.5 }, { name: 'B', x: 0, u: 1, v: 0 }];
const corners = (q: typeof QUADS[0]) => [[0, 0], [1, 0], [1, 1], [0, 1]].map(([a, b]) => ({ p: [q.x + a, b, 0], uv: [q.u + a / 2, q.v + b / 2] }));
const files: Record<string, string> = {
  obj: QUADS.map((q, k) => `o ${q.name}\n` + corners(q).map((c) => `v ${c.p.join(' ')}\nvt ${c.uv.join(' ')}\n`).join('') + `vn 0 0 1\nf ${[1, 2, 3, 4].map((i) => `${i + 4 * k}/${i + 4 * k}/${k + 1}`).join(' ')}\n`).join(''),
  dae: `<?xml version="1.0"?><COLLADA xmlns="http://www.collada.org/2005/11/COLLADASchema" version="1.4.1"><asset><unit meter="1" name="meter"/><up_axis>Y_UP</up_axis></asset><library_geometries>${QUADS.map((q) => { const c = corners(q);
    const src = (id: string, a: number[], n: number, names: string) => `<source id="${q.name}${id}"><float_array id="${q.name}${id}a" count="${a.length}">${a.join(' ')}</float_array><technique_common><accessor source="#${q.name}${id}a" count="${a.length / n}" stride="${n}">${[...names].map((x) => `<param name="${x}" type="float"/>`).join('')}</accessor></technique_common></source>`;
    return `<geometry id="g${q.name}" name="${q.name}"><mesh>${src('p', c.flatMap((x) => x.p), 3, 'XYZ')}${src('t', c.flatMap((x) => x.uv), 2, 'ST')}<vertices id="${q.name}v"><input semantic="POSITION" source="#${q.name}p"/></vertices><triangles count="2"><input semantic="VERTEX" source="#${q.name}v" offset="0"/><input semantic="TEXCOORD" source="#${q.name}t" offset="1" set="0"/><p>0 0 1 1 2 2 0 0 2 2 3 3</p></triangles></mesh></geometry>`; }).join('')}</library_geometries>
    <library_visual_scenes><visual_scene id="s">${QUADS.map((q) => `<node id="${q.name}" name="${q.name}"><instance_geometry url="#g${q.name}"/></node>`).join('')}</visual_scene></library_visual_scenes><scene><instance_visual_scene url="#s"/></scene></COLLADA>`,
  fbx: `; FBX 7.4.0 project file\nFBXHeaderExtension:  {\n\tFBXHeaderVersion: 1003\n\tFBXVersion: 7400\n}\nGlobalSettings:  {\n\tVersion: 1000\n\tProperties70:  {\n\t\tP: "UpAxis", "int", "Integer", "",1\n\t\tP: "UnitScaleFactor", "double", "Number", "",100\n\t}\n}\nObjects:  {\n${QUADS.map((q, k) => { const c = corners(q);
    const arr = (n: string, a: number[]) => `\t\t${n}: *${a.length} {\n\t\t\ta: ${a.join(',')}\n\t\t}\n`;
    return `\tGeometry: ${100 + k}, "Geometry::${q.name}", "Mesh" {\n${arr('Vertices', c.flatMap((x) => x.p))}${arr('PolygonVertexIndex', [0, 1, 2, -4])}\t\tGeometryVersion: 124\n\t\tLayerElementUV: 0 {\n\t\t\tVersion: 101\n\t\t\tName: "map1"\n\t\t\tMappingInformationType: "ByPolygonVertex"\n\t\t\tReferenceInformationType: "IndexToDirect"\n${(arr('UV', c.flatMap((x) => x.uv)) + arr('UVIndex', [0, 1, 2, 3])).replace(/^\t/gm, '\t\t')}\t\t}\n\t}\n\tModel: ${200 + k}, "Model::${q.name}", "Mesh" {\n\t\tVersion: 232\n\t}\n`; }).join('')}}\nConnections:  {\n${QUADS.map((_, k) => `\tC: "OO",${200 + k},0\n\tC: "OO",${100 + k},${200 + k}\n`).join('')}}\n`,
};
{ // glTF counts V from the top
  const parts = QUADS.map((q) => { const c = corners(q); return Buffer.concat([Buffer.from(new Float32Array([...c.flatMap((x) => x.p), ...c.flatMap((x) => [x.uv[0], 1 - x.uv[1]])]).buffer), Buffer.from(new Uint16Array([0, 1, 2, 0, 2, 3]).buffer)]); }), bin = Buffer.concat(parts), n = parts[0].length;
  files.gltf = JSON.stringify({ asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0, 1] }], nodes: QUADS.map((q, mesh) => ({ name: q.name, mesh })), meshes: QUADS.map((_, k) => ({ primitives: [{ attributes: { POSITION: 3 * k, TEXCOORD_0: 3 * k + 1 }, indices: 3 * k + 2 }] })),
    buffers: [{ byteLength: bin.length, uri: 'data:application/octet-stream;base64,' + bin.toString('base64') }],
    bufferViews: QUADS.flatMap((_, k) => [[0, 48], [48, 32], [80, 12]].map(([o, byteLength]) => ({ buffer: 0, byteOffset: k * n + o, byteLength }))),
    accessors: QUADS.flatMap((q, k) => [{ bufferView: 3 * k, componentType: 5126, count: 4, type: 'VEC3', min: [q.x, 0, 0], max: [q.x + 1, 1, 0] }, { bufferView: 3 * k + 1, componentType: 5126, count: 4, type: 'VEC2' }, { bufferView: 3 * k + 2, componentType: 5123, count: 6, type: 'SCALAR' }]) });
}

for (const [ext, text] of Object.entries(files)) test(`an imported .${ext} takes one picture through its own UV map, on every part`, async ({ page }) => {
  const errors = await empty(page);
  await page.evaluate(async ([ext, text]) => {
    const { app } = (window as any).__pjx;
    await app.actions.importFiles([new File([text], `quads.${ext}`)]);
    app.actions.addProjector();
    app.store.commit('Place', (d: any) => { Object.assign(d.projectors[0], { position: [0, 0.5, 4], pan: 0, tilt: 0, throwRatio: 1, pattern: 'surface' }); d.settings.mode = 'coverage'; });
    app.actions.select([app.store.project.value.nodes[0].id]);
  }, [ext, text]);
  const later = page.getByRole('button', { name: 'Confirm size' }); if (await later.count()) await later.click();
  expect((await project(page)).surfaces).toHaveLength(2);
  // the picture: top left red, top right green, bottom left blue, bottom right white
  const png = Buffer.from(await page.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!; [['#f00', 0, 0], ['#0f0', 32, 0], ['#00f', 0, 32], ['#fff', 32, 32]].forEach(([f, x, y]) => { g.fillStyle = f as string; g.fillRect(x as number, y as number, 32, 32); }); return c.toDataURL().split(',')[1]; }), 'base64');
  await page.evaluate((id) => (window as any).__pjx.app.actions.select([id]), (await project(page)).nodes[0].id);
  const chooser = page.waitForEvent('filechooser');
  await page.locator('.inspector').getByRole('button', { name: 'Choose an image…' }).click();
  await (await chooser).setFiles({ name: 'map.png', mimeType: 'image/png', buffer: png });
  await expect(page.getByText('map.png')).toBeVisible();
  const colour = () => page.evaluate(async () => {
    const { app } = (window as any).__pjx; app.actions.select([]);
    const img = new Image(); img.src = app.vp.snapshot({ kind: 'persp', name: 'x', position: [0, 0.5, 3], target: [0, 0.5, 0], up: [0, 1, 0], zoom: 1, mode: 'coverage' }, 400, 300); await img.decode();
    const s = document.createElement('canvas'); s.width = 400; s.height = 300; const g = s.getContext('2d')!; g.drawImage(img, 0, 0);
    return [150, 250].map((x) => { const [r, gr, b] = g.getImageData(x, 165, 1, 1).data; return gr > 120 && r < 90 && b < 90 ? 'green' : b > 120 && r < 90 && gr < 90 ? 'blue' : `${r},${gr},${b}`; });
  });
  await expect.poll(colour).toEqual(['green', 'blue']);
  expect(errors).toEqual([]);
});

test('an unpainted SketchUp model shows content once per face side, not repeated every inch', async ({ page }) => {
  await empty(page);
  const b64 = readFileSync('tests/fixtures/box.skp').toString('base64');
  const span = await page.evaluate(async (b64) => {
    const { app } = (window as any).__pjx;
    await app.actions.importFiles([new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], 'box.skp')]);
    app.store.commit('Pattern', (d: any) => { d.surfaces.forEach((s: any) => { s.pattern = 'uv-colour'; }); });
    await app.vp.sync.whenLoaded();
    const all: number[] = [];
    app.vp.scene.traverse((o: any) => { if (o.isMesh && o.material?.uniforms?.uHasContent?.value) all.push(...o.geometry.getAttribute('uv').array); });
    return [Math.min(...all), Math.max(...all)];
  }, b64);
  expect(span).toEqual([0, 1]);
});

test('WebGPU renderer: an empty room has no shadow on its back wall (the shadow map was read upside down)', async ({ page }) => {
  await page.addInitScript(() => { localStorage.setItem('pjx:forceWebGL', '1'); localStorage.setItem('pjx:defaults', JSON.stringify({ renderer: 'webgpu', look: 'projector' })); });
  await page.goto('/?debug');
  await page.getByRole('button', { name: 'Empty project' }).click();
  await page.waitForFunction(() => !!(window as any).__pjx);
  const rgb = await page.evaluate(async () => {
    const { app } = (window as any).__pjx, a = app.actions;
    a.addPresetSurfaces('room'); a.addProjector();
    app.store.commit('aim', (d: any) => { Object.assign(d.projectors[0], { position: [0, 3.4, 3.5], pan: 0, tilt: -0.15, throwRatio: 0.75, color: '#ff6b4a' }); });
    a.select([]);
    app.vp.applyView({ kind: 'persp', position: [0, 1.6, 3], target: [0, 1.6, -4.5], up: [0, 1, 0], zoom: 1, mode: 'coverage' });
    await new Promise((r) => setTimeout(r, 1200));
    const img = new Image(); img.src = app.vp.screenshot(); await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d')!; g.drawImage(img, 0, 0);
    const d = g.getImageData(img.width * 0.3, img.height / 2 - 20, 40, 40).data, s = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) s[k] += d[i + k] / (d.length / 4);
    return s;
  });
  expect(rgb[0]).toBeGreaterThan(200); // lit in the projector's colour, not striped
});

test('Library › Surfaces: each heading folds its part away and stays folded', async ({ page }) => {
  await empty(page);
  await page.getByRole('tab', { name: 'Library' }).click();
  const lib = page.locator('.library'), box = lib.getByRole('button', { name: /^Box/ });
  await lib.getByRole('tab', { name: 'Surfaces' }).click();
  await expect(box).toBeVisible();
  await lib.locator('summary', { hasText: 'Shapes' }).click();
  await expect(box).toBeHidden();
  await expect(lib.getByRole('button', { name: /^Room/ })).toBeVisible();
  await lib.getByRole('tab', { name: 'People' }).click(); await lib.getByRole('tab', { name: 'Surfaces' }).click();
  await expect(box).toBeHidden();
  await lib.locator('summary', { hasText: 'Shapes' }).click();
  await expect(box).toBeVisible();
});
