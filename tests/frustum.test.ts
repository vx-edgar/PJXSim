import { test, expect } from 'vitest';
import { createProjector, basis, aimAt, toLocal } from '../src/model/projector';
import { atSizeLimit, frustumAtUnit, imageSizeAt, imageOutside, projectPoint, rayDirection } from '../src/model/frustum';
import { near } from './helpers';

// 16:9, TR 1.0, 10 000 lm, 5 m in front of a wall at z = 0 facing +Z.
const p = createProjector({ position: [0, 0, 5], throwRatio: 1, resX: 1920, resY: 1080, lumens: 10000 });

test('default orientation aims down -Z', () => {
  const b = basis(p);
  near(b.forward[2], -1); near(b.right[0], 1); near(b.up[1], 1);
});

test('throw ratio -> image size', () => {
  const s = imageSizeAt(p, 5);
  near(s.width, 5); near(s.height, 5 * 1080 / 1920);
});

test('lens shift moves the image by % of its size', () => {
  const f = frustumAtUnit({ ...p, shiftV: 50, shiftH: -10 });
  near(f.bottom, 0); near(f.top, 1080 / 1920);
  near((f.left + f.right) / 2, -0.1);
});

test('point in / out of beam and behind the lens', () => {
  expect(projectPoint(p, [2.4, 0, 0])).not.toBeNull();
  expect(projectPoint(p, [2.6, 0, 0])).toBeNull();
  expect(projectPoint(p, [0, 0, 6])).toBeNull();
  const c = projectPoint(p, [0, 0, 0])!; near(c.u, 0.5); near(c.v, 0.5);
});

test('aimAt points the lens axis at the target', () => {
  const q = { ...p, position: [1, 2, 3] as [number, number, number] };
  Object.assign(q, aimAt(q, [-2, 0.5, -4]));
  const l = toLocal(q, [-2, 0.5, -4]);
  near(l.x, 0, 1e-9); near(l.y, 0, 1e-9);
  expect(l.z).toBeGreaterThan(0);
  const d = rayDirection(q, 0.5, 0.5);
  near(d[0] * d[0] + d[1] * d[1] + d[2] * d[2], 1);
});

test('aim lock: the shifted image centre lands on the target from anywhere', async () => {
  const { aimCentreAt, rayDirection } = await import('../src/model/frustum');
  const { createProjector } = await import('../src/model/projector');
  const t: [number, number, number] = [1, 2, -5];
  for (const [pos, sh, sv] of [[[0, 3, 4], 0, 30], [[-3, 1, 2], 20, -10], [[4, 6, 0], -15, 45]] as const) {
    const p = createProjector({ position: [...pos] as any, shiftH: sh, shiftV: sv, roll: 0.1 });
    Object.assign(p, aimCentreAt(p, t));
    const d = rayDirection(p, 0.5, 0.5), want = t.map((v, i) => v - p.position[i]), n = Math.hypot(...want);
    d.forEach((v, i) => expect(v).toBeCloseTo(want[i] / n, 4));
  }
});

test('image size against the maker\'s range', () => {
  const lim: [number, number] = [0.762, 7.62]; // 30-300 in
  expect(imageOutside({ width: 6.46, height: 4.04 }, lim)).toBe(null); // 300 in, 16:10: right at the limit
  expect(imageOutside({ width: 8, height: 5 }, lim)).toBe('big');
  expect(imageOutside({ width: 0.5, height: 0.3 }, lim)).toBe('small');
  expect([[6.46, 4.04], [8, 5], [0.5, 0.3], [4, 2.5]].map(([width, height]) => atSizeLimit({ width, height }, lim))).toEqual([true, true, true, false]); // reached or past it
  expect(atSizeLimit({ width: 80, height: 50 }, undefined)).toBe(false);
  expect(imageOutside({ width: 80, height: 50 }, undefined)).toBe(null); // no published range: no warning
});
