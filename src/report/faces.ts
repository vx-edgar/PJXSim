// The flat faces of what is projected on (a facade that steps in and out, side walls, a floor), found from where the light lands, and what each
// one gets: size, step, distance, pixel size, light, overlap and nine points to measure. Pure, so it is unit-tested; consultant.ts draws the pages.
import { blurOf, sharpOf } from '../model/focus';
import type { Projector, Vec3 } from '../model/types';
import type { LitSample } from '../analysis/lit-samples';
import type { SurfaceStats } from '../analysis/stats';
import { basis } from '../model/projector';
import { frustumAtUnit, projectPoint } from '../model/frustum';
import { luxAt, nitsFromLux, optics, pixelSizeAt } from '../model/photometry';
import { cross, dot, length, normalize, sub } from '../core/vec';
import { sideOf, strike, type Ball, type Side } from './ball';

export type Hit = LitSample & { point: Vec3; normal: Vec3; by: number[] }; // by: the projectors that light it
export interface Tri { n: Vec3; p: [Vec3, Vec3, Vec3]; surface: string; } // a triangle of the model, in the world
export interface Face {
  key: string;                       // A, B, C…
  flat: boolean;                     // false: the curved and detailed parts, all together
  n: Vec3; u: Vec3; v: Vec3;         // out of the face, to the right and up it for someone looking at it
  off: number;                       // how far out it stands along n from the zero point
  box: [number, number, number, number]; // from / to along u, from / to along v
  deep?: number;                     // how far behind it its windows are, when they are deeper than a ledge
  surface?: string;                  // the surface it is (most) part of
  round?: { ball: Ball; side: Side }; // the inside or the outside of a dome or a globe
  light: number; hits: Hit[];        // light: what lands on it, lux × m²
}
// The faces a target is judged on. Curved and small parts (ledges, window sides, brackets) don't count, unless most of the light lands on them.
export const judged = <T extends Pick<Face, 'flat' | 'round' | 'light'>>(faces: T[]): T[] => {
  const loose = (f: T) => !f.flat && !f.round, all = faces.reduce((a, f) => a + f.light, 0);
  return faces.reduce((a, f) => a + (loose(f) ? f.light : 0), 0) > all / 2 ? faces : faces.filter((f) => !loose(f));
};
// Walls hidden far behind the front (a rear block that light reaches over or through it): seen straight on, most of what is lit on them has something nearer in front
// of it that gets more light. A wall that is only set back is not one, nor is what a gauze or glass in front lets most of the light through to.
const FAR = 3; // m
export function behindFront(faces: Face[]): Face[] {
  const flat = faces.filter((f) => f.flat);
  return flat.filter((f) => {
    const front = flat.filter((x) => x !== f && dot(x.n, f.n) > cos(25)), spot = (h: Hit) => `${Math.floor(dot(h.point, f.u))},${Math.floor(dot(h.point, f.v))}`; // squares of 1 m
    const over = new Map<string, number>(), own = new Map<string, number>(), add = (m: Map<string, number>, h: Hit) => m.set(spot(h), (m.get(spot(h)) ?? 0) + lumens(h));
    for (const x of front) for (const h of x.hits) if (dot(h.point, f.n) - f.off > FAR) add(over, h);
    if (!over.size) return false;
    for (const h of f.hits) add(own, h);
    return sum(f.hits.filter((h) => (over.get(spot(h)) ?? 0) > own.get(spot(h))!), (h) => h.area) > 0.5 * sum(f.hits, (h) => h.area);
  });
}
// Those faces taken together, each point counted by its area, in the shape of the figures of a surface; lit, blend and shadow come from the faces that have such figures.
export function together(rows: { f: Pick<Face, 'hits'>; share?: Pick<SurfaceStats, 'coveredPct' | 'blendPct' | 'shadowPct'> | null }[]): SurfaceStats {
  const hits = rows.flatMap((r) => r.f.hits), known = rows.flatMap((r) => (r.share?.coveredPct ? [{ s: r.share, area: sum(r.f.hits, (h) => h.area) / (r.share.coveredPct / 100) }] : [])); // area: of the whole face, from its lit part
  const span = (of: (h: Hit) => number) => { const l = hits.map(of); return { min: min(l), avg: mean(hits, of), max: max(l) }; }, pct = (k: 'coveredPct' | 'blendPct' | 'shadowPct') => mean(known, (x) => x.s[k]);
  return { coveredPct: pct('coveredPct'), blendPct: pct('blendPct'), shadowPct: pct('shadowPct'), lux: span((h) => h.lux), nits: span((h) => nitsFromLux(h.lux, h.gain)), pixelMm: span((h) => h.pix), stretch: span((h) => h.stretch ?? 1), lit: hits };
}
export interface View { n: Vec3; u: Vec3; v: Vec3; faces: Face[] } // faces that look the same way

const cos = (deg: number) => Math.cos((deg * Math.PI) / 180), sum = <T,>(l: T[], f: (x: T) => number) => l.reduce((a, x) => a + f(x), 0);
export const mean = <T extends { area: number }>(l: T[], f: (x: T) => number) => sum(l, (x) => f(x) * x.area) / (sum(l, (x) => x.area) || 1);

// Right and up for someone who looks at a face with this normal; on a floor or a ceiling, as the plan shows it.
export function axesOf(n: Vec3): { u: Vec3; v: Vec3 } {
  if (Math.abs(n[1]) > cos(20)) return { u: [1, 0, 0], v: normalize(cross(n, [1, 0, 0])) };
  const u = normalize(cross([0, 1, 0], n));
  return { u, v: normalize(cross(n, u)) };
}

// How deep a face may be (window recesses, ledges) before a part of it counts as another face: up to 0.4 m, less on something small.
const depthOf = (hits: Hit[]) => {
  const d = Math.max(...[0, 1, 2].map((i) => { let lo = Infinity, hi = -Infinity; for (const h of hits) { lo = Math.min(lo, h.point[i]); hi = Math.max(hi, h.point[i]); } return hi - lo; }));
  return Math.min(0.4, Math.max(0.05, d * 0.025));
};

const CURVED = { flat: false, n: [0, 0, 1] as Vec3, u: [1, 0, 0] as Vec3, v: [0, 1, 0] as Vec3, off: 0, box: [0, 0, 0, 0] as Face['box'] };
// Judged by the light it gets, so what only glances off a side wall is not a face; that is `stray`, in % of all the light.
const MIN_FACE = 0.03, MIN_VIEW = 0.08, MAX_FACES = 24, lumens = (h: Hit) => h.lux * h.area;
export function findFaces(all: Hit[], tris: Iterable<Tri> = [], balls: Ball[] = []): { faces: Face[]; stray: number } {
  const total = sum(all, lumens), least = total * MIN_FACE, found: Omit<Face, 'key'>[] = [];
  const skins = balls.flatMap((ball) => (['in', 'out'] as const).map((side) => ({ ball, side, hits: [] as Hit[] })));
  const hits = skins.length ? all.filter((h) => { for (const ball of balls) { const side = sideOf(ball, h); if (side) { skins.find((x) => x.ball === ball && x.side === side)!.hits.push(h); return false; } } return true; }) : all;
  const round = skins.map((x) => ({ ...CURVED, surface: x.ball.id, round: { ball: x.ball, side: x.side }, light: sum(x.hits, lumens), hits: x.hits })).filter((f) => f.light >= least && f.light > 0);
  const band = depthOf(hits); let left = hits; const rest: Hit[] = [];
  while (left.length && found.length < MAX_FACES) {
    // the direction most of the light still left lands on
    const dirs = new Map<string, { a: number; s: Vec3 }>();
    for (const h of left) { const k = h.normal.map((x) => Math.round(x * 6)).join(), d = dirs.get(k) ?? { a: 0, s: [0, 0, 0] as Vec3 }; d.a += lumens(h); d.s = [0, 1, 2].map((i) => d.s[i] + h.normal[i] * lumens(h)) as Vec3; dirs.set(k, d); }
    const top = [...dirs.values()].reduce((a, b) => (b.a > a.a ? b : a)), seed = normalize(top.s);
    const near = left.filter((h) => dot(h.normal, seed) > cos(10));
    if (!near.length) { rest.push(...left); left = []; break; }
    const n = tidy(normalize([0, 1, 2].map((i) => mean(near, (h) => h.normal[i])) as Vec3));
    // then the plane most of that light is on
    const bins = new Map<number, number>(), at = (h: Hit) => dot(h.point, n);
    for (const h of near) { const k = Math.round((at(h) / band) * 4); bins.set(k, (bins.get(k) ?? 0) + lumens(h)); }
    const around = (k: number) => [-2, -1, 0, 1, 2].reduce((a, i) => a + (bins.get(k + i) ?? 0), 0);
    const peak = [...bins.keys()].reduce((a, k) => (around(k) > around(a) ? k : a));
    const off = mean(near.filter((h) => Math.abs(Math.round((at(h) / band) * 4) - peak) <= 1), at);
    const on = new Set(near.filter((h) => Math.abs(at(h) - off) <= band)), list = [...on], light = sum(list, lumens);
    // a curved wall is not a row of faces: on a flat one nearly all light lands square to it
    const flat = light >= least && sum(list.filter((h) => dot(h.normal, n) > cos(3)), lumens) > 0.6 * light;
    if (!flat) rest.push(...list);
    else found.push({ flat: true, n, ...axesOf(n), off, box: [0, 0, 0, 0], light, hits: list });
    left = left.filter((h) => !on.has(h));
  }
  rest.push(...left);
  const faces = windows(measured(found, tris, band, least));
  const ordered: Omit<Face, 'key'>[] = [...round, ...views(faces).filter((w) => sum(w.faces, (f) => f.light) >= total * MIN_VIEW).flatMap((w) => w.faces)], curved = sum(rest, lumens);
  if (curved > total * MIN_VIEW) ordered.push({ ...CURVED, light: curved, hits: rest });
  return { faces: ordered.map((f, i) => ({ key: letter(i), ...f })), stray: total ? 100 * (1 - sum(ordered, (f) => f.light) / total) : 0 };
}
// The panes of a wall full of windows are deeper than a ledge, but never beyond its edges: part of that wall, not a face.
const WINDOW = 1;
function windows(faces: Omit<Face, 'key'>[]): Omit<Face, 'key'>[] {
  const inside = (f: Omit<Face, 'key'>, w: Omit<Face, 'key'>) => f !== w && dot(f.n, w.n) > cos(3) && w.off > f.off && w.off - f.off <= WINDOW && w.light > f.light
    && f.box.every((x, i) => (i % 2 ? x <= w.box[i] + 0.05 : x >= w.box[i] - 0.05));
  const walls = faces.map((f) => ({ ...f })), out: typeof walls = [];
  for (const f of walls) {
    const w = walls.find((x) => inside(f, x));
    if (w) { w.hits = [...w.hits, ...f.hits]; w.light += f.light; w.deep = Math.max(w.deep ?? 0, w.off - f.off); } else out.push(f);
  }
  return out;
}
const letter = (i: number): string => (i < 26 ? String.fromCharCode(65 + i) : letter(Math.floor(i / 26) - 1) + letter(i % 26));
const tidy = (n: Vec3): Vec3 => { const i = n.findIndex((x) => Math.abs(x) > cos(0.6)); return i < 0 ? n : ([0, 1, 2].map((k) => (k === i ? Math.sign(n[i]) : 0)) as Vec3); }; // square to an axis but for rounding

// Sizes from the model itself, lit or not. Two wings on one plane with a gap between them are two faces.
function measured(found: Omit<Face, 'key'>[], tris: Iterable<Tri>, band: number, least: number): Omit<Face, 'key'>[] {
  type Part = { a: number; b: number; lo: number; hi: number; area: number; surface: Map<string, number> };
  const parts: Part[][] = found.map(() => []);
  for (const t of tris) found.forEach((f, i) => {
    if (Math.abs(dot(t.n, f.n)) < cos(10) || t.p.some((p) => Math.abs(dot(p, f.n) - f.off) > band + 0.01)) return;
    const us = t.p.map((p) => dot(p, f.u)), vs = t.p.map((p) => dot(p, f.v)), area = length(cross(sub(t.p[1], t.p[0]), sub(t.p[2], t.p[0]))) / 2;
    if (area > 0) parts[i].push({ a: Math.min(...us), b: Math.max(...us), lo: Math.min(...vs), hi: Math.max(...vs), area, surface: new Map([[t.surface, area]]) });
  });
  return found.flatMap((f, i) => {
    const own = f.hits.map((h) => dot(h.point, f.u)), up = f.hits.map((h) => dot(h.point, f.v));
    if (!parts[i].length) return [{ ...f, box: [min(own), max(own), min(up), max(up)] as Face['box'] }];
    const join = (p: Part, q: Part) => { p.a = Math.min(p.a, q.a); p.b = Math.max(p.b, q.b); p.lo = Math.min(p.lo, q.lo); p.hi = Math.max(p.hi, q.hi); p.area += q.area; for (const [k, a] of q.surface) p.surface.set(k, (p.surface.get(k) ?? 0) + a); };
    const list = parts[i].sort((p, q) => p.a - q.a), wide = max(list.map((p) => p.b)) - list[0].a, gap = Math.max(1, wide * 0.05), all = sum(list, (p) => p.area), runs: Part[] = [];
    for (const p of list) { const r = runs[runs.length - 1]; if (r && p.a <= r.b + gap) join(r, p); else runs.push(p); }
    for (let k = 0; k < runs.length && runs.length > 1;) { // too little to be a wing of its own (a pillar, a sign): with its neighbour
      if (runs[k].area >= all * 0.15) { k++; continue; }
      const to = k === 0 ? 1 : k - 1; join(runs[to], runs[k]); runs.splice(k, 1);
    }
    const wings = runs.map((r) => ({ r, hits: runs.length === 1 ? f.hits : f.hits.filter((_, j) => own[j] >= r.a - gap / 2 && own[j] <= r.b + gap / 2) }))
      .map(({ r, hits }) => ({ ...f, hits, light: sum(hits, lumens), box: [r.a, r.b, r.lo, r.hi] as Face['box'], surface: [...r.surface].reduce((x, y) => (y[1] > x[1] ? y : x))[0] }))
      .filter((x) => runs.length === 1 || x.light >= least);
    if (sum(wings, (x) => x.light) > 0.9 * f.light) return wings;
    runs.slice(1).forEach((r) => join(runs[0], r)); // a long row of small bays: one face, or each would be too small to count
    return [{ ...f, box: [runs[0].a, runs[0].b, runs[0].lo, runs[0].hi] as Face['box'], surface: [...runs[0].surface].reduce((x, y) => (y[1] > x[1] ? y : x))[0] }];
  });
}
const min = (l: number[]) => l.reduce((a, b) => Math.min(a, b), Infinity), max = (l: number[]) => l.reduce((a, b) => Math.max(a, b), -Infinity);

// Faces that look (about) the same way go on one picture, from left to right; the way with the most light first.
export function views<T extends Pick<Face, 'n' | 'u' | 'v' | 'light' | 'flat' | 'box'>>(faces: T[]): { n: Vec3; u: Vec3; v: Vec3; faces: T[] }[] {
  const out: { n: Vec3; u: Vec3; v: Vec3; faces: T[] }[] = [];
  for (const f of faces.filter((x) => x.flat).sort((a, b) => b.light - a.light)) {
    const w = out.find((x) => dot(x.n, f.n) > cos(25));
    if (w) w.faces.push(f); else out.push({ n: f.n, u: f.u, v: f.v, faces: [f] });
  }
  for (const w of out) w.faces.sort((a, b) => a.box[0] - b.box[0] || a.box[2] - b.box[2]);
  return out.sort((a, b) => sum(b.faces, (f) => f.light) - sum(a.faces, (f) => f.light));
}

export const cornersOf = (f: Pick<Face, 'n' | 'u' | 'v' | 'off' | 'box'>): Vec3[] => [[0, 2], [1, 2], [1, 3], [0, 3]].map(([i, j]) => at(f, f.box[i], f.box[j]));
const at = (f: Pick<Face, 'n' | 'u' | 'v' | 'off'>, a: number, b: number) => [0, 1, 2].map((i) => f.u[i] * a + f.v[i] * b + f.n[i] * f.off) as Vec3;
export const corner = (f: Face) => at(f, f.box[0] + Math.min(1, 0.12 * (f.box[1] - f.box[0])), f.box[3] - 0.12 * (f.box[3] - f.box[2])); // near the top left, where a face in front seldom covers it

// What one projector does on one face. p: as its light goes (folded by a mirror); front: from the beam start to the lens front.
export interface OnFace { p: number; face: Face; share: number; distance: number | null; angle: number | null; width: number; pixel: number; lux: number }
// What projector i alone brings to some hits: light that only just reaches past an edge counts for next to nothing.
const alone = (p: Projector, i: number, o: ReturnType<typeof optics>, l: Hit[]) => sum(l, (h) => (h.by.includes(i) ? luxAt(p, h.point, h.normal, 1, o) * h.area : 0));
export function projectorsOn(faces: Face[], projectors: Projector[], front: (p: Projector) => number, efficiency: number): OnFace[] {
  const opt = projectors.map(optics), all = projectors.map((p, i) => sum(faces, (f) => alone(p, i, opt[i], f.hits)));
  return projectors.flatMap((p, i) => faces.flatMap((face) => {
    const own = face.hits.filter((h) => h.by.includes(i)), light = alone(p, i, opt[i], own);
    if (light < 0.02 * all[i] || !own.length) return []; // a sliver
    const hit = face.round && strike(face.round.ball, face.round.side, p);
    const few = own.filter((_, k) => k % Math.ceil(own.length / 400) === 0), { forward } = opt[i].b;
    return [{ p: i, face, share: (100 * light) / all[i], distance: face.flat ? dot(p.position, face.n) - face.off - front(p) : hit ? hit.distance - front(p) : null,
      angle: face.flat ? (Math.acos(Math.min(1, Math.max(-1, -dot(forward, face.n)))) * 180) / Math.PI : hit?.off ?? null,
      width: frustumAtUnit(p).width * mean(few, (h) => dot(sub(h.point, p.position), forward)),
      pixel: mean(few, (h) => pixelSizeAt(p, h.point, h.normal, opt[i]) ?? 0), lux: mean(few, (h) => luxAt(p, h.point, h.normal, efficiency, opt[i])) }];
  }));
}

// Two images on one face: how much of the smaller one lies in the other, and how wide that is on the wall and in pixels.
export interface Blend { a: number; b: number; face: Face; share: number; side: 'side by side' | 'one above the other' | 'same area' | 'inside the larger'; metres: number; pixels: number }
export function blends(faces: Face[], projectors: Projector[]): Blend[] {
  const out: Blend[] = [], opt = projectors.map(optics), all = projectors.map((p, i) => sum(faces, (f) => alone(p, i, opt[i], f.hits)));
  for (const face of faces) {
    const own = projectors.map((_, i) => face.hits.filter((h) => h.by.includes(i))), area = own.map((l) => sum(l, (h) => h.area)), sliver = own.map((l, i) => alone(projectors[i], i, opt[i], l) <= 0.02 * all[i]);
    projectors.forEach((pa, a) => { for (let b = a + 1; b < projectors.length; b++) {
      if (sliver[a] || sliver[b]) continue; // or no light at all
      const both = own[a].filter((h) => h.by.includes(b)), share = (100 * sum(both, (h) => h.area)) / Math.min(area[a], area[b]);
      if (share < 1 || both.length < 4) continue;
      const middle = (l: Hit[]) => [0, 1, 2].map((i) => mean(l, (h) => h.point[i])) as Vec3, step = sub(middle(own[b]), middle(own[a])); // from one image to the other
      const ball = face.round?.ball, tilt = ball && dot(normalize(step), ball.up), k = (tilt == null ? Math.abs(dot(step, face.u)) >= Math.abs(dot(step, face.v)) : Math.abs(tilt) < 0.7) ? 0 : 1;
      const way = ball ? normalize(step) : [face.u, face.v][k], outward = ball && normalize(cross(way, cross(sub(middle(both), ball.c), way))); // on a ball: along the skin
      const along = (h: Hit) => (ball ? Math.atan2(dot(sub(h.point, ball.c), way), dot(sub(h.point, ball.c), outward!)) * ball.r : dot(h.point, way));
      const run = (l: number[]) => { const s = l.sort((x, y) => x - y); return s[Math.ceil(s.length * 0.99) - 1] - s[Math.floor(s.length * 0.01)]; }; // stray points left out
      const in_a = both.map((h) => projectPoint(pa, h.point, opt[a].b, opt[a].f)).filter((h) => !!h);
      const metres = run(both.map(along));
      if (metres < 0.1) continue; // edges that only touch
      out.push({ a, b, face, share, side: share > 90 ? (Math.min(area[a], area[b]) > 0.7 * Math.max(area[a], area[b]) ? 'same area' : 'inside the larger') : k ? 'one above the other' : 'side by side', metres,
        pixels: in_a.length ? run(in_a.map((h) => (k ? h!.v : h!.u))) * (k ? pa.resY : pa.resX) : 0 });
    } });
  }
  return out;
}

// Nine points spread evenly over a face (three rows from the top, left to right) with the light around each. Where none lands (dark, or behind another part) a point moves to the middle of the light in its own ninth; null where there is none.
export interface Spot { point: Vec3; lux: number | null }
export function ninePoints(f: Face): Spot[] {
  const [a, b, lo, hi] = f.box, w = (b - a) / 3, h = (hi - lo) / 3, reach = Math.max(0.1, 0.15 * Math.min(w, h)), of = (x: Hit): [number, number] => [dot(x.point, f.u), dot(x.point, f.v)];
  const cells = Array.from({ length: 9 }, () => [] as Hit[]), clamp = (k: number) => Math.max(0, Math.min(2, Math.floor(k)));
  for (const x of f.hits) { const [u, v] = of(x); cells[clamp((hi - v) / h) * 3 + clamp((u - a) / w)].push(x); }
  const spots = (least: number) => cells.map((own, i): Spot => {
    let u = a + w * ((i % 3) + 0.5), v = hi - h * (Math.floor(i / 3) + 0.5);
    const far = (x: Hit) => { const [p, q] = of(x); return Math.hypot(p - u, q - v); }, near = () => own.filter((x) => far(x) < reach);
    if (!near().length && own.length && sum(own, (x) => x.area) >= least * w * h) [u, v] = [mean(own, (x) => of(x)[0]), mean(own, (x) => of(x)[1])], [u, v] = of(own.reduce((x, y) => (far(y) < far(x) ? y : x)));
    const l = near(); return { point: at(f, u, v), lux: l.length ? mean(l, (x) => x.lux) : null };
  });
  const out = spots(0.1); // under a tenth lit is a crumb of light along an edge: no place to measure, unless the face has nothing else
  return out.some((s) => s.lux != null) ? out : spots(0);
}
export function evenness(spots: Spot[]): number | null {
  const l = spots.flatMap((s) => (s.lux == null ? [] : [s.lux]));
  return l.length > 1 ? (100 * Math.min(...l)) / Math.max(...l) : null;
}

// How far apart in depth the lit parts are, along the lens axis; how sharp (0–1) the nearest and the farthest are as the projector is focused now, and both with
// the focus set between them (`best`, metres along the axis, and what is left then). An estimate, see model/focus.ts. null without the maker's lens figures.
export function depthOfLight(p: Projector, i: number, faces: Face[]): { near: number; far: number; sharp: { near: number; far: number; best: number; both: number } | null } | null {
  const { forward } = basis(p), z = faces.flatMap((f) => f.hits.filter((h) => h.by.includes(i)).map((h) => dot(sub(h.point, p.position), forward))).sort((a, b) => a - b);
  if (!z.length) return null;
  const near = z[Math.floor(z.length * 0.01)], far = z[Math.ceil(z.length * 0.99) - 1], l = p.lens, best = (2 * near * far) / (near + far);
  return { near, far, sharp: l ? { near: sharpOf(blurOf(l, near)), far: sharpOf(blurOf(l, far)), best, both: sharpOf(blurOf({ ...l, at: best }, near)) } : null };
}

// Lens room: where a setting stands between its limits (0–1), and the image widths the zoom allows from this distance.
export const place = (v: number, lo: number, hi: number) => (hi > lo ? Math.min(1, Math.max(0, (v - lo) / (hi - lo))) : 0.5);
export const zoomRoom = (p: Projector, width: number): [number, number] => [(width * p.throwRatio) / p.limits.throwMax, (width * p.throwRatio) / p.limits.throwMin];

// Vertical lens shift (% of the image height) that would keep a level projector's image on the same spot, for one that is tilted now. null: hardly tilted.
export function levelShift(p: Projector): number | null {
  if (Math.abs(p.tilt) < (2 * Math.PI) / 180) return null;
  const f = frustumAtUnit(p), mid = (f.top + f.bottom) / 2;
  return (100 * Math.tan(p.tilt + Math.atan(mid))) / f.height;
}
