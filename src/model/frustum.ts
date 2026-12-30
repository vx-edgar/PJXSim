// Throw ratio + lens shift -> frustum. Throw ratio = throw distance / image width.
// Lens shift is a % of image width (H) or height (V), measured from the lens axis.
import type { Projector, Vec3 } from './types';
import { aspect, basis, toLocal, aimAt, type Basis } from './projector';
import { add, scale, sub, normalize } from '../core/vec';

type Optics = Pick<Projector, 'throwRatio' | 'shiftH' | 'shiftV' | 'resX' | 'resY'>;
export interface Frustum { left: number; right: number; bottom: number; top: number; width: number; height: number; }

// Image window at 1 m along the lens axis, in projector space.
export function frustumAtUnit(p: Optics): Frustum {
  const w = 1 / p.throwRatio, h = w / aspect(p);
  const cx = (p.shiftH / 100) * w, cy = (p.shiftV / 100) * h;
  return { left: cx - w / 2, right: cx + w / 2, bottom: cy - h / 2, top: cy + h / 2, width: w, height: h };
}

export function imageSizeAt(p: Optics, distance: number) {
  const f = frustumAtUnit(p);
  return { width: f.width * distance, height: f.height * distance };
}

// The image against the maker's smallest / largest image for the lens (diagonal, m): 'big' or 'small' when outside it.
export function imageOutside(img: { width: number; height: number }, limits?: [number, number]): 'big' | 'small' | null {
  if (!limits) return null;
  const d = Math.hypot(img.width, img.height);
  return d > limits[1] * 1.005 ? 'big' : d < limits[0] * 0.995 ? 'small' : null; // half a percent: a typed size right at the limit is fine
}

// The maker's range comes from the library, told here as for glass() (model/focus.ts): share previews carry no library.
let limitsOf: (p: Pick<Projector, 'ref' | 'resX' | 'resY'>) => [number, number] | undefined = () => undefined;
export const useImageLimits = (fn: typeof limitsOf) => { limitsOf = fn; };
export const makerLimits = (p: Pick<Projector, 'ref' | 'resX' | 'resY'>) => (p.ref.lensId === 'custom' ? undefined : limitsOf(p));

// The image has reached the maker's smallest or largest diagonal (m) for the lens, or is past it.
export function atSizeLimit(img: { width: number; height: number }, limits?: [number, number]): boolean {
  const d = Math.hypot(img.width, img.height);
  return !!limits && (d >= limits[1] * 0.995 || d <= limits[0] * 1.005);
}

// Normalised image coords (0..1) of a world point when it is inside the beam, else null.
export function projectPoint(p: Projector, point: Vec3, b: Basis = basis(p), f: Frustum = frustumAtUnit(p)) {
  const l = toLocal(p, point, b);
  if (l.z <= 0) return null;
  const x = l.x / l.z, y = l.y / l.z;
  if (x < f.left || x > f.right || y < f.bottom || y > f.top) return null;
  return { u: (x - f.left) / f.width, v: (y - f.bottom) / f.height, local: l };
}

// World direction of the ray through image coords (u, v); (0.5, 0.5) is the image centre.
export function rayDirection(p: Projector, u = 0.5, v = 0.5, b: Basis = basis(p), f: Frustum = frustumAtUnit(p)): Vec3 {
  const x = f.left + u * f.width, y = f.bottom + v * f.height;
  const d = add(add(b.forward, scale(b.right, x)), scale(b.up, y));
  return scale(d, 1 / Math.hypot(...d));
}

// The four image corners at depth `distance`, in world space.
export function cornersAt(p: Projector, distance: number, b: Basis = basis(p), f: Frustum = frustumAtUnit(p)): Vec3[] {
  return [[f.left, f.bottom], [f.right, f.bottom], [f.right, f.top], [f.left, f.top]].map(([x, y]) =>
    add(p.position, scale(add(add(b.forward, scale(b.right, x)), scale(b.up, y)), distance)));
}

// Pan / tilt (keeping roll) that put the image centre, lens shift included, on target. A few corrective steps:
// aim the lens axis, see where the shifted centre ray points, and turn by the difference.
export function aimCentreAt(p: Projector, target: Vec3): { pan: number; tilt: number } {
  let q = { ...p, ...aimAt(p, target) };
  const want = normalize(sub(target, p.position));
  for (let i = 0; i < 6; i++) {
    const now = rayDirection(q, 0.5, 0.5), fwd = basis(q).forward;
    q = { ...q, ...aimAt(q, add(p.position, add(fwd, sub(want, now)))) };
  }
  return { pan: q.pan, tilt: q.tilt };
}
