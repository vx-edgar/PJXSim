import { test, expect } from 'vitest';
import * as THREE from 'three';
import { compass, fitBall, fromMap, height, lightOn, marks, onMap, sideOf, strike, survey, type Ball } from '../src/report/ball';
import { blends, findFaces, projectorsOn, type Hit } from '../src/report/faces';
import { sampleSurface } from '../src/analysis/stats';
import { buildSurfaceGeometry } from '../src/scene/primitives';
import { createSurface } from '../src/model/project';
import { createProjector } from '../src/model/projector';
import { optics } from '../src/model/photometry';
import type { Projector, Vec3 } from '../src/model/types';

const dome: Ball = { id: 'd', c: [0, 0, 0], r: 8, up: [0, 1, 0], low: 0 };
const aimed = (position: Vec3, at: Vec3, throwRatio: number): Projector => { const v = at.map((x, i) => x - position[i]); return { ...createProjector(), position, pan: Math.atan2(-v[0], -v[2]), tilt: Math.atan2(v[1], Math.hypot(v[0], v[2])), roll: 0, shiftH: 0, shiftV: 0, throwRatio, lumens: 20000 }; };
const list = [aimed([0, 1.5, 5], [0, 4, -8], 1), aimed([0, 2, 26], [0, 4, 0], 2.2), aimed([26, 2, 0], [0, 4, 0], 2.2)], opt = list.map(optics);
const light = (side: 'in' | 'out', by: number[]) => lightOn(dome, side, by, list, opt, () => false, 1, false);

test('an imported dome is found from its points, with a floor in the same model; a wall and a curved screen are not one', () => {
  const samples = (kind: 'dome' | 'curved' | 'wall', at: Vec3) => sampleSurface(buildSurfaceGeometry(createSurface(kind)), new THREE.Matrix4().makeTranslation(...at), 0.5);
  const b = fitBall([...samples('dome', [3, 1, -2]), ...samples('wall', [3, 0, 9])])!;
  expect(b.c.map((x) => +x.toFixed(1))).toEqual([3, 1, -2]);
  expect(b.r).toBeCloseTo(5, 1); expect(b.low).toBe(0);
  expect(fitBall(samples('wall', [0, 0, 0]))).toBeNull();
  expect(fitBall(samples('curved', [0, 0, 0]))).toBeNull();
});

test('a dome lit on both sides is two faces, each with its own projectors and no blends between them', () => {
  const hits: Hit[] = [];
  for (let el = 2; el < 90; el += 4) for (let az = -180; az < 180; az += 4) for (const side of ['in', 'out'] as const) {
    const d = compass(az, el), l = light(side, side === 'in' ? [0] : [1, 2])(d);
    if (l) hits.push({ point: d.map((x) => x * 8) as Vec3, normal: d.map((x) => (side === 'in' ? -x : x)) as Vec3, by: l.by, lux: l.lux, pix: l.pix, area: 0.3 * Math.cos((el * Math.PI) / 180) });
  }
  hits.push({ ...hits[0], point: [0, 0, 0], normal: [0, 1, 0], lux: 1e-3 }); // the floor
  const { faces, stray } = findFaces(hits, [], [dome]);
  expect(faces.map((f) => [f.key, f.round?.side, [...new Set(f.hits.flatMap((h) => h.by))]])).toEqual([['A', 'in', [0]], ['B', 'out', [1, 2]]]);
  expect(stray).toBeLessThan(0.1);
  expect(blends(faces, list).map((o) => [o.a, o.b, o.face.key, o.side])).toEqual([[1, 2, 'B', 'side by side']]);
  const on = projectorsOn(faces, list, () => 0, 1);
  expect(on.map((x) => [x.p, x.face.key])).toEqual([[0, 'A'], [1, 'B'], [2, 'B']]);
  expect(on[1].distance).toBeGreaterThan(18); expect(on[1].distance).toBeLessThan(20); // to the near skin, not the far one
});

test('each side has its own share lit, dark top and average; a slice counts only the skin there is', () => {
  const at = lightOn(dome, 'out', [0], [aimed([0, 2, 26], [0, 2, 0], 2.8)], [optics(aimed([0, 2, 26], [0, 2, 0], 2.8))], () => false, 1, false), s = survey(0, at, () => true);
  expect(s.coveredPct).toBeGreaterThan(5); expect(s.coveredPct).toBeLessThan(50); // one projector never lights the far half
  expect(s.darkTop).toBeGreaterThan(5); expect(s.blendPct).toBe(0); expect(s.turn).toBe(360);
  const half = survey(0, at, (d) => d[2] > 0);
  expect(half.turn).toBe(180); expect(half.coveredPct).toBeCloseTo(2 * s.coveredPct, -1);
  expect(survey(0, lightOn(dome, 'in', [0], list, opt, () => true, 1, false), () => true)).toMatchObject({ coveredPct: 0, shadowPct: expect.closeTo(survey(0, light('in', [0]), () => true).coveredPct, 3) });
});

test('the round map: front at the bottom, left and right change places only inside', () => {
  const right = compass(90, 0);
  expect(right.map((x) => +x.toFixed(3) + 0)).toEqual([1, 0, 0]);
  expect(onMap(right, 0, 'in')[0]).toBeCloseTo(-1); expect(onMap(right, 0, 'out')[0]).toBeCloseTo(1);
  expect(onMap(compass(0, 45), 0, 'in').map((x) => +x.toFixed(2) + 0)).toEqual([0, 0.5]);
  const d = compass(130, 20), back = fromMap(...onMap(d, 0, 'in'), 0, 'in')!;
  back.forEach((x, i) => expect(x).toBeCloseTo(d[i]));
  expect(fromMap(0.9, 0.9, 0, 'in')).toBeNull();
  expect(marks(0).map((m) => m.el)).toEqual([15, 15, 15, 15, 45, 45, 45, 45, 75, 75, 75, 75, 90]);
  expect(marks(0)).toHaveLength(13); expect(height(marks(-90)[0].d)).toBeCloseTo(-60);
});

test('a lens inside meets the far skin, one outside the near skin', () => {
  expect(strike(dome, 'in', aimed([0, 0, 5], [0, 0, -8], 1))!.distance).toBeCloseTo(13);
  const out = strike(dome, 'out', aimed([0, 0, 26], [0, 0, 0], 1))!;
  expect(out.distance).toBeCloseTo(18); expect(out.off).toBeCloseTo(0); expect(out.d[2]).toBeCloseTo(1);
  expect(strike(dome, 'out', aimed([0, 0, 26], [26, 0, 26], 1))).toBeNull();
  expect(sideOf(dome, { point: [0, 8, 0], normal: [0, -1, 0] })).toBe('in');
  expect(sideOf(dome, { point: [0, 0, 0], normal: [0, 1, 0] })).toBeNull();
});

test('round shapes close: light aimed exactly at the seam does not go through', () => {
  for (const kind of ['dome', 'sphere', 'column'] as const) {
    const m = new THREE.Mesh(buildSurfaceGeometry(createSurface(kind)), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), dir = kind === 'column' ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(1, 0, 0);
    const side = kind === 'column' ? 'x' : 'z', far = m.geometry.computeBoundingSphere() ?? m.geometry.boundingSphere!.radius;
    for (const off of [0, 1e-16, -1e-16, 3e-16, -3e-16, 1e-15, -1e-15]) {
      const from = dir.clone().multiplyScalar(-20).add(new THREE.Vector3(0, 1, 0)); from[side] = off;
      expect(new THREE.Raycaster(from, dir).intersectObject(m)[0]?.distance, `${kind} ${off}`).toBeLessThan(20 - far * 0.1);
    }
  }
});
