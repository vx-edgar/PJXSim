import { describe, it, expect } from 'vitest';
import { addSnapshotOption } from '../src/model/snapshot-option';
import { createSurface, emptyProject } from '../src/model/project';
import { createProjector } from '../src/model/projector';
import { resolveScene } from '../src/model/scene';
import type { Effector, Project } from '../src/model/types';

const shown = (p: Project) => { const r = resolveScene(structuredClone(p)); return { projectors: r.projectors.map((x) => x.position), surfaces: r.surfaces.filter((s) => s.visible).map((s) => s.name).sort() }; };
// Two projectors on a wall, the second in a line of three; a prop with a picture, only on this option.
function handedOver(): Project {
  const p = emptyProject(), layerId = p.activeLayerId;
  p.surfaces.push(createSurface('wall', { id: 'w', name: 'Wall' }), createSurface('box', { id: 'b', name: 'Prop', layerId, image: 'pic' }));
  p.projectors.push(createProjector({ id: 'a', layerId, position: [0, 2, 5] }), createProjector({ id: 'c', layerId, parentId: 'line', viewLayerId: 'vl', position: [3, 2, 5] }), createProjector({ id: 'off', layerId, visible: false }));
  p.effectors.push({ id: 'line', name: 'Line', effect: 'line', sourceIds: ['c'], visible: true, position: [0, 0, 0], count: 3, step: [2, 0, 0], angleDeg: 360, axis: 'x' } as Effector);
  p.assets = { pic: { format: 'image/png', fileName: 'pic.png', data: 'AA' } };
  return p;
}

describe('a snapshot as an option', () => {
  it('shows what the snapshot showed, whatever the other person did since', () => {
    const was = handedOver(), p = structuredClone(was);
    p.projectors = [createProjector({ id: 'new', layerId: p.activeLayerId, position: [9, 9, 9] })]; // all replaced
    p.surfaces = p.surfaces.filter((s) => s.id !== 'b'); p.assets = {}; p.viewLayers = [{ id: 'vl', name: 'Hidden', color: '#fff', visible: false, locked: false }];
    const before = shown(p), first = p.activeLayerId;
    expect(addSnapshotOption(p, was, 'Edgar 09:42')).toEqual([]);
    expect(p.layers.at(-1)).toEqual({ id: p.activeLayerId, name: 'Edgar 09:42' });
    expect(shown(p)).toEqual(shown(was)); expect(shown(p).projectors).toHaveLength(4);
    expect(p.assets.pic.data).toBe('AA');
    p.activeLayerId = first; expect(shown(p)).toEqual(before); // the other option is untouched
  });
  it('never repeats an id, also when added twice, and leaves the snapshot alone', () => {
    const was = handedOver(), p = structuredClone(was), copy = structuredClone(was);
    addSnapshotOption(p, was, 'One'); addSnapshotOption(p, was, 'Two');
    const ids = [...p.surfaces, ...p.projectors, ...p.layers].map((x) => x.id);
    expect(new Set(ids).size).toBe(ids.length); expect(was).toEqual(copy); expect(shown(p)).toEqual(shown(was));
  });
  it('names the shared surfaces that changed or came since, and keeps them', () => {
    const was = handedOver(), p = structuredClone(was);
    p.surfaces[0].position = [0, 0, -4]; p.surfaces.push(createSurface('floor', { id: 'f', name: 'Floor' }));
    expect(addSnapshotOption(p, was, 'Edgar')).toEqual(['Wall', 'Floor']);
    expect(p.surfaces.filter((s) => s.name === 'Wall')).toHaveLength(1); expect(p.surfaces[0].position).toEqual([0, 0, -4]);
  });
});
