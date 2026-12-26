// Pass or fail for page 1 of the Technical report, and the lines of its dimensioned drawings. Pure, so it is unit-tested; setting-out.ts draws them.
import type { Projector, Vec3 } from '../model/types';
import { insideShift } from '../model/shift';
import { projectPoint } from '../model/frustum';
import { throughPlate } from '../model/fold';
import { sub } from '../core/vec';
import type { TargetKey } from './design';

export interface Check { item: string; target: string; design: string; pass: boolean; }
export interface Figures { lit: number; lux: number; contrast: number | null; pixel: number }

// One line per target the person typed. Judged on the rounded figure, the one that is printed.
export function targetChecks(t: Partial<Record<TargetKey, number>>, f: Figures): Check[] {
  const line = (item: string, target: number | undefined, value: number | null, digits: number, most: boolean, show: (v: string) => string, est = ''): Check[] => {
    if (target == null || value == null) return [];
    const v = +value.toFixed(digits);
    return [{ item, target: `${most ? '≤' : '≥'} ${show(String(target))}`, design: show(value.toFixed(digits)) + est, pass: most ? v <= target : v >= target }];
  };
  return [
    ...line('Surfaces lit', t.lit, f.lit, 0, false, (v) => `${v}%`),
    ...line('Average brightness', t.lux, f.lux, 0, false, (v) => `${v} lux`, ' est.'),
    ...line('Average contrast in the ambient light', t.contrast, f.contrast, 1, false, (v) => `${v}:1`, ' est.'),
    ...line('Average pixel size', t.pixel, f.pixel, 1, true, (v) => `${v} mm`),
  ];
}

// Zoom and shift inside the lens's range. A custom lens has none.
export const inLens = (p: Projector) => p.ref.lensId === 'custom' || (p.throwRatio >= p.limits.throwMin - 1e-3 && p.throwRatio <= p.limits.throwMax + 1e-3 && insideShift(p.limits, p.shiftH, p.shiftV));

// Does a (folded) projector's light reach a person standing at `feet`? reach: how far that light gets towards a point before a surface stops it.
export const inBeam = (p: Projector, feet: Vec3, height: number, reach: (point: Vec3) => number) => [0.3, 0.6, 0.95].some((k) => {
  const at: Vec3 = [feet[0], feet[1] + height * k, feet[2]];
  return !!projectPoint(p, at) && (!p.fold || throughPlate(p.fold, p.position, at)) && reach(at) > Math.hypot(...sub(at, p.position)) - 0.3; // 0.3: leaning on the wall is still in the beam
});

// Values along one axis, sorted, those closer than 5 cm taken as one.
export function stops(vs: number[]): number[] {
  return [...vs].sort((a, b) => a - b).filter((v, i, all) => i === 0 || v - all[i - 1] >= 0.05);
}
