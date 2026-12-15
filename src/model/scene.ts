// What is actually in the scene once effectors, anchors / groups, layers and on/off switches are applied.
// Pure data in, data out: rendering, stats and the report all read resolveScene(), so they always agree.
import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import type { Effector, Project, Projector, SceneNode, Seat, Surface, Vec3 } from './types';

type Posed = Surface | Projector | Seat | SceneNode | Effector;
export type Element = Surface | Projector | Seat;
export const isProjector = (x: object): x is Projector => 'pan' in x;
export const isSurface = (x: object): x is Surface => 'params' in x;
export const isNode = (x: object): x is SceneNode => 'type' in x && !('params' in x);
export const isEffector = (x: object): x is Effector => 'effect' in x;

// ---- poses as matrices ----
export function matrixOf(x: Posed): Matrix4 {
  const e = isProjector(x) ? new Euler(x.tilt, x.pan, x.roll, 'YXZ') : 'rotation' in x ? new Euler(...x.rotation, 'XYZ') : new Euler();
  return new Matrix4().compose(new Vector3(...x.position), new Quaternion().setFromEuler(e), new Vector3(1, 1, 1));
}
// Writes a rigid pose back. Seats and effectors only take the position.
export function setPose(x: Posed, m: Matrix4) {
  const p = new Vector3(), q = new Quaternion(), s = new Vector3();
  m.decompose(p, q, s);
  x.position = p.toArray() as Vec3;
  if (isProjector(x)) { const e = new Euler().setFromQuaternion(q, 'YXZ'); x.tilt = e.x; x.pan = e.y; x.roll = e.z; }
  else if ('rotation' in x) { const e = new Euler().setFromQuaternion(q, 'XYZ'); x.rotation = [e.x, e.y, e.z]; }
}

// ---- hierarchy ----
const posedLists = (p: Project): Posed[][] => [p.surfaces, p.projectors, p.seats, p.nodes, p.effectors];
export const children = (p: Project, id: string): Posed[] => posedLists(p).flatMap((l) => l.filter((x) => x.parentId === id));
export function descendants(p: Project, id: string): Posed[] {
  const out: Posed[] = [], seen = new Set([id]);
  for (let queue = [id]; queue.length;) {
    for (const c of children(p, queue.shift()!)) if (!seen.has(c.id)) { seen.add(c.id); out.push(c); queue.push(c.id); }
  }
  return out;
}
export const ancestors = (p: Project, x: { parentId?: string }) => {
  const out: SceneNode[] = [];
  for (let id = x.parentId; id;) { const n = p.nodes.find((y) => y.id === id); if (!n || out.includes(n)) break; out.push(n); id = n.parentId; }
  return out;
};
// What a click on this element should select: its outermost group, else itself.
export const pickTarget = (p: Project, id: string) => ancestors(p, findPosed(p, id) ?? {}).filter((n) => n.type === 'group').at(-1)?.id ?? id;
export const findPosed = (p: Project, id: string) => posedLists(p).flat().find((x) => x.id === id);

// Moves / turns a node (or effector) to a new pose and carries everything hanging from it. Mutates the draft.
export function moveNode(p: Project, id: string, position: Vec3, rotation?: Vec3) {
  const n = findPosed(p, id);
  if (!n) return;
  const before = matrixOf(n);
  n.position = position;
  if (rotation && 'rotation' in n) n.rotation = rotation;
  const delta = matrixOf(n).multiply(before.invert());
  for (const d of descendants(p, id)) setPose(d, delta.clone().multiply(matrixOf(d)));
}

// ---- effectors ----
// Copy i (1-based) of an effector, as a matrix applied to the source's world pose.
export function effectorTransforms(e: Effector): { m: Matrix4; mirror: boolean }[] {
  const c = new Vector3(...e.position), out: { m: Matrix4; mirror: boolean }[] = [];
  if (e.effect === 'mirror') return [{ m: new Matrix4(), mirror: true }];
  const n = Math.max(1, Math.round(e.count));
  const full = Math.abs(Math.abs(e.angleDeg) - 360) < 1e-6;
  const stepAngle = (e.angleDeg * Math.PI / 180) / (full ? n : Math.max(1, n - 1));
  for (let i = 1; i < n; i++) {
    if (e.effect === 'line') out.push({ m: new Matrix4().makeTranslation(e.step[0] * i, e.step[1] * i, e.step[2] * i), mirror: false });
    else out.push({ m: new Matrix4().makeTranslation(c.x, c.y, c.z).multiply(new Matrix4().makeRotationY(stepAngle * i)).multiply(new Matrix4().makeTranslation(-c.x, -c.y, -c.z)), mirror: false });
  }
  return out;
}

// Mirror image of a pose across the plane through c with normal X or Z: reflect the position, conjugate the rotation
// (S·R·S stays a proper rotation). Exact for shapes symmetric left-right; imported models are turned, not flipped.
function mirrorPose<T extends Element>(x: T, c: Vector3, axis: 'x' | 'z'): T {
  const S = new Matrix4().makeScale(axis === 'x' ? -1 : 1, 1, axis === 'z' ? -1 : 1);
  const R = new Matrix4().extractRotation(matrixOf(x));
  const rot = S.clone().multiply(R).multiply(new Matrix4().makeScale(-1, 1, 1)); // world mirror, then local X flip
  const pos = new Vector3(...x.position).sub(c).applyMatrix4(S).add(c);
  const y = structuredClone(x);
  setPose(y, new Matrix4().compose(pos, new Quaternion().setFromRotationMatrix(rot), new Vector3(1, 1, 1)));
  if (isProjector(y)) y.shiftH = -y.shiftH;
  return y;
}

export const copyId = (effId: string, i: number, srcId: string) => `${effId}~${i}~${srcId}`;
export const effectorOfCopy = (id: string) => (id.includes('~') ? id.split('~')[0] : null);

export function effectorCopies(p: Project, e: Effector): Element[] {
  const sources = [...p.surfaces, ...p.projectors, ...p.seats].filter((x) => e.sourceIds.includes(x.id));
  const out: Element[] = [];
  effectorTransforms(e).forEach(({ m, mirror }, k) => {
    for (const s of sources) {
      const y = mirror ? mirrorPose(s, new Vector3(...e.position), e.axis) : structuredClone(s);
      if (!mirror) setPose(y, m.clone().multiply(matrixOf(s)));
      y.id = copyId(e.id, k + 1, s.id);
      y.name = `${s.name} · ${e.name} ${k + 1}`;
      out.push(y);
    }
  });
  return out;
}

// ---- the resolved scene ----
export interface ResolvedScene { surfaces: Surface[]; projectors: Projector[]; seats: Seat[]; }
const cache = new WeakMap<Project, ResolvedScene>();
export function resolveScene(p: Project): ResolvedScene {
  const hit = cache.get(p);
  if (hit) return hit;
  const nodeOn = (x: { parentId?: string }) => ancestors(p, x).every((n) => n.visible);
  const copies = p.effectors.filter((e) => e.visible && nodeOn(e)).flatMap((e) => effectorCopies(p, e));
  const onLayer = (x: { layerId?: string }) => !x.layerId || x.layerId === p.activeLayerId;
  const surfaces = [...p.surfaces, ...copies.filter(isSurface)].map((s) => {
    const visible = s.visible && onLayer(s) && nodeOn(s);
    return visible === s.visible ? s : { ...s, visible };
  });
  const projectors = [...p.projectors, ...copies.filter(isProjector)].filter((x) => x.visible !== false && onLayer(x) && nodeOn(x));
  const seats = [...p.seats, ...copies.filter((x): x is Seat => 'eyeHeight' in x)];
  const r = { surfaces, projectors, seats };
  cache.set(p, r);
  return r;
}

// Bake: the effector's copies become ordinary elements, together with its sources, inside a new group.
export function bakeEffector(p: Project, effId: string, newId: (prefix: string) => string): string | null {
  const e = p.effectors.find((x) => x.id === effId);
  if (!e) return null;
  const group: SceneNode = { id: newId('grp'), name: `${e.name} (baked)`, type: 'group', position: [...e.position], rotation: [0, 0, 0], visible: true, parentId: e.parentId };
  p.nodes.push(group);
  for (const c of effectorCopies(p, e)) {
    const y = { ...c, id: newId('bake'), parentId: group.id };
    if (isProjector(y)) p.projectors.push(y); else if (isSurface(y)) p.surfaces.push(y); else p.seats.push(y as Seat);
  }
  for (const x of [...p.surfaces, ...p.projectors, ...p.seats]) if (e.sourceIds.includes(x.id)) x.parentId = group.id;
  p.effectors = p.effectors.filter((x) => x !== e);
  return group.id;
}
