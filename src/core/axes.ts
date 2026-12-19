// The person sees Z up (like most projection and CAD tools); data, files and three.js stay Y up.
// Every number shown or typed goes through these: x stays, internal -z is +Y, internal y is +Z.
import { Euler, Matrix4 } from 'three';
import type { Vec3 } from '../model/types';

export const toUp = (v: Vec3): Vec3 => [v[0], -v[2] || 0, v[1]];
export const fromUp = (u: Vec3): Vec3 => [u[0], u[2], -u[1] || 0];

// Rotation (Euler XYZ, radians) in the same change of axes: R_up = B R Bᵀ.
const B = new Matrix4().set(1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1);
const Bt = B.clone().transpose();
const clean = (v: number) => (Math.abs(v) < 1e-9 ? 0 : v);
function conj(r: Vec3, a: Matrix4, b: Matrix4): Vec3 {
  const m = a.clone().multiply(new Matrix4().makeRotationFromEuler(new Euler(...r))).multiply(b);
  const e = new Euler().setFromRotationMatrix(m);
  return [clean(e.x), clean(e.y), clean(e.z)];
}
export const rotToUp = (r: Vec3): Vec3 => conj(r, B, Bt);
export const rotFromUp = (r: Vec3): Vec3 => conj(r, Bt, B);

// Axis letters as the person reads them versus the data's (Y and Z swap; signs don't matter for planes and lines).
export type Axis = 'x' | 'y' | 'z';
export const axisFromUp = (a: Axis): Axis => (a === 'y' ? 'z' : a === 'z' ? 'y' : a);
export const axisToUp = axisFromUp;
// Size of a box (always positive) in the person's order: width X, depth Y, height Z.
export const sizeToUp = (v: Vec3): Vec3 => [v[0], v[2], v[1]];
