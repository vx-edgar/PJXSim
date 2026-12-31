import { test, expect, describe, it } from 'vitest';
import * as THREE from 'three';
import { sampleSurface, surfaceStats, fitRange } from '../src/analysis/stats';
import { createProjector } from '../src/model/projector';
import { near } from './helpers';

// A 4 x 2 m wall at z = 0 facing +Z, centred on the origin.
const wall = new THREE.PlaneGeometry(4, 2);
const samples = sampleSurface(wall, new THREE.Matrix4(), 0.1);
const full = createProjector({ position: [0, 0, 4], throwRatio: 0.5, resX: 1920, resY: 1080, lumens: 10000 }); // 8 m wide image: covers it all
const none = () => false;

test('samples cover the surface area', () => {
  near(samples.reduce((a, s) => a + s.area, 0), 8, 1e-6);
});

test('one projector covering the wall: 100 % covered, uniform lux', () => {
  const st = surfaceStats(samples, [full], none, 1);
  expect(st.coveredPct).toBeCloseTo(100);
  expect(st.blendPct).toBe(0);
  const area = 8 * 8 * 1080 / 1920;
  near(st.lux.min, 10000 / area, 1e-6);
  near(st.lux.max, 10000 / area, 1e-6);
  near(st.lux.avg, 10000 / area, 1e-6);
});

test('two projectors overlapping on half the wall: 50 % blend', () => {
  // each image 3 m wide (TR 1 at 3 m) centred at x = -0.5 and x = +0.5: overlap from -1 to +1 = half the 4 m wall
  const a = createProjector({ position: [-0.5, 0, 3], throwRatio: 1, resX: 1000, resY: 1000 });
  const b = createProjector({ position: [0.5, 0, 3], throwRatio: 1, resX: 1000, resY: 1000 });
  const st = surfaceStats(samples, [a, b], none, 1);
  expect(Math.abs(st.blendPct - 50)).toBeLessThan(2); // sampling estimate
});

test('an occluder over the left half shadows 50 %', () => {
  const st = surfaceStats(samples, [full], (_prj, p) => p[0] < 0, 1);
  expect(st.shadowPct).toBeCloseTo(50, 0);
  expect(st.coveredPct).toBeCloseTo(50, 0);
});

test('nothing lit: stats are empty, not NaN', () => {
  const away = createProjector({ position: [0, 0, -4] }); // behind the wall's back
  const st = surfaceStats(samples, [away], none, 1);
  expect(st.coveredPct).toBe(0);
  expect(st.lux.avg).toBe(0);
});

test('a wall lit from behind counts as lit, as the 3D view draws it', () => {
  const behind = { ...full, position: [0, 0, -4] as [number, number, number], pan: Math.PI };
  const st = surfaceStats(samples, [behind], none, 1);
  expect(st.coveredPct).toBeCloseTo(100);
});

test('two projectors stacked at one spot are checked for shadows separately', () => {
  const twin = { ...full, id: 'twin' };
  const st = surfaceStats(samples, [full, twin], (prj, p) => prj.id === 'twin' && p[0] < 0, 1);
  expect(st.shadowPct).toBe(0); // the left half is still lit by the first projector
  expect(st.blendPct).toBeCloseTo(50, 0);
});

test('the back and far sides of a building are neither lit nor in shadow, also when its faces are reversed', () => {
  const box = new THREE.BoxGeometry(4, 2, 3), inFront = (_p: unknown, p: number[]) => p[2] < 1.5 - 1e-6; // only the front face sees the projector
  const at = { ...full, position: [0, 0, 5.5] as [number, number, number] };
  const st = surfaceStats(sampleSurface(box, new THREE.Matrix4(), 0.1), [at], inFront, 1);
  expect(st.coveredPct).toBeCloseTo(100);
  expect(st.shadowPct).toBe(0);
  const inOut = sampleSurface(box, new THREE.Matrix4(), 0.1).map((s) => ({ ...s, normal: s.normal.map((v) => -v) as [number, number, number] }));
  expect(surfaceStats(inOut, [at], inFront, 1).coveredPct).toBeCloseTo(100);
  // a second wall inside, behind the front: shadow, unless it is known to be shut off from the beam
  const hollow = [...sampleSurface(box, new THREE.Matrix4(), 0.1), ...sampleSurface(wall, new THREE.Matrix4(), 0.1)];
  expect(surfaceStats(hollow, [at], inFront, 1).shadowPct).toBeCloseTo(50, 0);
  expect(surfaceStats(hollow, [at], inFront, 1, false, () => true).coveredPct).toBeCloseTo(100);
  // something in front of half of the front face still counts as shadow
  expect(surfaceStats(sampleSurface(box, new THREE.Matrix4(), 0.1), [at], (p, x) => inFront(p, x) || x[0] < 0, 1).shadowPct).toBeCloseTo(50, 0);
});

test('band shares: area per equal band, out-of-range values in the end bands', async () => {
  const { bandShares } = await import('../src/analysis/stats');
  const v = [{ v: -5, area: 1 }, { v: 10, area: 1 }, { v: 55, area: 2 }, { v: 99, area: 1 }, { v: 500, area: 5 }];
  expect(bandShares(v, 0, 100, 4)).toEqual([20, 0, 20, 60]);
  expect(bandShares([], 0, 1, 3)).toEqual([0, 0, 0]);
  const { stepShares } = await import('../src/analysis/stats');
  expect(stepShares(v, 0, 100, 4)).toEqual({ shares: [20, 0, 20, 10], over: 50 }); // above the maximum on its own
  expect(stepShares([{ v: 100, area: 1 }], 0, 100, 4)).toEqual({ shares: [0, 0, 0, 100], over: 0 }); // the maximum itself is still on the scale
  expect(stepShares(v, 0, 100, 0)).toEqual({ shares: [], over: 50 }); // a smooth scale
});

describe('fitRange (Auto legend range)', () => {
  it('spans the lit values, ignoring the brightest and darkest 2 % of the area, on round numbers', () => {
    const vs = Array.from({ length: 100 }, (_, i) => ({ v: 200 + i, area: 1 }));
    vs.push({ v: 5000, area: 1 }); // one hot spot does not stretch the scale
    expect(fitRange(vs)).toEqual([200, 300]);
  });
  it('gives a usable span when everything has one value', () => {
    const [lo, hi] = fitRange([{ v: 120, area: 1 }])!;
    expect(lo).toBeLessThan(120); expect(hi).toBeGreaterThan(120);
  });
  it('is null with nothing lit', () => { expect(fitRange([])).toBeNull(); });
});

import { histogramCurve } from '../src/analysis/histogram';
test('histogram curve: peaks where most area sits, scaled to 1', () => {
  const h = histogramCurve([{ v: 25, area: 3 }, { v: 75, area: 1 }], 0, 100);
  expect(h.length).toBe(60);
  expect(Math.max(...h)).toBe(1);
  expect(h.indexOf(1)).toBe(15); // 25 of 0–100 → bin 15
  expect(h[45]).toBeCloseTo(1 / 3, 5);
});
