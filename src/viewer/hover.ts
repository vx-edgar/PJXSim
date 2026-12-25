// The number under the pointer in a share preview: the same light the shader draws there (blend and shadows counted), the projectors' own, without the ambient light.
import { towards, blendWeight, luxAt, pixelSizeAt } from '../model/photometry';
import type { Projector, Settings, Vec3 } from '../model/types';

// null: no projector's light lands here. pitch: mm, the finest pixel there. lux: an estimate.
export function hoverValue(projectors: Projector[], point: Vec3, normal: Vec3, s: Pick<Settings, 'efficiency' | 'blend'>, shadowed: (x: Projector, p: Vec3, n: Vec3) => boolean, rear = false): { lux: number; pitch: number } | null {
  let W = 0, blended = 0, sum = 0, pitch = Infinity;
  for (const x of projectors) {
    const n = rear ? towards(x, point, normal) : normal, lux = luxAt(x, point, n, s.efficiency);
    if (!lux) continue;
    const w = blendWeight(x, point);
    W += w;
    if (shadowed(x, point, n)) continue;
    sum += lux; blended += w * lux; pitch = Math.min(pitch, pixelSizeAt(x, point, n)!);
  }
  return pitch < Infinity ? { lux: s.blend && W ? blended / W : sum, pitch } : null;
}
