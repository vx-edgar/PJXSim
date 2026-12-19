// Per-projector numbers for the report and CSV, measured at the image centre on whatever surface it hits.
// probe: the scene ray cast (viewport.probe), passed in so this stays pure and testable.
import type { Projector, Vec3 } from '../model/types';
import type { Probe } from '../scene/sync';
import { rayDirection, imageSizeAt } from '../model/frustum';
import { basis } from '../model/projector';
import { luxAt, pixelSizeAt } from '../model/photometry';
import { dot, sub } from '../core/vec';

export interface ProjectorFacts {
  distance: number | null;   // lens to the surface at the image centre, m
  imageW: number | null; imageH: number | null; // image size on a plane square to the lens at that depth, m
  pixelMm: number | null; lux: number | null;   // at the image centre (lux is an estimate)
  hitSurface?: string; point?: Vec3; // where the image centre lands
}

export function projectorFacts(p: Projector, probe: Probe, efficiency: number): ProjectorFacts {
  const hit = probe(p.position, rayDirection(p));
  if (!hit) return { distance: null, imageW: null, imageH: null, pixelMm: null, lux: null };
  const depth = dot(sub(hit.point as Vec3, p.position), basis(p).forward);
  const img = imageSizeAt(p, depth);
  return { distance: hit.distance, imageW: img.width, imageH: img.height, pixelMm: pixelSizeAt(p, hit.point, hit.normal), lux: luxAt(p, hit.point, hit.normal, efficiency), hitSurface: hit.surfaceId, point: hit.point as Vec3 };
}
