import { fmtLen } from '../core/length';
import { toUp } from '../core/axes';
import { angleColor, arcColor, measureColor, originColor } from '../core/view-prefs';
import { arcLength, setOf } from './auto-dimensions';
import type { Measurement, Vec3 } from '../model/types';
import { add, dot, length, normalize, scale, sub } from '../core/vec';
export const formatDistance = (a: Vec3, b: Vec3) => fmtLen(length(sub(b, a)));
// From the origin: the axis, and a minus on its negative side, as in the inspector's Position.
const fromOrigin = ({ auto, a, b }: Measurement) => { const k = ['x', 'y', 'z'].indexOf(auto?.what ?? ''); return k < 0 ? '' : `${'XYZ'[k]} ${toUp(sub(b, a))[k] < 0 ? '-' : ''}`; };
// What a dimension shows: its length, the length along a curve, or the degrees. R and Ø as on a drawing.
export const measureText = (m: Measurement) => (m.auto?.what === 'radius' ? 'R ' : m.auto?.what === 'diameter' ? 'Ø ' : '') + fromOrigin(m) + (m.arc?.angle ? `${+m.arc.deg.toFixed(1)}°` : m.arc ? fmtLen(arcLength(m.arc)) : formatDistance(m.a, m.b));
// Its own colour, or the one Settings gives its kind.
export const colorOf = (m: Measurement) => m.color ?? (m.arc ? (m.arc.angle ? angleColor : arcColor) : m.auto && setOf(m.auto.what) === 'origin' ? originColor : measureColor).value;
// Nearest vertex within `radius` screen pixels of the cursor, or null.
export function nearestVertex(verts: { screen: [number, number]; world: Vec3 }[], cursor: [number, number], radius: number): Vec3 | null {
  let best: Vec3 | null = null, bestD = radius;
  for (const v of verts) {
    const d = Math.hypot(v.screen[0] - cursor[0], v.screen[1] - cursor[1]);
    if (d <= bestD) { bestD = d; best = v.world; }
  }
  return best;
}

type Pt = { screen: [number, number]; world: Vec3 };
// Nearest point on any segment within `radius` screen pixels of the cursor (world point interpolated along it), or null.
export const nearestOnSegments = (segs: [Pt, Pt][], cursor: [number, number], radius: number): Vec3 | null => nearestSegment(segs, cursor, radius)?.p ?? null;
// The same, with the direction of the segment it is on.
export function nearestSegment(segs: [Pt, Pt][], cursor: [number, number], radius: number): { p: Vec3; dir: Vec3 } | null {
  let best: { p: Vec3; dir: Vec3 } | null = null, bestD = radius;
  for (const [a, b] of segs) {
    const dx = b.screen[0] - a.screen[0], dy = b.screen[1] - a.screen[1], len2 = dx * dx + dy * dy;
    const t = len2 ? Math.min(1, Math.max(0, ((cursor[0] - a.screen[0]) * dx + (cursor[1] - a.screen[1]) * dy) / len2)) : 0;
    const d = Math.hypot(a.screen[0] + t * dx - cursor[0], a.screen[1] + t * dy - cursor[1]);
    if (d <= bestD) { bestD = d; best = { p: [0, 1, 2].map((k) => a.world[k] + t * (b.world[k] - a.world[k])) as Vec3, dir: normalize(sub(b.world, a.world)) }; }
  }
  return best;
}

// The point on the line through `a` along `axis` (0 x, 1 y, 2 z) closest to a view ray: measuring "straight along X / Y / Z".
export function closestOnAxis(origin: Vec3, dir: Vec3, a: Vec3, axis: 0 | 1 | 2): Vec3 {
  const u = [0, 0, 0] as Vec3; u[axis] = 1;
  return closestOnLine(origin, dir, a, u);
}
// The same for a line in any direction u (length 1).
export function closestOnLine(origin: Vec3, dir: Vec3, a: Vec3, u: Vec3): Vec3 {
  const w = sub(a, origin);
  const b = dot(dir, u), d = dot(w, u), dd = dot(dir, dir), e = dot(dir, w);
  const den = dd - b * b; // |dir|²·|u|² − (dir·u)²
  const s = Math.abs(den) < 1e-9 ? 0 : (b * e - dd * d) / den; // parameter along the line from a
  return add(a, scale(u, s));
}
// Where the tape ends when pulled from a to p: off an edge (dir) it is square to that edge.
export const tapeEnd = (a: Vec3, p: Vec3, dir?: Vec3): Vec3 => (dir ? sub(p, scale(dir, dot(sub(p, a), dir))) : p);
// The same pull at a typed length (negative = the other way); null while there is no direction yet.
export function atLength(a: Vec3, b: Vec3, len: number): Vec3 | null {
  const v = sub(b, a), l = length(v);
  return l < 1e-6 ? null : add(a, scale(v, len / l));
}

// Snap points of a box: 8 corners, the middle of its 12 edges and of its 6 sides (local coordinates).
export function boxSnapPoints(min: Vec3, max: Vec3): Vec3[] {
  const v = (t: number[]) => [0, 1, 2].map((k) => min[k] + t[k] * (max[k] - min[k])) as Vec3, out: Vec3[] = [];
  for (const x of [0, 0.5, 1]) for (const y of [0, 0.5, 1]) for (const z of [0, 0.5, 1]) {
    const mids = [x, y, z].filter((t) => t === 0.5).length;
    if (mids < 3) out.push(v([x, y, z])); // corners (0 mids), edge middles (1), side middles (2); not the box centre
  }
  return out;
}
