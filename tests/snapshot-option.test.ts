import { describe, it, expect } from 'vitest';
import { addSnapshotOption } from '../src/model/snapshot-option';
import { inOption, switchOption } from '../src/model/options';
import { createSurface, emptyProject } from '../src/model/project';
import { createProjector } from '../src/model/projector';
import { resolveScene } from '../src/model/scene';
import type { Effector, Project } from '../src/model/types';

const shown = (p: Project) => { const r = resolveScene(structuredClone(p)); return { projectors: r.projectors.map((x) => x.position), surfaces: r.surfaces.filter((s) => s.visible).map((s) => s.name).sort() }; };
// Two projectors on a wall, the second in a line of three; a prop with a picture.
function handedOver(): Project {
  const p = emptyProject();
  p.surfaces.push(createSurface('wall', { id: 'w', name: 'Wall' }), createSurface('box', { id: 'b', name: 'Prop', image: 'pic' }));
  p.projectors.push(createProjector({ id: 'a', position: [0, 2, 5] }), createProjector({ id: 'c', parentId: 'line', viewLayerId: 'vl', position: [3, 2, 5] }), createProjector({ id: 'off', visible: false }));
  p.effectors.push({ id: 'line', name: 'Line', effect: 'line', sourceIds: ['c'], visible: true, position: [0, 0, 0], count: 3, step: [2, 0, 0], angleDeg: 360, axis: 'x' } as Effector);
  p.assets = { pic: { format: 'image/png', fileName: 'pic.png', data: 'AA' } };
  return p;
}

describe('a snapshot as an option', () => {
  it('shows what the snapshot showed, whatever the other person did since', () => {
    const was = handedOver(), p = structuredClone(was);
    p.projectors = [createProjector({ id: 'new', position: [9, 9, 9] })]; // all replaced
    p.surfaces = p.surfaces.filter((s) => s.id !== 'b'); p.surfaces[0].position = [0, 0, -4]; p.effectors[0].count = 7; p.assets = {}; p.viewLayers = [{ id: 'vl', name: 'Hidden', color: '#fff', visible: false, locked: false }];
    const before = shown(p), first = p.activeLayerId;
    addSnapshotOption(p, was, 'Edgar 09:42');
    expect(p.layers.at(-1)).toEqual({ id: p.activeLayerId, name: 'Edgar 09:42' });
    expect(shown(p)).toEqual(shown(was)); expect(shown(p).projectors).toHaveLength(4);
    expect(p.assets.pic.data).toBe('AA');
    expect([p.surfaces, p.effectors]).toEqual([was.surfaces, was.effectors]); expect(p.projectors).toHaveLength(3); // the array stays an array, the switched-off one comes too
    switchOption(p, first); expect(shown(p)).toEqual(before); // the other option is untouched
  });
  it('stays out of the snapshot and of the other options, also when added twice', () => {
    const was = handedOver(), p = structuredClone(was), copy = structuredClone(was);
    addSnapshotOption(p, was, 'One'); const one = p.activeLayerId; addSnapshotOption(p, was, 'Two');
    p.surfaces[0].position = [5, 0, 0];
    expect(was).toEqual(copy); expect(inOption(p, one).surfaces).toEqual(was.surfaces);
  });
  it('an item whose layer was hidden in the snapshot stays hidden', () => {
    const was = handedOver(), p = structuredClone(was); was.viewLayers = [{ id: 'vl', name: 'Rig', color: '#fff', visible: false, locked: false }];
    addSnapshotOption(p, was, 'One'); expect(shown(p)).toEqual(shown(was)); expect(shown(p).projectors).toHaveLength(1);
  });
});
