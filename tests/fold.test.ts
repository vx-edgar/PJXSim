import { test, expect } from 'vitest';
import { createProjector, basis } from '../src/model/projector';
import { folded, plateOf, beamOnPlate, fitPlate, throughPlate, DEFAULT_MIRROR } from '../src/model/fold';
import { luxAt } from '../src/model/photometry';

const close = (a: number[], b: number[], d = 6) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], d));

test('a 45° fold mirror sends a level beam straight up, from a lens image behind the plate', () => {
  const p = createProjector({ layerId: 'l', position: [0, 1, 0], mirror: { ...DEFAULT_MIRROR, distance: 0.5, tilt: Math.PI / 4 } });
  close(basis(p).forward, [0, 0, -1]);
  const f = folded(p), pl = plateOf(p)!;
  close(pl.c, [0, 1, -0.5]);
  const up = basis(f).forward;
  expect(Math.abs(up[1])).toBeCloseTo(1, 6); // folded 90°: straight up or down
  // the mirror image of the lens sits as far behind the plate as the lens is in front of it, on the folded axis
  close(f.position, [0, 1 + 0.5 * Math.sign(up[1]) * -1, -0.5]);
  expect(f.lumens).toBeCloseTo(p.lumens * 0.95, 6);
  expect(f.shiftH).toBe(-p.shiftH);
  // light lands past the mirror, along the folded axis, never on the far side of the plate
  const hit: [number, number, number] = [0, 1 + Math.sign(up[1]) * 3, -0.5];
  expect(throughPlate(f.fold!, f.position, hit)).toBe(true);
  expect(luxAt(f, hit, [0, -Math.sign(up[1]), 0])).toBeGreaterThan(0);
  expect(luxAt(f, [0, 1 - Math.sign(up[1]) * 3, -0.5], [0, Math.sign(up[1]), 0])).toBe(0);
});

test('the plate reports a beam that misses it, and Fit plate to beam sizes it to the next 10 mm', () => {
  const p = createProjector({ layerId: 'l', position: [0, 1, 0], mirror: { ...DEFAULT_MIRROR, distance: 1, width: 0.1, height: 0.1 } });
  expect(beamOnPlate(p)!.ok).toBe(false);
  const fit = fitPlate(p)!;
  const q = { ...p, mirror: { ...p.mirror!, ...fit } };
  expect(beamOnPlate(q)!.ok).toBe(true);
  expect(Math.round(fit.width * 1000) % 10).toBe(0);
  expect(fit.width).toBeGreaterThan(fit.height); // a 16:10 image is wider than tall
});

test('no mirror: the projector is unchanged', () => {
  const p = createProjector({ layerId: 'l' });
  expect(folded(p)).toBe(p);
});
