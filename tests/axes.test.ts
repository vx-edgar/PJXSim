import { describe, expect, it } from 'vitest';
import { Euler, Vector3 } from 'three';
import { toUp, fromUp, rotToUp, rotFromUp, axisFromUp, axisToUp } from '../src/core/axes';

describe('Z-up display frame', () => {
  it('height is Z: internal Y up shows as Z, internal -Z (away) shows as +Y', () => {
    expect(toUp([1, 2, 3])).toEqual([1, -3, 2]);
    expect(fromUp(toUp([1, 2, 3]))).toEqual([1, 2, 3]);
  });
  it('a turn about the vertical shows as a Z rotation and maps a point the same way', () => {
    const r = rotToUp([0, 0.5, 0]);
    expect(r[0]).toBeCloseTo(0); expect(r[1]).toBeCloseTo(0); expect(r[2]).toBeCloseTo(0.5);
    const p: [number, number, number] = [1, 0.3, -2], rIn: [number, number, number] = [0.2, -0.7, 0.4];
    const a = new Vector3(...p).applyEuler(new Euler(...rIn)).toArray();
    const b = new Vector3(...toUp(p)).applyEuler(new Euler(...rotToUp(rIn))).toArray();
    toUp(a as any).forEach((v, i) => expect(b[i]).toBeCloseTo(v));
    rotFromUp(rotToUp(rIn)).forEach((v, i) => expect(v).toBeCloseTo(rIn[i]));
  });
  it('axis letters swap Y and Z', () => {
    expect(axisFromUp('z')).toBe('y'); expect(axisFromUp('y')).toBe('z'); expect(axisFromUp('x')).toBe('x');
    expect(axisToUp('y')).toBe('z');
  });
});
