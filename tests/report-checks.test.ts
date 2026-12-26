import { test, expect } from 'vitest';
import { inBeam, inLens, stops, targetChecks } from '../src/report/checks';
import { createProjector } from '../src/model/projector';
import type { Vec3 } from '../src/model/types';

test('a target is judged on the figure that is printed, and only when it was typed', () => {
  const f = { lit: 89.6, lux: 99.4, contrast: null, pixel: 6.04 };
  const r = targetChecks({ lit: 90, lux: 100, contrast: 10, pixel: 6 }, f);
  expect(r.map((x) => [x.design, x.pass])).toEqual([['90%', true], ['99 lux est.', false], ['6.0 mm', true]]);
  expect(targetChecks({}, f)).toEqual([]);
});

test('zoom outside the lens fails', () => {
  const p = createProjector({ throwRatio: 1.5, limits: { throwMin: 1, throwMax: 2, shiftHMin: -50, shiftHMax: 50, shiftVMin: -50, shiftVMax: 50 }, ref: { modelId: 'x', lensId: 'y' } });
  expect(inLens(p)).toBe(true);
  expect(inLens({ ...p, throwRatio: 2.2 })).toBe(false);
  expect(inLens({ ...p, shiftV: 60 })).toBe(false);
});

test('people in the beam, beside it, and behind a wall', () => {
  const p = createProjector({ position: [0, 1.5, 10], pan: 0, tilt: 0, throwRatio: 1.5 }), clear = () => Infinity;
  const at = (x: number, z: number, reach: (q: Vec3) => number = clear) => inBeam(p, [x, 0, z], 1.8, reach);
  expect(at(0, 2)).toBe(true);
  expect(at(9, 2)).toBe(false);
  expect(at(0, 14)).toBe(false);
  expect(at(0, 2, () => 5)).toBe(false);
});

test('dimension stops are sorted and those at one spot count once', () => {
  expect(stops([2.2, 0, -2.2, 0.02])).toEqual([-2.2, 0, 2.2]);
});
