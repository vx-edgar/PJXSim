// Clearance check: free space on each side of a projector's case, against the maker's minimum (Projector.clearance).
// Plain maths: the scene's surfaces come in through a probe (ray → first hit), other projectors as boxes.
import type { Clearance, Projector, Vec3 } from './types';
import { basis } from './projector';
import { bodyToBeam, NO_FIT } from './hardware';
import { STACK_AXIS, stackGap, stackOffsets, stackPitch, unitsOf } from './stack';
import { add, dot, scale, sub } from '../core/vec';

export const SIDES = ['front', 'back', 'left', 'right', 'top', 'bottom'] as const;
export type Side = typeof SIDES[number];
// side → body axis (0 x right, 1 y up, 2 z back) and sign
const FACE: Record<Side, [number, number]> = { right: [0, 1], left: [0, -1], top: [1, 1], bottom: [1, -1], back: [2, 1], front: [2, -1] };

// The case as a world box: centre, unit axes (right, up, back of the case) and half sizes. A stack is one box round its cases.
// Null without a real body.
export interface Box { c: Vec3; ax: [Vec3, Vec3, Vec3]; h: Vec3; }
export function caseBox(p: Projector): Box | null {
  const hw = p.hardware;
  if (!hw || !p.body) return null;
  const rows = bodyToBeam(hw.body, hw.fit ?? NO_FIT).rows, b = basis(p);
  const world = (l: Vec3): Vec3 => add(add(scale(b.right, l[0]), scale(b.up, l[1])), scale(b.forward, -l[2])); // projector frame → world
  const axis = (i: number) => world([rows[0][i], rows[1][i], rows[2][i]]);
  const h: Vec3 = [hw.body.width / 2, hw.body.height / 2, hw.body.depth / 2], off = stackOffsets(p);
  if (p.stack) h[STACK_AXIS[p.stack.side][0]] += (stackPitch(p) * (off.length - 1)) / 2;
  return { c: add(p.position, world(add(p.body, scale(off[off.length - 1], 0.5)))), ax: [axis(0), axis(1), axis(2)], h };
}

// Distance along a ray (unit dir) to a box, or null when it misses (slab test).
export function rayBox(o: Vec3, d: Vec3, box: Box): number | null {
  const q = sub(o, box.c);
  let lo = -Infinity, hi = Infinity;
  for (let i = 0; i < 3; i++) {
    const oi = dot(q, box.ax[i]), di = dot(d, box.ax[i]), h = box.h[i];
    if (Math.abs(di) < 1e-12) { if (Math.abs(oi) > h) return null; continue; }
    const a = (-h - oi) / di, b = (h - oi) / di;
    lo = Math.max(lo, Math.min(a, b)); hi = Math.min(hi, Math.max(a, b));
  }
  return hi >= Math.max(lo, 0) ? Math.max(lo, 0) : null;
}

export interface ClearanceIssue { id: string; side: Side; need: number; free: number; }
export interface ClearanceResult { issues: ClearanceIssue[]; noData: string[]; checked: string[]; }

const INSET = 0.01; // rays start just inside the face, so a wall touching the case still counts
// shortcut: 5×5 rays per face, so a thin pole between rays can be missed; switch to a box-overlap test if that matters.
const GRID = [-0.95, -0.5, 0, 0.5, 0.95];

// Every side with a published minimum: the nearest surface or other case straight out from that face.
export function checkClearance(list: Projector[], probe: (o: Vec3, d: Vec3) => { distance: number } | null,
  clearanceOf: (p: Projector) => Clearance | undefined): ClearanceResult {
  const boxes = new Map(list.map((p) => [p.id, caseBox(p)] as const));
  const out: ClearanceResult = { issues: [], noData: [], checked: [] };
  for (const p of list) {
    const cl = clearanceOf(p), box = boxes.get(p.id);
    if (!cl || !box || !SIDES.some((s) => cl[s] != null)) { out.noData.push(p.id); continue; }
    out.checked.push(p.id);
    for (const side of SIDES) {
      const need = cl[side];
      if (need == null || !(need > 0)) continue;
      const [i, sg] = FACE[side], n = scale(box.ax[i], sg), [j, k] = [0, 1, 2].filter((x) => x !== i);
      let free = unitsOf(p) > 1 && STACK_AXIS[p.stack!.side][0] === i ? stackGap(p) : Infinity; // the next case in its own stack
      for (const u of GRID) for (const v of GRID) {
        const o = add(box.c, add(scale(n, box.h[i] - INSET), add(scale(box.ax[j], u * box.h[j]), scale(box.ax[k], v * box.h[k]))));
        const hit = probe(o, n);
        if (hit) free = Math.min(free, hit.distance - INSET);
        for (const [id, b] of boxes) if (id !== p.id && b) { const t = rayBox(o, n, b); if (t != null) free = Math.min(free, t - INSET); }
      }
      if (free < need - 1e-6) out.issues.push({ id: p.id, side, need, free: Math.max(0, free) });
    }
  }
  return out;
}
