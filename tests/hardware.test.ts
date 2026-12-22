import { test, expect } from 'vitest';
import { cutRect, beamStart, caseOffset, beamDirection, bodyToBeam, toBeam, lensLength, tipOffset, throwDistance } from '../src/model/hardware';
import { length, scale } from '../src/core/vec';
import { rayDirection } from '../src/model/frustum';
import { createProjector } from '../src/model/projector';
import { near } from './helpers';
import type { BodyShape } from '../src/model/types';

const body: BodyShape = { width: 0.6, height: 0.35, depth: 0.78, mountX: 0, mountY: 0.175 };

test('cut corners: a box keeps 4 points, each chamfer adds one, rounding adds an arc', () => {
  expect(cutRect(1, 0.5)).toHaveLength(4);
  expect(cutRect(1, 0.5, [0.1, 0.1, 0, 0])).toHaveLength(6);
  expect(cutRect(1, 0.5, [0.1, 0, 0, 0], true).length).toBeGreaterThan(8);
  for (const [x, y] of cutRect(1, 0.5, [0.1, 0.05, 0.02, 0.2], true)) { expect(Math.abs(x)).toBeLessThanOrEqual(0.5 + 1e-9); expect(Math.abs(y)).toBeLessThanOrEqual(0.25 + 1e-9); }
});

test('straight lens: the beam starts on the lens axis, nodal behind the lens front; the case sits behind it', () => {
  const fit = { protrusion: 0.2, nodal: 0.05 };
  const s = beamStart(body, fit);
  near(s[0], 0); near(s[1], 0); near(s[2], -0.39 - 0.2 + 0.05);
  const c = caseOffset({ body, fit });
  near(c[0], 0); near(c[1], 0); near(c[2], 0.54);
});

test('lens off centre: the case moves the other way', () => {
  const c = caseOffset({ body: { ...body, mountX: 0.1, mountY: 0.1 }, fit: { protrusion: 0, nodal: 0 } });
  near(c[0], -0.1); near(c[1], 0.075); near(c[2], 0.39);
});

test('periscope lens turned 90° left: the case is on the beam\'s left, behind the lens', () => {
  const fit = { protrusion: 0.2, nodal: 0, turnYaw: 90 };
  const d = beamDirection(fit); near(d[0], -1); near(d[2], 0);
  const c = caseOffset({ body, fit });
  near(c[0], -0.59); near(c[1], 0); near(c[2], 0);
  const t = bodyToBeam(body, fit), ahead = toBeam(t, [beamStart(body, fit)[0] - 1, 0, -0.59]);
  near(ahead[2], -1); // one metre along the beam is -Z in the beam frame
});

test('mirror lens turned back and up: the beam frame stays right-handed', () => {
  const t = bodyToBeam(body, { protrusion: 0.3, nodal: 0, turnYaw: 180, turnPitch: 30 });
  const [r, u, f] = t.rows;
  const cross = [r[1] * u[2] - r[2] * u[1], r[2] * u[0] - r[0] * u[2], r[0] * u[1] - r[1] * u[0]];
  cross.forEach((x, i) => near(x, f[i]));
});

test('lens length adds the rear block and barrel steps', () => {
  near(lensLength({ barrel: [[0.178, 0.1], [0.163, 0.2]], block: [0.198, 0.203, 0.12] }), 0.42);
});

test('picking a model with a body copies the hardware and puts the case behind the beam start', async () => {
  const { changeModel } = await import('../src/model/projector');
  const m = { id: 'x', brand: 'B', model: 'M', lumens: 1, resX: 1920, resY: 1200, source: '', body,
    lenses: [{ id: 'l', name: 'L', throwMin: 1, throwMax: 2, shiftHMin: 0, shiftHMax: 0, shiftVMin: 0, shiftVMax: 0, shape: { barrel: [[0.15, 0.2]] as [number, number][] }, fit: { protrusion: 0.2, nodal: 0.05 } }] };
  const p = changeModel(createProjector({ position: [1, 2, 3] }), m, 'l').projector;
  expect(p.position).toEqual([1, 2, 3]);
  expect(p.hardware?.lens?.barrel).toHaveLength(1);
  near(p.body![2], 0.54);
  const plain = { ...m, id: 'y', body: undefined };
  const q = changeModel(p, plain, 'l').projector;
  expect(q.hardware).toBeUndefined(); expect(q.body).toBeUndefined();
});

test('throw distance is from the lens front: the nodal point sits fit.nodal behind it; none without a real lens', () => {
    expect(tipOffset({ hardware: { body: { width: 1, height: 1, depth: 1, mountX: 0, mountY: 0.5 }, fit: { protrusion: 0.1, nodal: 0.058 } } })).toBe(0.058);
    expect(tipOffset({})).toBe(0);
});

test('throw distance follows the beam and ends in vertical line with the +', () => {
    const wall = (pan: number, tilt: number, shiftH: number, shiftV: number, extra = {}) => {
      const p = createProjector({ position: [0, 0, 0], pan, tilt, shiftH, shiftV, ...extra }), dir = rayDirection(p);
      const point = scale(dir, -5 / dir[2]); // screen plane z = -5
      return { point, ...throwDistance(p, { point, normal: [0, 0, 1], distance: length(point) }) };
    };
    expect(wall(0, 0, 0, 50).distance).toBeCloseTo(5, 9); // vertical shift: same distance, straight ahead, under the +
    const turned = wall(0.5, 0, 0, 50);
    expect(turned.distance).toBeCloseTo(5 / Math.cos(0.5), 9); // turned: along the beam, longer than square to the wall
    for (const w of [turned, wall(0.5, 0.2, 30, -40), wall(-0.3, 0, 20, 0)]) {
      expect(w.foot[0]).toBeCloseTo(w.point[0], 9); expect(w.foot[2]).toBeCloseTo(-5, 9);
    }
    const plain = wall(0.4, 0.3, 0, 0); // no shift: the + itself
    plain.foot.forEach((c, i) => expect(c).toBeCloseTo(plain.point[i], 9));
    expect(wall(0, 0, 0, 50, { hardware: { body: { width: 1, height: 1, depth: 1, mountX: 0, mountY: 0.5 }, fit: { protrusion: 0.1, nodal: 0.1 } } }).distance).toBeCloseTo(4.9, 9);
    // straight down onto a floor: straight down, whatever the shift
    const down = throwDistance(createProjector({ position: [0, 4, 0], tilt: -Math.PI / 2, shiftV: 40 }), { point: [0, 0, -1], normal: [0, 1, 0], distance: Math.hypot(4, 1) });
    expect(down.distance).toBeCloseTo(4, 9);
});
