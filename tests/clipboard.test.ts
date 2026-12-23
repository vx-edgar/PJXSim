import { test, expect } from 'vitest';
import { emptyProject } from '../src/model/project';
import { createProjector } from '../src/model/projector';
import { resolveScene } from '../src/model/scene';
import { collectClip, holdersOf, pasteClip, release } from '../src/model/clipboard';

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
