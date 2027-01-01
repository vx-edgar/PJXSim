// Dimensions along a curve, drawn by hand: the angle between two sides and the length of a round curve. No DOM, no scene.
import type { Measurement, Vec3 } from '../model/types';
import { add, cross, dot, length, normalize, scale, sub, toDeg, toRad } from '../core/vec';
import { arcPoint } from './auto-dimensions';

type Arc = NonNullable<Measurement['arc']>;
export type ArcLine = { a: Vec3; b: Vec3; arc: Arc };
const line = (arc: Arc): ArcLine => ({ arc, a: arcPoint(arc, -0.5), b: arcPoint(arc, 0.5) });
// d without its part along n; null when nothing is left
export const flat = (d: Vec3, n: Vec3): Vec3 | null => { const f = sub(d, scale(n, dot(d, n))); return length(f) < 1e-6 * Math.max(1, length(d)) ? null : f; };
export const onPlane = (p: Vec3, c: Vec3, n: Vec3): Vec3 => sub(p, scale(n, dot(sub(p, c), n)));
export const turned = (d: Vec3, n: Vec3, deg: number): Vec3 => add(scale(d, Math.cos(toRad(deg))), scale(cross(n, d), Math.sin(toRad(deg)))); // d square to n

// Degrees from side p to side q of the corner c, seen on the plane n: above 0 the one way round, below 0 the other, at most 180.
export function turnOf(c: Vec3, p: Vec3, q: Vec3, n: Vec3): number {
  const x = flat(sub(p, c), n), y = flat(sub(q, c), n); if (!x || !y) return 0;
  const t = toDeg(Math.atan2(dot(cross(x, y), n), dot(x, y)));
  return t < -179.999 || (t < 0 && t > -1e-3) ? -t : t; // straight on or none at all: always the same way, so a dimension that follows never flips to and fro
}
export function angleLine(c: Vec3, p: Vec3, n: Vec3, radius: number, turn: number): ArcLine | null {
  const x = flat(sub(p, c), n); if (!x) return null;
  const way = turn < 0 ? scale(n, -1) : n, deg = Math.abs(turn), u = turned(scale(normalize(x), radius), way, deg / 2);
  return line({ c, u, v: cross(way, u), deg, angle: true });
}
// The part of the circle through three points from a past mid to b; null on a straight line.
export function curveLine(a: Vec3, mid: Vec3, b: Vec3): ArcLine | null {
  const ab = sub(b, a), am = sub(mid, a), n = cross(am, ab), nn = dot(n, n);
  if (Math.sqrt(nn) < 1e-4 * length(ab) * Math.max(length(am), length(ab)) || !nn) return null;
  const c = add(a, scale(add(scale(cross(n, am), dot(ab, ab)), scale(cross(ab, n), dot(am, am))), 1 / (2 * nn)));
  const way = normalize(n), t = turnOf(c, a, b, way), deg = (t + 360) % 360, u = turned(sub(a, c), way, deg / 2);
  return line({ c, u, v: cross(way, u), deg });
}
// Where such a dimension runs once what it measures has moved. c: the corner, or the point between the ends. An angle's loose side keeps its direction.
export function followed(m: ArcLine, at: { a?: Vec3; b?: Vec3; c?: Vec3 }): ArcLine | null {
  const { arc } = m;
  if (!arc.angle) return curveLine(at.a ?? m.a, at.c ?? arcPoint(arc, 0), at.b ?? m.b);
  const c = at.c ?? arc.c, p = at.a ?? add(c, sub(m.a, arc.c)), q = at.b ?? add(c, sub(m.b, arc.c)), pd = sub(p, c), qd = sub(q, c);
  if (length(pd) < 1e-6 || length(qd) < 1e-6) return null;
  const over = cross(normalize(pd), normalize(qd)), n = normalize(length(over) < 1e-4 ? flat(cross(arc.u, arc.v), normalize(pd)) ?? cross(arc.u, arc.v) : over);
  const t = turnOf(c, p, q, n);
  return angleLine(c, p, n, length(arc.u), arc.deg > 180 ? t - 360 : t);
}
// Typed: degrees, or a slope as rise : run ("1:12"), as in SketchUp. NaN when it is neither.
export function parseAngle(text: string): number {
  const [x, y, more] = text.trim().replace(/°$/, '').replace(/,/g, '.').split(':').map((t) => (t.trim() ? +t : NaN));
  return more !== undefined ? NaN : y === undefined ? x : toDeg(Math.atan2(x, y));
}
// The same angle, opened to other degrees: its first side stays. Below 0: the other way round.
export const opened = (m: ArcLine, deg: number): ArcLine | null => angleLine(m.arc.c, m.a, normalize(cross(m.arc.u, m.arc.v)), length(m.arc.u), deg);
