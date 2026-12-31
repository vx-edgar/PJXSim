// Per-surface numbers for the inspector and report, sampled on the CPU. Brightness is an ESTIMATE.
import * as THREE from 'three';
import type { Projector, Vec3 } from '../model/types';
import { blendWeight, luxAt, optics, pixelShapeAt, pixelSizeAt, STRETCH_MAX, STRETCH_OK } from '../model/photometry';
import { SHARP } from '../model/focus';
import { sub, dot, scale } from '../core/vec';
import { createSlicer } from '../core/slice';

export interface Sample { point: Vec3; normal: Vec3; area: number; surface?: string; } // surface: the one it is on, so each decides on its own which side is the lit one
const MAX_SAMPLES = 20000;

// Area-weighted points on a mesh in world space: each triangle is split into n x n sub-triangles
// and their centroids are used. Spacing grows on big surfaces to stay under MAX_SAMPLES.
// A dense mesh (more triangles than max) is sampled on every k-th triangle, each counting k times its area.
// shortcut: stride sampling assumes triangles of similar size across the mesh; area-weighted picking if stats look off on mixed meshes.
export function sampleSurface(geometry: THREE.BufferGeometry, matrixWorld: THREE.Matrix4, spacing = 0.1, max = MAX_SAMPLES): Sample[] {
  const pos = geometry.getAttribute('position'), idx = geometry.index;
  const count = idx ? idx.count : pos.count, triCount = Math.floor(count / 3);
  const k = Math.max(1, Math.ceil(triCount / max)), at = (i: number) => (idx ? idx.getX(i) : i);
  const tris: THREE.Triangle[] = [];
  for (let f = 0; f < triCount; f += k) {
    const t = new THREE.Triangle(
      new THREE.Vector3().fromBufferAttribute(pos, at(3 * f)).applyMatrix4(matrixWorld),
      new THREE.Vector3().fromBufferAttribute(pos, at(3 * f + 1)).applyMatrix4(matrixWorld),
      new THREE.Vector3().fromBufferAttribute(pos, at(3 * f + 2)).applyMatrix4(matrixWorld));
    if (t.getArea() > 1e-12) tris.push(t);
  }
  const edge = (t: THREE.Triangle) => Math.max(t.a.distanceTo(t.b), t.b.distanceTo(t.c), t.c.distanceTo(t.a));
  const need = tris.reduce((a, t) => a + Math.ceil(edge(t) / spacing) ** 2, 0);
  if (need > max) spacing *= Math.sqrt(need / max);
  const out: Sample[] = [];
  const nrm = new THREE.Vector3(), p = new THREE.Vector3();
  for (const t of tris) {
    const n = Math.max(1, Math.ceil(edge(t) / spacing)), area = (k * t.getArea()) / (n * n);
    t.getNormal(nrm);
    const normal = nrm.toArray() as Vec3;
    for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) {
      // upward sub-triangle centroid, then the downward one next to it
      for (const [u, v] of j < n - i - 1 ? [[i + 1 / 3, j + 1 / 3], [i + 2 / 3, j + 2 / 3]] : [[i + 1 / 3, j + 1 / 3]]) {
        p.set(0, 0, 0).addScaledVector(t.a, 1 - (u + v) / n).addScaledVector(t.b, u / n).addScaledVector(t.c, v / n);
        out.push({ point: p.toArray() as Vec3, normal, area });
      }
    }
  }
  return out;
}

type Span = { min: number; avg: number; max: number };
export interface SurfaceStats {
  coveredPct: number; blendPct: number; shadowPct: number;
  lux: { min: number; avg: number; max: number }; nits: { min: number; avg: number; max: number }; pixelMm: { min: number; avg: number; max: number };
  stretch: { min: number; avg: number; max: number }; // of the finest pixel at each spot, long side ÷ short side
  lit: { lux: number; pix: number; stretch?: number; sharp?: number; area: number }[]; // every lit sample, for the legend's per-band shares. sharp: 0–1, none without lens figures
}

// Share of the lit area in each of `steps` equal bands between lo and hi (values outside fall in the end bands),
// lowest band first. Matches the shader's banding.
export function bandShares(values: { v: number; area: number }[], lo: number, hi: number, steps: number): number[] {
  const out = new Array(steps).fill(0);
  const total = values.reduce((a, x) => a + x.area, 0);
  if (!total || steps < 1) return out;
  for (const { v, area } of values) {
    const t = (v - lo) / Math.max(hi - lo, 1e-9);
    out[Math.min(steps - 1, Math.max(0, Math.floor(t * steps)))] += area;
  }
  return out.map((a) => (100 * a) / total);
}

// The same with what is above hi on its own (`over`), as the map has dots there.
export function stepShares(values: { v: number; area: number }[], lo: number, hi: number, steps: number) {
  const shares = bandShares(values, lo, hi, steps), over = bandShares(values.map((x) => ({ v: x.v > hi ? 1 : 0, area: x.area })), 0, 1, 2)[1];
  if (steps) shares[steps - 1] = Math.max(0, shares[steps - 1] - over);
  return { shares, over };
}

type StatsArgs = [samples: Sample[], projectors: Projector[], occluded: (p: Projector, point: Vec3) => boolean, efficiency: number, blended?: boolean, shutOff?: (p: Projector, point: Vec3) => boolean, sharesOnly?: boolean]; // sharesOnly: lit, blend and shadow, without the pixels and the list of points
export function surfaceStats(...args: StatsArgs): Omit<SurfaceStats, 'nits'> {
  for (const run = steps(...args); ;) { const r = run.next(); if (r.done) return r.value; }
}
// The same, handing the page back every few milliseconds; null when `stale` said to stop.
export async function surfaceStatsSliced(stale: () => boolean, ...args: StatsArgs) {
  const slice = createSlicer();
  for (const run = steps(...args); ;) {
    const r = run.next();
    if (r.done) return r.value;
    if (slice.due()) { await slice.rest(); if (stale()) return null; }
  }
}
function* steps(...[samples, projectors, occluded, efficiency, blended = false, shutOff, sharesOnly = false]: StatsArgs): Generator<void, Omit<SurfaceStats, 'nits'>> {
  let total = 0, covered = 0, blend = 0, shadow = 0, luxSum = 0, pixSum = 0, strSum = 0;
  const lit: SurfaceStats['lit'] = [], opt = projectors.map(optics);
  let luxMin = Infinity, luxMax = 0, pixMin = Infinity, pixMax = 0, strMin = Infinity, strMax = 0;
  // Unlit faces turned away from every projector (the back and far sides of a building) are left out of the area: no projector there could
  // light them, so they are neither missed nor in shadow. Normals may be reversed, so the side with the most light is taken as the outside.
  // shortcut: one answer per surface; a model with faces reversed here and there counts some of them on the wrong side.
  const outside = new Map<string | undefined, number>(), dark: { s: Sample; front: boolean; back: boolean; blocked: Projector[] }[] = [];
  for (const s of samples) {
    yield;
    let front = false, back = false, side = 0, count = 0, lux = 0, pix = Infinity, stretch = 1, wSum = 0, luxW = 0;
    const blocked: Projector[] = [];
    for (let i = 0; i < projectors.length; i++) {
      const p = projectors[i], o = opt[i];
      // Faces count from either side, as the shader draws them (models often have reversed faces).
      const toLens = sub(p.position, s.point), away = dot(s.normal, toLens) < 0, n = away ? scale(s.normal, -1) : s.normal;
      if (away) back = true; else front = true;
      const l = luxAt(p, s.point, n, efficiency, o);
      if (l <= 0) continue;
      const w = blended ? blendWeight(p, s.point, o) : 0;
      wSum += w; // as the shader: a shadowed image keeps its share of the blend
      if (occluded(p, s.point)) { blocked.push(p); continue; }
      count++; side += away ? -1 : 1; lux += l; luxW += w * l;
      if (sharesOnly) continue;
      const mm = pixelSizeAt(p, s.point, n, o)!;
      if (mm < pix) { pix = mm; stretch = pixelShapeAt(p, s.point, n, o)!.stretch; }
    }
    if (count === 0) { dark.push({ s, front, back, blocked }); continue; }
    total += s.area;
    outside.set(s.surface, (outside.get(s.surface) ?? 0) + s.area * Math.sign(side));
    if (blended && wSum > 0) lux = luxW / wSum;
    covered += s.area;
    if (count > 1) blend += s.area;
    if (sharesOnly) continue;
    luxSum += lux * s.area; pixSum += pix * s.area; strSum += stretch * s.area;
    lit.push({ lux, pix, stretch, area: s.area });
    luxMin = Math.min(luxMin, lux); luxMax = Math.max(luxMax, lux);
    pixMin = Math.min(pixMin, pix); pixMax = Math.max(pixMax, pix);
    strMin = Math.min(strMin, stretch); strMax = Math.max(strMax, stretch);
  }
  const facing = dark.filter(({ s, front, back }) => { const o = outside.get(s.surface) ?? 0; return !o || (o > 0 ? front : back); });
  // Likewise what no beam gets near, such as the inside of a building behind its lit front. Asked for some 200 points: neighbours share the answer.
  const hiders = facing.filter((x) => x.blocked.length), step = Math.ceil(hiders.length / 200);
  let inside = false;
  for (let i = 0; i < hiders.length; i++) {
    const { s, blocked } = hiders[i];
    if (shutOff && i % step === 0) { inside = true; for (const p of blocked) { yield; if (!(inside = shutOff(p, s.point))) break; } }
    if (!inside) { total += s.area; shadow += s.area; }
  }
  for (const { s, blocked } of facing) if (!blocked.length) total += s.area;
  const pct = (a: number) => (total ? (100 * a) / total : 0);
  return {
    coveredPct: pct(covered), blendPct: pct(blend), shadowPct: pct(shadow),
    lux: covered ? { min: luxMin, avg: luxSum / covered, max: luxMax } : { min: 0, avg: 0, max: 0 },
    pixelMm: covered ? { min: pixMin, avg: pixSum / covered, max: pixMax } : { min: 0, avg: 0, max: 0 },
    stretch: covered ? { min: strMin, avg: strSum / covered, max: strMax } : { min: 0, avg: 0, max: 0 },
    lit,
  };
}

// Share of the lit area, %, with pixels that are fine, stretched and too stretched (the words of the readout).
export function stretchShares(lit: SurfaceStats['lit']): [number, number, number] {
  const out: [number, number, number] = [0, 0, 0], total = lit.reduce((a, x) => a + x.area, 0);
  for (const { stretch = 1, area } of lit) out[stretch <= STRETCH_OK ? 0 : stretch <= STRETCH_MAX ? 1 : 2] += (100 * area) / total;
  return out;
}

// Sharpness over the lit area with known lenses (0–1), and how much of the lit area that is, and is sharp, in %. null: none of it.
export function sharpSpan(lit: SurfaceStats['lit']): (Span & { known: number; good: number }) | null {
  let min = Infinity, max = 0, sum = 0, area = 0, good = 0, all = 0;
  for (const { sharp: s, area: a } of lit) { all += a; if (s === undefined) continue; min = Math.min(min, s); max = Math.max(max, s); sum += s * a; area += a; if (s >= SHARP) good += a; }
  return area ? { min, avg: sum / area, max, known: (100 * area) / all, good: (100 * good) / area } : null;
}

// Auto legend range: the lit values between the darkest and brightest 2 % of the area, widened to round numbers.
export function fitRange(values: { v: number; area: number }[]): [number, number] | null {
  const vs = values.filter((x) => Number.isFinite(x.v) && x.area > 0).sort((a, b) => a.v - b.v);
  const total = vs.reduce((a, x) => a + x.area, 0);
  if (!total) return null;
  const at = (q: number) => { let c = 0; for (const x of vs) { c += x.area; if (c >= q * total) return x.v; } return vs[vs.length - 1].v; };
  let lo = at(0.02), hi = at(0.98);
  if (hi - lo < 1e-9) { lo = lo * 0.9; hi = hi * 1.1 || 1; }
  const step = 10 ** Math.floor(Math.log10(hi - lo)) / 2;
  const r = (v: number) => +v.toPrecision(6);
  return [r(Math.max(0, Math.floor(lo / step) * step)), r(Math.ceil(hi / step) * step)];
}
