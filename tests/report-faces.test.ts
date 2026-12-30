import { test, expect } from 'vitest';
import { behindFront, blends, depthOfLight, evenness, findFaces, judged, levelShift, ninePoints, projectorsOn, together, views, zoomRoom, type Hit, type Tri } from '../src/report/faces';
import { targetChecks } from '../src/report/checks';
import { createProjector } from '../src/model/projector';
import power from '../src/library/data/power.json';
import panasonic from '../src/library/data/panasonic.json';
import christie from '../src/library/data/christie.json';
import type { Vec3 } from '../src/model/types';

// a wall facing the audience (+z) lit all over, from x0 to x1, at depth z, and its two triangles
const wall = (x0: number, x1: number, z: number, h = 6, lux = 100, by = [0]): { hits: Hit[]; tris: Tri[] } => {
  const hits: Hit[] = [], step = 0.25, n: Vec3 = [0, 0, 1];
  for (let x = x0 + step / 2; x < x1; x += step) for (let y = step / 2; y < h; y += step) hits.push({ point: [x, y, z], normal: n, lux, pix: 4, area: step * step, by });
  const p: Vec3[] = [[x0, 0, z], [x1, 0, z], [x1, h, z], [x0, h, z]];
  return { hits, tris: [{ n, p: [p[0], p[1], p[2]], surface: 's' + x0 }, { n, p: [p[0], p[2], p[3]], surface: 's' + x0 }] };
};
const scene = (...l: ReturnType<typeof wall>[]) => findFaces(l.flatMap((x) => x.hits), l.flatMap((x) => x.tris));
const box = (b: number[]) => b.map((x) => +x.toFixed(2));

test('a facade that steps in and out: one face per depth, lettered from left to right, with its size and step', () => {
  const { faces, stray } = scene(wall(-3, 3, 0), wall(3, 9, 2.5, 8), wall(-9, -3, 1));
  expect(faces.map((f) => [f.key, +f.off.toFixed(2), box(f.box)])).toEqual([['A', 1, [-9, -3, 0, 6]], ['B', 0, [-3, 3, 0, 6]], ['C', 2.5, [3, 9, 0, 8]]]);
  expect(views(faces)).toHaveLength(1);
  expect(stray).toBeCloseTo(0);
});

test('a window recess stays part of its wall, two wings on one plane are two faces', () => {
  expect(scene(wall(-3, 0, 0), wall(0, 1, -0.15), wall(1, 4, 0)).faces).toHaveLength(1);
  // panes 0.65 m deep all over a wall belong to it; a deep part on one side does not
  const front = [wall(-9, -7, 0), wall(-5, -1, 0), wall(1, 5, 0), wall(7, 9, 0)], panes = [-7, -1, 5].map((x) => wall(x, x + 2, -0.65, 5));
  const full = findFaces([...front, ...panes].flatMap((x) => x.hits), [...wall(-9, 9, 0).tris, ...panes.flatMap((x) => x.tris)]).faces;
  expect(full.map((f) => box(f.box))).toEqual([[-9, 9, 0, 6]]);
  expect(full[0].hits).toHaveLength([...front, ...panes].flatMap((x) => x.hits).length);
  expect(scene(wall(-9, 3, 0), wall(3, 9, -0.65)).faces).toHaveLength(2);
  expect(scene(wall(-9, -3, 0), wall(3, 9, 0)).faces.map((f) => box(f.box).slice(0, 2))).toEqual([[-9, -3], [3, 9]]);
});

test('light that only glances off a side wall is not a face but counted as elsewhere', () => {
  const side: Hit[] = wall(0, 6, 0).hits.map((h) => ({ ...h, point: [3, h.point[1], -h.point[0]], normal: [1, 0, 0], lux: 5 }));
  const r = findFaces([...wall(-3, 3, 0).hits, ...side]);
  expect(r.faces).toHaveLength(1);
  expect(r.stray).toBeCloseTo(100 * 5 / 105, 1);
});

test('a long row of small bays is still a face, a curved wall is one part that is not flat', () => {
  const bays = Array.from({ length: 50 }, (_, i) => wall(i * 4, i * 4 + 2, 0, 3));
  bays.push(wall(0, 40, 9, 12));
  const r = scene(...bays);
  expect(r.faces.some((f) => Math.abs(f.off) < 0.01 && f.box[1] - f.box[0] > 190)).toBe(true);
  const round: Hit[] = wall(-6, 6, 0).hits.map((h) => { const a = h.point[0] / 4; return { ...h, point: [4 * Math.sin(a), h.point[1], 4 * Math.cos(a)], normal: [Math.sin(a), 0, Math.cos(a)] }; });
  expect(findFaces(round).faces.map((f) => f.flat)).toEqual([false]);
});

test('nine points, top left first, and how even they are; none where no light lands', () => {
  const w = wall(-3, 3, 0); w.hits = w.hits.filter((h) => h.point[1] < 4).map((h) => (h.point[0] < -1 ? { ...h, lux: 50 } : h));
  const spots = ninePoints(findFaces(w.hits, w.tris).faces[0]);
  expect(spots.map((s) => s.lux && Math.round(s.lux))).toEqual([null, null, null, 50, 100, 100, 50, 100, 100]);
  expect(spots[0].point.map((x) => +x.toFixed(2))).toEqual([-2, 5, 0]);
  expect(evenness(spots)).toBeCloseTo(50);
});

test('a dim wall hidden far behind the front is left out, one that is only set back or gets most of the light is not', () => {
  const hidden = (rear: number, lux: number, ...x: Parameters<typeof wall>) => { const back = wall(...x); back.hits = back.hits.map((h) => ({ ...h, lux })); return behindFront(scene(wall(-6, 6, 0), back).faces).map((f) => Math.round(f.off)).includes(rear); };
  expect(hidden(-14, 40, -5, 5, -14)).toBe(true);
  expect(hidden(-2, 40, -5, 5, -2)).toBe(false); // near: a recess
  expect(hidden(-14, 40, 7, 17, -14)).toBe(false); // beside the front, in full view
  expect(hidden(-14, 400, -5, 5, -14)).toBe(false); // behind a gauze
});

test('nine points of a wall partly behind another part go to where its light lands, in their own ninth', () => {
  const w = wall(-9, 9, 0); w.hits = w.hits.filter((h) => Math.abs(h.point[0]) > 7.5 && h.point[1] < 5.5); // only its two ends are free
  const spots = ninePoints(findFaces(w.hits, w.tris).faces[0]);
  expect(spots.map((s) => s.lux != null)).toEqual([true, false, true, true, false, true, true, false, true]);
  for (const s of spots.filter((x) => x.lux != null)) expect(Math.abs(s.point[0])).toBeGreaterThan(8); // the middle of the free strip, not its edge
  expect(evenness(spots)).toBeCloseTo(100);
  const crumb = wall(-9, 9, 0); crumb.hits = crumb.hits.filter((h) => h.point[0] < -3 || (h.point[0] > 8.8 && h.point[1] > 5.5)).map((h) => (h.point[0] > 0 ? { ...h, lux: 5 } : h)); // a dim corner far off
  expect(ninePoints(findFaces(crumb.hits, crumb.tris).faces[0])[2].lux).toBeNull();
});

test('blend: how wide two images overlap, and one inside the other', () => {
  const pj = [-3, 3, 0].map((x) => createProjector({ position: [x, 3, 12], pan: 0, tilt: 0, throwRatio: 1.5, shiftV: 0, shiftH: 0, resX: 1920, resY: 1200 }));
  const hits = wall(-7, 7, 0).hits.map((h) => ({ ...h, by: [...(h.point[0] < 1 ? [0] : []), ...(h.point[0] > -1 ? [1] : []), ...(Math.abs(h.point[0]) < 1 ? [2] : [])] }));
  const [side, a] = blends(findFaces(hits).faces, pj);
  expect([side.side, +side.metres.toFixed(1)]).toEqual(['side by side', 1.8]);
  expect(side.pixels).toBeGreaterThan(400); // 1.8 m of an 8 m image
  expect(side.pixels).toBeLessThan(460);
  expect(a.side).toBe('inside the larger');
});

test('each projector on each face: distance from the lens front, angle, image width', () => {
  const { faces } = scene(wall(-3, 0, 0), wall(0, 3, 2)), p = createProjector({ position: [0, 3, 12], pan: 0, tilt: 0, throwRatio: 1.5, shiftV: 0, shiftH: 0 });
  const [a, b] = projectorsOn(faces, [p], () => 0.5, 1);
  expect([a.distance, b.distance].map((x) => +x!.toFixed(2))).toEqual([11.5, 9.5]);
  expect(a.angle).toBeCloseTo(0);
  expect([a.width, b.width].map((x) => +x.toFixed(2))).toEqual([8, 6.67]);
});

test('focus over two depths, zoom room and the shift that keeps a tilted projector square', () => {
  const p = createProjector({ position: [0, 3, 12], pan: 0, tilt: 0, throwRatio: 1.5, resX: 2000, shiftV: 0, shiftH: 0, limits: { throwMin: 1, throwMax: 2, shiftHMin: -50, shiftHMax: 50, shiftVMin: -50, shiftVMax: 50 } });
  const d = depthOfLight({ ...p, lens: { reach: 300, at: 12 } }, 0, scene(wall(-3, 0, 0), wall(0, 3, 2)).faces)!;
  expect([d.near, d.far]).toEqual([10, 12]);
  expect(d.sharp!.far).toBeCloseTo(1); // focused on the far wall
  expect(d.sharp!.near).toBe(0); // 300 × (1/10 − 1/12) = 5 pixels of blur
  expect(d.sharp!.best).toBeCloseTo(240 / 22);
  expect(d.sharp!.both).toBe(0); // 2.5 pixels on each
  expect(depthOfLight(p, 0, scene(wall(-3, 0, 0)).faces)!.sharp).toBeNull();
  expect(zoomRoom(p, 8)).toEqual([6, 12]);
  expect(levelShift(p)).toBeNull();
  const up = levelShift({ ...p, tilt: 0.1 })!; // tan 0.1 of the distance, over the image height
  expect(up).toBeGreaterThan(0);
});

test('with several faces a target is judged on the weakest one', () => {
  const r = targetChecks({ lux: 100, loss: 20, even: 60 }, { lit: 95, lux: 180, contrast: null, pixel: 5, worst: { lux: { value: 110, face: 'C' }, even: { value: 59, face: 'B' } } });
  expect(r.map((x) => [x.item, x.pass])).toEqual([['Average brightness, darkest face (C)', true], [expect.stringContaining('light loss'), false], [expect.stringContaining('least even face (B)'), false]]);
});

test('with an average of the faces both figures are judged, side by side', () => {
  const f = { lit: 70, lux: 49, contrast: null, pixel: 18, mean: { lit: 97, lux: 160, pixel: 6.5 }, worst: { lux: { value: 90, face: 'E' }, pixel: { value: 7.1, face: 'E' }, even: { value: 59, face: 'B' } } };
  const [lux, even, pixel] = targetChecks({ lux: 100, pixel: 10, even: 50 }, f);
  expect(lux).toMatchObject({ item: 'Brightness, estimate', avg: { text: '160 lux', pass: true }, design: '90 lux (E)', weakPass: false, pass: false });
  expect(pixel).toMatchObject({ avg: { text: '6.5 mm', pass: true }, design: '7.1 mm (E)', pass: true });
  expect(even).toMatchObject({ avg: undefined, design: '59% (B)', pass: true });
});

test('faces together: each counts by its size', () => {
  const [a, b] = scene(wall(-3, 0, 0, 6, 100), wall(0, 9, 2, 6, 200)).faces, share = (coveredPct: number) => ({ coveredPct, blendPct: 0, shadowPct: 100 - coveredPct });
  const t = together([{ f: a, share: share(50) }, { f: b, share: share(100) }]);
  expect(t.lux.avg).toBeCloseTo(175); expect([t.lux.min, t.lux.max]).toEqual([100, 200]); expect(t.coveredPct).toBeCloseTo(80); expect(t.shadowPct).toBeCloseTo(20); // 18 m² lit of 36, and 54 of 54
});

test('curved and small parts are not judged, unless most of the light lands on them', () => {
  const f = (key: string, flat: boolean, light: number, round?: any) => ({ key, flat, light, round }), keys = (...l: ReturnType<typeof f>[]) => judged(l).map((x) => x.key).join('');
  expect(keys(f('A', true, 80), f('B', true, 9), f('G', false, 11))).toBe('AB');
  expect(keys(f('A', true, 30), f('B', false, 70))).toBe('AB'); // a curved stage
  expect(keys(f('A', false, 100))).toBe('A');
  expect(keys(f('A', false, 60, {}), f('B', true, 40))).toBe('AB'); // a dome is a face of its own
});

test('the makers’ power figures belong to projectors of the library', () => {
  const ids = new Set([...panasonic, ...christie].map((m) => m.id)), bad = Object.keys(power).filter((k) => !ids.has(k));
  expect(bad).toEqual([]);
  for (const x of Object.values(power as Record<string, { w: number; db: number }>)) { expect(x.w).toBeGreaterThan(100); expect(x.db).toBeGreaterThan(15); }
});
