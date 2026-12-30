// Projector maths: plain data, no DOM or three.js, so it runs in Node tests.
// Orientation: pan about +Y (positive turns left), tilt about +X (positive aims up), roll about the lens axis.
// With pan = tilt = roll = 0 the projector aims along -Z, like a three.js camera (Euler order YXZ).
import type { Projector, Vec3 } from './types';
import { sub, dot, normalize } from '../core/vec';
import { newId } from '../core/ids';

export const PALETTE = ['#9aa7ff', '#3fb6ff', '#7ee06a', '#ffcc33', '#c77dff', '#ff5fa2', '#4de3d0', '#ffa04d'];
export const BODY_COLOUR = '#5a5d61'; // the case of a new projector: the dark grey of a Panasonic (Edgar)
let counter = 0;
const START_THROW = 1.5;
// The zoom a new projector gets with this lens: as near 1.5 as it goes.
export const startThrow = (l: Pick<LensLimits, 'throwMin' | 'throwMax'>) => Math.min(l.throwMax, Math.max(l.throwMin, START_THROW));

export function createProjector(fields: Partial<Projector> = {}): Projector {
  const n = counter++;
  return {
    id: newId('prj'), name: `Projector ${n + 1}`, color: PALETTE[n % PALETTE.length], bodyColor: BODY_COLOUR,
    position: [0, 2, 6], pan: 0, tilt: 0, roll: 0,
    throwRatio: START_THROW, shiftH: 0, shiftV: 0, lumens: 10000, resX: 1920, resY: 1200,
    brand: 'Generic', model: 'Custom projector', lensName: 'Zoom lens',
    limits: { throwMin: 0.3, throwMax: 10, shiftHMin: -100, shiftHMax: 100, shiftVMin: -100, shiftVMax: 100 },
    ref: { modelId: null, lensId: null },
    ...fields,
  };
}

export const aspect = (p: Pick<Projector, 'resX' | 'resY'>) => p.resX / p.resY;

// Rotate v by Ry(pan) * Rx(tilt) * Rz(roll).
function rotate(v: Vec3, pan: number, tilt: number, roll: number): Vec3 {
  let [x, y, z] = v;
  let c = Math.cos(roll), s = Math.sin(roll);
  [x, y] = [c * x - s * y, s * x + c * y];
  c = Math.cos(tilt); s = Math.sin(tilt);
  [y, z] = [c * y - s * z, s * y + c * z];
  c = Math.cos(pan); s = Math.sin(pan);
  [x, z] = [c * x + s * z, -s * x + c * z];
  return [x, y, z];
}

export interface Basis { right: Vec3; up: Vec3; forward: Vec3; }
export type Pose = Pick<Projector, 'pan' | 'tilt' | 'roll'>;

export function basis(p: Pose): Basis {
  return { right: rotate([1, 0, 0], p.pan, p.tilt, p.roll), up: rotate([0, 1, 0], p.pan, p.tilt, p.roll), forward: rotate([0, 0, -1], p.pan, p.tilt, p.roll) };
}

// Point in projector space: x right, y up, z = depth along the lens axis (positive in front).
export function toLocal(p: Pose & Pick<Projector, 'position'>, point: Vec3, b = basis(p)) {
  const d = sub(point, p.position);
  return { x: dot(d, b.right), y: dot(d, b.up), z: dot(d, b.forward) };
}

// Pan / tilt (radians) that aim the lens axis at a target point, keeping roll.
export function aimAt(p: Pick<Projector, 'position'>, target: Vec3) {
  const d = normalize(sub(target, p.position));
  return { pan: Math.atan2(-d[0], -d[2]), tilt: Math.asin(Math.max(-1, Math.min(1, d[1]))) };
}

// Library model + lens -> projector specs. Keeps position and aim, clamps zoom and shift to the new lens.
import type { ProjectorModel } from '../library/types';
import type { LensLimits } from './types';
import { clampShift } from './shift';
import { caseOffset } from './hardware';

// New model and lens, with what had to be clamped to fit the new lens (for the inspector's warning).
export function changeModel(p: Projector, m: ProjectorModel, lensId: string) {
  const lens = m.lenses.find((l) => l.id === lensId) ?? m.lenses[0];
  const { throwMin, throwMax, shiftHMin, shiftHMax, shiftVMin, shiftVMax, shiftCutH, shiftCutV } = lens;
  const limits: LensLimits = { throwMin, throwMax, shiftHMin, shiftHMax, shiftVMin, shiftVMax };
  if (shiftCutH && shiftCutV) Object.assign(limits, { shiftCutH, shiftCutV });
  const next: Projector = { ...p, brand: m.brand, model: m.model, lensName: lens.name, lumens: m.lumens, resX: m.resX, resY: m.resY,
    limits, ref: { modelId: m.id, lensId: lens.id } };
  // the real body and lens: the case sits where the pairing puts it, the beam start (position) stays put
  if (m.body) {
    next.hardware = { body: m.body, ...(lens.shape && { lens: lens.shape }), ...(lens.fit && { fit: lens.fit }) };
    next.body = caseOffset(next.hardware);
  } else if (p.hardware) { delete next.hardware; delete next.body; }
  if (m.clearance) next.clearance = m.clearance; else delete next.clearance;
  return clampToLens(next);
}
export const applyModel = (p: Projector, m: ProjectorModel, lensId: string): Projector => changeModel(p, m, lensId).projector;

export function clampToLens(p: Projector) {
  const L = p.limits, clamped: ('throw' | 'shiftH' | 'shiftV')[] = [];
  const c = (v: number, lo: number, hi: number, key: 'throw' | 'shiftH' | 'shiftV') => {
    const out = Math.min(hi, Math.max(lo, v));
    if (out !== v) clamped.push(key);
    return out;
  };
  const [shiftH, shiftV] = clampShift(L, p.shiftH, p.shiftV);
  if (Math.abs(shiftH - p.shiftH) > 1e-9) clamped.push('shiftH');
  if (Math.abs(shiftV - p.shiftV) > 1e-9) clamped.push('shiftV');
  const projector = { ...p, throwRatio: c(p.throwRatio, L.throwMin, L.throwMax, 'throw'), shiftH, shiftV };
  return { projector, clamped };
}
