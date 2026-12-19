import { describe, it, expect } from 'vitest';
import { shiftOutline, insideShift, clampShift, atShiftEdge } from '../src/model/shift';
import { clampToLens, createProjector } from '../src/model/projector';

const rect = { shiftHMin: -20, shiftHMax: 20, shiftVMin: -50, shiftVMax: 50 };
const cut = { ...rect, shiftCutH: 10, shiftCutV: 20 };

describe('lens shift range', () => {
  it('is a rectangle without a cut and an octagon with one', () => {
    expect(shiftOutline(rect)).toHaveLength(4);
    expect(shiftOutline(cut)).toHaveLength(8);
  });
  it('cut corners lose full vertical shift at full horizontal shift', () => {
    expect(insideShift(rect, 20, 50)).toBe(true);
    expect(insideShift(cut, 20, 50)).toBe(false);
    expect(insideShift(cut, 0, 50)).toBe(true);
    expect(insideShift(cut, 20, 0)).toBe(true);
  });
  it('clamps to the nearest point of the outline', () => {
    expect(clampShift(rect, 30, 10)).toEqual([20, 10]);
    expect(clampShift(rect, 5, 5)).toEqual([5, 5]);
    const [h, v] = clampShift(cut, 20, 50); // onto the cut edge from (10,50) to (20,30)
    expect(insideShift(cut, h, v)).toBe(true);
    expect(h).toBeCloseTo(12, 5); expect(v).toBeCloseTo(46, 5);
  });
  it('one-sided and fixed ranges', () => {
    const qw200 = { shiftHMin: 0, shiftHMax: 17, shiftVMin: -8, shiftVMax: 50 };
    expect(clampShift(qw200, -5, -20)).toEqual([0, -8]);
    const fixed = { shiftHMin: 0, shiftHMax: 0, shiftVMin: 0, shiftVMax: 0 };
    expect(clampShift(fixed, 10, 10)).toEqual([0, 0]);
    expect(atShiftEdge(fixed, 0, 0)).toBe(false);
  });
  it('knows when the shift is at the edge', () => {
    expect(atShiftEdge(rect, 20, 0)).toBe(true);
    expect(atShiftEdge(rect, 0, 0)).toBe(false);
    expect(atShiftEdge(cut, 15, 40)).toBe(true);
  });
  it('clampToLens reports the shift it had to move', () => {
    const p = { ...createProjector(), limits: { throwMin: 1, throwMax: 2, ...cut }, throwRatio: 1.5, shiftH: 20, shiftV: 50 };
    const { projector, clamped } = clampToLens(p);
    expect(clamped).toEqual(['shiftH', 'shiftV']);
    expect(insideShift(cut, projector.shiftH, projector.shiftV)).toBe(true);
  });
});
