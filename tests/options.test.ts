import { expect, test } from 'vitest';
import { addOption, deleteOption, hasWork, inOption, switchOption } from '../src/model/options';
import { createLayer, createSurface, emptyProject } from '../src/model/project';
import { createProjector } from '../src/model/projector';
import { moveNode, resolveScene } from '../src/model/scene';
import { equipmentCsv } from '../src/report/csv';

// A wall and a projector hanging from an anchor.
function plan() {
  const p = emptyProject();
  p.nodes.push({ id: 'anc', name: 'Anchor', type: 'anchor', position: [0, 0, 0], rotation: [0, 0, 0], visible: true });
  p.surfaces.push(createSurface('wall', { id: 'w', parentId: 'anc' })); p.projectors.push(createProjector({ id: 'pj', name: 'PJ', parentId: 'anc', position: [0, 2, 5] }));
  return p;
}

test('moving an anchor in one option leaves the others as they were', () => {
  const p = plan(), a = p.activeLayerId, was = structuredClone(p);
  addOption(p, createLayer('B'), p); const b = p.activeLayerId;
  expect(resolveScene(structuredClone(p)).projectors).toEqual(was.projectors); // a copy looks the same
  moveNode(p, 'anc', [3, 0, 0]); p.surfaces[0].params.width = 9;
  switchOption(p, a);
  expect([p.nodes, p.surfaces, p.projectors]).toEqual([was.nodes, was.surfaces, was.projectors]); expect(p.layers[0].stage).toBeUndefined();
  const there = inOption(p, b); expect([there.nodes[0].position, there.surfaces[0].params.width, there.projectors[0].position]).toEqual([[3, 0, 0], 9, [3, 2, 5]]);
  expect(p.activeLayerId).toBe(a); expect(equipmentCsv(p, b).split('\n')[1]).toMatch(/^"?B"?,/);
});
test('a new option is empty, and deleting one takes its items only', () => {
  const p = plan(), a = p.activeLayerId, was = structuredClone(p);
  addOption(p, createLayer('B')); expect([p.surfaces, p.nodes, p.projectors]).toEqual([[], [], []]); expect(hasWork(p)).toBe(true);
  deleteOption(p, p.activeLayerId); expect(p).toEqual(was);
  deleteOption(p, a); expect(p).toEqual(was); // the last one stays
  switchOption(p, 'nowhere'); expect(p).toEqual(was);
});
