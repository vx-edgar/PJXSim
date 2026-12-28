// Domes and globes in the Technical report: a skin that is projected on from inside, from outside or both, each side worked out on its own.
// Directions run from the middle of the ball in its own frame: X right, Y up its axis, Z to the front. Pure, so it is unit-tested; dome.ts draws it.
import { sharpnessAt } from '../model/focus';
import type { Projector, Vec3 } from '../model/types';
import { blendWeight, luxAt, pixelShapeAt, pixelSizeAt, type optics } from '../model/photometry';
import { rayDirection } from '../model/frustum';
import { cross, dot, normalize, scale, sub } from '../core/vec';

export interface Ball { id: string; c: Vec3; r: number; up: Vec3; low: number } // low: the height of its rim in degrees: 0 for a dome, -90 for a whole globe
export type Side = 'in' | 'out';
interface Point { point: Vec3; normal: Vec3; area: number }

const RAD = Math.PI / 180, cos = (deg: number) => Math.cos(deg * RAD);
export const compass = (az: number, el: number): Vec3 => [Math.sin(az * RAD) * cos(el), Math.sin(el * RAD), cos(az) * cos(el)]; // az: 0 front, 90 right, 180 back
export const height = (d: Vec3) => Math.asin(Math.min(1, Math.max(-1, d[1]))) / RAD;
const axes = ({ up }: Pick<Ball, 'up'>): [Vec3, Vec3, Vec3] => { const x = Math.abs(up[2]) > 0.999 ? [1, 0, 0] as Vec3 : normalize(cross(up, [0, 0, 1])); return [x, up, cross(x, up)]; };
export const toWorld = (b: Pick<Ball, 'up'>, d: Vec3): Vec3 => { const a = axes(b); return [0, 1, 2].map((i) => d[0] * a[0][i] + d[1] * a[1][i] + d[2] * a[2][i]) as Vec3; };
export const toOwn = (b: Pick<Ball, 'c' | 'up'>, p: Vec3): Vec3 => axes(b).map((a) => dot(sub(p, b.c), a)) as Vec3;

// The ball a surface is (most) part of, such as an imported dome; null for anything else.
export function fitBall(all: Point[]): Omit<Ball, 'id' | 'up'> | null {
  if (all.length < 50) return null;
  const mid = [0, 1, 2].map((i) => all.reduce((a, s) => a + s.point[i], 0) / all.length) as Vec3, pts = all.map((s) => sub(s.point, mid));
  let on = all.map(() => true), c: Vec3 = [0, 0, 0], r = 0;
  for (const tol of [0.1, 0.03, 0.03]) { // least squares on |p|² = 2 c·p + k, then again without what is off it
    const m = Array.from({ length: 4 }, () => [0, 0, 0, 0, 0]);
    pts.forEach((p, i) => { if (!on[i]) return; const row = [2 * p[0], 2 * p[1], 2 * p[2], 1, dot(p, p)], w = all[i].area; for (let a = 0; a < 4; a++) for (let b = 0; b < 5; b++) m[a][b] += w * row[a] * row[b]; });
    const x = solve(m); if (!x) return null;
    c = [x[0], x[1], x[2]]; r = Math.sqrt(Math.max(0, x[3] + dot(c, c)));
    on = pts.map((p, i) => { const d = sub(p, c), l = Math.hypot(...d); return Math.abs(l - r) < tol * r && Math.abs(dot(d, all[i].normal)) > cos(tol > 0.05 ? 40 : 20) * l; });
  }
  const area = all.reduce((a, s) => a + s.area, 0), kept = all.reduce((a, s, i) => a + (on[i] ? s.area : 0), 0), els = pts.flatMap((p, i) => (on[i] ? [height(scale(sub(p, c), 1 / Math.hypot(...sub(p, c))))] : []));
  const lo = els.reduce((a, b) => Math.min(a, b), 90), hi = els.reduce((a, b) => Math.max(a, b), -90);
  if (kept < 0.7 * area || hi - lo < 45) return null; // a ring round the middle is a curved wall
  return { c: [0, 1, 2].map((i) => c[i] + mid[i]) as Vec3, r, low: Math.max(-90, Math.round(lo / 5) * 5) };
}
function solve(m: number[][]): number[] | null {
  for (let i = 0; i < 4; i++) {
    const k = m.slice(i).reduce((b, row, j) => (Math.abs(row[i]) > Math.abs(m[b][i]) ? i + j : b), i); [m[i], m[k]] = [m[k], m[i]];
    if (Math.abs(m[i][i]) < 1e-9) return null;
    for (let j = 0; j < 4; j++) if (j !== i) { const f = m[j][i] / m[i][i]; for (let a = i; a < 5; a++) m[j][a] -= f * m[i][a]; }
  }
  return m.map((row, i) => row[4] / row[i]);
}

// Which side of the ball a lit point is on (its normal is turned to the lens); null when it is not on the ball.
export function sideOf(b: Ball, h: { point: Vec3; normal: Vec3 }): Side | null {
  const d = sub(h.point, b.c), l = Math.hypot(...d), k = dot(d, h.normal) / (l || 1);
  return Math.abs(l - b.r) < 0.04 * b.r && Math.abs(k) > cos(20) ? (k < 0 ? 'in' : 'out') : null;
}

// The light on one spot of one side, from the projectors that shine on that side.
export interface Spill { by: number[]; lux: number; pix: number; stretch: number; sharp?: number; dark: boolean } // dark: only in shadow
export type LightAt = (d: Vec3) => Spill | null; // d: direction in the ball's own frame; null: no light reaches for it
export function lightOn(b: Ball, side: Side, list: number[], projectors: Projector[], opt: ReturnType<typeof optics>[], hidden: (p: Projector, at: Vec3, normal: Vec3) => boolean, efficiency: number, blended: boolean): LightAt {
  return (d) => {
    const w = toWorld(b, d), point = [0, 1, 2].map((i) => b.c[i] + w[i] * b.r) as Vec3, normal = side === 'in' ? scale(w, -1) : w, by: number[] = [];
    let lux = 0, sum = 0, share = 0, pix = Infinity, stretch = 1, shp: number | null = 0, any = false;
    for (const i of list) {
      const p = projectors[i], l = luxAt(p, point, normal, efficiency, opt[i]);
      if (l <= 0) continue;
      const k = blended ? blendWeight(p, point, opt[i]) : 0; any = true; share += k; // a shadowed image keeps its share of the blend
      if (hidden(p, point, normal)) continue;
      by.push(i); lux += l; sum += k * l;
      const s = sharpnessAt(p, point, opt[i].b.forward); shp = s === null || shp === null ? null : shp + s * (blended ? k * l : l);
      const mm = pixelSizeAt(p, point, normal, opt[i])!;
      if (mm < pix) { pix = mm; stretch = pixelShapeAt(p, point, normal, opt[i])!.stretch; }
    }
    return any ? { by, lux: blended && share > 0 ? sum / share : lux, pix, stretch, ...(by.length && shp !== null && { sharp: shp / (blended ? sum : lux) }), dark: !by.length } : null;
  };
}

// One side of the ball as a whole, from points spread evenly over it. there: is there a surface that way (a slice, a door)?
export function survey(low: number, at: LightAt, there: (d: Vec3) => boolean, count = 12000) {
  const floor = Math.sin(low * RAD), lit: { lux: number; pix: number; stretch: number; sharp?: number; area: number }[] = [], rows = Array.from({ length: Math.ceil((90 - low) / 5) }, () => [0, 0]); // of each 5° ring: points, lit points
  let all = 0, blend = 0, shadow = 0;
  for (let i = 0; i < count; i++) {
    const y = floor + ((1 - floor) * (i + 0.5)) / count, a = i * 2.399963, r = Math.sqrt(1 - y * y), d: Vec3 = [Math.sin(a) * r, y, Math.cos(a) * r];
    if (!there(d)) continue;
    const s = at(d), row = rows[Math.min(rows.length - 1, Math.floor((height(d) - low) / 5))]; all++; row[0]++;
    if (s?.dark) shadow++;
    if (!s || s.dark) continue;
    row[1]++; if (s.by.length > 1) blend++;
    lit.push({ lux: s.lux, pix: s.pix, stretch: s.stretch, sharp: s.sharp, area: 1 });
  }
  const of = (k: 'lux' | 'pix' | 'stretch') => { const l = lit.map((x) => x[k]).sort((x, y) => x - y); return l.length ? { min: l[0], avg: l.reduce((x, y) => x + y, 0) / l.length, max: l[l.length - 1], lo: l[Math.floor(l.length * 0.02)], hi: l[Math.floor(l.length * 0.98)] } : { min: 0, avg: 0, max: 0, lo: 0, hi: 0 }; };
  const dim = (l: number[][]) => { const k = l.findIndex(([n, on]) => n > 0 && on > n / 10); return k < 0 ? 0 : k * 5; }, pct = (v: number) => (all ? (100 * v) / all : 0);
  // darkLow, darkTop: how many degrees from the rim up, and from the top down, stay dark (over 90%); turn: how much of the way round there is
  return { coveredPct: pct(lit.length), blendPct: pct(blend), shadowPct: pct(shadow), lux: of('lux'), pixelMm: of('pix'), stretch: of('stretch'), lit, darkLow: dim(rows), darkTop: dim([...rows].reverse()), turn: all / count > 0.95 ? 360 : Math.round((360 * all) / count) };
}
export type Survey = ReturnType<typeof survey>;

// Points to measure: front, right, back and left on three rings, and the top.
export interface Mark { d: Vec3; el: number; where: string }
export const marks = (low: number): Mark[] => [...[1, 3, 5].flatMap((k) => { const el = Math.round(low + ((90 - low) * k) / 6); return ['Front', 'Right', 'Back', 'Left'].map((where, i) => ({ d: compass(i * 90, el), el, where })); }), { d: [0, 1, 0], el: 90, where: 'Top' }];

// Where the middle of a projector's image lands on its side of the ball, how far that is and how far from square.
export function strike(b: Ball, side: Side, p: Projector): { d: Vec3; distance: number; off: number } | null {
  const dir = rayDirection(p), from = sub(p.position, b.c), k = dot(from, dir), q = k * k - dot(from, from) + b.r * b.r;
  if (q < 0) return null;
  const t = side === 'in' ? -k + Math.sqrt(q) : -k - Math.sqrt(q);
  if (t <= 0) return null;
  const hit = [0, 1, 2].map((i) => (from[i] + dir[i] * t) / b.r) as Vec3;
  return { d: toOwn({ c: [0, 0, 0], up: b.up }, hit), distance: t, off: Math.acos(Math.min(1, Math.abs(dot(hit, dir)))) / RAD };
}

// The round map: rim outside, top in the middle, front at the bottom. Inside you look up, so right and left change places, as in a domemaster.
export const onMap = (d: Vec3, low: number, side: Side): [number, number] => { const h = Math.hypot(d[0], d[2]) || 1, r = (90 - height(d)) / (90 - low); return [((side === 'in' ? -d[0] : d[0]) / h) * r, (d[2] / h) * r]; };
export function fromMap(x: number, y: number, low: number, side: Side): Vec3 | null {
  const r = Math.hypot(x, y); if (r > 1) return null;
  const el = 90 - r * (90 - low), k = cos(el) / (r || 1);
  return [(side === 'in' ? -x : x) * k, Math.sin(el * RAD), y * k];
}
