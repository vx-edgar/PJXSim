import { describe, it, expect } from 'vitest';
import { headOf, pickKind, allOfKind } from '../src/model/pick';
import { emptyProject, createSurface } from '../src/model/project';
import { createProjector } from '../src/model/projector';

const node = (id: string, x: object = {}) => ({ id, name: id, type: 'group', position: [0, 0, 0], rotation: [0, 0, 0], visible: true, ...x }) as any;
function scene() {
  const p = emptyProject();
  const wall = { ...createSurface('wall'), id: 'wall' } as any, truss = { ...createSurface('truss-line'), id: 'truss' } as any;
  const a = { ...createProjector(), id: 'a', parentId: 'g' } as any, b = { ...createProjector(), id: 'b' } as any;
  p.surfaces = [wall, truss]; p.projectors = [a, b]; p.nodes = [node('g', { parentId: 'rig' }), node('rig', { type: 'anchor' })];
  p.effectors = [{ id: 'e', name: 'e', effect: 'line', step: [1, 0, 0], axis: 'x', angleDeg: 360, count: 3, position: [0, 0, 0], visible: true, sourceIds: ['g'] } as any];
  return p;
}
describe('selection filter', () => {
  it('reaches behind and inside, and up to what holds the item', () => {
    const p = scene();
    expect(pickKind(p, ['wall', 'a'], 'all')).toBe('wall');
    expect(pickKind(p, ['wall', 'a'], 'projector')).toBe('a');
    expect(pickKind(p, ['wall', 'a'], 'folder')).toBe('rig'); // the outermost
    expect(pickKind(p, ['wall', 'a'], 'effector')).toBe('e'); // its group is a source
    expect(pickKind(p, ['wall', 'truss'], 'structure')).toBe('truss');
    expect(pickKind(p, ['wall'], 'projector')).toBeUndefined();
  });
  it('skips locked items and the parts of a closed component', () => {
    const p = scene();
    p.projectors[0]!.locked = true;
    expect(pickKind(p, ['a', 'b'], 'projector')).toBe('b');
    expect(pickKind(p, ['a', 'b'], 'projector', null, true)).toBe('a');
    p.projectors[0]!.locked = false; p.nodes[0]!.component = true;
    expect(pickKind(p, ['a', 'b'], 'projector')).toBe('b');
    expect(pickKind(p, ['a', 'b'], 'instance')).toBe('g');
    expect(pickKind(p, ['a', 'b'], 'projector', 'g')).toBe('a'); // open for editing
  });
  it('selects every shown, unlocked item of a type', () => {
    const p = scene();
    expect(allOfKind(p, 'projector')).toEqual(['a', 'b']);
    p.projectors[1]!.visible = false;
    const q = { ...p }; // the resolved scene is cached per project object
    expect(allOfKind(q, 'projector')).toEqual(['a']);
    expect(allOfKind(scene(), 'all', 'g')).toEqual(['a']); // inside the open group
  });
});
describe('headings of the scene list', () => {
  it('an imported model has its own, other groups and anchors stay together', () => {
    const p = scene(), part = (id: string, parentId: string) => ({ ...createSurface('model'), id, parentId }) as any;
    p.surfaces.push(part('m1', 'import'), part('m2', 'import'), part('m3', 'origin'));
    p.projectors.push({ ...createProjector(), id: 'c', parentId: 'import' } as any); // hung on the model
    p.nodes.push(node('import', { parentId: 'both' }), node('both'), node('origin', { type: 'anchor' }), node('empty'));
    const head = (id: string) => headOf(p, p.nodes.find((n) => n.id === id)!);
    expect(['import', 'both', 'origin', 'empty', 'g', 'rig'].map(head)).toEqual(['model', 'model', 'folder', 'folder', 'folder', 'folder']);
  });
});
