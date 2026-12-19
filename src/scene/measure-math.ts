import { fmtLen } from '../core/length';
import type { Vec3 } from '../model/types';
import { length, sub } from '../core/vec';
export const formatDistance = (a: Vec3, b: Vec3) => fmtLen(length(sub(b, a)));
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
export function nearestOnSegments(segs: [Pt, Pt][], cursor: [number, number], radius: number): Vec3 | null {
  let best: Vec3 | null = null, bestD = radius;
  for (const [a, b] of segs) {
    const dx = b.screen[0] - a.screen[0], dy = b.screen[1] - a.screen[1], len2 = dx * dx + dy * dy;
    const t = len2 ? Math.min(1, Math.max(0, ((cursor[0] - a.screen[0]) * dx + (cursor[1] - a.screen[1]) * dy) / len2)) : 0;
    const d = Math.hypot(a.screen[0] + t * dx - cursor[0], a.screen[1] + t * dy - cursor[1]);
    if (d <= bestD) { bestD = d; best = [0, 1, 2].map((k) => a.world[k] + t * (b.world[k] - a.world[k])) as Vec3; }
  }
  return best;
}

// The point on the line through `a` along `axis` (0 x, 1 y, 2 z) closest to a view ray: measuring "straight along X / Y / Z".
export function closestOnAxis(origin: Vec3, dir: Vec3, a: Vec3, axis: 0 | 1 | 2): Vec3 {
  const u = [0, 0, 0] as Vec3; u[axis] = 1;
  const w = sub(a, origin);
  const b = dir[axis], d = w[0] * u[0] + w[1] * u[1] + w[2] * u[2], dd = dir[0] * dir[0] + dir[1] * dir[1] + dir[2] * dir[2];
  const e = dir[0] * w[0] + dir[1] * w[1] + dir[2] * w[2];
  const den = dd - b * b; // |dir|²·|u|² − (dir·u)²
  const s = Math.abs(den) < 1e-9 ? 0 : (b * e - dd * d) / den; // parameter along the axis from a
  const out = [...a] as Vec3; out[axis] += s;
  return out;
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
