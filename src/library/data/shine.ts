// How a surface's gain falls off beside its brightest direction; null = the same from everywhere (matte).
import type { Surface } from '../../model/types';
import type { Shine } from '../../model/photometry';
import { fabricOf, gainOf } from './screens';
import { materialOf } from './materials';

type Lit = Pick<Surface, 'gain' | 'screen' | 'fabric' | 'halfGain'>;
// Degrees. A maker's viewing angle is taken from side to side, so half of it is each way.
export function halfOf(s: Lit): number {
  if (s.halfGain !== undefined) return s.halfGain;
  const f = fabricOf(s);
  return materialOf(s.fabric)?.half ?? (f && f.gain > 1 && f.angle < 180 ? f.angle / 2 : 0);
}
export function shineOf(s: Lit): Shine | null {
  const half = (halfOf(s) * Math.PI) / 180, hot = materialOf(s.fabric)?.hot;
  return half > 0 ? { rest: hot ? hot.rest : 0, extra: hot ? hot.extra : gainOf(s), half } : null;
}
