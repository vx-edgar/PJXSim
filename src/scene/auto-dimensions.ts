// The Automatic dimension button: what gets measured, and where each line stands. The same lines follow the scene afterwards (followMeasures in sync.ts).
import { Box3, Matrix4, Vector3 } from 'three';
import { folded } from '../model/fold';
import { throwDistance, tipOffset } from '../model/hardware';
import { add, scale } from '../core/vec';
import { basis } from '../model/projector';
import { activeProjectors } from '../model/project';
import { ancestors, effectorOfCopy, findPosed, resolveScene, withContents } from '../model/scene';
import type { Measurement, Project, Projector, Surface, Vec3 } from '../model/types';

type What = NonNullable<Measurement['auto']>['what'];
type Hit = { point: Vec3; normal: Vec3; distance: number; surfaceId?: string };
// What the 3D view knows of an item: a surface's place with its scale, its own box, and where a projector's image centre lands.
export interface Seen { matrix(id: string): Matrix4 | null; box(id: string): Box3 | null; hit(id: string): Hit | null; }
type Line = Pick<Measurement, 'a' | 'b' | 'arc'>;
// The two buttons, each with a folder of its own in the Automatic dimension group.
export const AUTO_FOLDER = 'Automatic dimension', AUTO_SETS = { relative: 'Relative dimension', origin: 'From origin' } as const;
export type AutoSet = keyof typeof AUTO_SETS;
export const setOf = (what: What): AutoSet => (['x', 'y', 'z'].includes(what) ? 'origin' : 'relative');

const V = (x: number, y: number, z: number) => new Vector3(x, y, z), out = (v: Vector3) => v.toArray() as Vec3;
const ROUND = ['curved', 'dome', 'sphere', 'column'], OFF_GROUND = 0.005; // m: closer than this it stands on the ground
const STEP = 0.35; // m between lines that would lie on each other
// The lens tip: the front of the lens, where the makers measure from.
export const lensTip = (x: Projector): Vec3 => add(x.position, scale(basis(x).forward, tipOffset(x)));
const surfaceOf = (p: Project, id: string) => resolveScene(p).surfaces.find((s) => s.id === id && s.visible);

// The parts of an imported model that still stand together: measured as one, by the first of them. A part moved away is measured by itself.
const partsOf = (p: Project, s: Surface, see: Seen) => { const at = see.matrix(s.id)?.clone();
  return s.kind !== 'model' || !at ? [s] : resolveScene(p).surfaces.filter((x) => x.visible && x.kind === 'model' && x.model?.assetId === s.model?.assetId && x.parentId === s.parentId && see.matrix(x.id)?.equals(at)); };
const boxOf = (p: Project, s: Surface, see: Seen) => { const q = s.params; if (s.kind === 'model') return partsOf(p, s, see).reduce((all, x) => all.union(see.box(x.id) ?? new Box3()), new Box3()); return s.kind === 'screen' ? new Box3(V(-q.width / 2, q.bottom, 0), V(q.width / 2, q.bottom + q.height, 0)) : see.box(s.id); }; // a motorized screen: its white area, not the case
const lies = (b: Box3) => { const s = b.getSize(V(0, 0, 0)); return s.y < 0.02 * Math.min(s.x, s.z); }; // a floor

// Lines of a surface, in its own axes: two ends, and the way to step clear of it. Down to the ground (clear): only the first end counts.
function lineOn(p: Project, s: Surface, what: What, side: number, see: Seen): { a: Vector3; b: Vector3; away?: Vector3; arc?: [c: Vector3, u: Vector3, v: Vector3, deg: number] } | null {
  const { radius: R, height: H = 0, angleDeg = 360 } = s.params, clear = what === 'clear';
  if (s.kind === 'curved') {
    const at = (t: number, y: number) => V(R * Math.sin(t), y, -R * Math.cos(t)), h = angleDeg * Math.PI / 360, wide = Math.min(h, Math.PI / 2); // past half a circle it is widest in the middle
    if (what === 'width') return { a: at(-wide, 0), b: at(wide, 0) };
    if (what === 'height' || clear) return { a: at(-h, 0), b: at(-h, H), away: V(-1, 0, 0) };
    const k = what === 'angle' ? 0.25 : 1; // the angle is drawn near the centre of the curve
    return { a: at(-h, H), b: at(h, H), away: V(0, 1, 0), arc: [V(0, H, 0), V(0, 0, -R * k), V(R * k, 0, 0), angleDeg] };
  }
  if (ROUND.includes(s.kind)) {
    const c = V(0, s.kind === 'sphere' ? R : 0, 0), top = s.kind === 'dome' ? R : s.kind === 'sphere' ? 2 * R : H;
    if (what === 'diameter') return { a: V(-R, c.y, 0), b: V(R, c.y, 0) };
    if (what === 'radius' && s.kind === 'sphere') return { a: c, b: V(R * Math.SQRT1_2, R - R * Math.SQRT1_2, 0) }; // sloping down, clear of the diameter's figure
    if (what === 'radius') { const t = angleDeg < 360 ? Math.min(45, angleDeg / 4) * Math.PI / 180 : Math.PI * 0.75; return { a: c, b: V(R * Math.sin(t), c.y, -R * Math.cos(t)) }; } // inside a dome's slice
    if (clear) return { a: s.kind === 'sphere' ? V(0, 0, 0) : V(-R, 0, 0), b: c };
    return s.kind === 'dome' ? { a: c, b: V(0, top, 0) } : { a: V(R, 0, 0), b: V(R, top, 0), away: V(1, 0, 0) };
  }
  const box = boxOf(p, s, see);
  if (!box || box.isEmpty()) return null;
  const { min, max } = box;
  if (lies(box)) {
    const y = max.y;
    return what === 'depth' ? { a: V(min.x, y, max.z), b: V(min.x, y, min.z), away: V(-1, 0, 0) } : { a: V(min.x, y, max.z), b: V(max.x, y, max.z), away: clear ? undefined : V(0, 0, 1) };
  }
  // its face towards the projectors, left to right as seen from there. side: 0 front, 1 right, 2 back, 3 left
  const [x0, x1] = side > 1 ? [max.x, min.x] : [min.x, max.x], [z0, z1] = side > 1 ? [min.z, max.z] : [max.z, min.z];
  const [l, r] = side % 2 ? [V(x1, min.y, z0), V(x1, min.y, z1)] : [V(x0, min.y, z0), V(x1, min.y, z0)];
  if (what === 'width') return { a: l.setY(max.y), b: r.setY(max.y), away: V(0, 1, 0) };
  return { a: l, b: l.clone().setY(max.y), away: l.clone().sub(r).normalize() };
}

// Where an automatic dimension runs now; null: what it measures is gone or not ready.
export function autoLine(p: Project, auto: NonNullable<Measurement['auto']>, from: string, to: string, see: Seen): Line | null {
  const { what, side = 0 } = auto;
  if (['throw', 'lens', 'gap', 'x', 'y', 'z'].includes(what)) {
    const list = activeProjectors(p), x = list.find((q) => q.id === from), y = list.find((q) => q.id === to);
    if (!x || !y) return null;
    const [px, py, pz] = lensTip(x), k = side * STEP, back = pz < 0 ? -k : k;
    if (what === 'gap') return { a: [px, py, pz], b: lensTip(y) };
    // from the origin, on the floor: sideways at the depth of the lens, then front to back under it, then up to it
    if (what === 'x') return { a: [0, 0, pz + back], b: [px, 0, pz + back] };
    if (what === 'y') return { a: [px + k, 0, 0], b: [px + k, 0, pz] };
    if (what === 'lens' || what === 'z') { const [sx, sz] = [px + k * Math.cos(x.pan), pz - k * Math.sin(x.pan)]; return { a: [sx, 0, sz], b: [sx, py, sz] }; }
    const hit = see.hit(from);
    if (!hit) return null;
    // shortcut: with a fold mirror the line starts as far behind the mirror as the lens is before it, so its length is the throw; draw it in two pieces if that confuses
    const f = folded(x), { foot } = throwDistance(f, hit), lens = V(...f.position), end = V(...foot);
    return { a: out(lens.clone().addScaledVector(end.clone().sub(lens).normalize(), tipOffset(x))), b: out(end) };
  }
  const s = surfaceOf(p, from), m = s && see.matrix(from), l = m && lineOn(p, s, what, side, see);
  if (!l) return null;
  const size = l.arc ? l.arc[1].length() : l.a.distanceTo(l.b), a = l.a.applyMatrix4(m), b = l.b.applyMatrix4(m), turn = new Matrix4().extractRotation(m);
  const off = l.away?.applyMatrix4(turn).multiplyScalar(Math.min(0.5, Math.max(0.15, size * 0.06))) ?? V(0, 0, 0);
  a.add(off); b.add(off);
  if (what === 'clear') return { a: [a.x, 0, a.z], b: out(a) };
  if (!l.arc) return { a: out(a), b: out(b) };
  const [c, u, v, deg] = l.arc, o = V(0, 0, 0).applyMatrix4(m), dir = (w: Vector3) => w.applyMatrix4(m).sub(o), arc = { c: out(c.applyMatrix4(m).add(off)), u: out(dir(u)), v: out(dir(v)), deg };
  return { a: arcPoint(arc, -0.5), b: arcPoint(arc, 0.5), arc: what === 'angle' ? { ...arc, angle: true } : arc };
}

// ---- lines along a curve: c + u·cos + v·sin, so a scaled curve (an ellipse) is right too ----
type Arc = NonNullable<Measurement['arc']>;
export function arcPoint({ c, u, v, deg }: Arc, f: number): Vec3 { const t = f * deg * Math.PI / 180; return c.map((x, i) => x + u[i] * Math.cos(t) + v[i] * Math.sin(t)) as Vec3; }
export function arcLength({ u, v, deg }: Arc): number {
  const n = 180, all = deg * Math.PI / 180; let sum = 0;
  for (let i = 0; i < n; i++) { const t = ((i + 0.5) / n - 0.5) * all; sum += Math.hypot(...u.map((x, k) => v[k] * Math.cos(t) - x * Math.sin(t))); }
  return sum * all / n;
}

// Only selected: is this item, or the copy that an effector or component makes, among these or inside one of them.
export function among(p: Project, ids: string[]) { const all = new Set(withContents(p, [...ids, ...p.effectors.filter((e) => ids.includes(e.id)).flatMap((e) => e.sourceIds)])); return (id: string) => all.has(id) || all.has(effectorOfCopy(id) ?? ''); }

// Everything worth measuring in the scene, in the order of the list: the screens, then the projectors. only: no more than these, and then any surface will do.
export function autoWanted(p: Project, see: Seen, set: AutoSet, only?: (id: string) => boolean): (Line & { auto: NonNullable<Measurement['auto']>; from: string; to: string })[] {
  const list: ReturnType<typeof autoWanted> = [], projectors = activeProjectors(p), hits = new Map(projectors.map((x) => [x.id, see.hit(x.id)]));
  const add = (what: What, name: string, from: string, to = from, side?: number) => {
    const auto = { what, name, ...(side && { side }) }, line = autoLine(p, auto, from, to, see);
    if (line) list.push({ auto, from, to, ...line });
    return line;
  };
  const clear = (what: 'clear' | 'lens', name: string, id: string, side?: number) => { const l = add(what, name, id, id, side); if (l && l.b[1] < OFF_GROUND) list.pop(); };
  const tips = projectors.map(lensTip), before = (i: number, same: (a: Vec3, b: Vec3) => boolean) => tips.filter((t, j) => j !== i && same(t, tips[i])).length;
  // Stacked lenses: each line beside the one of the lens below it.
  const under = (i: number) => before(i, (a, b) => a[1] < b[1] - 0.01 && Math.hypot(a[0] - b[0], a[2] - b[2]) < 0.1);
  if (set === 'origin') {
    projectors.forEach((x, i) => {
      if (only && !only(x.id)) return;
      const far = (k: 0 | 2, line: number) => { if (Math.abs(tips[i][k]) >= OFF_GROUND) add(k ? 'y' : 'x', `${x.name} ${k ? 'Y' : 'X'} from origin`, x.id, x.id, line); };
      far(0, before(i, (a, b) => Math.abs(a[2] - b[2]) < STEP && a[0] * b[0] > 0 && (Math.abs(a[0]) < Math.abs(b[0]) - 0.01 || (Math.abs(a[0] - b[0]) <= 0.01 && a[1] < b[1] - 0.01)))); // a row: the nearest first, the next ones behind it
      far(2, before(i, (a, b) => Math.abs(a[0] - b[0]) < STEP && a[2] * b[2] > 0 && (Math.abs(a[2]) < Math.abs(b[2]) - 0.01 || (Math.abs(a[2] - b[2]) <= 0.01 && a[1] < b[1] - 0.01))));
      if (Math.abs(tips[i][1]) >= OFF_GROUND) add('z', `${x.name} Z from origin`, x.id, x.id, -1 - under(i)); // beside the lens height of Relative dimension
    });
    return list;
  }
  const nameOf = (s: Surface) => (partsOf(p, s, see).length > 1 && p.nodes.find((n) => n.id === s.parentId)?.name) || s.name; // a model in parts: the name of its group
  for (const s of resolveScene(p).surfaces) {
    const parts = partsOf(p, s, see), shines = projectors.find((x) => parts.some((q) => q.id === hits.get(x.id)?.surfaceId)), on = shines && hits.get(shines.id);
    if (parts[0] && parts[0].id !== s.id) continue;
    if (!s.visible || s.kind === 'person' || s.kind === 'door' || (only ? !parts.some((q) => only(q.id)) : !on && (s.noLight || s.roomPart || !['wall', 'screen', 'curved', 'dome', 'sphere'].includes(s.kind)))) continue; // a floor, a box, a model, a room's wall: only with an image on it
    if (ROUND.includes(s.kind)) {
      for (const what of s.kind === 'curved' ? ['width', 'arc', 'angle', 'height'] as const : s.kind === 'column' ? ['diameter', 'height'] as const : ['radius', 'diameter', 'height'] as const) add(what, `${what === 'arc' ? 'Arc length' : what[0].toUpperCase() + what.slice(1)} of ${s.name}`, s.id);
      clear('clear', `Clearance of ${s.name}`, s.id);
      continue;
    }
    const box = boxOf(p, s, see), m = see.matrix(s.id), name = nameOf(s);
    if (!box || box.isEmpty() || !m) continue;
    const n = on && V(...(s.kind === 'model' ? scale(basis(shines!).forward, -1) : on.normal)) /* a façade has reliefs that face sideways */.applyMatrix4(new Matrix4().extractRotation(m).invert()), side = !n ? 0 : Math.abs(n.x) > Math.abs(n.z) ? (n.x > 0 ? 1 : 3) : n.z < 0 ? 2 : 0;
    add('width', `Width of ${name}`, s.id, s.id, side);
    if (lies(box)) add('depth', `Depth of ${name}`, s.id); else add('height', `Height of ${name}`, s.id, s.id, side);
    clear('clear', `Clearance of ${name}`, s.id, side);
  }
  const mine = projectors.filter((x) => !only || only(x.id));
  for (const x of mine) {
    const on = surfaceOf(p, hits.get(x.id)?.surfaceId ?? '');
    if (on) add('throw', `${x.name} to ${nameOf(on)}`, x.id);
  }
  for (const x of mine) clear('lens', `Lens height of ${x.name}`, x.id, under(projectors.indexOf(x)));
  for (const [x, y] of neighbours(mine, (x) => place(p, hits.get(x.id)?.surfaceId))) add('gap', `${x.name} to ${y.name}`, x.id, y.id);
  return list;
}

// Projectors stand in one row when their images land on the same surface, or on surfaces that hang together (parts of a model, a room, an array).
const place = (p: Project, id?: string) => { if (!id) return; const own = findPosed(p, effectorOfCopy(id) ?? id); return own && (ancestors(p, own).at(-1)?.id ?? own.id); };
// Each projector joined to the nearest of its row: one line fewer than there are projectors, so a row gives every step once.
export function neighbours(all: Projector[], row: (x: Projector) => string | undefined): [Projector, Projector][] {
  const rows = new Map<string, Projector[]>(), out: [Projector, Projector][] = [], far = (a: Projector, b: Projector) => Math.hypot(...a.position.map((v, i) => v - b.position[i]));
  for (const x of all) { const k = row(x); if (k) rows.set(k, [...(rows.get(k) ?? []), x]); }
  for (const [first, ...rest] of rows.values()) {
    const near = new Map(rest.map((x) => [x, first]));
    while (near.size) {
      const [x, y] = [...near].reduce((m, e) => (far(...e) < far(...m) - 1e-6 ? e : m));
      near.delete(x);
      if (far(x, y) > 0.01) out.push(all.indexOf(y) < all.indexOf(x) ? [y, x] : [x, y]);
      for (const [z, w] of near) if (far(z, x) < far(z, w) - 1e-6) near.set(z, x);
    }
  }
  return out;
}
