import { test, expect } from 'vitest';
import { collectClip, pasteClip } from '../src/model/clipboard';
import { emptyProject, createSurface, litProjectors } from '../src/model/project';
import { Vector3 } from 'three';
import { createProjector, basis } from '../src/model/projector';
import { rayDirection } from '../src/model/frustum';
import { applyAimLocks, detachInstance, resolveScene, moveNode, moveItems, editSpread, bakeEffector, pickTarget, pivotWorld, scaleSurface, canScale, measureOffset, untieEnd, anchorForNew, nestNew, originAnchor, fromAnchor, toWorld } from '../src/model/scene';
import type { Effector, Measurement, Projector, SceneNode, Vec3 } from '../src/model/types';

const close = (a: number[], b: number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 6));
const eff = (f: Partial<Effector>): Effector => ({ id: 'eff', name: 'Array', effect: 'line', sourceIds: [], visible: true, position: [0, 0, 0], count: 3, step: [2, 0, 0], angleDeg: 360, axis: 'x', ...f });
const node = (f: Partial<SceneNode> = {}): SceneNode => ({ id: 'n1', name: 'Anchor', type: 'anchor', position: [0, 0, 0], rotation: [0, 0, 0], visible: true, ...f });
let ids = 0; const nid = (p: string) => `${p}${ids++}`;

test('line array makes count-1 live copies stepped from the source', () => {
  const p = emptyProject();
  const s = createSurface('box', { position: [1, 0, 0] });
  p.surfaces.push(s); p.effectors.push(eff({ sourceIds: [s.id] }));
  const r = resolveScene(p);
  expect(r.surfaces.map((x) => x.position[0])).toEqual([1, 3, 5]);
});

test('a line array spread from the centre: odd keeps the source in the middle, even moves it half a step to #2', () => {
  const p = emptyProject();
  const s = createSurface('box', { position: [1, 0, 0] });
  p.surfaces.push(s); p.effectors.push(eff({ count: 3, spread: 'centre', sourceIds: [s.id] }));
  const xs = () => resolveScene({ ...p }).surfaces.map((x) => x.position[0]).sort((a, b) => a - b);
  expect(xs()).toEqual([-1, 1, 3]);
  editSpread(p, 'eff', (e) => { e.count = 4; });
  expect(s.position[0]).toBeCloseTo(0, 6);
  expect(xs().map((v) => +v.toFixed(6))).toEqual([-2, 0, 2, 4]);
  editSpread(p, 'eff', (e) => { e.spread = 'start'; }); // back to from the original: the source is home again
  expect(s.position[0]).toBeCloseTo(1, 6);
  expect(xs().map((v) => +v.toFixed(6))).toEqual([1, 3, 5, 7]);
});

test('circular array spreads 360° evenly, a partial angle ends on its last copy, and copies face round', () => {
  const p = emptyProject();
  const prj = createProjector({ position: [5, 2, 0] });
  p.projectors.push(prj); p.effectors.push(eff({ effect: 'circle', count: 4, sourceIds: [prj.id] }));
  const r = resolveScene(p).projectors;
  expect(r).toHaveLength(4);
  close(r[1].position, [0, 2, -5]); // +90° about Y takes +X to -Z
  expect(r[1].pan).toBeCloseTo(Math.PI / 2, 6);
  p.effectors[0] = eff({ effect: 'circle', count: 3, angleDeg: 90, spread: 'centre', sourceIds: [prj.id] }); // odd: source in the middle, one each side
  const s = 5 * Math.SQRT1_2, odd = resolveScene({ ...p }).projectors;
  close(odd[1].position, [s, 2, s]); close(odd[2].position, [s, 2, -s]);
});

test('an effector turned on any axis turns its ring axis and its mirror plane', () => {
  const p = emptyProject();
  const prj = createProjector({ position: [5, 2, 0] });
  p.projectors.push(prj); p.effectors.push(eff({ effect: 'circle', count: 4, rotation: [Math.PI / 2, 0, 0], sourceIds: [prj.id] }));
  close(resolveScene(p).projectors[1].position, [-2, 5, 0]); // ring round data Z
  p.effectors[0] = eff({ effect: 'mirror', axis: 'x', rotation: [0, Math.PI / 2, 0], sourceIds: [prj.id] });
  prj.position = [3, 2, 4];
  close(resolveScene({ ...p }).projectors[1].position, [3, 2, -4]); // normal X turned to Z
});

test('mirror across X reflects position, aim and horizontal lens shift', () => {
  const p = emptyProject();
  const prj = createProjector({ position: [3, 2, 4], pan: 0.4, tilt: -0.1, shiftH: 10 });
  p.projectors.push(prj); p.effectors.push(eff({ effect: 'mirror', axis: 'x', position: [1, 0, 0], sourceIds: [prj.id] }));
  const m = resolveScene(p).projectors[1];
  close(m.position, [-1, 2, 4]);
  const f0 = basis(prj).forward, f1 = basis(m).forward;
  close(f1, [-f0[0], f0[1], f0[2]]);
  expect(m.shiftH).toBe(-10);
});

test('turning an anchor carries its members, keeping their world pose relative to it', () => {
  const p = emptyProject();
  p.nodes.push(node({ position: [0, 0, 0] }));
  const s = createSurface('wall', { position: [2, 0, 0], parentId: 'n1' });
  const prj = createProjector({ position: [2, 1, 0], parentId: 'n1' });
  p.surfaces.push(s); p.projectors.push(prj);
  moveNode(p, 'n1', [1, 0, 0], [0, Math.PI / 2, 0]);
  close(p.surfaces[0].position, [1, 0, -2]);
  expect(p.surfaces[0].rotation[1]).toBeCloseTo(Math.PI / 2, 6);
  close(p.projectors[0].position, [1, 1, -2]);
  expect(p.projectors[0].pan).toBeCloseTo(Math.PI / 2, 6);
});

test('switching off a node, a projector or a layer removes them from the scene', () => {
  const p = emptyProject();
  const a = createProjector(), b = createProjector({ visible: false });
  const s = createSurface('wall', { parentId: 'n1' });
  p.projectors.push(a, b); p.surfaces.push(s); p.nodes.push(node({ visible: false }));
  const r = resolveScene(p);
  expect(r.projectors.map((x) => x.id)).toEqual([a.id]);
  expect(r.surfaces.map((x) => x.visible)).toEqual([false]);
  expect(p.surfaces[0].visible).toBe(true); // stored data untouched
});

test('a click on a grouped element picks the outermost group', () => {
  const p = emptyProject();
  p.nodes.push(node({ id: 'g1', type: 'group' }), node({ id: 'g2', type: 'group', parentId: 'g1' }), node({ id: 'a1', type: 'anchor', parentId: 'g2' }));
  const s = createSurface('wall', { parentId: 'a1' }), t = createSurface('wall');
  p.surfaces.push(s, t);
  expect(pickTarget(p, s.id)).toBe('g1');
  expect(pickTarget(p, t.id)).toBe(t.id);
});

test('bake turns copies into real elements in a new group with the sources', () => {
  const p = emptyProject();
  const s = createSurface('box');
  p.surfaces.push(s); p.effectors.push(eff({ sourceIds: [s.id] }));
  const before = resolveScene(p).surfaces.map((x) => x.position as Vec3);
  const g = bakeEffector(p, 'eff', nid)!;
  expect(p.effectors).toHaveLength(0);
  expect(p.surfaces).toHaveLength(3);
  expect(p.surfaces.every((x) => x.parentId === g)).toBe(true);
  expect(p.surfaces.map((x) => x.position)).toEqual(before);
  expect(new Set(p.surfaces.map((x) => x.id)).size).toBe(3);
});

test('copy a group and paste: new ids, members follow the new group, effector sources remapped, shifted', async () => {
  const { collectClip, pasteClip } = await import('../src/model/clipboard');
  const p = emptyProject();
  p.nodes.push(node({ id: 'g', type: 'group' }));
  const s = createSurface('box', { parentId: 'g', position: [1, 0, 0] });
  p.surfaces.push(s); p.effectors.push(eff({ parentId: 'g', sourceIds: [s.id] }));
  const top = pasteClip(p, collectClip(p, ['g']), [0.5, 0, 0]);
  expect(top).toHaveLength(1);
  const g2 = p.nodes[1], s2 = p.surfaces[1], e2 = p.effectors[1];
  expect(top[0]).toBe(g2.id);
  expect(s2.parentId).toBe(g2.id);
  expect(e2.sourceIds).toEqual([s2.id]);
  expect(s2.position).toEqual([1.5, 0, 0]);
  expect(new Set([s.id, s2.id, g2.id, e2.id, 'g', 'eff']).size).toBe(6);
});

test('an instance copies its component from the master pose to its own, and follows edits to the master', async () => {
  const { detachInstance, pivotWorld, setPivotWorld, originForPivot, matrixOf } = await import('../src/model/scene');
  const p = emptyProject();
  p.nodes.push(node({ id: 'c', type: 'group', component: true, position: [0, 0, 0] }));
  const s = createSurface('box', { parentId: 'c', position: [1, 0, 0] });
  p.surfaces.push(s);
  p.instances.push({ id: 'i1', name: 'Booth B', componentId: 'c', position: [10, 0, 0], rotation: [0, Math.PI, 0], visible: true });
  const copy = () => resolveScene({ ...p }).surfaces.find((x) => x.id.startsWith('i1~'))!;
  close(copy().position, [9, 0, 0]); // turned 180° about the instance origin
  p.surfaces[0] = { ...s, params: { ...s.params, width: 3 } };
  expect(copy().params.width).toBe(3);
  expect(pickTarget(p, copy().id)).toBe(copy().id); // pickId mapping happens in the view; data id is the copy's
  const g = detachInstance(p, 'i1', nid)!;
  expect(p.instances).toHaveLength(0);
  expect(p.surfaces.filter((x) => x.parentId === g)).toHaveLength(1);

  // anchor point: move it without moving the element, then turning about it keeps it fixed
  const w = createSurface('wall', { position: [2, 0, 0] });
  setPivotWorld(w, [3, 0, 0]);
  close(w.position, [2, 0, 0]);
  close(pivotWorld(w), [3, 0, 0]);
  const { Quaternion, Euler } = await import('three');
  const q = new Quaternion().setFromEuler(new Euler(0, Math.PI / 2, 0));
  w.position = originForPivot(w, [3, 0, 0], q); w.rotation = [0, Math.PI / 2, 0];
  close(pivotWorld(w), [3, 0, 0]);
  close(w.position, [3, 0, 1]);
  expect(matrixOf(w)).toBeTruthy();
});

test('make master swaps the master and an instance; other instances do not move', async () => {
  const { makeMaster } = await import('../src/model/scene');
  const p = emptyProject();
  p.nodes.push(node({ id: 'c', type: 'group', component: true }));
  p.surfaces.push(createSurface('box', { parentId: 'c', position: [1, 0, 0] }));
  p.instances.push({ id: 'a', name: 'A', componentId: 'c', position: [10, 0, 0], rotation: [0, 0, 0], visible: true },
    { id: 'b', name: 'B', componentId: 'c', position: [20, 0, 0], rotation: [0, 0, 0], visible: true });
  const at = () => resolveScene({ ...p }).surfaces.map((x) => x.position[0]).sort((x, y) => x - y);
  const before = at();
  makeMaster(p, 'a');
  expect(p.surfaces[0].position[0]).toBeCloseTo(11, 6);
  at().forEach((v, i) => expect(v).toBeCloseTo(before[i], 6));
});

test('a line array behaves like an anchor: moving it carries its sources, turning it turns the whole row', () => {
  const p = emptyProject();
  const s = createSurface('box', { position: [1, 0, 0] });
  p.surfaces.push(s); p.effectors.push(eff({ sourceIds: [s.id], position: [1, 0, 0], rotation: [0, 0, 0] }));
  moveNode(p, 'eff', [1, 0, 5]);
  expect(resolveScene({ ...p }).surfaces.map((x) => x.position)).toEqual([[1, 0, 5], [3, 0, 5], [5, 0, 5]]);
  moveNode(p, 'eff', [1, 0, 5], [0, Math.PI / 2, 0]); // +90° about Y: the row now runs along -Z
  const r = resolveScene({ ...p }).surfaces;
  close(r[0].position, [1, 0, 5]);
  close(r[2].position, [1, 0, 1]);
  close(r[2].rotation, [0, Math.PI / 2, 0]);
});

test('mirror across Y flips up / down: height and vertical lens shift', () => {
  const p = emptyProject();
  const prj = createProjector({ position: [1, 3, 2], tilt: -0.2, shiftV: 15 });
  p.projectors.push(prj); p.effectors.push(eff({ effect: 'mirror', axis: 'y', position: [0, 1, 0], sourceIds: [prj.id] }));
  const m = resolveScene(p).projectors[1];
  close(m.position, [1, -1, 2]);
  const f0 = basis(prj).forward, f1 = basis(m).forward;
  close(f1, [f0[0], -f0[1], f0[2]]);
  expect(m.shiftV).toBe(-15);
});

test('symmetry mirrors an anchor with everything in it, and anything dropped into its folder', () => {
  const p = emptyProject();
  const a = node({ id: 'a1', position: [2, 0, 0] });
  const s1 = createSurface('box', { position: [3, 0, 0], parentId: 'a1' });
  const s2 = createSurface('box', { position: [5, 0, 1], parentId: 'eff' });
  p.nodes.push(a); p.surfaces.push(s1, s2);
  p.effectors.push(eff({ effect: 'mirror', axis: 'x', position: [0, 0, 0], sourceIds: ['a1'] }));
  const xs = resolveScene(p).surfaces.map((x) => x.position[0]).sort((u, v) => u - v);
  expect(xs).toEqual([-5, -3, 3, 5]);
});

test('symmetry flips surfaces and models into a true mirror image (a projector is placed mirrored, not flipped)', async () => {
  const { Matrix4, Euler, Quaternion, Vector3 } = await import('three');
  const world = (s: { position: Vec3; rotation: Vec3; flip?: Vec3 }) => new Matrix4().compose(new Vector3(...s.position), new Quaternion().setFromEuler(new Euler(...s.rotation, 'XYZ')), new Vector3(...(s.flip ?? [1, 1, 1])));
  for (const axis of ['x', 'y', 'z'] as const) {
    const p = emptyProject();
    const s = createSurface('box', { position: [3, 1, 2], rotation: [0.3, 0.7, -0.2] });
    p.surfaces.push(s); p.effectors.push(eff({ effect: 'mirror', axis, position: [1, 0.5, -1], sourceIds: [s.id] }));
    const m = resolveScene(p).surfaces[1];
    expect(m.flip).toBeDefined();
    const S = new Matrix4().makeTranslation(1, 0.5, -1).multiply(new Matrix4().makeScale(axis === 'x' ? -1 : 1, axis === 'y' ? -1 : 1, axis === 'z' ? -1 : 1)).multiply(new Matrix4().makeTranslation(-1, -0.5, 1));
    // any local point lands on the mirror image of where the source puts it
    for (const q of [[0.4, -0.2, 0.9], [-1, 2, 0.3]] as Vec3[]) close(new Vector3(...q).applyMatrix4(world(m)).toArray(), new Vector3(...q).applyMatrix4(world(s)).applyMatrix4(S).toArray());
  }
  const p = emptyProject();
  const prj = createProjector({ position: [3, 2, 4] });
  p.projectors.push(prj); p.effectors.push(eff({ effect: 'mirror', axis: 'x', position: [0, 0, 0], sourceIds: [prj.id] }));
  expect('flip' in resolveScene(p).projectors[1]).toBe(false);
});

test('display layers: a hidden layer hides its elements (and what hangs from them); a locked one reports locked', async () => {
  const { viewLayerLocked } = await import('../src/model/scene');
  const p = emptyProject();
  p.viewLayers = [{ id: 'L1', name: 'Set', color: '#f00', visible: false, locked: true }];
  const a = node({ id: 'a1', viewLayerId: 'L1' });
  const s1 = createSurface('box', { viewLayerId: 'L1' }), s2 = createSurface('box', { parentId: 'a1' }), s3 = createSurface('box');
  const prj = createProjector({ viewLayerId: 'L1' });
  p.nodes.push(a); p.surfaces.push(s1, s2, s3); p.projectors.push(prj);
  const r = resolveScene(p);
  expect(r.surfaces.map((x) => x.visible)).toEqual([false, false, true]);
  expect(r.projectors).toHaveLength(0);
  expect(viewLayerLocked(p, s1.id)).toBe(true);
  expect(viewLayerLocked(p, s3.id)).toBe(false);
});

test('isLocked: an element locked itself, inside a locked group, or on a locked display layer', async () => {
  const { isLocked } = await import('../src/model/scene');
  const p = emptyProject();
  const a = createSurface('wall'), b = createSurface('wall'), c = createSurface('wall'), d = createSurface('wall');
  const g: SceneNode = { id: 'g', name: 'G', type: 'group', position: [0, 0, 0], rotation: [0, 0, 0], visible: true, locked: true };
  a.locked = true; b.parentId = 'g';
  p.viewLayers = [{ id: 'L', name: 'L', color: '#fff', visible: true, locked: true }]; c.viewLayerId = 'L';
  p.surfaces.push(a, b, c, d); p.nodes.push(g);
  expect([a, b, c, d].map((x) => isLocked(p, x.id))).toEqual([true, true, true, false]);
});

test("a projector's anchor point is its lens nodal point: moving it moves the beam origin, not the case", async () => {
  const { setPivotWorld, pivotWorld, projectorBodyWorld } = await import('../src/model/scene');
  const pr = createProjector({ position: [1, 2, 3], pan: Math.PI / 2 });
  close(projectorBodyWorld(pr), [1, 2, 3]);
  setPivotWorld(pr, [1, 2, 2.5]);
  close(pr.position, [1, 2, 2.5]); // the beam now starts here
  close(pivotWorld(pr), [1, 2, 2.5]);
  close(projectorBodyWorld(pr), [1, 2, 3]); // the case stayed
  setPivotWorld(pr, [1, 2, 3]);
  expect(pr.body).toBeUndefined();
});

test('an effector inside another is repeated as one object: a line array under a circular array, and back again', () => {
  const p = emptyProject();
  const s = createSurface('box', { position: [5, 0, 0] });
  p.surfaces.push(s);
  p.effectors.push(eff({ id: 'line', sourceIds: [s.id], count: 3, step: [0, 0, 1] }));
  s.parentId = 'line';
  p.effectors.push(eff({ id: 'ring', effect: 'circle', sourceIds: ['line'], count: 4, angleDeg: 360, position: [0, 0, 0] }));
  p.effectors[0].parentId = 'ring';
  const all = resolveScene(p).surfaces;
  expect(all).toHaveLength(12); // 3 in the row x 4 round the ring
  const ringOnly = all.filter((x) => x.id.startsWith('ring~'));
  expect(ringOnly).toHaveLength(9); // 3 turned copies of the whole row (source + 2 line copies)
  expect(ringOnly.some((x) => x.id.includes('line~'))).toBe(true);
  // a cycle never loops
  p.effectors[1].parentId = 'line';
  expect(() => resolveScene({ ...p })).not.toThrow();
});

test('an even arc sits on the line the source stood on: the source moves to #2 of 4, the copies fill the rest', () => {
  const p = emptyProject();
  const prj = createProjector({ position: [5, 2, 0] });
  p.projectors.push(prj); p.effectors.push(eff({ effect: 'circle', count: 3, angleDeg: 180, spread: 'centre', sourceIds: [prj.id] }));
  const at = () => resolveScene({ ...p }).projectors.map((x) => Math.round(Math.atan2(-x.position[2], x.position[0]) * 180 / Math.PI) + 0).sort((a, b) => a - b);
  expect(at()).toEqual([-90, 0, 90]); // odd: source in the middle
  editSpread(p, 'eff', (e) => { e.count = 4; });
  expect(Math.round(Math.atan2(-prj.position[2], prj.position[0]) * 180 / Math.PI)).toBe(-30);
  expect(at()).toEqual([-90, -30, 30, 90]);
  editSpread(p, 'eff', (e) => { e.count = 5; }); // back to odd: the source is home again
  close(prj.position, [5, 2, 0]);
});

// ---- components work like SketchUp: every copy is equal, each with its own scale and flips ----
test('a scaled and flipped copy scales and mirrors its surfaces, and aims its projectors mirrored', async () => {
  const p = emptyProject();
  p.nodes.push(node({ id: 'c', type: 'group', component: true }));
  p.surfaces.push(createSurface('box', { id: 's', parentId: 'c', position: [1, 0, 0] }));
  p.projectors.push(createProjector({ id: 'pj', parentId: 'c', position: [0, 2, 0], shiftH: 10 }));
  p.instances.push({ id: 'i', name: 'B', componentId: 'c', position: [10, 0, 0], rotation: [0, 0, 0], visible: true, scale: [-2, 1, 1] });
  const r = resolveScene({ ...p });
  const s = r.surfaces.find((x) => x.id === 'i~0~s')!, pj = r.projectors.find((x) => x.id === 'i~0~pj')!;
  close(s.position, [8, 0, 0]); // 1 m right of the origin, doubled and mirrored
  expect(s.scale).toEqual([2, 1, 1]);
  expect(s.flip).toEqual([-1, 1, 1]);
  close(pj.position, [10, 2, 0]);
  expect(pj.shiftH).toBe(-10);
});

test('edit in place (make master) on a scaled copy leaves every copy where it was', async () => {
  const { makeMaster, setCopyScale } = await import('../src/model/scene');
  const p = emptyProject();
  p.nodes.push(node({ id: 'c', type: 'group', component: true }));
  p.surfaces.push(createSurface('box', { parentId: 'c', position: [1, 0, 0] }));
  p.instances.push({ id: 'a', name: 'A', componentId: 'c', position: [10, 0, 0], rotation: [0, 0.5, 0], visible: true, scale: [2, 2, 2] },
    { id: 'b', name: 'B', componentId: 'c', position: [20, 0, 0], rotation: [0, 0, 0], visible: true, scale: [1, -1, 1] });
  const look = () => resolveScene({ ...p }).surfaces.map((x) => [...x.position, ...(x.scale ?? [1, 1, 1]), ...(x.flip ?? [1, 1, 1])]).sort((x, y) => x[0] - y[0]);
  const before = look();
  makeMaster(p, 'a');
  look().forEach((v, i) => close(v, before[i]));
  expect(p.nodes[0].scale).toEqual([2, 2, 2]);
  expect(p.nodes[0].name).toBe('A'); // each copy keeps its name where it stands; the component keeps its own
  expect(p.instances[0].name).toBe('Anchor');
  expect(p.nodes[0].componentName).toBe('Anchor');
  setCopyScale(p, 'c', [1, 1, 1]); // scaling the copy that holds the parts leaves the others alone
  const after = look();
  close(after.find((v) => v[0] > 15)!, before.find((v) => v[0] > 15)!);
});

test('make unique splits a copy off as its own component; explode leaves loose items and keeps the other copies', async () => {
  const { makeUnique, explodeCopy, copiesOf } = await import('../src/model/scene');
  let n = 0; const id = (k: string) => `${k}${++n}`;
  const p = emptyProject();
  p.nodes.push(node({ id: 'c', type: 'group', component: true }));
  p.surfaces.push(createSurface('box', { id: 's', parentId: 'c', position: [1, 0, 0] }));
  p.instances.push({ id: 'a', name: 'A', componentId: 'c', position: [10, 0, 0], rotation: [0, 0, 0], visible: true },
    { id: 'b', name: 'B', componentId: 'c', position: [20, 0, 0], rotation: [0, 0, 0], visible: true });
  const u = makeUnique(p, 'c', id)!; // the copy that holds the parts: another copy takes over, nothing moves
  expect(p.nodes.find((x) => x.id === u)!.component).toBe(true);
  expect(copiesOf(p, 'c')).toHaveLength(2);
  expect(resolveScene({ ...p }).surfaces.map((x) => x.position[0]).sort((x, y) => x - y)).toEqual([1, 11, 21]);
  const loose = explodeCopy(p, 'b', id);
  expect(loose).toHaveLength(1);
  expect(p.surfaces.find((x) => x.id === loose[0])!.parentId).toBeUndefined();
  expect(copiesOf(p, 'c')).toHaveLength(1);
});

test('copying a component copy gives another linked copy; cutting the last one keeps the parts', async () => {
  const { collectClip, pasteClip } = await import('../src/model/clipboard');
  const p = emptyProject();
  p.nodes.push(node({ id: 'c', type: 'group', component: true }));
  p.surfaces.push(createSurface('box', { id: 's', parentId: 'c' }));
  const clip = collectClip(p, ['c']);
  expect(clip.nodes).toHaveLength(0);
  expect(clip.instances[0].componentId).toBe('c');
  pasteClip(p, clip, [1, 0, 0]);
  expect(p.instances).toHaveLength(1);
  const cut = collectClip({ ...p, instances: [] }, ['c'], true);
  expect(cut.nodes[0].component).toBe(true);
  expect(cut.surfaces).toHaveLength(1);
});

test('a component picks as one; inside an open component its parts pick', () => {
  const p = emptyProject();
  p.nodes.push(node({ id: 'c', type: 'anchor', component: true }), node({ id: 'g', type: 'group', parentId: 'c' }));
  p.surfaces.push(createSurface('box', { id: 's', parentId: 'g' }), createSurface('box', { id: 't', parentId: 'c' }));
  expect(pickTarget(p, 's')).toBe('c');
  expect(pickTarget(p, 's', 'c')).toBe('g');
  expect(pickTarget(p, 't', 'c')).toBe('t');
});

test('solo: only that projector shines; one that is gone or switched off is no solo', () => {
  const p = emptyProject(), a = createProjector({ name: 'A' }), b = createProjector({ name: 'B' });
  p.projectors.push(a, b);
  const names = (q: typeof p, id: string | null) => litProjectors(q, id).map((x) => x.name);
  expect(names(p, null)).toEqual(['A', 'B']);
  expect(names(p, b.id)).toEqual(['B']);
  expect(names(p, 'deleted')).toEqual(['A', 'B']);
  expect(names({ ...p, projectors: [a, { ...b, visible: false }] }, b.id)).toEqual(['A']);
});

test('scale handles: one axis or all, about the anchor point, which stays put', () => {
  const from = createSurface('box', { id: 's', position: [1, 0, 0], rotation: [0, 0.7, 0], pivot: [0.5, 1, 0], scale: [1, 2, 1] });
  const all = structuredClone(from), one = structuredClone(from);
  scaleSurface(all, from, 0, 1.5, true); close(all.scale!, [1.5, 3, 1.5]);
  scaleSurface(one, from, 1, 3, false); close(one.scale!, [1, 3, 1]); close(one.pivot!, [0.5, 1.5, 0]);
  for (const x of [all, one]) close(pivotWorld(x), pivotWorld(from));
  expect(canScale(from)).toBe(true);
  for (const kind of ['person', 'door', 'screen', 'truss-line'] as const) expect(canScale({ ...from, kind })).toBe(false);
});

test('solo isolates one effector copy or the original, not the whole effector', () => {
  const p = emptyProject(), a = createProjector({ name: 'A' }), b = createProjector({ name: 'B' });
  p.projectors.push(a, b); p.effectors.push(eff({ sourceIds: [a.id] }));
  for (const id of [a.id, `eff~1~${a.id}`, `eff~2~${a.id}`]) expect(litProjectors(p, id).map((x) => x.id)).toEqual([id]);
  expect(litProjectors(p, 'eff')).toHaveLength(4);
});

test('a moved dimension remembers how far it stands off the surface it measures', () => {
  const p = emptyProject(), w = createSurface('wall', { id: 'w', position: [0, 0, 0] });
  const m: Measurement = { id: 'm', a: [-1, 0, 0], b: [1, 0, 0], aAt: { id: 'w', f: [0, 0, 0] }, bAt: { id: 'w', f: [1, 0, 0] }, parentId: 'dims' };
  p.surfaces.push(w); p.measurements.push(m);
  p.nodes.push(node({ id: 'dims', parentId: 'all' }), node({ id: 'all' }));
  moveNode(p, 'm', [0, 0, 2]);
  close(m.a, [-1, 0, 2]); close(m.b, [1, 0, 2]);
  close(measureOffset(p, m), [0, 0, 2]);
  w.rotation = [0, Math.PI / 2, 0]; // it turns with the surface
  close(measureOffset(p, m), [2, 0, 0]);
  w.rotation = [0, 0, 0];
  moveNode(p, 'dims', [0, 1, 0]); // its own folder moves, the wall stays
  close(measureOffset(p, m), [0, 1, 2]);
  w.parentId = 'all';
  moveNode(p, 'all', [5, 0, 0], [0, Math.PI / 2, 0]); // both go together: still the same place off the wall
  close(measureOffset(p, m), [2, 1, 0]);
  close(m.a, [7, 1, 1]);
});

test('a moved dimension between two surfaces stays put when one of them lets go', () => {
  const p = emptyProject();
  p.surfaces.push(createSurface('wall', { id: 'w', rotation: [0, Math.PI / 2, 0] }), createSurface('wall', { id: 'v' }));
  const m: Measurement = { id: 'm', a: [0, 0, 0], b: [4, 0, 0], aAt: { id: 'w', f: [0, 0, 0] }, bAt: { id: 'v', f: [1, 0, 0] } };
  p.measurements.push(m);
  moveNode(p, 'm', [2, 0, 3]);
  untieEnd(p, m, 'aAt');
  expect(m.aAt).toBeUndefined();
  close(measureOffset(p, m), [0, 0, 3]);
});

test('a new item goes into the selected anchor with the anchor as its origin, and carries what it holds', () => {
  const p = emptyProject();
  p.nodes.push(node({ id: 'a', position: [5, 1, 2], rotation: [0, Math.PI / 2, 0], pivot: [1, 0, 0] }), node({ id: 'g', type: 'group' }));
  expect(anchorForNew(p, ['a'])?.id).toBe('a');
  expect(anchorForNew(p, ['g'])).toBeUndefined(); // a group doesn't take new items
  expect(anchorForNew(p, ['a', 'g'])).toBeUndefined();
  const s = createSurface('box', { id: 's', parentId: 'g', position: [0, 0, 3] });
  p.surfaces.push(s);
  nestNew(p, 'a', 'g');
  const a = p.nodes[0], g = p.nodes[1];
  close(g.position, pivotWorld(a)); // on the anchor point, where its handle shows
  close(g.position, [5, 1, 1]);
  close(g.rotation, [0, Math.PI / 2, 0]);
  close(s.position, [8, 1, 1]); // 3 m along the anchor's own axis
  expect(originAnchor(p, s)?.id).toBe('a');
  close(fromAnchor(a, s.position), [0, 0, 3]);
  close(toWorld(a, [0, 0, 3]), s.position);
  moveNode(p, 'a', [0, 0, 0], [0, 0, 0]);
  close(fromAnchor(a, s.position), [0, 0, 3]); // the numbers stay when the anchor moves
});

test('the Measurements folder is not a home for new items', () => {
  const p = emptyProject();
  p.nodes.push(node({ id: 'm', name: 'Measurements' }));
  p.measurements.push({ id: 'x', a: [0, 0, 0], b: [1, 0, 0], parentId: 'm' });
  expect(anchorForNew(p, ['m'])).toBeUndefined();
});

// ---- aim lock inside an effector: relative to the array, never the original's spot in the room ----
const centreRay = (x: Projector) => rayDirection(x, 0.5, 0.5);
const aimsAt = (x: Projector, at: Vec3) => close(centreRay(x), new Vector3(...at).sub(new Vector3(...x.position)).normalize().toArray());
const lockedIn = (f: Partial<Effector>) => {
  const p = emptyProject(), prj = createProjector({ position: [0, 3, 5], shiftV: 20, aimLock: [1, 1, 0], parentId: 'eff' });
  p.projectors.push(prj); p.effectors.push(eff({ sourceIds: [prj.id], ...f })); applyAimLocks(p);
  return { p, prj };
};

test('aim lock in an effector: each copy is locked to its own point, placed like the copy itself', () => {
  const locks = (f: Partial<Effector>) => { const { p } = lockedIn(f); const r = resolveScene(p).projectors; r.forEach((x) => aimsAt(x, x.aimLock!)); return r.map((x) => x.aimLock!); };
  const line = locks({ count: 3, step: [2, 0, 0] }); close(line[1], [3, 1, 0]); close(line[2], [5, 1, 0]);
  const ring = locks({ effect: 'circle', count: 4 }); close(ring[1], [0, 1, -1]); close(ring[2], [-1, 1, 0]);
  close(locks({ effect: 'mirror', axis: 'x' })[1], [-1, 1, 0]);
  close(locks({ effect: 'mirror', axis: 'y' })[1], [1, -1, 0]);
});

test('aim lock: moving, turning or re-spreading the effector takes the aim point along', () => {
  const { p, prj } = lockedIn({ effect: 'circle', count: 3 });
  const was = centreRay(prj);
  moveNode(p, 'eff', [4, 1, 0]); applyAimLocks(p);
  close(prj.aimLock!, [5, 2, 0]); close(centreRay(prj), was);
  moveNode(p, 'eff', [4, 1, 0], [0, Math.PI / 2, 0]); applyAimLocks(p);
  close(prj.aimLock!, [4, 2, -1]); aimsAt(prj, prj.aimLock!);
  const row = lockedIn({ count: 3, spread: 'centre' });
  editSpread(row.p, 'eff', (e) => { e.count = 4; });
  close(row.prj.aimLock!, [0, 1, 0]);
});

test('aim lock: an anchor round the effector takes the aim point along; a plain anchor, or the projector alone, keeps it', () => {
  const { p, prj } = lockedIn({ parentId: 'n1' });
  const lone = createProjector({ position: [0, 3, 5], aimLock: [1, 1, 0], parentId: 'n1' });
  p.projectors.push(lone); p.nodes.push(node());
  moveNode(p, 'n1', [2, 0, 0]);
  close(prj.aimLock!, [3, 1, 0]); close(lone.aimLock!, [1, 1, 0]);
  moveNode(p, prj.id, [0, 4, 6]);
  close(prj.aimLock!, [3, 1, 0]);
});

test('aim lock: baking an effector and taking a component copy apart keep every aim', () => {
  const { p } = lockedIn({ effect: 'circle', count: 4 });
  const was = resolveScene(p).projectors.map(centreRay);
  bakeEffector(p, 'eff', nid); applyAimLocks(p);
  p.projectors.map(centreRay).forEach((r, i) => close(r, was[i]));
  const q = emptyProject(), prj = createProjector({ position: [0, 3, 5], aimLock: [1, 1, 0], parentId: 'n1' });
  q.nodes.push(node({ component: true })); q.projectors.push(prj);
  q.instances.push({ id: 'ins', name: 'Copy', componentId: 'n1', position: [6, 0, 0], rotation: [0, 1, 0], visible: true }); applyAimLocks(q);
  const copy = centreRay(resolveScene(q).projectors[1]);
  detachInstance(q, 'ins', nid); applyAimLocks(q);
  close(centreRay(q.projectors[1]), copy);
});

test('aim lock: a pasted array aims beside the first one, a pasted projector on the same spot', () => {
  const { p, prj } = lockedIn({ count: 2 });
  pasteClip(p, collectClip(p, ['eff']), [1, 0, 0]);
  close(p.projectors[1].aimLock!, [2, 1, 0]);
  const q = emptyProject(); q.projectors.push({ ...structuredClone(prj), parentId: undefined });
  pasteClip(q, collectClip(q, [prj.id]), [1, 0, 0]);
  close(q.projectors[1].aimLock!, [1, 1, 0]);
});

test('several items move by the same distance, each once, with what hangs from them', () => {
  const p = emptyProject();
  const truss = createSurface('truss-line', { position: [0, 5, 0] }), hung = createProjector({ position: [1, 4, 0], parentId: truss.id } as Partial<Projector>), free = createProjector({ position: [3, 1, 0] }), src = createSurface('box', { position: [6, 0, 0] }), still = createSurface('box', { position: [9, 0, 0] });
  hung.aimLock = [1, 0, 5];
  p.surfaces.push(truss, src, still); p.projectors.push(hung, free);
  p.effectors.push(eff({ position: [6, 0, 0], sourceIds: [src.id] }));
  p.measurements.push({ id: 'm', a: [6, 0, 0], b: [9, 0, 0] } as Measurement);
  moveItems(p, [truss.id, hung.id, free.id, 'eff', src.id, 'm'], [1, 2, 3]); // the hung projector and the array's source were picked as well: still once
  expect([truss.position, hung.position, free.position, p.effectors[0].position, src.position, still.position]).toEqual([[1, 7, 3], [2, 6, 3], [4, 3, 3], [7, 2, 3], [7, 2, 3], [9, 0, 0]]);
  close(p.measurements[0].a, [7, 2, 3]); close(p.measurements[0].b, [10, 2, 3]);
  expect(hung.aimLock).toEqual([1, 0, 5]); // stays on its spot in the room, as when the truss is moved alone
});

// ---- groups and components inside each other ----
const box = (id: string, parentId: string, x: number) => createSurface('box', { id, parentId, position: [x, 0, 0] });
const inst = (id: string, componentId: string, x: number, f = {}) => ({ id, name: id, componentId, position: [x, 0, 0] as Vec3, rotation: [0, 0, 0] as Vec3, visible: true, ...f });
const xs = (p: ReturnType<typeof emptyProject>) => resolveScene({ ...p }).surfaces.filter((s) => s.visible).map((s) => Math.round(s.position[0] * 1e6) / 1e6).sort((a, b) => a - b);
// Booth (at 0, copy at 100) holds a Lamp component (parts at 1) and a second Lamp 10 further on.
const nested = () => {
  const p = emptyProject();
  p.nodes.push(node({ id: 'booth', type: 'group', component: true }), node({ id: 'lamp', type: 'group', component: true, parentId: 'booth' }));
  p.surfaces.push(box('bulb', 'lamp', 1));
  p.instances.push(inst('lamp2', 'lamp', 10, { parentId: 'booth' }), inst('booth2', 'booth', 100));
  return p;
};

test('a component inside a component shows in every copy, also when its parts are held elsewhere', async () => {
  const { makeMaster } = await import('../src/model/scene');
  const p = nested();
  expect(xs(p)).toEqual([1, 11, 101, 111]);
  p.instances.push(inst('loose', 'lamp', 50));
  makeMaster(p, 'loose'); // edited there: the parts move out of the booth, and nothing on the stage changes
  expect(xs(p)).toEqual([1, 11, 51, 101, 111]);
  p.effectors.push(eff({ id: 'row', effect: 'line', count: 2, step: [0, 0, 5], sourceIds: ['booth'] }));
  expect(xs(p)).toHaveLength(7); // the booth's row repeats both lamps
  p.instances.find((i) => i.id === 'lamp2')!.visible = false;
  p.effectors = [];
  expect(xs(p)).toEqual([1, 51, 101]); // hidden inside: hidden in every copy
});

test('scaling a component scales the copies of others inside it', async () => {
  const { setCopyScale } = await import('../src/model/scene');
  const p = nested();
  setCopyScale(p, 'booth', [2, 2, 2]);
  expect(xs(p)).toEqual([2, 22, 101, 111]);
  setCopyScale(p, 'booth', [1, 1, 1]);
  expect(xs(p)).toEqual([1, 11, 101, 111]);
  expect(p.nodes[1].scale).toBeUndefined();
});

test('make unique and explode keep the groups and linked components inside', async () => {
  const { makeUnique, explodeCopy, copiesOf } = await import('../src/model/scene');
  const p = nested();
  p.nodes.push(node({ id: 'shelf', name: 'Shelf', type: 'group', parentId: 'booth' })); p.surfaces.push(box('book', 'shelf', 3));
  const all = xs(p), u = makeUnique(p, 'booth2', nid)!;
  expect(xs(p)).toEqual(all);
  expect(p.nodes.filter((n) => n.name === 'Shelf')).toHaveLength(2);
  expect(copiesOf(p, 'lamp')).toHaveLength(4);
  const loose = explodeCopy(p, u, nid);
  expect(xs(p)).toEqual(all);
  expect(loose).toHaveLength(3); // the shelf and two lamps, not their parts
});

test('a component never goes inside itself, however deep', async () => {
  const { nestsInItself } = await import('../src/model/scene');
  const p = nested();
  expect(nestsInItself(p, ['booth2'], 'lamp')).toBe(true); // the booth holds lamps
  expect(nestsInItself(p, ['lamp2'], 'booth')).toBe(false);
  p.instances.push(inst('bad', 'booth', 7, { parentId: 'lamp' })); // a file that has it anyway still opens
  expect(resolveScene({ ...p }).surfaces.length).toBeLessThan(50);
});

test('copies are named with one count, however many effectors are in each other', () => {
  const p = emptyProject(), pj = createProjector({ name: 'PJ 2' });
  p.projectors.push(pj);
  p.effectors.push(eff({ id: 'row', name: 'Line array 1', count: 4, sourceIds: [pj.id], parentId: 'col' }), eff({ id: 'col', name: 'Line array 2', count: 3, step: [0, -1, 0], sourceIds: ['row'] }));
  pj.parentId = 'row';
  // top row first, from left to right
  const names = () => resolveScene({ ...p }).projectors.sort((a, b) => b.position[1] - a.position[1] || a.position[0] - b.position[0]).map((x) => x.name);
  const count = (n: number, from = 1) => Array.from({ length: n }, (_, i) => `PJ 2.${i + from}`);
  expect(names()).toEqual(['PJ 2', ...count(11, 2)]);
  p.effectors.reverse(); // the order in the file does not matter
  expect(names()).toEqual(['PJ 2', ...count(11, 2)]);
  p.effectors.push(eff({ id: 'deep', name: 'Array 3', count: 3, step: [0, 0, 5], sourceIds: ['col'] })); p.effectors.find((e) => e.id === 'col')!.parentId = 'deep';
  expect(new Set(names())).toEqual(new Set(['PJ 2', ...count(35, 2)]));
  p.effectors.pop(); delete p.effectors.find((e) => e.id === 'col')!.parentId;
  p.effectors.find((e) => e.id === 'col')!.spread = 'centre'; // the original stands in the middle row, and keeps its own name
  expect(names()).toEqual([...count(4), 'PJ 2', ...count(7, 6)]);
});

test('names of copies: a taken name is passed over, two effectors on one item share the count, baking and component copies keep them', () => {
  const p = emptyProject(), a = createProjector({ name: 'PJ 1' }), b = createProjector({ name: 'PJ 1.2' });
  p.projectors.push(a, b);
  p.effectors.push(eff({ id: 'e1', count: 3, sourceIds: [a.id] }), eff({ id: 'e2', count: 2, step: [0, 3, 0], sourceIds: [a.id] }));
  const names = () => resolveScene({ ...p }).projectors.map((x) => x.name).sort();
  expect(names()).toEqual(['PJ 1', 'PJ 1.2', 'PJ 1.3', 'PJ 1.4', 'PJ 1.5']);
  p.effectors.pop(); p.projectors.pop();
  expect(names()).toEqual(['PJ 1', 'PJ 1.2', 'PJ 1.3']);
  bakeEffector(p, 'e1', nid);
  expect(names()).toEqual(['PJ 1', 'PJ 1.2', 'PJ 1.3']);

  const q = emptyProject(), c = createProjector({ name: 'PJ 1', parentId: 'comp' });
  q.projectors.push(c); q.nodes.push(node({ id: 'comp', name: 'Rig', type: 'group', component: true, parentId: 'e' } as Partial<SceneNode>));
  q.instances.push({ id: 'i', name: 'Rig 2', componentId: 'comp', position: [0, 5, 0], rotation: [0, 0, 0], visible: true, parentId: 'e' });
  q.effectors.push(eff({ id: 'e', count: 2, sourceIds: [] }));
  expect(resolveScene(q).projectors.map((x) => x.name).sort()).toEqual(['PJ 1', 'PJ 1 · Rig 2', 'PJ 1 · Rig 2.2', 'PJ 1.2']);
});
