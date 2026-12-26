import { test, expect } from 'vitest';
import * as THREE from 'three';
import { averageInView } from '../src/analysis/view-light';
import type { Vec3 } from '../src/model/types';

const at = (x: number, lux: number, area = 1, nz = 1) => ({ lux, pix: 1, area, point: [x, 0, 0] as Vec3, normal: [0, 0, nz] as Vec3 });
const cam = (c: THREE.PerspectiveCamera | THREE.OrthographicCamera, x: number, z = 10) => { c.position.set(x, 0, z); c.lookAt(x, 0, 0); c.updateMatrixWorld(true); c.updateProjectionMatrix(); return c; };
const clear = () => null;

test('average lux counts only what the picture shows', () => {
  const samples = [at(-1, 100), at(1, 300, 3), at(50, 9000), at(0, 9000, 1, -1)]; // the last two: out of frame, and lit from behind
  for (const c of [cam(new THREE.PerspectiveCamera(50, 1.5, 0.05, 2000), 0), cam(new THREE.OrthographicCamera(-10, 10, 10, -10, -1000, 1000), 0)])
    expect(averageInView(c, samples, clear)).toMatchObject({ lux: 250 }); // weighted by area
  expect(averageInView(cam(new THREE.PerspectiveCamera(50, 1.5, 0.05, 2000), 500), samples, clear)).toBeNull();
  const plan = new THREE.OrthographicCamera(-10, 10, 10, -10, -1000, 1000); plan.position.set(0, 20, 0); plan.up.set(0, 0, -1); plan.lookAt(0, 0, 0); plan.updateMatrixWorld(true);
  expect(averageInView(plan, samples, clear)).toBeNull(); // a wall seen edge-on
});

test('a surface in front hides the light behind it', () => {
  const c = cam(new THREE.PerspectiveCamera(50, 1.5, 0.05, 2000), 0);
  const pillar = (_: Vec3, d: Vec3) => (d[0] > 0 ? { point: [0, 0, 5] as Vec3, normal: [0, 0, 1] as Vec3, distance: 5 } : null);
  expect(averageInView(c, [at(-1, 100), at(1, 300)], pillar as any)).toMatchObject({ lux: 100 });
});

test('a rear-projection screen counts in a picture taken from its far side only', () => {
  const eye = (z: number) => cam(new THREE.PerspectiveCamera(50, 1.5, 0.05, 2000), 0, z), wall = (o: Vec3, d: Vec3) => ({ point: [0, 0, 0] as Vec3, normal: [0, 0, 1] as Vec3, distance: -o[2] / d[2], surfaceId: 'w' });
  expect(averageInView(eye(-10), [at(0, 100)], wall, new Set(['w']))).toMatchObject({ lux: 100 });
  expect(averageInView(eye(10), [at(0, 100)], wall, new Set(['w']))).toBeNull();
  expect(averageInView(eye(-10), [at(0, 100)], wall, new Set(['other']))).toBeNull();
});

test('average nits take in the gain of each surface', () => {
  const c = cam(new THREE.PerspectiveCamera(50, 1.5, 0.05, 2000), 0), r = averageInView(c, [{ ...at(-1, 100), gain: 0.5 }, { ...at(1, 100), gain: 1.5 }, { ...at(0, 100), gain: 1.3 }], clear)!;
  expect(r.lux).toBeCloseTo(100, 6); expect(r.nits).toBeCloseTo((100 * 1.1) / Math.PI, 6);
});

test('an X-ray picture counts the light on the far side and behind a surface, not a wall seen edge-on', () => {
  const c = cam(new THREE.OrthographicCamera(-10, 10, 10, -10, -1000, 1000), 0), shell = () => ({ point: [0, 0, 5] as Vec3, normal: [0, 0, 1] as Vec3, distance: 1 });
  const samples = [at(-1, 100), at(1, 300, 1, -1), { ...at(0, 9000), normal: [1, 0, 0] as Vec3 }];
  expect(averageInView(c, samples, shell)).toBeNull();
  expect(averageInView(c, samples, shell, undefined, undefined, true)).toMatchObject({ lux: 200, area: 2 });
});
