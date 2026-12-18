// Lens shift range as an outline in (H %, V %): a rectangle from the min / max limits, with corners cut when the
// lens's data sheet draws them cut (Panasonic: full vertical shift only near zero horizontal shift).
import type { LensLimits } from './types';

export type ShiftPt = [number, number];
type Range = Pick<LensLimits, 'shiftHMin' | 'shiftHMax' | 'shiftVMin' | 'shiftVMax' | 'shiftCutH' | 'shiftCutV'>;

// Counter-clockwise outline. A cut takes shiftCutH off each corner along H and shiftCutV along V.
export function shiftOutline(L: Range): ShiftPt[] {
  const { shiftHMin: h0, shiftHMax: h1, shiftVMin: v0, shiftVMax: v1 } = L;
  const ch = Math.min(L.shiftCutH ?? 0, (h1 - h0) / 2), cv = Math.min(L.shiftCutV ?? 0, (v1 - v0) / 2);
  if (!(ch > 0 && cv > 0)) return [[h0, v0], [h1, v0], [h1, v1], [h0, v1]];
  return [[h0 + ch, v0], [h1 - ch, v0], [h1, v0 + cv], [h1, v1 - cv], [h1 - ch, v1], [h0 + ch, v1], [h0, v1 - cv], [h0, v0 + cv]];
}

const EPS = 1e-6;
const cross = (a: ShiftPt, b: ShiftPt, p: ShiftPt) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);

export function insideShift(L: Range, h: number, v: number): boolean {
  if (h < L.shiftHMin - EPS || h > L.shiftHMax + EPS || v < L.shiftVMin - EPS || v > L.shiftVMax + EPS) return false;
  if (L.shiftHMax - L.shiftHMin < EPS || L.shiftVMax - L.shiftVMin < EPS) return true; // a line or a point: the box is the range
  const o = shiftOutline(L);
  return o.every((a, i) => cross(a, o[(i + 1) % o.length], [h, v]) >= -EPS * (1 + Math.hypot(...a)));
}

// Nearest allowed shift: unchanged when inside, else the closest point on the outline.
export function clampShift(L: Range, h: number, v: number): ShiftPt {
  const box: ShiftPt = [Math.min(L.shiftHMax, Math.max(L.shiftHMin, h)), Math.min(L.shiftVMax, Math.max(L.shiftVMin, v))];
  if (insideShift(L, ...box)) return insideShift(L, h, v) ? [h, v] : box;
  const o = shiftOutline(L);
  let best: ShiftPt = o[0], d = Infinity;
  o.forEach((a, i) => {
    const b = o[(i + 1) % o.length], dx = b[0] - a[0], dy = b[1] - a[1], len = dx * dx + dy * dy;
    const t = len ? Math.max(0, Math.min(1, ((h - a[0]) * dx + (v - a[1]) * dy) / len)) : 0;
    const q: ShiftPt = [a[0] + t * dx, a[1] + t * dy], dq = (q[0] - h) ** 2 + (q[1] - v) ** 2;
    if (dq < d) { d = dq; best = q; }
  });
  return best;
}

// True when the shift sits on the outline (the beam turns orange, like the zoom limit).
export function atShiftEdge(L: Range, h: number, v: number, tol = 0.25): boolean {
  if (L.shiftHMax - L.shiftHMin < EPS && L.shiftVMax - L.shiftVMin < EPS) return false; // a fixed axis is not a limit being hit
  const o = shiftOutline(L);
  return o.some((a, i) => {
    const b = o[(i + 1) % o.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return len > EPS && Math.abs(cross(a, b, [h, v])) / len <= tol;
  });
}
