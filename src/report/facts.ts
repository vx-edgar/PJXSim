// Per-projector numbers for the report and CSV, measured at the image centre on whatever surface it hits.
// probe: the scene ray cast (viewport.probe), passed in so this stays pure and testable.
import { throwDistance } from '../model/hardware';
import type { Projector, Vec3 } from '../model/types';
import type { Probe } from '../scene/sync';
import { rayDirection, imageSizeAt } from '../model/frustum';
import { basis } from '../model/projector';
import { luxAt, nitsFromLux, pixelShapeAt, pixelSizeAt } from '../model/photometry';
import { add, dot, scale, sub } from '../core/vec';
import { focused, glass, sharpRange } from '../model/focus';
import { folded } from '../model/fold';

export interface ProjectorFacts {
  distance: number | null;   // lens to the surface at the image centre, m
  imageW: number | null; imageH: number | null; // image size on a plane square to the lens at that depth, m
  pixelMm: number | null; lux: number | null;   // at the image centre (lux is an estimate)
  stretch: number | null;    // that pixel's long side ÷ short side
  nits: number | null;       // the same light as the surface's gain sends it back (an estimate)
  gain?: number;             // of the surface it lands on
  focus?: { focal: number; stop: number; at: number; near: number; far: number } | null; // lens mm and F-number at this zoom; focused at, sharp from, to (Infinity: no end), metres from the lens front (an estimate); null: the maker's figures are not known
  hitSurface?: string; point?: Vec3; // where the image centre lands
}

// The throw ratio that makes the image `diagonal` metres across its corners from where the projector stands; null: not aimed at a surface.
// With lens shift the image centre moves as the lens zooms, and on a slanted surface its distance with it: a few rounds settle that.
export function zoomToDiagonal(p: Projector, diagonal: number, probe: Probe): number | null {
  let throwRatio = p.throwRatio;
  for (let i = 0; i < 6; i++) {
    const f = projectorFacts({ ...p, throwRatio }, probe, 1);
    if (f.imageW === null) return i ? throwRatio : null;
    const k = Math.hypot(f.imageW, f.imageH!) / diagonal;
    throwRatio *= k;
    if (Math.abs(k - 1) < 1e-4 || !(p.shiftH || p.shiftV)) break;
  }
  return throwRatio;
}

export function projectorFacts(real: Projector, probe: Probe, efficiency: number): ProjectorFacts {
  const p = folded(real), dir = rayDirection(p);
  // a folded beam is traced from where it leaves the mirror; its throw distance runs lens → mirror → surface
  const k = p.fold ? dot(sub(p.fold.c, p.position), p.fold.n) / dot(dir, p.fold.n) : 0;
  const hit = probe(add(p.position, scale(dir, k)), dir);
  if (!hit) return { distance: null, imageW: null, imageH: null, pixelMm: null, stretch: null, lux: null, nits: null };
  const depth = dot(sub(hit.point as Vec3, p.position), basis(p).forward);
  const img = imageSizeAt(p, depth);
  const g = glass(p), range = sharpRange(focused(p, depth));
  const lux = luxAt(p, hit.point, hit.normal, efficiency);
  return { distance: throwDistance(p, { ...hit, point: hit.point as Vec3, normal: hit.normal as Vec3 }).distance, imageW: img.width, imageH: img.height, pixelMm: pixelSizeAt(p, hit.point, hit.normal), stretch: pixelShapeAt(p, hit.point, hit.normal)?.stretch ?? null, lux, nits: nitsFromLux(lux, hit.gain), gain: hit.gain, focus: g && range && { focal: g.focal, stop: g.stop, ...range }, hitSurface: hit.surfaceId, point: hit.point as Vec3 };
}
