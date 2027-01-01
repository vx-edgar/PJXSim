// What is actually in the scene once effectors, anchors / groups, layers and on/off switches are applied.
// Pure data in, data out: rendering, stats and the report all read resolveScene(), so they always agree.
import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { aimCentreAt } from './frustum';
import { isStructure } from './structures';
import { cutDoors } from './room';
import { mirrorStack } from './stack';
import type { CalCamera, Effector, Instance, Measurement, Project, Projector, SceneNode, Seat, Surface, Vec3 } from './types';

export type Posed = Surface | Projector | Seat | CalCamera | SceneNode | Effector | Instance | Measurement;
export type Element = Surface | Projector | Seat | CalCamera;
export const isProjector = (x: object): x is Projector => 'pan' in x;
export const isCamera = (x: object): x is CalCamera => 'fovH' in x;
export const isSurface = (x: object): x is Surface => 'params' in x;
export const isNode = (x: object): x is SceneNode => 'type' in x && !('params' in x);
export const isInstance = (x: object): x is Instance => 'componentId' in x;
export const isEffector = (x: object): x is Effector => 'effect' in x;
export const isMeasurement = (x: object): x is Measurement => 'a' in x && 'b' in x;
// An angle drawn by hand: its arc always runs between its two sides, so moving it only makes the arc wider or tighter.
export const isAngle = (m: Measurement) => !!m.arc?.angle && !m.auto;
// Where its handles sit: the middle, or for a tape guide the end that marks the place.
const mid = (m: Measurement) => isAngle(m) ? new Vector3(...m.arc!.c).add(new Vector3(...m.arc!.u)) : m.guide ? new Vector3(...m.b) : new Vector3(...m.a).add(new Vector3(...m.b)).multiplyScalar(0.5);

// ---- poses as matrices ----
export function matrixOf(x: Posed): Matrix4 {
  if (isMeasurement(x)) return new Matrix4().setPosition(mid(x));
  const e = isProjector(x) ? new Euler(x.tilt, x.pan, x.roll, 'YXZ') : 'rotation' in x && x.rotation ? new Euler(...x.rotation, 'XYZ') : new Euler();
  return new Matrix4().compose(new Vector3(...x.position), new Quaternion().setFromEuler(e), new Vector3(1, 1, 1));
}
// Writes a rigid pose back. Seats only take the position.
export function setPose(x: Posed, m: Matrix4) {
  if (isMeasurement(x)) { // both ends follow the move
    const d = m.clone().multiply(matrixOf(x).invert());
    x.a = new Vector3(...x.a).applyMatrix4(d).toArray() as Vec3; x.b = new Vector3(...x.b).applyMatrix4(d).toArray() as Vec3;
    if (x.arc) { const turn = (v: Vec3) => new Vector3(...v).applyMatrix4(new Matrix4().extractRotation(d)).toArray() as Vec3; x.arc = { ...x.arc, c: new Vector3(...x.arc.c).applyMatrix4(d).toArray() as Vec3, u: turn(x.arc.u), v: turn(x.arc.v) }; }
    if (x.dir) x.dir = new Vector3(...x.dir).transformDirection(d).toArray() as Vec3;
    return;
  }
  const p = new Vector3(), q = new Quaternion(), s = new Vector3();
  m.decompose(p, q, s);
  x.position = p.toArray() as Vec3;
  if (isProjector(x)) { const e = new Euler().setFromQuaternion(q, 'YXZ'); x.tilt = e.x; x.pan = e.y; x.roll = e.z; }
  else if ('rotation' in x || isEffector(x)) { const e = new Euler().setFromQuaternion(q, 'XYZ'); x.rotation = [e.x, e.y, e.z]; }
}

// Moves an item by a matrix, a projector's aim lock point with it.
function carry(x: Posed, m: Matrix4) {
  setPose(x, m.clone().multiply(matrixOf(x)));
  carryLock(x, m);
}
function carryLock(x: object, m: Matrix4) {
  const y = x as Partial<Projector>;
  if (y.aimLock) y.aimLock = new Vector3(...y.aimLock).applyMatrix4(m).toArray() as Vec3;
}

// ---- hierarchy ----
const posedLists = (p: Project): Posed[][] => [p.nodes, p.effectors, p.instances, p.surfaces, p.projectors, p.seats, p.cameras, p.measurements];
// Folders: anchors, groups and effectors can hold other items.
// Folders: anchors, groups, effectors, and truss / scaffold structures (projectors and other structures hang from them).
export const folderOf = (p: Project, id?: string) => (id ? p.nodes.find((n) => n.id === id) ?? p.effectors.find((e) => e.id === id) ?? p.surfaces.find((s) => s.id === id && isStructure(s.kind)) : undefined);
export const children = (p: Project, id: string): Posed[] => posedLists(p).flatMap((l) => l.filter((x) => x.parentId === id));
// A folder's (or the top level's) items in list order: an explicit order first, then by kind as they were added.
export function sortedChildren(p: Project, parentId: string | undefined): Posed[] {
  const out: { x: Posed; k: number }[] = [];
  posedLists(p).forEach((l, rank) => l.forEach((x, i) => {
    if ((x.parentId || undefined) === parentId || (parentId === undefined && x.parentId && !folderOf(p, x.parentId))) out.push({ x, k: x.order ?? (rank + 1) * 1e6 + i });
  }));
  return out.sort((a, b) => a.k - b.k).map((e) => e.x);
}
export function descendants(p: Project, id: string): Posed[] {
  const out: Posed[] = [], seen = new Set([id]);
  for (let queue = [id]; queue.length;) {
    for (const c of children(p, queue.shift()!)) if (!seen.has(c.id)) { seen.add(c.id); out.push(c); queue.push(c.id); }
  }
  return out;
}
// The ids plus everything inside them (group, effector, anchor contents): what a selection covers.
export const withContents = (p: Project, ids: string[]) => [...new Set([...ids, ...ids.flatMap((id) => descendants(p, id).map((d) => d.id))])];
// Surfaces that content (image, video, pattern) goes on: the selected ones, or every part of the imported models in a selected group.
export const contentTargets = (p: Project, ids: string[]) => {
  const inside = new Set(p.nodes.filter((n) => ids.includes(n.id)).flatMap((n) => descendants(p, n.id).map((d) => d.id)));
  return p.surfaces.filter((s) => !isStructure(s.kind) && s.kind !== 'person' && (ids.includes(s.id) || (s.kind === 'model' && inside.has(s.id))));
};
export const ancestors = (p: Project, x: { parentId?: string }) => {
  const out: (SceneNode | Effector | Surface)[] = [];
  for (let id = x.parentId; id;) { const n = folderOf(p, id); if (!n || out.includes(n)) break; out.push(n); id = n.parentId; }
  return out;
};
// Can it be gone into: a group, or any copy of a component.
export const canOpen = (p: Project, id: string) => !!componentOf(p, id) || p.nodes.some((n) => n.id === id && n.type === 'group');
// What a click on this element should select: its outermost group, else itself.
// A component picks as one, like a group. Inside the component being edited (`open`), clicks pick its parts instead.
export const pickTarget = (p: Project, id: string, open?: string | null) => {
  const up = ancestors(p, findPosed(p, id) ?? {}), cut = open ? up.findIndex((n) => n.id === open) : -1;
  return (cut >= 0 ? up.slice(0, cut) : up).filter((n) => isNode(n) && (n.type === 'group' || n.component)).at(-1)?.id ?? id;
};
// The group or component an item stands in, however many anchors are between: the level that is open when it can be clicked.
export const groupAround = (p: Project, x?: { parentId?: string }): string | null => ancestors(p, x ?? {}).find((n) => isNode(n) && (n.type === 'group' || n.component))?.id ?? null;
// Is this item inside the component node `compId` (or the node itself)?
export const isInside = (p: Project, id: string, compId: string) => id === compId || ancestors(p, findPosed(p, id) ?? {}).some((n) => n.id === compId);
export const findPosed = (p: Project, id: string) => posedLists(p).flat().find((x) => x.id === id);

// What a measurement is tied to: the surface at its first tied end, or else a projector (for an array's or component's copy, the item that makes the copies).
const measuredItem = (p: Project, m: Measurement) => {
  const on = [m.aAt, m.bAt, m.cAt].map((t) => t && findPosed(p, effectorOfCopy(t.id) ?? t.id)).filter((x) => !!x);
  return on.find((x) => !isProjector(x)) ?? on[0];
};
// How far a measurement's line stands off the points it measures, in the world. Turns with the surface.
export function measureOffset(p: Project, m: Measurement): Vec3 {
  const ref = m.offset && measuredItem(p, m), o = new Vector3(...(m.offset ?? [0, 0, 0]));
  return (ref ? o.applyMatrix4(new Matrix4().extractRotation(matrixOf(ref))) : o).toArray() as Vec3;
}
function setMeasureOffset(p: Project, m: Measurement, world: Vector3) {
  const ref = measuredItem(p, m);
  m.offset = (ref ? world.applyMatrix4(new Matrix4().extractRotation(matrixOf(ref)).invert()) : world).toArray() as Vec3;
}
// Lets one end go of its surface. The line stays put, even when the other end is on a surface turned another way.
export function untieEnd(p: Project, m: Measurement, end: 'aAt' | 'bAt' | 'cAt') {
  const off = measureOffset(p, m);
  delete m[end];
  if (m.offset) setMeasureOffset(p, m, new Vector3(...off));
}
// Runs a move of these items; tied measurements among them keep the distance they moved away from their surface.
function withOffsets(p: Project, items: Iterable<Posed>, move: () => void) {
  const was = [...items].filter(isMeasurement).filter((m) => !isAngle(m)).map((m) => ({ m, ref: measuredItem(p, m), at: mid(m) })).filter((x) => x.ref).map((x) => ({ ...x, pose: matrixOf(x.ref!) }));
  move();
  for (const { m, ref, at, pose } of was) {
    const off = mid(m).sub(at.applyMatrix4(matrixOf(ref!).multiply(pose.invert()))); // beyond what the surface itself moved
    if (off.lengthSq() > 1e-18) setMeasureOffset(p, m, off.add(new Vector3(...measureOffset(p, m))));
  }
}

// Moves / turns a node (or effector) to a new pose and carries everything hanging from it. Mutates the draft.
export function moveNode(p: Project, id: string, position: Vec3, rotation?: Vec3) {
  const n = findPosed(p, id);
  if (!n) return;
  if (isMeasurement(n) && isAngle(n)) {
    const arc = n.arc!, u = new Vector3(...arc.u), r = u.length(), c = new Vector3(...arc.c), k = Math.max(0.05, new Vector3(...position).sub(c).dot(u) / r) / r, out = (v: Vec3) => v.map((x, i) => arc.c[i] + (x - arc.c[i]) * k) as Vec3;
    n.a = out(n.a); n.b = out(n.b); n.arc = { ...arc, u: u.multiplyScalar(k).toArray() as Vec3, v: new Vector3(...arc.v).multiplyScalar(k).toArray() as Vec3 };
    return;
  }
  const angle = isMeasurement(n) && n.of ? p.measurements.find((m) => m.id === n.of) : undefined; // the guide of an angle takes the angle along
  if (angle) { const by = new Matrix4().makeTranslation(new Vector3(...position).sub(mid(n as Measurement))); delete angle.aAt; delete angle.bAt; delete angle.cAt; setPose(angle, by.multiply(matrixOf(angle))); }
  if (isMeasurement(n)) return withOffsets(p, [n], () => setPose(n, new Matrix4().setPosition(...position))); // a measurement holds nothing
  const before = matrixOf(n), carried = new Set(descendants(p, id));
  if (isEffector(n)) for (const s of [...p.surfaces, ...p.projectors, ...p.seats, ...p.cameras]) if (n.sourceIds.includes(s.id)) carried.add(s); // sources in another folder still come along
  // Inside an effector an aim lock is relative to it (Edgar), so the point comes along; under a plain anchor it stays on its spot in the room.
  const arrays = isEffector(n) ? [n] : [...carried].filter(isEffector);
  const relative = new Set(arrays.flatMap((e) => [e.id, ...e.sourceIds].flatMap((x) => [x, ...descendants(p, x).map((d) => d.id)])));
  withOffsets(p, carried, () => {
    n.position = position;
    if (rotation && ('rotation' in n || isEffector(n))) n.rotation = rotation;
    const delta = matrixOf(n).multiply(before.invert());
    for (const d of carried) if (relative.has(d.id)) carry(d, delta); else setPose(d, delta.clone().multiply(matrixOf(d)));
  });
}

// Moves several items by the same distance, with what hangs from them (and an effector's sources), each once however it was picked. Mutates the draft.
export function moveItems(p: Project, ids: string[], by: Vec3) {
  const all = posedLists(p).flat(), effectors = new Map(p.effectors.map((e) => [e.id, e]));
  const within = (from: string[]) => { // these, and everything inside them
    const got = new Set(from);
    for (let n = -1; n !== got.size;) { n = got.size; for (const x of all) { if (x.parentId && got.has(x.parentId)) got.add(x.id); if (got.has(x.id)) effectors.get(x.id)?.sourceIds.forEach((s) => got.add(s)); } }
    return got;
  };
  const moved = within(ids), items = all.filter((x) => moved.has(x.id)), relative = within(items.filter(isEffector).map((e) => e.id)); // aim locks: as in moveNode
  const m = new Matrix4().makeTranslation(...by);
  withOffsets(p, items, () => {
    for (const x of items) {
      if (isMeasurement(x)) setPose(x, m.clone().multiply(matrixOf(x))); else x.position = x.position.map((v, i) => v + by[i]) as Vec3;
      if (relative.has(x.id)) carryLock(x, m);
    }
  });
}

// ---- effectors ----
// Copy i (1-based) of an effector, as a matrix applied to the source's world pose.
export function effectorTransforms(e: Effector): { m: Matrix4; mirror: boolean }[] {
  const out: { m: Matrix4; mirror: boolean }[] = [];
  if (e.effect === 'mirror') return [{ m: new Matrix4(), mirror: true }];
  const n = Math.max(1, Math.round(e.count));
  const full = isFull(e);
  const turn = new Matrix4().makeRotationFromEuler(new Euler(...(e.rotation ?? [0, 0, 0]), 'XYZ')); // the effector's own axes
  const step = new Vector3(...e.step).applyMatrix4(turn); // line step, in the array's own axes
  const stepAngle = (e.angleDeg * Math.PI / 180) / (full ? n : Math.max(1, n - 1));
  const slot = sourceSlot(e);
  for (let j = 0; j < n; j++) {
    if (j === slot) continue;
    if (e.effect === 'line') out.push({ m: new Matrix4().makeTranslation(step.clone().multiplyScalar(j - slot)), mirror: false });
    else out.push({ m: ringTurn(e, stepAngle * (j - slot)), mirror: false });
  }
  return out;
}

// A turn by a round a circle effector's centre, about its own up axis.
function ringTurn(e: Effector, a: number) {
  const c = new Vector3(...e.position), turn = new Matrix4().makeRotationFromEuler(new Euler(...(e.rotation ?? [0, 0, 0]), 'XYZ'));
  return new Matrix4().makeTranslation(c.x, c.y, c.z).multiply(turn).multiply(new Matrix4().makeRotationY(a)).multiply(turn.clone().invert()).multiply(new Matrix4().makeTranslation(-c.x, -c.y, -c.z));
}
// Centre spread (Edgar): the row / arc balances on its middle line and the source is slot #(slot+1) of count, the copies fill
// the rest. Odd: the source is the middle one. Even: one before the middle (#2 of 4). A full circle has no middle: slot 0.
const isFull = (e: Effector) => Math.abs(Math.abs(e.angleDeg) - 360) < 1e-6;
const centred = (e: Effector) => e.effect !== 'mirror' && e.spread === 'centre' && !(e.effect === 'circle' && isFull(e));
const sourceSlot = (e: Effector) => (centred(e) ? Math.floor((Math.max(1, Math.round(e.count)) - 1) / 2) : 0);
// Where the source sits from the middle line: half a step back on an even centre spread, else on it.
function sourceOffset(e: Effector) {
  const n = Math.max(1, Math.round(e.count)), k = centred(e) ? sourceSlot(e) - (n - 1) / 2 : 0; // 0 or -0.5 steps
  if (e.effect === 'circle') return ringTurn(e, k * (e.angleDeg * Math.PI / 180) / Math.max(1, n - 1));
  if (e.effect === 'line') return new Matrix4().makeTranslation(new Vector3(...e.step).applyEuler(new Euler(...(e.rotation ?? [0, 0, 0]), 'XYZ')).multiplyScalar(k));
  return new Matrix4();
}
// Edits an effector's count / angle / step / effect / spread and moves its sources to their new slot, so a centre spread stays on its middle line.
export function editSpread(p: Project, id: string, fn: (e: Effector) => void) {
  const e = p.effectors.find((x) => x.id === id);
  if (!e) return;
  const before = sourceOffset(e);
  fn(e);
  const m = sourceOffset(e).multiply(before.invert());
  if (m.equals(new Matrix4())) return;
  const carried = new Set<Posed>(descendants(p, id));
  for (const s of [...p.surfaces, ...p.projectors, ...p.seats, ...p.cameras, ...p.nodes, ...p.effectors]) if (e.sourceIds.includes(s.id)) [s, ...descendants(p, s.id)].forEach((x) => carried.add(x));
  withOffsets(p, carried, () => { for (const x of carried) carry(x, m); });
}

// Mirror image of a pose across the plane through c with normal X, Y or Z of the effector's own axes (turn): reflect the
// position, conjugate the rotation (S·R·L stays a proper rotation) and give surfaces the local flip L, so S·R = (S·R·L)·L
// is a true mirror image. Projectors and seats are only placed and aimed mirrored: a projector's image is never flipped.
function mirrorPose<T extends Element>(x: T, c: Vector3, axis: 'x' | 'y' | 'z', turn: Matrix4): T {
  const S = turn.clone().multiply(new Matrix4().makeScale(axis === 'x' ? -1 : 1, axis === 'y' ? -1 : 1, axis === 'z' ? -1 : 1)).multiply(turn.clone().invert());
  const R = new Matrix4().extractRotation(matrixOf(x));
  const rot = S.clone().multiply(R).multiply(new Matrix4().makeScale(axis === 'y' ? 1 : -1, axis === 'y' ? -1 : 1, 1)); // world mirror, then a local flip (X, or Y for an up / down mirror)
  const pos = new Vector3(...x.position).sub(c).applyMatrix4(S).add(c);
  const y = structuredClone(x);
  setPose(y, new Matrix4().compose(pos, new Quaternion().setFromRotationMatrix(rot), new Vector3(1, 1, 1)));
  if (isProjector(y)) { if (axis === 'y') y.shiftV = -y.shiftV; else y.shiftH = -y.shiftH; mirrorStack(y, axis === 'y' ? 1 : 0); carryLock(y, new Matrix4().makeTranslation(c.x, c.y, c.z).multiply(S).multiply(new Matrix4().makeTranslation(-c.x, -c.y, -c.z))); }
  else if (isSurface(y)) { const f = y.flip ?? [1, 1, 1]; y.flip = axis === 'y' ? [f[0], -f[1], f[2]] : [-f[0], f[1], f[2]]; }
  return y;
}

// Generated copies (effector or instance) carry the generator's id, so a click on one picks the generator.
export const copyId = (genId: string, i: number, srcId: string) => `${genId}~${i}~${srcId}`;
export const effectorOfCopy = (id: string) => (id.includes('~') ? id.split('~')[0] : null);
// What an effector's copy was made from: the item itself, or the group or component copy that holds it when the effector repeats that.
export function originalOf(p: Project, copy: string): string | undefined {
  const maker = (id: string) => p.effectors.find((e) => e.id === effectorOfCopy(id)), e = maker(copy);
  if (!e) return;
  let id = copy;
  while (maker(id)) id = id.split('~').slice(2).join('~'); // an effector inside an effector
  id = effectorOfCopy(id) ?? id; // a component copy is one thing
  const x = findPosed(p, id);
  if (!x) return;
  const up = [x, ...ancestors(p, x)], top = up.findIndex((n) => n.parentId === e.id || e.sourceIds.includes(n.id));
  return up.slice(0, top + 1).filter((n) => isNode(n) && (n.type === 'group' || n.component)).at(-1)?.id ?? id;
}

// Copies made so far, by the effector or component copy that makes them: each is worked out once, and one still being made counts as empty (nothing repeats itself).
// count: the item behind each copy (key: its id, name: its name) and its place in the row (0 = the first), for the names.
type Made = Map<string, Element[]> & { count?: Map<string, { key: string; name: string; n: number }> };
// All elements among `inside`: the real ones, and the copies that the effectors and component copies there make.
function elementsIn(p: Project, inside: Set<string>, made: Made): Element[] {
  const on = (x: Effector | Instance) => inside.has(x.id) && x.visible && viewLayerOn(p, x) && ancestors(p, x).every((n) => !inside.has(n.id) || (n.visible && viewLayerOn(p, n)));
  return [...[...p.surfaces, ...p.projectors, ...p.seats, ...p.cameras].filter((x) => inside.has(x.id)),
    ...p.effectors.filter(on).flatMap((x) => effectorCopies(p, x, made)), ...p.instances.filter(on).flatMap((x) => instanceCopies(p, x, made))];
}

export function effectorCopies(p: Project, e: Effector, made: Made = new Map()): Element[] {
  // everything in the effector's folder, plus its listed sources and whatever anchors / groups among them hold;
  // an effector inside it counts as one object with its own copies (a line array under a circular array, and so on)
  const known = made.get(e.id);
  if (known) return known;
  const out: Element[] = [];
  made.set(e.id, []);
  const inside = new Set([...e.sourceIds, ...[e.id, ...e.sourceIds].flatMap((id) => descendants(p, id).map((d) => d.id))]);
  inside.delete(e.id);
  const sources = elementsIn(p, inside, made);
  const count = made.count ??= new Map(), place = (s: Element) => count.get(s.id) ?? { key: s.id, name: s.name, n: 0 };
  const sizes = new Map<string, number>(); // how many of each item the effectors inside already make
  for (const s of sources) { const c = place(s); sizes.set(c.key, Math.max(sizes.get(c.key) ?? 0, c.n + 1)); }
  const at = (s: Element, j: number) => { const c = place(s); return { ...c, n: j * sizes.get(c.key)! + c.n }; }, slot = sourceSlot(e);
  effectorTransforms(e).forEach(({ m, mirror }, k) => {
    for (const s of sources) {
      const y = mirror ? mirrorPose(s, new Vector3(...e.position), e.axis, new Matrix4().makeRotationFromEuler(new Euler(...(e.rotation ?? [0, 0, 0]), 'XYZ'))) : structuredClone(s);
      if (!mirror) carry(y, m);
      y.id = copyId(e.id, k + 1, s.id);
      count.set(y.id, at(s, k < slot ? k : k + 1));
      out.push(y);
    }
  });
  for (const s of sources) count.set(s.id, at(s, slot));
  made.set(e.id, out);
  nameCopies(p, out, made);
  return out;
}
// One count for all copies of an item, however many effectors are in each other (Edgar): PJ 2, PJ 2.2, PJ 2.3… along the inner
// row first. The item keeps its own name, and a name that is taken is passed over.
function nameCopies(p: Project, copies: Element[], made: Made) {
  const all = copies.flatMap((x) => { const c = made.count?.get(x.id); return c && c.key !== x.id ? [{ x, ...c }] : []; }).sort((a, b) => a.n - b.n);
  if (!all.length) return;
  const taken = new Set([...p.surfaces, ...p.projectors, ...p.seats, ...p.cameras].map((x) => x.name)), next = new Map<string, number>();
  for (const { x, key, name, n } of all) {
    let i = Math.max(n + 1, next.get(key) ?? 0);
    while (taken.has(`${name}.${i}`)) i++;
    x.name = `${name}.${i}`; next.set(key, i + 1);
  }
}

// ---- display layers (the Layers tab); no viewLayerId = the Default layer, always shown and unlocked ----
const viewLayerOf = (p: Project, x: { viewLayerId?: string }) => (x.viewLayerId ? p.viewLayers?.find((l) => l.id === x.viewLayerId) : undefined);
// The layer being worked on: undefined = Default. A new "add" action must pass its item through onActiveLayer. Only the added item
// itself is put on it: what a new group or anchor holds follows its folder.
export const activeViewLayer = (p: Project) => viewLayerOf(p, { viewLayerId: p.activeViewLayerId });
export function onActiveLayer<T extends { viewLayerId?: string }>(p: Project, x: T): T {
  const l = activeViewLayer(p);
  if (l) x.viewLayerId = l.id;
  return x;
}
export const viewLayerOn = (p: Project, x: { viewLayerId?: string }) => viewLayerOf(p, x)?.visible !== false;
export const viewLayerLocked = (p: Project, id: string) => { const x = findPosed(p, id); return !!x && !!viewLayerOf(p, x)?.locked; };
// Locked: can't be clicked or moved in the view (still listed and editable in the inspector). Locked itself, by a group it sits in, or by its display layer.
export const onLockedLayer = (p: Project, id: string) => { const x = findPosed(p, id); return !!x && [x, ...ancestors(p, x)].some((y) => viewLayerOf(p, y)?.locked); };
export const isLocked = (p: Project, id: string): boolean => {
  const x = findPosed(p, id);
  return !!x && (!!(x as { locked?: boolean }).locked || !!viewLayerOf(p, x)?.locked || (!!x.parentId && isLocked(p, x.parentId)));
};

// ---- the resolved scene ----
export interface ResolvedScene { surfaces: Surface[]; projectors: Projector[]; seats: Seat[]; cameras: CalCamera[]; }
const cache = new WeakMap<Project, ResolvedScene>();
export function resolveScene(p: Project): ResolvedScene {
  const hit = cache.get(p);
  if (hit) return hit;
  const nodeOn = (x: { parentId?: string; viewLayerId?: string }) => viewLayerOn(p, x) && ancestors(p, x).every((n) => n.visible && viewLayerOn(p, n));
  const made: Made = new Map();
  const copies = [...p.effectors.filter((e) => e.visible && nodeOn(e)).flatMap((e) => effectorCopies(p, e, made)), ...p.instances.filter((i) => i.visible && nodeOn(i)).flatMap((i) => instanceCopies(p, i, made))];
  nameCopies(p, copies, made); // again, now that every effector is counted
  const surfaces = cutDoors([...p.surfaces, ...copies.filter(isSurface)].map((s) => {
    const visible = s.visible && nodeOn(s);
    return visible === s.visible ? s : { ...s, visible };
  }));
  const projectors = [...p.projectors, ...copies.filter(isProjector)].filter((x) => x.visible !== false && nodeOn(x));
  const cameras = [...p.cameras, ...copies.filter(isCamera)].filter((x) => x.visible !== false && nodeOn(x));
  const seats = [...p.seats, ...copies.filter((x): x is Seat => 'eyeHeight' in x)].filter((x) => x.visible !== false && nodeOn(x));
  const r = { surfaces, projectors, seats, cameras };
  cache.set(p, r);
  return r;
}

// ---- components and instances ----
// Every copy of a component is equal, like SketchUp. The component node is simply the copy that holds the real members;
// each instance is another copy. Every copy has its own pose and scale (a negative scale axis is a flip).
export const copyScale = (x: SceneNode | Instance): Vec3 => x.scale ?? [1, 1, 1];
export const copyMatrix = (x: SceneNode | Instance) => matrixOf(x).multiply(new Matrix4().makeScale(...copyScale(x)));
export const componentOf = (p: Project, id: string): SceneNode | undefined => {
  const i = p.instances.find((x) => x.id === id);
  return p.nodes.find((n) => n.component && n.id === (i ? i.componentId : id));
};
// All copies of a component: the node that holds it, then its instances.
export const copiesOf = (p: Project, compId: string): (SceneNode | Instance)[] =>
  [...p.nodes.filter((n) => n.id === compId && n.component), ...p.instances.filter((i) => i.componentId === compId)];

// Places a member by a matrix that may scale or mirror it (a copy's delta). Surfaces take the scale on their own axes and a
// mirror as a local X flip; projectors and seats only move and turn (a projector is aimed mirrored, its image is never flipped).
// shortcut: a non-uniform scale on a member turned against the copy's axes would skew it; the skew is dropped. Fine for the usual case.
export function placeScaled(y: Element, m: Matrix4, delta?: Matrix4) {
  const pos = new Vector3(), q = new Quaternion(), s = new Vector3();
  m.decompose(pos, q, s); // a mirror comes out as a negative X scale
  setPose(y, new Matrix4().compose(pos, q, new Vector3(1, 1, 1)));
  if (delta) carryLock(y, delta);
  const mirror = s.x < 0, k = [Math.abs(s.x), Math.abs(s.y), Math.abs(s.z)];
  if (isSurface(y)) {
    if (k.some((v) => Math.abs(v - 1) > 1e-9)) { const c = y.scale ?? [1, 1, 1]; y.scale = [c[0] * k[0], c[1] * k[1], c[2] * k[2]]; }
    if (mirror) { const f = y.flip ?? [1, 1, 1]; y.flip = [-f[0], f[1], f[2]]; if (y.flip.every((v) => v === 1)) delete y.flip; }
  } else if (isProjector(y) && mirror) {
    y.shiftH = -y.shiftH; mirrorStack(y, 0);
    if (y.body) y.body = [-y.body[0], y.body[1], y.body[2]];
  }
}
// Puts a component copy where a matrix says, its scale and flip included. Mutates x.
function setCopyMatrix(x: SceneNode | Instance, m: Matrix4) {
  const s = new Vector3();
  m.decompose(new Vector3(), new Quaternion(), s);
  setPose(x, m);
  const k = s.toArray().map((v) => Math.round(v * 1e9) / 1e9) as Vec3;
  if (k.every((v) => v === 1)) delete x.scale; else x.scale = k;
}
// Carries everything inside a node by a matrix that may scale. Mutates the draft.
function carryScaled(p: Project, id: string, delta: Matrix4) {
  for (const d of descendants(p, id)) {
    if (isInstance(d) || (isNode(d) && d.component)) { setCopyMatrix(d, delta.clone().multiply(copyMatrix(d))); continue; } // a component in a component
    const m = delta.clone().multiply(matrixOf(d));
    if (isSurface(d) || isProjector(d) || 'eyeHeight' in d) placeScaled(d as Element, m, delta);
    else setPose(d, m); // shortcut: nested effectors move and turn but keep their own step
  }
}
// The components these items are, hold or are copies of, at any depth.
function componentsIn(p: Project, ids: string[], got = new Set<string>()): Set<string> {
  for (const id of withContents(p, ids)) {
    const c = componentOf(p, id)?.id;
    if (c && !got.has(c)) { got.add(c); componentsIn(p, [c], got); }
  }
  return got;
}
// Would these items, put in this folder, put a component inside itself? Then it would hold itself without end.
export function nestsInItself(p: Project, ids: string[], parentId?: string | null): boolean {
  const folder = parentId ? folderOf(p, parentId) : undefined;
  if (!folder) return false;
  const all = componentsIn(p, ids);
  return [folder, ...ancestors(p, folder)].some((n) => all.has(n.id));
}

// The component's members (what effectors and other components in it make too), each carried from the component's copy to this instance.
export function instanceCopies(p: Project, inst: Instance, made: Made = new Map()): Element[] {
  const comp = p.nodes.find((n) => n.id === inst.componentId && n.component);
  if (!comp) return [];
  // The members are the same for every copy; a component met again inside itself adds nothing.
  let members = made.get(comp.id);
  if (!members) {
    made.set(comp.id, []);
    const inside = new Set(descendants(p, comp.id).map((d) => d.id));
    members = elementsIn(p, inside, made).filter((x) => (x as { visible?: boolean }).visible !== false && ancestors(p, x).every((n) => !inside.has(n.id) || (n.visible && viewLayerOn(p, n))));
    made.set(comp.id, members);
  }
  const delta = copyMatrix(inst).multiply(copyMatrix(comp).invert());
  return members.map((x) => {
    const y = structuredClone(x);
    placeScaled(y, delta.clone().multiply(matrixOf(x)), delta);
    y.id = copyId(inst.id, 0, x.id); y.name = `${x.name} · ${inst.name}`;
    delete y.parentId;
    return y;
  });
}

// Detach: the instance becomes a plain group of real elements where it stood. Groups inside it stay groups, components stay linked copies.
export function detachInstance(p: Project, id: string, newId: (prefix: string) => string): string | null {
  const inst = p.instances.find((x) => x.id === id), comp = inst && p.nodes.find((n) => n.id === inst.componentId && n.component);
  if (!inst) return null;
  const group: SceneNode = { id: newId('grp'), name: inst.name, type: 'group', position: [...inst.position], rotation: [...inst.rotation], visible: true, parentId: inst.parentId, pivot: inst.pivot };
  const nodes = [group], instances: Instance[] = [], elements: Element[] = [];
  if (comp) {
    const delta = copyMatrix(inst).multiply(copyMatrix(comp).invert());
    const put = <T extends Element>(x: T, parentId: string) => {
      const y = { ...structuredClone(x), id: newId('inst'), parentId, name: `${x.name} · ${inst.name}` };
      placeScaled(y, delta.clone().multiply(matrixOf(x)), delta);
      elements.push(y);
      return y.id;
    };
    const fill = (from: string, to: string) => {
      for (const x of children(p, from)) {
        if (isMeasurement(x)) continue;
        if (isInstance(x) || (isNode(x) && x.component)) {
          const y: Instance = { id: newId('ins'), name: x.name, componentId: isInstance(x) ? x.componentId : x.id, position: x.position, rotation: x.rotation, visible: x.visible, parentId: to, ...(x.pivot && { pivot: x.pivot }), ...(x.locked && { locked: true }), ...(x.viewLayerId && { viewLayerId: x.viewLayerId }) };
          setCopyMatrix(y, delta.clone().multiply(copyMatrix(x)));
          instances.push(y);
        } else if (isNode(x)) {
          const y = { ...structuredClone(x), id: newId('grp'), parentId: to };
          setPose(y, delta.clone().multiply(matrixOf(x)));
          nodes.push(y); fill(x.id, y.id);
        } else if (isEffector(x)) { fill(x.id, to); if (x.visible) for (const c of effectorCopies(p, x)) put(c, to); } // an array becomes the items it shows
        else fill(x.id, put(x, to)); // a structure can hold what hangs from it
      }
    };
    fill(comp.id, group.id);
  }
  p.nodes.push(...nodes); p.instances = [...p.instances.filter((x) => x !== inst), ...instances];
  for (const y of elements) if (isProjector(y)) p.projectors.push(y); else if (isSurface(y)) p.surfaces.push(y); else if (isCamera(y)) p.cameras.push(y); else p.seats.push(y as Seat);
  return group.id;
}

// Swap which copy holds the real members: the component node (with its members) moves, turns and scales to where the
// instance stood, and the instance takes the node's old place. Nothing visible changes; editing "inside" a copy uses this.
export function makeMaster(p: Project, instId: string) {
  const inst = p.instances.find((x) => x.id === instId), comp = inst && p.nodes.find((n) => n.id === inst.componentId);
  if (!inst || !comp) return;
  carryScaled(p, comp.id, copyMatrix(inst).multiply(copyMatrix(comp).invert()));
  comp.componentName ??= comp.name; // the component keeps its name; each copy keeps its own name, place and settings
  const A = comp as unknown as Record<string, unknown>, B = inst as unknown as Record<string, unknown>;
  for (const k of ['position', 'rotation', 'scale', 'name', 'pivot', 'parentId', 'visible', 'locked', 'viewLayerId', 'order']) {
    const a = A[k], b = B[k];
    if (b === undefined) delete A[k]; else A[k] = b;
    if (a === undefined) delete B[k]; else B[k] = a;
  }
}
// The component's own name (its copies have names of their own).
export const componentName = (c: SceneNode) => c.componentName ?? c.name;

// Scale (or flip, with a negative axis) one copy about its origin; the other copies keep theirs. Mutates the draft.
export function setCopyScale(p: Project, id: string, scale: Vec3) {
  const i = p.instances.find((x) => x.id === id);
  if (i) { if (scale.every((v) => v === 1)) delete i.scale; else i.scale = [...scale]; return; }
  const c = p.nodes.find((n) => n.id === id && n.component);
  if (!c) return;
  const before = copyMatrix(c);
  if (scale.every((v) => v === 1)) delete c.scale; else c.scale = [...scale];
  carryScaled(p, c.id, copyMatrix(c).multiply(before.invert())); // this copy holds the real parts: they scale with it
}

// Any copy, the component node included, as an instance that stands where it was (the node hands its role to another copy).
// Returns that instance's id, or null when the copy is the only one (it has no instance to become).
function asInstance(p: Project, id: string): string | null {
  if (p.instances.some((x) => x.id === id)) return id;
  const other = p.instances.find((x) => x.componentId === id);
  if (!other) return null;
  makeMaster(p, other.id); // now `other` stands where the node was
  return other.id;
}

// Make Unique: this copy becomes a separate component of its own (it keeps its look; later edits no longer reach the others).
export function makeUnique(p: Project, id: string, newId: (prefix: string) => string): string | null {
  const ins = asInstance(p, id);
  if (!ins) return id; // the only copy is already unique
  const src = componentOf(p, ins)!, base = componentName(src).replace(/ #\d+$/, '');
  let k = 1;
  while (p.nodes.some((x) => x.component && componentName(x) === `${base} #${k}`)) k++;
  const g = detachInstance(p, ins, newId);
  const n = g && p.nodes.find((x) => x.id === g);
  if (n) { n.component = true; n.componentName = `${base} #${k}`; } // like SketchUp: "Booth #1"
  return g;
}

// Explode: this copy turns into loose items where it stood (they join the copy's own folder). Returns their ids.
export function explodeCopy(p: Project, id: string, newId: (prefix: string) => string): string[] {
  const ins = asInstance(p, id);
  const g = ins ? detachInstance(p, ins, newId) : p.nodes.find((n) => n.id === id && n.component)?.id;
  const n = g && p.nodes.find((x) => x.id === g);
  if (!n) return [];
  const kids = [...p.surfaces, ...p.projectors, ...p.seats, ...p.cameras, ...p.nodes, ...p.effectors, ...p.instances, ...p.measurements].filter((x) => x.parentId === n.id);
  for (const k of kids) k.parentId = n.parentId;
  p.nodes = p.nodes.filter((x) => x !== n);
  return kids.map((k) => k.id);
}

// ---- items nested in an anchor: the anchor is their origin ----
// The Measurements, Guides and Automatic dimension folders are anchors too, but only hold lines.
const isOrigin = (p: Project, n: object): n is SceneNode => isNode(n) && n.type === 'anchor' && !([n, ...ancestors(p, n)].some((x) => ['Measurements', 'Guides', 'Automatic dimension'].includes(x.name)) && descendants(p, n.id).every((x) => isMeasurement(x) || isNode(x)));
export const originAnchor = (p: Project, x: { parentId?: string }) => ancestors(p, x).find((n): n is SceneNode => isOrigin(p, n));
// Where an anchor stands (at its anchor point) and how it is turned.
const anchorFrame = (n: SceneNode) => new Matrix4().extractRotation(matrixOf(n)).setPosition(...pivotWorld(n));
export const fromAnchor = (n: SceneNode, world: Vec3) => new Vector3(...world).applyMatrix4(anchorFrame(n).invert()).toArray() as Vec3;
export const toWorld = (n: SceneNode, local: Vec3) => new Vector3(...local).applyMatrix4(anchorFrame(n)).toArray() as Vec3;
// The anchor new items go into: the one selected on its own.
export function anchorForNew(p: Project, selection: string[]): SceneNode | undefined {
  const n = selection.length === 1 ? p.nodes.find((x) => x.id === selection[0]) : undefined;
  return n && isOrigin(p, n) ? n : undefined;
}
// Puts a new item (with what it holds), made at the scene's origin, into an anchor: the anchor becomes its origin.
export function nestNew(p: Project, anchorId: string | undefined, id: string) {
  const n = p.nodes.find((x) => x.id === anchorId), x = findPosed(p, id);
  if (!n || !x) return;
  const f = anchorFrame(n);
  for (const y of [x, ...descendants(p, id)]) setPose(y, f.clone().multiply(matrixOf(y)));
  x.parentId = n.id;
}

// ---- anchor point (pivot) ----
// World position of the anchor point, and the pose that puts the anchor point at `at` with rotation `rot`.
export function pivotWorld(x: Posed): Vec3 {
  const piv = 'pivot' in x && x.pivot ? x.pivot : [0, 0, 0];
  return new Vector3(...piv).applyMatrix4(matrixOf(x)).toArray() as Vec3;
}
export function originForPivot(x: Posed, at: Vec3, rot: Quaternion): Vec3 {
  const piv = new Vector3(...('pivot' in x && x.pivot ? x.pivot : [0, 0, 0])).applyQuaternion(rot);
  return new Vector3(...at).sub(piv).toArray() as Vec3;
}
// Surfaces with free sizes: structures, screens and doors come in set sizes, a person has a height.
export const canScale = (x: Posed | null | undefined): x is Surface => !!x && isSurface(x) && !isStructure(x.kind) && !['person', 'door', 'screen'].includes(x.kind);
// Sets one axis of a surface's scale, measured from how it was (`from`); the anchor point stays where it is.
// all: the other axes follow in proportion. Mutates x.
export function scaleSurface(x: Surface, from: Surface, axis: 0 | 1 | 2, value: number, all: boolean) {
  const was = from.scale ?? [1, 1, 1], r = Math.max(1e-4, value) / was[axis];
  const k = was.map((v, i) => (all || i === axis ? v * r : v)) as Vec3;
  x.scale = k;
  if (!from.pivot) return;
  x.pivot = from.pivot.map((v, i) => (v * k[i]) / was[i]) as Vec3;
  x.position = originForPivot(x, pivotWorld(from), new Quaternion().setFromRotationMatrix(matrixOf(from)));
}
// New rotation that turns about the anchor point (which stays where it is). Mutates x; returns the new origin.
export function turnAboutPivot(x: Posed, set: (x: Posed) => void): Vec3 {
  const at = pivotWorld(x);
  set(x);
  const q = new Quaternion().setFromRotationMatrix(new Matrix4().extractRotation(matrixOf(x)));
  const o = originForPivot(x, at, q);
  if (!isMeasurement(x)) x.position = o;
  return o;
}
// A projector's anchor point is its lens nodal point, where the beam starts: moving it moves the beam, not the case.
export const projectorBodyWorld = (p: Projector): Vec3 => new Vector3(...(p.body ?? [0, 0, 0])).applyMatrix4(matrixOf(p)).toArray() as Vec3;
// Moves the anchor point to a world position without moving the element (a projector's case stays put).
export function setPivotWorld(x: Posed, at: Vec3) {
  if (isProjector(x)) {
    const body = new Vector3(...projectorBodyWorld(x));
    x.position = [...at]; delete x.pivot;
    const local = body.applyMatrix4(matrixOf(x).invert());
    if (local.lengthSq() < 1e-12) delete x.body; else x.body = local.toArray() as Vec3;
    return;
  }
  if (!('pivot' in x) && !isSurface(x) && !isProjector(x) && !isNode(x) && !isInstance(x)) return;
  (x as { pivot?: Vec3 }).pivot = new Vector3(...at).applyMatrix4(matrixOf(x).invert()).toArray() as Vec3;
}

// Bake: the effector's copies become ordinary elements, together with its sources, inside a new group.
export function bakeEffector(p: Project, effId: string, newId: (prefix: string) => string): string | null {
  const e = p.effectors.find((x) => x.id === effId);
  if (!e) return null;
  const group: SceneNode = { id: newId('grp'), name: `${e.name} (baked)`, type: 'anchor', position: [...e.position], rotation: [0, 0, 0], visible: true, parentId: e.parentId };
  p.nodes.push(group);
  for (const c of effectorCopies(p, e)) {
    const y = { ...c, id: newId('bake'), parentId: group.id };
    if (isProjector(y)) p.projectors.push(y); else if (isSurface(y)) p.surfaces.push(y); else if (isCamera(y)) p.cameras.push(y); else p.seats.push(y as Seat);
  }
  for (const x of [...p.surfaces, ...p.projectors, ...p.seats, ...p.cameras, ...p.nodes, ...p.effectors, ...p.instances, ...p.measurements]) if (e.sourceIds.includes(x.id) || x.parentId === e.id) x.parentId = group.id;
  p.effectors = p.effectors.filter((x) => x !== e);
  return group.id;
}

// After every edit: projectors with an aim lock turn so their image centre stays on the locked point.
export function applyAimLocks(p: Project) {
  for (const x of p.projectors) if (x.aimLock) Object.assign(x, aimCentreAt(x, x.aimLock));
}
