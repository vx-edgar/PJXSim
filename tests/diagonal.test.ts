import { test, expect } from 'vitest';
import { projectorFacts, zoomToDiagonal } from '../src/report/facts';
import { createProjector } from '../src/model/projector';
import { fmtDiag } from '../src/core/length';
import type { Vec3 } from '../src/model/types';

// a flat, endless wall through z = 0, turned `deg` degrees off square
const wall = (deg: number) => (o: Vec3, d: Vec3) => {
  const a = (deg * Math.PI) / 180, n: Vec3 = [Math.sin(a), 0, Math.cos(a)], dot = (x: Vec3, y: Vec3) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2];
  const t = -dot(o, n) / dot(d, n);
  return t > 0 ? { point: [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t], normal: n, distance: t, surfaceId: 's' } : null;
};
const at = (p: ReturnType<typeof createProjector>, probe: any) => { const f = projectorFacts(p, probe, 1); return Math.hypot(f.imageW!, f.imageH!); };

for (const [name, deg, shift] of [['square on', 0, {}], ['with lens shift', 0, { shiftH: 20, shiftV: 40 }], ['with lens shift on a slanted wall', 30, { shiftH: 30, shiftV: 40 }]] as const)
  test(`a typed diagonal is the image's diagonal: ${name}`, () => {
    const p = createProjector({ position: [0, 2, 8], pan: 0, tilt: 0, throwRatio: 1.5, ...shift }), probe = wall(deg) as any;
    for (const inches of [100, 200, 300]) expect(at({ ...p, throwRatio: zoomToDiagonal(p, inches * 0.0254, probe)! }, probe) / 0.0254).toBeCloseTo(inches, 0);
  });

test('not aimed at a surface: no zoom to give', () => expect(zoomToDiagonal(createProjector(), 5, () => null)).toBe(null));
test('the diagonal reads in inches', () => expect(fmtDiag(4, 3)).toBe('196.9"'));
