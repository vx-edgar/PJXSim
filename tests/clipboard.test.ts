import { test, expect } from 'vitest';
import type { Vec3 } from '../src/model/types';
import { createSurface, emptyProject } from '../src/model/project';
import { createProjector } from '../src/model/projector';
import { resolveScene } from '../src/model/scene';
import { collectClip, holdersOf, pasteClip, pasteInto, release } from '../src/model/clipboard';

function scene() {
  const p = emptyProject();
  p.projectors = [{ ...createProjector(), id: 'a', parentId: 'e' }, { ...createProjector(), id: 'free' }];
  p.effectors = [{ id: 'e', name: 'Line array 1', effect: 'line', sourceIds: ['a'], visible: true, position: [0, 0, 0], count: 3, step: [2, 0, 0], angleDeg: 360, axis: 'x' }];
  return p;
}
const total = (p: ReturnType<typeof scene>) => resolveScene({ ...p }).projectors.length;

test('a copy of a projector in an array: inside it is repeated, outside it stands alone', () => {
  const p = scene();
  expect(total(p)).toBe(4); // 3 in the array + the free one
  expect(holdersOf(p, collectClip(p, ['a']))).toEqual(['Line array 1']);
  expect(holdersOf(p, collectClip(p, ['free']))).toEqual([]);
  expect(holdersOf(p, collectClip(p, ['e']))).toEqual([]); // the whole array is copied: nothing to ask
  const inside = scene(); pasteClip(inside, collectClip(inside, ['a']), [1, 0, 0], 'inside');
  expect(total(inside)).toBe(7);
  const out = scene(); const [id] = pasteClip(out, collectClip(out, ['a']), [1, 0, 0], 'outside');
  expect(total(out)).toBe(5);
  expect(out.projectors.find((x) => x.id === id)!.parentId).toBeUndefined();
});

test('Alt-drag placed in the scene: the one left behind takes over as the source', () => {
  const p = scene(); const [left] = pasteClip(p, collectClip(p, ['a']), [0, 0, 0], 'inside');
  release(p, ['a'], { a: left });
  expect(total(p)).toBe(5);
  expect(p.projectors.find((x) => x.id === 'a')!.parentId).toBeUndefined();
  expect(p.projectors.find((x) => x.id === left)!.parentId).toBe('e');
  expect([...new Set(p.effectors[0].sourceIds)]).toEqual([left]);
});

test('pasted in another zone or option: a component comes along, copies stay linked, unknown display layers are left behind', () => {
  const p = emptyProject(), empty = emptyProject();
  const node = (id: string, more = {}) => ({ id, name: id, type: 'group' as const, position: [0, 0, 0] as [number, number, number], rotation: [0, 0, 0] as [number, number, number], visible: true, ...more });
  p.nodes = [node('booth', { component: true }), node('lamp', { component: true })];
  p.surfaces = [createSurface('box', { id: 's', parentId: 'booth', position: [1, 0, 0], viewLayerId: 'vl' }), createSurface('box', { id: 'l', parentId: 'lamp', position: [0, 3, 0] })];
  const copy = (id: string, componentId: string, x: number, more = {}) => ({ id, name: id, componentId, position: [x, 0, 0] as [number, number, number], rotation: [0, 0, 0] as [number, number, number], visible: true, ...more });
  p.instances = [copy('b2', 'booth', 10), copy('b3', 'booth', 20), copy('in', 'lamp', 2, { parentId: 'booth' })]; // a lamp inside the booth
  const clip = collectClip(p, ['b2', 'b3']);
  const xs = () => resolveScene({ ...empty }).surfaces.map((s) => s.position[0]).sort((a, b) => a - b);
  const top = pasteClip(empty, clip, [0, 0, 0]);
  expect(xs()).toEqual([11, 12, 21, 22]); // two booths, a lamp in each
  expect(top).toHaveLength(2); expect(empty.nodes.filter((n) => n.id === 'booth')).toHaveLength(1);
  expect(top.every((id) => [...empty.nodes, ...empty.instances].some((x) => x.id === id))).toBe(true);
  expect(empty.surfaces.every((s) => !s.viewLayerId)).toBe(true);
  pasteClip(empty, clip, [5, 0, 0]); // again: linked to the component that is there now
  expect(empty.nodes).toHaveLength(2); expect(empty.instances.filter((i) => i.componentId === 'booth')).toHaveLength(3);
});

test('a component cut with all its copies comes back whole', () => {
  const p = emptyProject(), to = emptyProject(), at = { rotation: [0, 0, 0] as [number, number, number], visible: true };
  p.nodes = [{ id: 'c', name: 'c', type: 'group', component: true, position: [0, 0, 0], ...at }];
  p.surfaces = [createSurface('box', { id: 's', parentId: 'c' })];
  p.instances = [{ id: 'i', name: 'i', componentId: 'c', position: [4, 0, 0], ...at }];
  const clip = collectClip(p, ['c', 'i'], true);
  pasteClip(to, clip, [0, 0, 0]); pasteClip(to, clip, [0, 0, 1]);
  expect(resolveScene({ ...to }).surfaces).toHaveLength(4);
});

test('paste goes where the person works: into the open group, or out of a closed one', () => {
  const p = emptyProject(), n = (id: string, type: 'group' | 'anchor', parentId?: string) => ({ id, name: id, type, position: [0, 0, 0] as Vec3, rotation: [0, 0, 0] as Vec3, visible: true, parentId });
  p.nodes.push(n('g', 'group'), n('a', 'anchor', 'g'), n('free', 'anchor'));
  p.surfaces.push(createSurface('box', { id: 'in', parentId: 'a' }), createSurface('box', { id: 'out', parentId: 'free' }));
  const inside = collectClip(p, ['in']), outside = collectClip(p, ['out']);
  expect(pasteInto(p, inside, 'g')).toBeNull(); // the same level: it stays on its anchor
  expect(pasteInto(p, inside, null)).toEqual({ parentId: undefined });
  expect(pasteInto(p, outside, 'g')).toEqual({ parentId: 'g' });
  expect(pasteInto(p, outside, null)).toBeNull();
});

test('copying a component copies the ones inside it once', () => {
  const p = emptyProject(), n = (id: string, parentId?: string) => ({ id, name: id, type: 'group' as const, component: true, position: [0, 0, 0] as Vec3, rotation: [0, 0, 0] as Vec3, visible: true, parentId });
  p.nodes.push(n('booth'), n('lamp', 'booth')); p.surfaces.push(createSurface('box', { id: 's', parentId: 'lamp' }));
  const clip = collectClip(p, ['booth']);
  expect(clip.instances.map((i) => i.componentId)).toEqual(['booth']);
  const empty = emptyProject(); pasteClip(empty, clip, [0, 0, 0]);
  expect(resolveScene(empty).surfaces).toHaveLength(1);
  expect(empty.nodes).toHaveLength(2);
});
