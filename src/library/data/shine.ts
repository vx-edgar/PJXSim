// How a surface's gain falls off beside its brightest direction; null = the same from everywhere (matte).
import type { Surface } from '../../model/types';
import type { Shine } from '../../model/photometry';
import { fabricOf, gainOf } from './screens';
import { FROSTED, isFrosted, materialOf } from './materials';

type Lit = Pick<Surface, 'gain' | 'screen' | 'fabric' | 'halfGain' | 'through'>;
// Degrees. A maker's viewing angle is taken from side to side, so half of it is each way.
export function halfOf(s: Lit): number {
  if (s.halfGain !== undefined) return s.halfGain;
  if (isFrosted(s)) return FROSTED.half!;
  const f = fabricOf(s);
  return materialOf(s.fabric)?.half ?? (f && f.gain > 1 && f.angle < 180 ? f.angle / 2 : 0);
}
// The gain of frosted glass is an average over all directions, as if it spread the light evenly. It doesn't: the narrower it spreads, the brighter in line with the lens.
// This is the average of 1 / (1 + (angle / half)²) over the light's side of the glass, so the hot spot holds no more light than goes through.
export const spreadOf = (half: number) => { let s = 0; const n = 400, d = Math.PI / 2 / n; for (let i = 0; i < n; i++) { const t = (i + 0.5) * d; s += Math.sin(2 * t) / (1 + (t / half) ** 2) * d; } return s; };
export function shineOf(s: Lit): Shine | null {
  const half = (halfOf(s) * Math.PI) / 180, hot = materialOf(s.fabric)?.hot;
  if (half > 0 && isFrosted(s)) return { rest: 0, extra: gainOf(s) / spreadOf(half), half };
  return half > 0 ? { rest: hot ? hot.rest : 0, extra: hot ? hot.extra : gainOf(s), half } : null;
}
// The share of light a metal sends on as a (blurred) mirror: what its hot spot adds up to over all directions. 0 = not a metal.
export const mirrorOf = (s: Lit) => { const hot = materialOf(s.fabric)?.hot, half = (halfOf(s) * Math.PI) / 180; return hot && half > 0 ? Math.min(0.9, hot.extra * spreadOf(half)) : 0; };
