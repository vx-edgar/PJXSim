import { test, expect } from 'vitest';
import { snapValue, snapVec, snapAngle, dragPlaneNormal } from '../src/scene/snap';
import { formatDistance, nearestVertex } from '../src/scene/measure-math';

test('snapValue rounds to the step and never returns -0', () => {
  expect(snapValue(0.26, 0.1)).toBeCloseTo(0.3);
  expect(Object.is(snapValue(-0.04, 0.1), 0)).toBe(true);
});

test('snapVec snaps every axis', () => {
  expect(snapVec([1.04, 2.26, -0.33], 0.1).map((v) => +v.toFixed(6))).toEqual([1, 2.3, -0.3]);
});

test('15 degree snap of 22 degrees is 15 (in radians)', () => {
  expect(snapAngle((22 * Math.PI) / 180, 15)).toBeCloseTo((15 * Math.PI) / 180);
});

test('objects drag on a horizontal plane', () => {
  expect(dragPlaneNormal()).toEqual([0, 1, 0]);
});

test('distance label', () => {
  expect(formatDistance([0, 0, 0], [3, 4, 0])).toBe('5.00 m');
});

test('measure snaps to a vertex 5 px away, not one 20 px away', () => {
  const verts = [{ screen: [105, 100] as [number, number], world: [1, 0, 0] as [number, number, number] }, { screen: [120, 100] as [number, number], world: [2, 0, 0] as [number, number, number] }];
  expect(nearestVertex(verts, [100, 100], 12)).toEqual([1, 0, 0]);
  expect(nearestVertex(verts.slice(1), [100, 100], 12)).toBeNull();
});
