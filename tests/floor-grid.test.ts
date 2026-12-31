import { expect, test } from 'vitest';
import { floorGrid } from '../src/model/floor-grid';

test('the floor grid has whole squares round 0,0, near the size asked for', () => {
  expect(floorGrid(1, 60)).toEqual({ size: 60, squares: 60 });
  expect(floorGrid(0.5, 20)).toEqual({ size: 20, squares: 40 });
  expect(floorGrid(3, 10)).toEqual({ size: 12, squares: 4 }); // even, so a line runs through the middle
  expect(floorGrid(5, 1)).toEqual({ size: 10, squares: 2 });
});
test('a slip of the keyboard neither breaks nor freezes the view', () => {
  expect(floorGrid(0.001, 1000).squares).toBe(2000);
  expect(floorGrid(0, NaN)).toEqual({ size: 60, squares: 60 });
});
