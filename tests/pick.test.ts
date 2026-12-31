import { describe, it, expect } from 'vitest';
import { headOf, pickKind, pickLocked, allOfKind } from '../src/model/pick';
import { originalOf } from '../src/model/scene';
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
  it('picks what holds the lock: the whole locked group, or the locked thing inside a free one', () => {
    const p = scene(), [g] = p.nodes as any[], a = p.projectors[0] as any;
    g.locked = true;
    expect(pickLocked(p, ['a', 'b'], 'all')).toBe('g');
    expect(pickLocked(p, ['a'], 'all', 'g')).toBe('a'); // gone into: its parts
    expect(pickLocked(p, ['b', 'a'], 'projector')).toBe('b');
    delete g.locked; a.locked = true;
    expect(pickLocked(p, ['a'], 'all')).toBe('a');
    g.component = true;
    expect(pickLocked(p, ['a'], 'all')).toBeUndefined(); // never a part of a closed component
    delete g.component; p.viewLayers = [{ id: 'l', name: 'l', color: '#fff', visible: true, locked: true }]; g.viewLayerId = 'l';
    expect(pickLocked(p, ['a'], 'all')).toBeUndefined();
    expect(pickLocked(p, [], 'all')).toBeUndefined();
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
describe('the original behind an effector\'s copy', () => {
  const eff = (id: string, sourceIds: string[], x: object = {}) => ({ id, name: id, effect: 'line', step: [1, 0, 0], axis: 'x', angleDeg: 360, count: 3, position: [0, 0, 0], visible: true, sourceIds, ...x }) as any;
  const inEffector = (id: string, parentId: string) => ({ ...createProjector(), id, parentId }) as any;
  it('is the item itself, also through an effector inside an effector', () => {
    const p = emptyProject();
    p.projectors = [inEffector('a', 'inner')];
    p.effectors = [eff('inner', ['a'], { parentId: 'outer' }), eff('outer', ['inner'])];
    expect(originalOf(p, 'inner~1~a')).toBe('a');
    expect(originalOf(p, 'outer~2~a')).toBe('a');
    expect(originalOf(p, 'outer~2~inner~1~a')).toBe('a');
    expect(originalOf(p, 'a')).toBeUndefined(); // no copy
  });
  it('is the group or component copy, when that is what the effector repeats', () => {
    const p = emptyProject();
    p.nodes = [node('g', { parentId: 'e' }), node('stand', { type: 'anchor', parentId: 'e' }), node('comp', { component: true })];
    p.projectors = [inEffector('a', 'g'), inEffector('b', 'stand'), inEffector('c', 'comp')];
    p.instances = [{ id: 'ins', name: 'ins', componentId: 'comp', position: [0, 0, 0], rotation: [0, 0, 0], visible: true, parentId: 'e' } as any];
    p.effectors = [eff('e', ['g', 'stand', 'ins'])];
    expect(originalOf(p, 'e~1~a')).toBe('g');
    expect(originalOf(p, 'e~1~b')).toBe('b'); // an anchor's members are picked on their own
    expect(originalOf(p, 'e~1~ins~0~c')).toBe('ins');
    expect(originalOf(p, 'ins~0~c')).toBeUndefined(); // a component copy is opened instead
  });
  it('leaves out a group that is not repeated itself', () => {
    const p = emptyProject();
    p.nodes = [node('g')]; p.projectors = [inEffector('a', 'g')]; p.effectors = [eff('e', ['a'], { parentId: 'g' })];
    expect(originalOf(p, 'e~1~a')).toBe('a');
  });
});
