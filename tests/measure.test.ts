import { test, expect } from 'vitest';
import { nearestOnSegments, nearestSegment, closestOnAxis, boxSnapPoints, tapeEnd, atLength } from '../src/scene/measure-math';

test('snaps to the nearest point along an edge, within the radius only', () => {
  const seg: any = [[{ screen: [0, 0], world: [0, 0, 0] }, { screen: [100, 0], world: [10, 0, 0] }]];
  expect(nearestOnSegments(seg, [30, 5], 10)).toEqual([3, 0, 0]);
  expect(nearestOnSegments(seg, [30, 50], 10)).toBeNull();
});

test('axis lock: the point on the X line through a nearest the view ray', () => {
  // ray straight down at x = 4 from above: closest point on the X axis line through the origin is x = 4
  const p = closestOnAxis([4, 10, 0], [0, -1, 0], [0, 0, 0], 0);
  p.forEach((v, i) => expect(v).toBeCloseTo([4, 0, 0][i], 9));
  const q = closestOnAxis([2, 3, 10], [0, 0, -1], [0, 1, 0], 1); // looking along -Z at height 3: Y line gives y = 3
  q.forEach((v, i) => expect(v).toBeCloseTo([0, 3, 0][i], 9));
});

test('boxSnapPoints: 8 corners, 12 edge middles and 6 side middles', () => {
  const pts = boxSnapPoints([0, 0, 0], [2, 4, 6]);
  expect(pts).toHaveLength(26);
  expect(pts).toContainEqual([0, 0, 0]); expect(pts).toContainEqual([2, 4, 6]); // corners
  expect(pts).toContainEqual([1, 0, 0]); // middle of an edge
  expect(pts).toContainEqual([1, 2, 6]); // middle of a side
  expect(pts).not.toContainEqual([1, 2, 3]); // not the centre
});

test('tape: off an edge it ends square to that edge; a typed length keeps the direction', () => {
  expect(tapeEnd([0, 1, 0], [3, 5, 0], [0, 1, 0])).toEqual([3, 1, 0]); // from an upright edge: straight across
  expect(tapeEnd([0, 1, 0], [3, 5, 0])).toEqual([3, 5, 0]); // from a point: where it was clicked
  expect(atLength([1, 0, 0], [3, 0, 0], 5)).toEqual([6, 0, 0]);
  expect(atLength([1, 0, 0], [3, 0, 0], -1)).toEqual([0, 0, 0]); // negative: the other way
  expect(atLength([1, 0, 0], [1, 0, 0], 5)).toBeNull();
});

test('nearestSegment gives the direction of the edge it hit', () => {
  const hit = nearestSegment([[{ screen: [0, 0], world: [0, 0, 0] }, { screen: [100, 0], world: [0, 0, 10] }]], [50, 3], 10)!;
  expect(hit.p).toEqual([0, 0, 5]); expect(hit.dir).toEqual([0, 0, 1]);
});
