import { test, expect } from 'vitest';
import { angleLine, curveLine, followed, opened, parseAngle, turnOf } from '../src/scene/arcs';
import { arcLength } from '../src/scene/auto-dimensions';
import { isAngle, moveNode } from '../src/model/scene';
import type { Vec3 } from '../src/model/types';

const UP: Vec3 = [0, 1, 0], O: Vec3 = [0, 0, 0], X: Vec3 = [1, 0, 0], close = (a: Vec3, b: number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 9));
const at = (deg: number, r = 1): Vec3 => [r * Math.cos(deg * Math.PI / 180), 0, -r * Math.sin(deg * Math.PI / 180)];

test('turnOf: signed degrees on the plane; straight on and none at all never flip', () => {
  expect(turnOf(O, X, at(120, 3), UP)).toBeCloseTo(120, 9); expect(turnOf(O, X, at(-40), UP)).toBeCloseTo(-40, 9);
  expect(turnOf(O, X, [1, 5, -1], UP)).toBeCloseTo(45, 9); // off the plane
  for (const e of [1e-9, -1e-9]) { expect(turnOf(O, X, [-1, 0, e], UP)).toBeCloseTo(180, 5); expect(turnOf(O, X, [1, 0, e], UP)).toBeGreaterThanOrEqual(0); }
  expect(turnOf(O, UP, X, UP)).toBe(0); // a side along the axis
});

test('angleLine: from the first side to the second, the other way below 0, past 180', () => {
  for (const d of [30, -30, 90, 180, 270, 360]) { const m = angleLine(O, [4, 0, 0], UP, 2, d)!; close(m.a, [2, 0, 0]); close(m.b, at(d, 2)); expect(m.arc.deg).toBe(Math.abs(d)); }
  expect(angleLine(O, UP, UP, 1, 30)).toBeNull();
  const m = angleLine(O, X, UP, 1, 120)!, o = opened(m, 90)!; close(o.a, [1, 0, 0]); close(o.b, at(90));
});

test('curveLine: the arc through three points, short and long; null when straight', () => {
  for (const [end, mid] of [[120, 50], [300, 200], [-80, -10]]) { const m = curveLine(at(0, 5), at(mid, 5), at(end, 5))!; close(m.a, at(0, 5)); close(m.b, at(end, 5)); close(m.arc.c, O); expect(arcLength(m.arc)).toBeCloseTo(5 * Math.abs(end) * Math.PI / 180, 6); }
  expect(curveLine([0, 0, 0], [1, 0, 0], [2, 0, 0])).toBeNull(); expect(curveLine(X, X, X)).toBeNull();
});

test('followed: a corner that moves, a side that turns, an angle past 180', () => {
  const m = angleLine(O, X, UP, 1, 120)!;
  const moved = followed(m, { c: [5, 0, 0] })!; close(moved.arc.c, [5, 0, 0]); expect(moved.arc.deg).toBeCloseTo(120, 6);
  const turned = followed(m, { b: at(90, 4) })!; expect(turned.arc.deg).toBeCloseTo(90, 6); close(turned.a, [1, 0, 0]); close(turned.b, at(90));
  const wide = followed(angleLine(O, X, UP, 1, 270)!, { b: at(260, 4) })!; expect(wide.arc.deg).toBeCloseTo(260, 6); close(wide.b, at(260));
  const flat = angleLine(O, X, UP, 1, 180)!; for (let k = flat, i = 0; i < 4; i++) { k = followed(k, { a: [3, 0, 0], b: [-3, 0, 0] })!; expect(k.arc.deg).toBeCloseTo(180, 4); close(k.arc.u, flat.arc.u); } // it settles
});

test('parseAngle: degrees, a slope, or neither', () => {
  expect(parseAngle('45')).toBe(45); expect(parseAngle(' -12,5° ')).toBe(-12.5); expect(parseAngle('1:1')).toBeCloseTo(45, 9); expect(parseAngle('1:12')).toBeCloseTo(4.7636, 3);
  for (const x of ['', 'abc', '1:', '1:2:3']) expect(parseAngle(x)).toBeNaN();
});

test('moving an angle only widens its arc; moving its guide takes the angle along', () => {
  const m: any = { id: 'ang', ...angleLine(O, X, UP, 1, 90)!, aAt: { id: 's', f: [0, 0, 0] } }, g: any = { id: 'gde', a: O, b: O, guide: 'line', dir: at(90), of: 'ang' };
  const p: any = { surfaces: [], projectors: [], seats: [], nodes: [], effectors: [], instances: [], cameras: [], measurements: [m, g], layers: [] };
  expect(isAngle(m)).toBe(true); expect(isAngle({ ...m, auto: {} })).toBe(false);
  moveNode(p, 'ang', m.arc.u.map((v: number) => v * 3) as Vec3); close(m.arc.c, O); close(m.a, [3, 0, 0]); close(m.b, at(90, 3)); expect(m.aAt).toBeTruthy();
  moveNode(p, 'ang', [-9, 0, 9]); expect(Math.hypot(...(m.arc.u as Vec3))).toBeCloseTo(0.05, 6); // never through its corner
  moveNode(p, 'gde', [0, 0, 2]); close(m.arc.c, [0, 0, 2]); expect(m.aAt).toBeUndefined(); close(g.b, [0, 0, 2]);
});
