// The number under the pointer in a share preview: the same light the shader draws there (blend and shadows counted), the projectors' own, without the ambient light.
import { blendWeight, luxAt, pixelSizeAt } from '../model/photometry';
import type { Projector, Settings, Vec3 } from '../model/types';

// null: no projector's light lands here. pitch: mm, the finest pixel there. lux: an estimate.
export function hoverValue(projectors: Projector[], point: Vec3, normal: Vec3, s: Pick<Settings, 'efficiency' | 'blend'>, shadowed: (x: Projector, p: Vec3) => boolean): { lux: number; pitch: number } | null {
  let W = 0, blended = 0, sum = 0, pitch = Infinity;
  for (const x of projectors) {
    const lux = luxAt(x, point, normal, s.efficiency);
    if (!lux) continue;
    const w = blendWeight(x, point);
    W += w;
    if (shadowed(x, point)) continue;
    sum += lux; blended += w * lux; pitch = Math.min(pitch, pixelSizeAt(x, point, normal)!);
  }
  return pitch < Infinity ? { lux: s.blend && W ? blended / W : sum, pitch } : null;
}
