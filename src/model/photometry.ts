// Brightness and pixel maths on a surface point. ESTIMATES for planning, not site measurements.
// Lux = (lumens x efficiency) / A(z) x cos(incidence) / cos(off-axis), where A(z) is the image area on a plane
// square to the lens axis at the point's depth z. Projector light only: ambient light is kept out and lowers the contrast instead.
// The analysis shader (src/analysis/shader.ts) mirrors these formulas: keep them in step.
import type { Projector, Vec3 } from './types';
import { basis } from './projector';
import { frustumAtUnit, projectPoint } from './frustum';
import { sub, dot, length, scale } from '../core/vec';
import { throughPlate } from './fold';

// A point's normal turned to the lens, for a surface that takes light from either side (a rear-projection screen).
export const towards = (p: Projector, point: Vec3, normal: Vec3): Vec3 => dot(normal, sub(p.position, point)) < 0 ? scale(normal, -1) : normal;

const ARCMIN_PER_RAD = (180 * 60) / Math.PI;

// Basis and frustum of a projector: pass them in when asking about many points, they cost more than the rest.
export const optics = (p: Projector) => ({ b: basis(p), f: frustumAtUnit(p) });

// depth z, distance r and cos(incidence) for a lit, front-facing point; null otherwise.
function geometry(p: Projector, point: Vec3, normal: Vec3, { b, f }: ReturnType<typeof optics>) {
  const hit = projectPoint(p, point, b, f);
  if (!hit || (p.fold && !throughPlate(p.fold, p.position, point))) return null;
  const toLens = sub(p.position, point);
  const r = length(toLens);
  const cosT = dot(normal, toLens) / r;
  if (cosT <= 0) return null; // surface faces away from the lens
  return { z: hit.local.z, r, cosT, area: hit.local.z ** 2 * f.width * f.height };
}

export function luxAt(p: Projector, point: Vec3, normal: Vec3, efficiency = 1, o = optics(p)): number {
  const g = geometry(p, point, normal, o);
  return g ? ((p.lumens * efficiency) / g.area) * g.cosT / (g.z / g.r) : 0;
}

// Coverage dims each projector against the brightest one: the most light any of them puts at its own image centre.
// `centre`: where that is on the surfaces (null: it hits nothing). A surface with gain above 1 raises it, so its image still fits; one below 1 just looks darker. Tiny when none lands, 0 without projectors.
export const brightestLux = (list: Projector[], centre: (id: string) => { point: Vec3; normal: Vec3; gain?: number } | null, efficiency = 1) =>
  list.reduce((m, p) => { const h = centre(p.id); return h ? Math.max(m, luxAt(p, h.point, h.normal, efficiency) * Math.max(1, h.gain ?? 1)) : m; }, list.length ? 1e-6 : 0);
export const DIMMEST = 0.08; // light level (of 1) kept by the weakest projector in Coverage, so what it covers still shows
export const UNLIT = 0.15; // Coverage draws the bare wall this dark, so weak light still looks like light; ambient light lifts it

// Luminance towards a viewer straight in front. Gain: what the surface sends back, against a matte white reference (1). It never changes the lux.
// From a seat a shiny surface counts its angle instead: seenGain below.
export const nitsFromLux = (lux: number, gain = 1) => (lux * gain) / Math.PI;

// A silver or metallic surface sends most light where a mirror would, so its gain depends on where the lens and the viewer are.
// gain = rest + extra / (1 + (angle off the mirror direction / half)²): at `half` radians the extra is halved, as makers print it.
export interface Shine { rest: number; extra: number; half: number }
// rear: a rear-projection screen; on its far side the brightest direction is straight on through it.
export function seenGain(s: Shine, lens: Vec3, point: Vec3, normal: Vec3, eye: Vec3, rear = false): number {
  const d = sub(point, lens), v = sub(eye, point), out = rear && dot(d, normal) * dot(v, normal) > 0 ? d : sub(d, scale(normal, 2 * dot(d, normal)));
  const off = Math.acos(Math.min(1, Math.max(-1, dot(out, v) / (length(out) * length(v))))) / s.half;
  return s.rest + s.extra / (1 + off * off);
}

// Typical ambient light on a projection surface, lux: planning values, not site measurements. Indoor values are the
// maintained illuminances of EN 12464-1 (via engineeringtoolbox.com/light-level-rooms-d_708.html); street: EN 13201
// pedestrian classes (P1 15 lx average); dark venues and night sites: typical, no standard sets them.
export const AMBIENT_PRESETS: { id: string; name: string; example: string; lux: number }[] = [
  { id: 'blackout', name: 'Blackout', example: 'no light at all', lux: 0 },
  { id: 'night', name: 'Outdoor night', example: 'field or dark site, no street lamps', lux: 1 },
  { id: 'show', name: 'Show (house dark)', example: 'only exit and aisle lights on', lux: 5 },
  { id: 'street', name: 'Street at night', example: 'street with lamps', lux: 15 },
  { id: 'theatre', name: 'Theatre (house lights)', example: 'audience walking in', lux: 150 },
  { id: 'office', name: 'Office', example: 'desks under ceiling lights', lux: 500 },
  { id: 'auditorium', name: 'Auditorium', example: 'lecture with the lights on', lux: 500 },
  { id: 'retail', name: 'Retail / mall', example: 'bright shops, supermarket', lux: 750 },
];
// How the image stands out from the ambient light: (projected + ambient) / ambient; Infinity in the dark.
export const contrastRatio = (lux: number, ambient: number) => (ambient > 0 ? (lux + ambient) / ambient : Infinity);
// The brightness scales until the person sets another maximum; they never fit themselves to the scene, so an even wall has one even colour.
// Nits share the scale of lux, ÷ π: 500 lux on matte white is 159 nits, so both units show it in the same colour. 16:1 is just over the 15:1 of AVIXA's contrast standard for reading and deciding.
export const BRIGHT_MAX = { lux: 500, contrast: 16 };
// The same for the pixel maps. One arc-minute, the finest detail an eye sees, is 10 mm from 34 m and 2 mm (500 px/m) from 7 m.
export const PIXEL_MAX = { mm: 10, density: 500 };
export const contrastWord = (c: number) => (c < 3 ? 'washed out' : c < 5 ? 'weak' : c < 10 ? 'readable' : 'strong');

// Square root of one projector pixel's footprint on the surface, in mm.
export function pixelSizeAt(p: Projector, point: Vec3, normal: Vec3, o = optics(p)): number | null {
  const g = geometry(p, point, normal, o);
  if (!g) return null;
  return 1000 * Math.sqrt((g.area / (p.resX * p.resY)) * (g.z / g.r) / g.cosT);
}

// The shape of one pixel on the surface, mm: its longest and shortest way across, and stretch = long ÷ short (1 = square, 2 = twice as long as wide).
// How fast each pixel coordinate changes along the surface is a 2 × 2 matrix; its singular values are 1 ÷ short and 1 ÷ long, so √(long × short) is pixelSizeAt.
export function pixelShapeAt(p: Projector, point: Vec3, normal: Vec3, o = optics(p)): { long: number; short: number; stretch: number } | null {
  const g = geometry(p, point, normal, o);
  if (!g) return null;
  const { right, up, forward } = o.b, d = sub(point, p.position), onto = (axis: Vec3, step: number) => { // one pixel coordinate's gradient, laid onto the surface
    const v = scale(sub(axis, scale(forward, dot(d, axis) / g.z)), 1 / (g.z * step));
    return sub(v, scale(normal, dot(v, normal)));
  };
  const s = onto(right, o.f.width / p.resX), t = onto(up, o.f.height / p.resY), sum = dot(s, s) + dot(t, t), det = Math.sqrt(Math.max(dot(s, s) * dot(t, t) - dot(s, t) ** 2, 1e-12));
  const q = Math.sqrt(Math.max(sum * sum - 4 * det * det, 0)), fast = Math.sqrt((sum + q) / 2);
  return { long: (1000 * fast) / det, short: 1000 / fast, stretch: (sum + q) / (2 * det) };
}
export const STRETCH_OK = 1.5, STRETCH_MAX = 2; // fine up to the first, too stretched over the second. The map goes smoothly from green at 1 over yellow to red at the second

export function pixelDensityAt(p: Projector, point: Vec3, normal: Vec3): number | null {
  const mm = pixelSizeAt(p, point, normal);
  return mm === null ? null : 1000 / mm;
}

// Angular size of one pixel from an eye point, in arcminutes (1 arcmin = 20/20 vision limit).
export function acuityAt(p: Projector, point: Vec3, normal: Vec3, eye: Vec3): number | null {
  const mm = pixelSizeAt(p, point, normal);
  return mm === null ? null : acuityOf(mm, point, eye);
}
export const acuityOf = (mm: number, point: Vec3, eye: Vec3) => (mm / 1000 / length(sub(eye, point))) * ARCMIN_PER_RAD;

// Simulated edge blend (Settings.blend): each image fades out towards its edges and overlapping images share the
// light by these weights, so the total equals a single image (no hotspot). Same ramp as the analysis shader.
export function blendWeight(p: Projector, point: Vec3, { b, f } = optics(p)): number {
  const h = projectPoint(p, point, b, f);
  return h ? Math.max(1e-6, Math.min(h.u, 1 - h.u) * Math.min(h.v, 1 - h.v)) : 0; // product: side-by-side images ramp straight across
}
