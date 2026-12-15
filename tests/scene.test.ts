import { test, expect } from 'vitest';
import { emptyProject, createSurface } from '../src/model/project';
import { createProjector, basis } from '../src/model/projector';
import { resolveScene, moveNode, bakeEffector, pickTarget } from '../src/model/scene';
import type { Effector, SceneNode, Vec3 } from '../src/model/types';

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

test('circular array spreads 360° evenly, a partial angle ends on its last copy, and copies face round', () => {
  const p = emptyProject();
  const prj = createProjector({ layerId: p.activeLayerId, position: [5, 2, 0] });
  p.projectors.push(prj); p.effectors.push(eff({ effect: 'circle', count: 4, sourceIds: [prj.id] }));
  const r = resolveScene(p).projectors;
  expect(r).toHaveLength(4);
  close(r[1].position, [0, 2, -5]); // +90° about Y takes +X to -Z
  expect(r[1].pan).toBeCloseTo(Math.PI / 2, 6);
  p.effectors[0] = eff({ effect: 'circle', count: 3, angleDeg: 90, sourceIds: [prj.id] });
  close(resolveScene({ ...p }).projectors[2].position, [0, 2, -5]);
});

test('mirror across X reflects position, aim and horizontal lens shift', () => {
  const p = emptyProject();
  const prj = createProjector({ layerId: p.activeLayerId, position: [3, 2, 4], pan: 0.4, tilt: -0.1, shiftH: 10 });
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
  const other = 'lay-b';
  const a = createProjector({ layerId: p.activeLayerId }), b = createProjector({ layerId: p.activeLayerId, visible: false });
  const s = createSurface('wall', { parentId: 'n1' }), t = createSurface('wall', { layerId: other });
  p.projectors.push(a, b); p.surfaces.push(s, t); p.nodes.push(node({ visible: false }));
  const r = resolveScene(p);
  expect(r.projectors.map((x) => x.id)).toEqual([a.id]);
  expect(r.surfaces.map((x) => x.visible)).toEqual([false, false]);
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
