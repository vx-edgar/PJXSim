import { beforeAll, expect, test } from 'vitest';
import { allModels, loadLibrary } from '../src/library/library';
import { bestLens, bodyOf, findProjectors, fitLens, fitLenses, gapsOf, heightsOf, level, luxOf, resize, sizeOf, stageOf, sidesOf, standOf, within, withLens, type Plan } from '../src/library/throw';
import { basis } from '../src/model/projector';
import { caseOffset } from '../src/model/hardware';
import { litProjectors, emptyProject } from '../src/model/project';
import { luxAt } from '../src/model/photometry';
import { cornersAt } from '../src/model/frustum';

beforeAll(loadLibrary);
const model = (name: string) => allModels().find((m) => m.model === name)!;
const plan = (name: string, more: Partial<Plan> = {}): Plan => ({ modelId: model(name).id, lensId: '', aspect: 1.6, width: 6, bottom: 1.2, distance: 11, lensHeight: 4.6, side: 0, ceiling: false, ambient: 0, gain: 1, ...more });
const lens = (name: string, l: string, p: Plan) => fitLenses(model(name), p).find((f) => f.name === l)!;

test('a lens covers ratio x width, measured from the lens front', () => {
  const p = plan('PT-RZ14K'), f = lens('PT-RZ14K', 'ET-D3LEW10', p);
  expect(f.near).toBeCloseTo(1.52 * 6 - 0.0946, 4); expect(f.far).toBeCloseTo(2.07 * 6 - 0.0946, 4);
  expect(f.ok).toBe(true); expect(f.shift).toBeCloseTo(-40.67, 1);
  expect(lens('PT-RZ14K', 'ET-D3LES20', p).move).toBeCloseTo(0.9, 2); // further back
  expect(fitLenses(model('PT-RZ14K'), p).filter((x) => x.name.startsWith('ET-D3LEU100'))).toHaveLength(1); // not once per beam direction
});

test('past the largest or smallest image it says so, and one press brings it back', () => {
  for (const [width, size, diag] of [[15.8, 'big', 15.24], [2, 'small', 5.08]] as const) {
    const m = model('PT-RQ35K2'), p = plan('PT-RQ35K2', { width, distance: 0.37 * width }), f = lens('PT-RQ35K2', 'ET-D3LEU100', p);
    expect(f.size).toBe(size); expect(f.ok).toBe(false);
    const q = resize(m, f, p), i = sizeOf(m, q), g = fitLens(m, f.lens, q);
    expect(Math.hypot(i.width, i.height)).toBeCloseTo(diag, 4); expect(g.size).toBeNull(); expect(g.move).toBe(0);
  }
});

test('lens shift: past its limit the height is put right, also on the ceiling and never under the floor', () => {
  for (const ceiling of [false, true]) for (const lensHeight of [0, 12]) for (const m of allModels()) {
    const p = plan('PT-RZ14K', { modelId: m.id, lensHeight, ceiling }), f = bestLens(fitLenses(m, p)), q = level(m, f, p), g = fitLens(m, f.lens, q);
    expect(q.lensHeight).toBeGreaterThanOrEqual(0); expect(Math.abs(g.shift - g.shiftTo), m.id).toBeLessThan(0.5);
  }
});

test('the lens shift stops the projector up, down and sideways, at the ends the drawing shows', () => {
  for (const ceiling of [false, true]) for (const m of allModels()) for (const f0 of fitLenses(m, plan('PT-RZ14K', { modelId: m.id }))) for (const [side, lensHeight] of [[0, 90], [0, 0], [40, 3], [-40, 3], [1, 90], [0.3, 4]]) {
    const p = within(m, plan('PT-RZ14K', { modelId: m.id, lensId: f0.lens.id, bottom: 9, side, lensHeight, ceiling })), f = fitLens(m, f0.lens, p), i = sizeOf(m, p), [lo, hi] = heightsOf(f, p, i.height), [l, r] = sidesOf(f, p, i.width), who = `${m.id} ${f.name}`;
    expect(Math.hypot(f.shift - f.shiftTo, f.shiftH - f.shiftHTo), who).toBeLessThan(1e-6);
    expect(p.lensHeight, who).toBeGreaterThanOrEqual(lo - 1e-6); expect(p.lensHeight, who).toBeLessThanOrEqual(hi + 1e-6); expect(p.side, who).toBeGreaterThanOrEqual(l - 1e-6); expect(p.side, who).toBeLessThanOrEqual(r + 1e-6);
  }
  const p = plan('PT-RZ14K'), f = lens('PT-RZ14K', 'ET-D3LEW10', p); expect(heightsOf(f, p, 3.75)[1]).toBeCloseTo(5.55, 4); // 66 % over the middle
});

test('the body and its feet stay over the floor, with every lens, held or free', () => {
  for (const ceiling of [false, true]) for (const m of allModels()) for (const l of m.lenses) for (const go of [within, withLens]) for (const bottom of [0, 1.35]) {
    const p = go(m, plan('PT-RZ14K', { modelId: m.id, lensId: l.id, bottom, width: 12, lensHeight: 0, ceiling })), b = bodyOf(m, m.lenses.find((x) => x.id === p.lensId)!, ceiling), f = fitLens(m, l, p);
    expect(p.lensHeight + Math.min(...[b.case, ...b.feet].map(([low]) => low[1])), `${m.id} ${l.id}`).toBeGreaterThanOrEqual(-1e-9);
    if (go === within) { expect(Math.hypot(f.shift - f.shiftTo, f.shiftH - f.shiftHTo), `${m.id} ${l.id}`).toBeLessThan(1e-6); expect(heightsOf(f, p, sizeOf(m, p).height)[0]).toBeGreaterThanOrEqual(standOf(m, l, ceiling)); }
  }
});

test('a chosen lens holds the distance; Free takes the lens that fits there', () => {
  const m = model('PT-RZ14K'), id = lens('PT-RZ14K', 'ET-D3LEW10', plan('PT-RZ14K')).lens.id, name = (p: Plan) => fitLenses(m, p).find((f) => f.lens.id === p.lensId)!;
  for (const [d, to] of [[1, 1.52 * 6 - 0.0946], [90, 2.07 * 6 - 0.0946], [11, 11]]) expect(within(m, plan('PT-RZ14K', { lensId: id, distance: d })).distance).toBeCloseTo(to, 4);
  expect(withLens(m, plan('PT-RZ14K', { lensId: id })).lensId).toBe(id);
  for (const d of [5, 7, 15, 30]) { const f = name(withLens(m, plan('PT-RZ14K', { lensId: id, distance: d }))); expect(f.ok, `${d} m`).toBe(true); }
  expect(name(withLens(m, plan('PT-RZ14K', { lensHeight: 40 }))).ok).toBe(false);
});

test('the body is drawn as Open in 3D places it, with every lens: around for mirror lenses, upside down on the ceiling', () => {
  for (const ceiling of [false, true]) for (const m of allModels()) for (const l of m.lenses) {
    const p = within(m, plan('PT-RZ14K', { modelId: m.id, lensId: l.id, side: 0.4, ceiling })), [x] = stageOf(p).projectors; if (!x.hardware) continue;
    const { right, up, forward } = basis(x), c = caseOffset(x.hardware), [a, b] = bodyOf(m, l, ceiling).case, tip = [p.side, p.lensHeight, p.distance];
    for (const i of [0, 1, 2]) expect((a[i] + b[i]) / 2 + tip[i], `${m.id} ${l.id}`).toBeCloseTo(x.position[i] + right[i] * c[0] + up[i] * c[1] - forward[i] * c[2], 5);
  }
  const at = (name: string, l: string, ceiling = false) => { const m = model(name); return bodyOf(m, m.lenses.find((x) => x.name === l)!, ceiling); };
  expect(at('PT-RZ14K', 'ET-D3LEW10').case[0][2]).toBeGreaterThan(0); expect(at('PT-RZ14K', 'ET-D75LE95').case[1][2]).toBeLessThan(0); // behind the lens; between the lens and the screen
  const m = model('PT-RZ14K'), le95 = m.lenses.find((l) => l.name === 'ET-D75LE95')!, p = within(m, plan('PT-RZ14K', { lensId: le95.id, lensHeight: 0.35 })), g = gapsOf(p, 3.75, at('PT-RZ14K', 'ET-D75LE95'))!;
  expect(g.near).toBeCloseTo(p.distance - 0.863, 2); expect(g.edge![1]).toBe(1.2); expect(gapsOf(plan('PT-RZ14K'), 3.75, at('PT-RZ14K', 'ET-D3LEW10'))).toBeNull(); // the far end of the case is 863 mm in front of the mirror
  const elplx = (c: boolean) => bodyOf(allModels().find((m) => m.brand === 'Epson' && m.lenses.some((l) => l.name === 'ELPLX02'))!, allModels().flatMap((m) => m.lenses).find((l) => l.name === 'ELPLX02')!, c);
  expect(elplx(false).case[1][1]).toBeLessThan(0); expect(elplx(true).case[0][1]).toBeGreaterThan(0); // the beam leaves over the body, under it on the ceiling
});

test('the finder lists only what fits and is bright enough, for every brand', () => {
  const p = plan('PT-RZ14K'), found = findProjectors(allModels(), p, 500);
  expect(found.length).toBeGreaterThan(50); expect(new Set(found.map((r) => r.model.brand)).size).toBeGreaterThanOrEqual(5);
  for (const r of found) { expect(r.lux).toBeGreaterThanOrEqual(500); expect(r.lenses.every((f) => f.ok)).toBe(true); }
  expect(found.map((r) => r.lux)).toEqual(found.map((r) => r.lux).sort((a, b) => a - b));
});

test('Open in 3D: the image lands on the screen with the same light, for every projector and mounting', () => {
  for (const ceiling of [false, true]) for (const aspect of [1.6, 16 / 9, 4 / 3]) for (const m of allModels()) {
    let p = plan('PT-RZ14K', { modelId: m.id, aspect, ceiling, side: 0.1 }), f = bestLens(fitLenses(m, p));
    p = { ...level(m, f, p), lensId: f.lens.id }; p.distance = Math.min(f.far, Math.max(f.near, p.distance));
    const s = stageOf(p), i = sizeOf(m, p), [x] = litProjectors({ ...emptyProject(), ...s }), c = cornersAt(x, p.distance + (f.lens.fit?.nodal ?? 0));
    for (const [axis, lo, hi] of [[0, -i.width / 2, i.width / 2], [1, p.bottom, p.bottom + i.height]] as const) {
      expect(Math.min(...c.map((q) => q[axis])), m.id).toBeCloseTo(lo, 1); expect(Math.max(...c.map((q) => q[axis])), m.id).toBeCloseTo(hi, 1);
    }
    expect(luxAt(x, [0, p.bottom + i.height / 2, 0], [0, 0, 1]) / luxOf(m, p), m.id).toBeCloseTo(1, 1);
  }
});
