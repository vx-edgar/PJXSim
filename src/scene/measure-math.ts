import type { Vec3 } from '../model/types';
import { length, sub } from '../core/vec';
export const formatDistance = (a: Vec3, b: Vec3) => `${length(sub(b, a)).toFixed(2)} m`;
// Nearest vertex within `radius` screen pixels of the cursor, or null.
export function nearestVertex(verts: { screen: [number, number]; world: Vec3 }[], cursor: [number, number], radius: number): Vec3 | null {
  let best: Vec3 | null = null, bestD = radius;
  for (const v of verts) {
    const d = Math.hypot(v.screen[0] - cursor[0], v.screen[1] - cursor[1]);
    if (d <= bestD) { bestD = d; best = v.world; }
  }
  return best;
}
