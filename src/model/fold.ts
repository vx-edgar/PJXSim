// Fold mirror: a flat plate in front of the lens that bounces the beam (short-throw, ceiling and bounce rigs).
// The light past the mirror is the light of a "folded" projector: the real one reflected in the plate's plane.
// Analysis uses that folded projector, lit only past the plate and only through it (throughPlate).
import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import type { FoldMirror, Plate, Projector, Vec3 } from './types';
import { basis } from './projector';
import { frustumAtUnit } from './frustum';
import { totalLumens } from './stack';
import { add, dot, scale, sub } from '../core/vec';

export const DEFAULT_MIRROR: FoldMirror = { on: true, distance: 0.3, tilt: Math.PI / 4, turn: 0, width: 0.4, height: 0.3, reflect: 0.95 };

// The plate: centre on the lens axis, facing the lens, tilted about the projector's right axis, then turned about the lens axis.
export function plateOf(p: Projector): Plate | null {
  const m = p.mirror;
  if (!m?.on) return null;
  const b = basis(p), V = (v: Vec3) => new Vector3(...v);
  const q = new Quaternion().setFromAxisAngle(V(b.forward), m.turn).multiply(new Quaternion().setFromAxisAngle(V(b.right), m.tilt));
  const r = (v: Vec3, k: number) => V(v).applyQuaternion(q).multiplyScalar(k).toArray() as Vec3;
  return { c: add(p.position, scale(b.forward, m.distance)), n: r(b.forward, -1), u: r(b.right, m.width / 2), v: r(b.up, m.height / 2) };
}

// Where a ray from `from` towards `to` crosses the plate, in plate units (|s|, |t| <= 1 is on it); null if parallel or behind.
export function onPlate(pl: Plate, from: Vec3, to: Vec3): { s: number; t: number } | null {
  const d = sub(to, from), den = dot(d, pl.n);
  if (Math.abs(den) < 1e-12) return null;
  const k = dot(sub(pl.c, from), pl.n) / den;
  if (k <= 0) return null;
  const h = sub(add(from, scale(d, k)), pl.c);
  return { s: dot(h, pl.u) / dot(pl.u, pl.u), t: dot(h, pl.v) / dot(pl.v, pl.v) };
}

// A folded projector lights a point only if the point is on the mirror's front side and its ray passes through the plate.
export function throughPlate(pl: Plate, from: Vec3, point: Vec3) {
  if (dot(sub(point, pl.c), pl.n) <= 0) return false;
  const h = onPlate(pl, from, point);
  return !!h && Math.abs(h.s) <= 1 && Math.abs(h.t) <= 1;
}

// The beam's four corner rays on the plate (plate units); the plate is missed where any |s| or |t| > 1.
export function beamOnPlate(p: Projector, pl = plateOf(p)) {
  if (!pl) return null;
  const b = basis(p), f = frustumAtUnit(p);
  const corners = [[f.left, f.bottom], [f.right, f.bottom], [f.right, f.top], [f.left, f.top]].map(([x, y]) =>
    onPlate(pl, p.position, add(p.position, add(b.forward, add(scale(b.right, x), scale(b.up, y))))));
  const ok = corners.every((h) => h && Math.abs(h.s) <= 1 + 1e-9 && Math.abs(h.t) <= 1 + 1e-9);
  return { corners, ok };
}

// Plate size that just takes the whole beam, centred where it is, rounded up to the next 10 mm.
export function fitPlate(p: Projector): { width: number; height: number } | null {
  const m = p.mirror, on = beamOnPlate(p);
  if (!m || !on || on.corners.some((h) => !h)) return null;
  const up = (x: number) => Math.ceil(x * 100 - 1e-9) / 100;
  return { width: up(m.width * Math.max(...on.corners.map((h) => Math.abs(h!.s)))), height: up(m.height * Math.max(...on.corners.map((h) => Math.abs(h!.t)))) };
}

// The projector as seen in the mirror: reflected position and aim (the image's left / right swaps, so shift H flips sign),
// lumens times the mirror's reflectivity, and the plate it must shine through. A stack's units shine as one: their lumens add up,
// and an image on part of the chip gets only that part's light. Unchanged for a single projector without a mirror on its whole chip.
export function folded(p: Projector): Projector {
  const pl = plateOf(p);
  const lumens = totalLumens(p) * (p.chip ?? 1);
  if (!pl) return lumens !== p.lumens ? { ...p, lumens } : p;
  const n = new Vector3(...pl.n).normalize();
  const S = new Matrix4().set(1 - 2 * n.x * n.x, -2 * n.x * n.y, -2 * n.x * n.z, 0, -2 * n.y * n.x, 1 - 2 * n.y * n.y, -2 * n.y * n.z, 0, -2 * n.z * n.x, -2 * n.z * n.y, 1 - 2 * n.z * n.z, 0, 0, 0, 0, 1);
  const R = new Matrix4().makeRotationFromEuler(new Euler(p.tilt, p.pan, p.roll, 'YXZ'));
  const e = new Euler().setFromRotationMatrix(S.multiply(R).multiply(new Matrix4().makeScale(-1, 1, 1)), 'YXZ'); // reflect, then flip local X back to a true rotation
  const d = dot(sub(p.position, pl.c), pl.n);
  return { ...p, position: sub(p.position, scale(n.toArray() as Vec3, 2 * d / n.length())), tilt: e.x, pan: e.y, roll: e.z, shiftH: -p.shiftH,
    lumens: lumens * (p.mirror!.reflect ?? 1), fold: pl };
}

// Where a ray of a (folded) projector's light starts: at the mirror for a folded one, k = lens → mirror along dir.
export function beamStart(f: Projector, dir: Vec3) {
  const k = f.fold ? dot(sub(f.fold.c, f.position), f.fold.n) / dot(dir, f.fold.n) : 0;
  return { from: add(f.position, scale(dir, k)), k };
}
