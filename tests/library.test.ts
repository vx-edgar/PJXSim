import { addMeshes, meshGeometry } from '../src/library/meshes';
// @ts-expect-error a build script, without types
import { pack, unpack } from '../tools/library/mesh-pack.mjs';
import 'fake-indexeddb/auto';
import { test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadLibrary, allModels, searchModels, saveCustomModel, loadCustomModels, exportCustomModels, importCustomModels } from '../src/library/library';
import { holePatches } from './holes';
import { parseSpecCsv } from '../src/library/csv';
import { createProjector, applyModel, clampToLens } from '../src/model/projector';
import type { ProjectorModel } from '../src/library/types';

await loadLibrary();

const zoom: ProjectorModel = { id: 'x-1', brand: 'Acme', model: 'A1', lumens: 9000, resX: 1920, resY: 1200, source: 'https://example.com',
  lenses: [{ id: 'l1', name: 'Std', throwMin: 1.3, throwMax: 1.7, shiftHMin: -10, shiftHMax: 10, shiftVMin: -50, shiftVMax: 50 },
    { id: 'l2', name: 'Wide', throwMin: 0.8, throwMax: 1.0, shiftHMin: -5, shiftHMax: 5, shiftVMin: -20, shiftVMax: 20 }] };

test('library entries are complete and sourced', () => {
  const ids = new Set<string>();
  for (const m of allModels()) {
    expect(m.lenses.length, m.model).toBeGreaterThan(0);
    for (const l of m.lenses) expect(l.throwMin, `${m.model} ${l.name}`).toBeLessThanOrEqual(l.throwMax);
    expect(m.source).toMatch(/^https:\/\//);
    expect(ids.has(m.id)).toBe(false);
    ids.add(m.id);
  }
  expect(allModels().length).toBeGreaterThanOrEqual(30);
});

test('Panasonic models come first', () => {
  expect(allModels()[0].brand).toBe('Panasonic');
});

test('search finds PT-RQ35K by a fragment', () => {
  expect(searchModels('rq35').some((m) => m.model.startsWith('PT-RQ35K'))).toBe(true);
  expect(searchModels('', { brand: 'Panasonic' }).every((m) => m.brand === 'Panasonic')).toBe(true);
});

test('clampToLens pulls zoom into the lens range and reports it', () => {
  const p = applyModel(createProjector(), zoom, 'l1');
  const r = clampToLens({ ...p, throwRatio: 5 });
  expect(r.projector.throwRatio).toBe(1.7);
  expect(r.clamped).toEqual(['throw']);
});

test('switching lens clamps zoom and shift', () => {
  const p = applyModel({ ...applyModel(createProjector(), zoom, 'l1'), shiftV: 40 }, zoom, 'l2');
  expect(p.throwRatio).toBe(1.0);
  expect(p.shiftV).toBe(20);
  expect(p.lensName).toBe('Wide');
  expect(p.lumens).toBe(9000);
});

test('CSV: two lens rows for one model make one model with two lenses', () => {
  const csv = 'Brand,Model,Lumens,ResX,ResY,Lens,ThrowMin,ThrowMax,ShiftVMin,ShiftVMax\nAcme,Z9,12000,3840,2160,L1,1.2,1.5,-30,30\nAcme,Z9,12000,3840,2160,L2,2,3,-30,30\n';
  const r = parseSpecCsv(csv);
  expect(r.models).toHaveLength(1);
  expect(r.models[0].lenses.map((l) => l.name)).toEqual(['L1', 'L2']);
  expect(r.skipped).toEqual([]);
});

test('CSV: bad number is skipped with its line number', () => {
  const r = parseSpecCsv('brand,model,lumens,resx,resy,lens,throwmin,throwmax\nAcme,Z9,abc,1920,1080,L1,1,2\n');
  expect(r.models).toHaveLength(0);
  expect(r.skipped[0].line).toBe(2);
});

test('CSV: accepts "1920x1200" resolution and "1.2-1.7" throw columns', () => {
  const r = parseSpecCsv('Manufacturer,Projector,Brightness,Resolution,Lens,Throw Ratio\nAcme,"Z 1",8000,1920x1200,Std,1.2-1.7\n');
  expect(r.models[0]).toMatchObject({ brand: 'Acme', model: 'Z 1', lumens: 8000, resX: 1920, resY: 1200 });
  expect(r.models[0].lenses[0]).toMatchObject({ throwMin: 1.2, throwMax: 1.7 });
});

test('custom models persist and round-trip through JSON', async () => {
  await saveCustomModel({ ...zoom, custom: true });
  expect((await loadCustomModels()).map((m) => m.id)).toContain('x-1');
  const json = await exportCustomModels();
  expect(await importCustomModels(json)).toBe(1);
});

test('switching to a lens that cannot keep the shift reports what was clamped', async () => {
  const { changeModel } = await import('../src/model/projector');
  const narrow: ProjectorModel = { ...zoom, id: 'x-2', lenses: [{ id: 'n', name: 'Narrow', throwMin: 1, throwMax: 2, shiftHMin: -5, shiftHMax: 5, shiftVMin: -30, shiftVMax: 30 }] };
  const p = { ...createProjector(), shiftV: 60, throwRatio: 1.5 };
  const { projector, clamped } = changeModel(p, narrow, 'n');
  expect(projector.shiftV).toBe(30);
  expect(clamped).toEqual(['shiftV']);
});

test('suggests lenses that reach a custom throw and shift, same projector first', async () => {
  const { suggestLenses, allModels } = await import('../src/library/library');
  const m = allModels().find((x) => x.lenses.length > 2)!;
  const lens = m.lenses[1];
  const want = { throwRatio: (lens.throwMin + lens.throwMax) / 2, shiftH: 0, shiftV: 0, brand: m.brand, ref: { modelId: m.id } };
  const s = suggestLenses(want);
  expect(s.length).toBeGreaterThan(0);
  expect(s[0].model.id).toBe(m.id);
  for (const { lens: l } of s) { expect(want.throwRatio).toBeGreaterThanOrEqual(l.throwMin - 1e-9); expect(want.throwRatio).toBeLessThanOrEqual(l.throwMax + 1e-9); }
  expect(suggestLenses({ ...want, shiftV: 9999 })).toHaveLength(0);
});

test('spec CSV reads corner cuts, and the RQ50K ET-D3QW200 shift is one-sided', () => {
  const { models } = parseSpecCsv('brand,model,lumens,resolution,lens,throw,shiftvmin,shiftvmax,shifthmin,shifthmax,shiftcuth,shiftcutv\nAcme,X1,10000,1920x1200,L1,1.5-2,-60,60,-29,29,10,20');
  expect(models[0].lenses[0]).toMatchObject({ shiftCutH: 10, shiftCutV: 20 });
  const qw = allModels().find((m) => m.model === 'PT-RQ50K')!.lenses.find((l) => l.name === 'ET-D3QW200 · beam up')!;
  expect([qw.shiftVMin, qw.shiftVMax, qw.shiftHMin, qw.shiftHMax]).toEqual([-8, 50, 0, 17]);
});

test('Panasonic library: each lens sits where the sheet says (3D protrusion within 7 mm of the printed L1) and its 3D shape exists', async () => {
  const fs = await import('fs');
  const meshes = JSON.parse(fs.readFileSync('public/library/panasonic-meshes.json', 'utf8')).meshes;
  let compared = 0;
  for (const m of allModels().filter((x) => x.brand === 'Panasonic')) {
    expect(m.source).toMatch(/^https:\/\//);
    if (m.body?.mesh) expect(meshes[m.body.mesh], m.model).toBeTruthy();
    for (const l of m.lenses) {
      if (l.shape?.mesh) expect(meshes[l.shape.mesh], `${m.model} ${l.name}`).toBeTruthy();
      if (l.fit && l.info?.l1 != null) { compared++; expect(Math.abs(l.fit.protrusion - l.info.l1), `${m.model} ${l.name}`).toBeLessThanOrEqual(0.007); }
    }
  }
  expect(compared).toBeGreaterThan(400);
});

test.each(['panasonic', 'barco', 'sony', 'sharp-nec'])('%s bodies have no holes you can see into (not counting the lens opening, which the lens fills)', async (brand) => {
  const fs = await import('fs');
  const meshes: Record<string, { p: string; i: string; i32?: boolean; q: number }> = JSON.parse(fs.readFileSync(`public/library/${brand}-meshes.json`, 'utf8')).meshes;
  for (const [key, stored] of Object.entries(meshes)) {
    if (key.includes('-lens-')) continue;
    const m = unpack(stored);
    const b = Buffer.from(m.i, 'base64'), ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
    const pb = Buffer.from(m.p, 'base64'), q = new Int16Array(pb.buffer.slice(pb.byteOffset, pb.byteOffset + pb.length));
    const patches = holePatches(Float32Array.from(q, (v) => v * m.q * 1000), m.i32 ? new Uint32Array(ab) : new Uint16Array(ab)).slice(0, 5); // 6th: the front
    // ~14 x 14 mm: mount screw holes and panel parting gaps are real; so is the MZ20K's AC inlet socket (30 x 25 mm, rear)
    expect(Math.max(...patches), key).toBeLessThan(key === 'pana-mz20k' ? 700 : 200);
  }
}, 120000);

test('Panasonic models carry the spec file\'s recommended clearance (metres, with the page it comes from)', () => {
  for (const m of allModels().filter((x) => x.brand === 'Panasonic')) {
    const c = (m as { clearance?: { left: number; right: number; back: number; top: number; source: string } }).clearance;
    if (/^PT-(LB|LW|VW|VX|TW|TX)/.test(m.model)) { expect(c, m.model).toBeUndefined(); continue; } // these sheets draw no placement figure
    expect(c, m.model).toBeTruthy();
    // the PT-CMZ50 (ultra short throw, the screen side is its front) gives only its intake and exhaust sides
    for (const v of m.model === 'PT-CMZ50' ? [c!.left, c!.right] : [c!.left, c!.right, c!.back, c!.top]) expect(v, m.model).toBeGreaterThanOrEqual(0.1);
    expect(c!.source, m.model).toMatch(/^https:\/\/.+#page=\d+$/);
  }
});

// Every projector on Panasonic's lineup page (checked 2026-12-24), under the page's own series names.
const LINEUP: Record<string, string[]> = {
  'PT-RQ50K': ['RQ50K'], 'PT-RQ45K Series': ['RQ45K', 'RZ44K'], 'PT-RQ35K2 Series': ['RQ35K2', 'RZ34K2'], 'PT-RQ25K Series': ['RQ25K', 'RZ24K', 'RQ18K', 'RZ17K'],
  'PT-RZ14K': ['RZ14K'], 'PT-HTQ20': ['HTQ20'], 'PT-REQ15 Series': ['REQ15', 'REQ15L', 'REQ12', 'REQ12L', 'REQ10', 'REQ10L', 'REQ80', 'REQ80L'],
  'PT-REZ15 Series': ['REZ15', 'REZ15L', 'REZ12', 'REZ12L', 'REZ10', 'REZ10L', 'REZ80', 'REZ80L'], 'PT-RQ7 Series': ['RQ7L', 'RQ6L', 'RZ7L', 'RZ6L'],
  'PT-RZ990 Series': ['RZ990', 'RZ990L', 'RZ890', 'RZ890L', 'RZ790', 'RZ790L', 'RZ690', 'RZ690L'], 'PT-FRQ60 Series': ['FRQ60', 'FRQ50'],
  'PT-FRZ60 / FRZ50': ['FRZ60', 'FRZ50'], 'PT-FRZ55': ['FRZ55'], 'PT-MZ20K Series': ['MZ20KL', 'MZ17KL', 'MZ14KL', 'MZ11KL'],
  'PT-MZ882 Series': ['MZ882', 'MZ882L', 'MZ782', 'MZ782L', 'MZ682', 'MZ682L'], 'PT-VMQ85 Series': ['VMQ85', 'VMQ75', 'VMQ65'],
  'PT-VMZ82 Series': ['VMZ82', 'VMZ72', 'VMZ62', 'VMZ52'], 'PT-VMZ71 Series': ['VMZ71', 'VMZ61', 'VMZ51', 'VMZ51S', 'VMZ5ES', 'VMZ41', 'VMW61', 'VMW51'],
  'PT-VW360 Series': ['VW360', 'VX430'], 'PT-LMZ460 Series': ['LMZ460', 'LMZ420', 'LMW460', 'LMW420', 'LMX460', 'LMX420'],
  'PT-LB426 Series': ['LW376', 'LW336', 'LB426', 'LB386', 'LB356', 'LB306'], 'PT-VMZ7ST Series': ['VMZ7ST', 'VMZ6ST'],
  'PT-TMZ400 Series': ['TMZ400', 'TMW380', 'TMX380'], 'PT-TW381R Series': ['TW381R', 'TW380', 'TX440', 'TX350'], 'PT-CMZ50': ['CMZ50'],
};
test('the Panasonic library holds every model of the lineup page, each under its series', () => {
  const pana = allModels().filter((m) => m.brand === 'Panasonic');
  const want = Object.entries(LINEUP).flatMap(([s, ms]) => ms.map((m) => [`PT-${m}`, s]));
  expect(pana.map((m) => [m.model, m.series]).sort()).toEqual(want.sort());
});
test('Panasonic lenses carry the maker\'s image size range (diagonal, m)', () => {
  for (const m of allModels().filter((x) => x.brand === 'Panasonic')) for (const l of m.lenses) {
    expect(l.imageDiag, `${m.model} ${l.name}`).toBeTruthy();
    expect(l.imageDiag![0]).toBeLessThan(l.imageDiag![1]);
  }
  const lens = (model: string, name: string) => allModels().find((m) => m.model === model)!.lenses.find((l) => l.name.startsWith(name))!.imageDiag;
  expect(lens('PT-VMZ82', 'Built-in')).toEqual([0.762, 7.62]); // 30-300 in
  expect(lens('PT-RQ35K2', 'ET-D75LE95')).toEqual([3.048, 15.24]); // 120-600 in with this lens
  expect(lens('PT-REQ15', 'ET-C1U200')).toEqual([2.54, 12.7]); // 100-500 in: the sheet's distance table stops there
});

test('Panasonic lenses whose beam leaves the case another way: bent ET-C1U090, ET-DLE035 above the projector; ET-D3LES250 on every body that takes it', () => {
  const of = (model: string) => allModels().find((m) => m.model === model)!.lenses;
  for (const m of allModels().filter((x) => /^PT-RE[QZ]/.test(x.model))) {
    const u = m.lenses.filter((l) => l.name.startsWith('ET-C1U090'));
    expect(u.map((l) => l.name.split(' · ')[1]), m.model).toEqual(['beam up', 'beam down', 'beam left', 'beam right']);
    const left = u[2];
    expect(left.fit!.turnYaw).toBe(90);
    expect(left.fit!.exit![0]).toBeCloseTo(-m.body!.width / 2 - 0.037, 2); // L3: 37 mm past the side of the case
    expect(-left.fit!.exit![2] - m.body!.depth / 2).toBeCloseTo(0.097, 3); // L2
  }
  for (const m of ['PT-RZ990', 'PT-RZ890L', 'PT-RZ690', 'PT-RZ7L']) expect(of(m).find((l) => l.name === 'ET-DLE035'), m).toMatchObject({ shiftVMin: 88, shiftVMax: 88 });
  for (const m of ['RQ45K', 'RZ44K', 'RQ35K2', 'RZ34K2', 'RQ25K', 'RZ24K', 'RQ18K', 'RZ17K', 'RZ14K', 'HTQ20']) expect(of(`PT-${m}`).some((l) => l.name === 'ET-D3LES250'), m).toBe(true);
});

test('every Panasonic lens has a real shape: no plain tubes left, and every mesh it names exists', () => {
  const meshes = JSON.parse(readFileSync('public/library/panasonic-meshes.json', 'utf8')).meshes;
  for (const m of allModels().filter((x) => x.brand === 'Panasonic')) for (const l of m.lenses) {
    if (!m.body?.mesh || !l.builtIn) expect(l.shape?.mesh, `${m.model} ${l.name}`).toBeTruthy(); // a built-in lens can be part of the body's own mesh
    if (l.shape?.mesh) expect(meshes[l.shape.mesh], `${m.model} ${l.name}`).toBeTruthy();
    expect(l.shape?.barrel ?? [], `${m.model} ${l.name}`).toEqual([]);
  }
});

test('Epson: every lens fits its case and has its shape, cases are closed, mirror lenses throw back above the axis', () => {
  const { meshes } = JSON.parse(readFileSync('public/library/epson-meshes.json', 'utf8'));
  const models = allModels().filter((m) => m.brand === 'Epson');
  expect(models.length).toBe(42);
  const points = (k: string) => { const b = Buffer.from(meshes[k].p, 'base64'); return Float32Array.from(new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), (v) => v * meshes[k].q * 1000); };
  const cases = Object.keys(meshes).filter((x) => !x.includes('-lens-')), wide = Object.fromEntries(cases.map((k) => [k, points(k).reduce((a, v, i) => (i % 3 ? a : Math.max(a, v)), 0)]));
  for (const m of models) {
    expect(Math.abs(wide[m.body!.mesh!] / 500 - m.body!.width), `${m.model} width`).toBeLessThan(0.003);
    expect(m.lenses[0].throwMin <= 2 || m.lenses[0].builtIn, m.model).toBe(true); // a new projector gets the supplied zoom
    for (const l of m.lenses) {
      const at = `${m.model} ${l.name}`;
      expect(l.fit!.protrusion, at).toBe(l.info!.l1);
      expect(l.imageDiag![0], at).toBeLessThan(l.imageDiag![1]);
      if (!l.builtIn) expect(meshes[l.shape!.mesh!], at).toBeTruthy();
      if (l.name === 'ELPLX04H') expect(l.fit!.turnPitch, at).toBe(90); // throws straight up
      else if (/^ELPLX/.test(l.name)) { expect(l.fit!.turnYaw, at).toBe(180); expect(l.shiftVMin, at).toBeGreaterThanOrEqual(45); }
    }
  }
  for (const k of cases) {
    const b = Buffer.from(meshes[k].i, 'base64'), ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
    for (const mm2 of holePatches(points(k), meshes[k].i32 ? new Uint32Array(ab) : new Uint16Array(ab))) expect(mm2, k).toBeLessThan(200);
  }
}, 30_000);

test('a squeezed library mesh comes out as it went in: same points, same triangles, same way round', async () => {
  const p = Int16Array.from([0, 0, 0, 100, 0, 0, 0, 100, 0, 0, 0, 100, -7, 32000, -32000]), i = Uint16Array.from([0, 1, 2, 0, 3, 1, 4, 2, 3]);
  const text = (a: ArrayBufferView) => Buffer.from(a.buffer).toString('base64'), plain = { q: 0.001, p: text(p), i: text(i) }, small = pack(plain);
  expect(small.n).toEqual([5, 9]);
  await addMeshes({ 'pana-plain': plain, 'pana-small': small });
  const tris = (k: string) => { const a = [...meshGeometry(k)!.getAttribute('position').array], out: string[] = []; for (let t = 0; t < a.length; t += 9) { const v = [0, 3, 6].map((o) => a.slice(t + o, t + o + 3).join()), s = v.indexOf([...v].sort()[0]); out.push([...v.slice(s), ...v.slice(0, s)].join(' ')); } return out.sort(); };
  expect(tris('pana-small')).toEqual(tris('pana-plain'));
  const { meshes } = JSON.parse(readFileSync('public/library/panasonic-meshes.json', 'utf8')); // and the real ones all open
  await addMeshes(meshes);
  for (const k of Object.keys(meshes)) expect(meshGeometry(k)!.getAttribute('position').count, k).toBe(meshes[k].n[1]);
});

test('Sony and Sharp NEC: true size, every lens has its shape and stands out as printed, the NEC mirror lens throws back', () => {
  for (const [brand, file, lenses] of [['Sony', 'sony', 2], ['Sharp NEC', 'sharp-nec', 10]] as const) {
    const { meshes } = JSON.parse(readFileSync(`public/library/${file}-meshes.json`, 'utf8'));
    const [m, ...rest] = allModels().filter((x) => x.brand === brand);
    expect(rest).toEqual([]);
    expect(m.lenses).toHaveLength(lenses);
    const x = new Int16Array(new Uint8Array(Buffer.from(meshes[m.body!.mesh!].p, 'base64')).buffer).filter((_, i) => i % 3 === 0);
    expect(Math.abs((Math.max(...x) - Math.min(...x)) * meshes[m.body!.mesh!].q - m.body!.width), brand).toBeLessThan(0.003);
    for (const l of m.lenses) {
      expect(meshes[l.shape!.mesh!], l.name).toBeTruthy();
      expect(l.fit!.protrusion, l.name).toBe(l.info!.l1);
      expect(l.imageDiag![0], l.name).toBeLessThan(l.imageDiag![1]);
      expect(l.fit!.turnYaw, l.name).toBe(l.name === 'NP44ML-01LK' ? 180 : undefined);
    }
  }
  // Sony's own 17:9 figures: a 200-inch image from 3.64 m (VPLL-Z8008, wide)
  const wide = allModels().find((m) => m.brand === 'Sony')!.lenses[1];
  expect(wide.throwMin * 200 * 0.0224668 - wide.fit!.nodal!).toBeCloseTo(3.64, 1);
});
test('every projector and lens in the library has a 3D shape', () => {
  for (const m of allModels().filter((x) => !x.custom)) {
    expect(m.body?.mesh, m.model).toBeTruthy();
    for (const l of m.lenses) if (!l.builtIn) expect(l.shape?.mesh, `${m.model} ${l.name}`).toBeTruthy();
  }
});
