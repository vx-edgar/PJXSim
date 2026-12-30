// Pass or fail for page 1 of the Technical report, and the lines of its dimensioned drawings. Pure, so it is unit-tested; setting-out.ts draws them.
import type { Projector, Vec3 } from '../model/types';
import { insideShift } from '../model/shift';
import { projectPoint } from '../model/frustum';
import { throughPlate } from '../model/fold';
import { sub } from '../core/vec';
import type { TargetKey } from './design';

export interface Check { key: TargetKey | 'limits' | 'people'; item: string; target: string; design: string; pass: boolean; avg?: { text: string; pass: boolean }; weakPass?: boolean; } // avg: of all faces together, beside the weakest one in `design`; both must pass
export interface Figures { ambient?: number; lit: number; lux: number; contrast: number | null; pixel: number; worst?: Partial<Record<'lit' | 'lux' | 'pixel' | 'even', { value: number; face: string } | null>>; mean?: { lit: number; lux: number; pixel: number } } // worst: of the weakest face, when the stage has several; judged instead of the whole. mean: of those faces together, judged and shown beside it

// One line per target the person typed. Judged on the rounded figure, the one that is printed.
export function targetChecks(t: Partial<Record<TargetKey, number>>, f: Figures): Check[] {
  const line = (key: TargetKey, item: string, target: number | undefined, value: number | null, digits: number, most: boolean, show: (v: string) => string, est = '', short = item, mean?: number, face?: string): Check[] => {
    if (target == null || value == null) return [];
    const v = +value.toFixed(digits), ok = (x: number) => (most ? x <= target : x >= target);
    if (f.mean) { // two columns: the average, and the weakest face with its letter
      const avg = mean == null ? undefined : { text: show(mean.toFixed(digits)), pass: ok(+mean.toFixed(digits)) }, weakPass = ok(v);
      return [{ key, item: short, target: `${most ? '≤' : '≥'} ${show(String(target))}`, design: show(value.toFixed(digits)) + (face ? ` (${face})` : ''), pass: weakPass && avg?.pass !== false, avg, weakPass }];
    }
    return [{ key, item, target: `${most ? '≤' : '≥'} ${show(String(target))}`, design: show(value.toFixed(digits)) + est, pass: ok(v) }];
  };
  const w = f.worst ?? {}, on = (k: 'lit' | 'lux' | 'pixel' | 'even', word: string) => (w[k]?.face ? `, ${word} (${w[k]!.face})` : ''), lux = w.lux?.value ?? f.lux;
  const m = f.mean, ratio = (l: number) => (f.ambient ? (l + f.ambient) / f.ambient : 0), left = 1 - (t.loss ?? 0) / 100;
  const contrast = f.contrast == null || !w.lux || !f.ambient ? f.contrast : (lux + f.ambient) / f.ambient;
  return [
    ...line('lit', `Surfaces lit${on('lit', 'least lit face')}`, t.lit, w.lit?.value ?? f.lit, 0, false, (v) => `${v}%`, '', 'Surfaces lit', m?.lit, w.lit?.face),
    ...line('lux', `Average brightness${on('lux', 'darkest face')}`, t.lux, lux, 0, false, (v) => `${v} lux`, ' est.', 'Brightness, estimate', m?.lux, w.lux?.face),
    ...line('loss', `Average after ${t.loss}% light loss`, t.loss ? t.lux : undefined, lux * (1 - (t.loss ?? 0) / 100), 0, false, (v) => `${v} lux`, ' est.', `After ${t.loss}% light loss, estimate`, m && m.lux * left, w.lux?.face),
    ...line('even', `Evenness, lowest ÷ highest of 9 points${on('even', 'least even face')}`, t.even, w.even?.value ?? null, 0, false, (v) => `${v}%`, ' est.', 'Evenness, lowest ÷ highest of 9 points, estimate', undefined, w.even?.face),
    ...line('contrast', `Average contrast in the ambient light${on('lux', 'darkest face')}`, t.contrast, contrast, 1, false, (v) => `${v}:1`, ' est.', 'Contrast in the ambient light, estimate', m && ratio(m.lux), w.lux?.face),
    ...line('pixel', `Average pixel size${on('pixel', 'coarsest face')}`, t.pixel, w.pixel?.value ?? f.pixel, 1, true, (v) => `${v} mm`, '', 'Pixel size', m?.pixel, w.pixel?.face),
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
