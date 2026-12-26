import { test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { emptyProject, createSurface } from '../src/model/project';
import { serializeProject, parseProject } from '../src/model/file';
import { inOption } from '../src/model/options';
import { createProjector } from '../src/model/projector';

test('new project has one layer "Option A"', () => {
  const p = emptyProject();
  expect(p.layers.map((l) => l.name)).toEqual(['Option A']);
  expect(p.activeLayerId).toBe(p.layers[0].id);
});

test('round trip keeps the project', () => {
  const p = emptyProject();
  p.surfaces.push(createSurface('wall', { params: { width: 4, height: 2 } }));
  p.projectors.push(createProjector());
  p.sprinkles.foo = { a: 1 };
  expect(parseProject(serializeProject(p))).toEqual(p);
});

test('rejects files that are not projects', () => {
  expect(() => parseProject('{}')).toThrow('Not a PJxSim project file');
  expect(() => parseProject('not json')).toThrow('Not a PJxSim project file');
});

test('rejects files from a newer version', () => {
  const p = { ...emptyProject(), schemaVersion: 5 };
  expect(() => parseProject(JSON.stringify(p))).toThrow('saved by a newer version');
});

test('opens a schema 1 file from the first build', () => {
  const p = parseProject(readFileSync(new URL('./fixtures/v1-sample.pjx.json', import.meta.url), 'utf8'));
  expect(p.schemaVersion).toBe(3);
  expect(p.layers[0].name).toBe('Option A');
  expect(p.projectors).toHaveLength(2);
  expect(p.projectors[0].brand).toBe('Custom');
  const wall = p.surfaces.find((s) => s.name === 'Back wall')!;
  expect(wall.kind).toBe('wall');
  expect(wall.params).toEqual({ width: 8, height: 4 });
  const model = p.surfaces.find((s) => s.kind === 'model')!;
  expect(p.assets[model.model!.assetId].data.length).toBeGreaterThan(10);
  expect(model.model!.units).toBe('mm');
});

test('a schema 2 file: every option gets its own copy of what it showed', () => {
  const box = (id: string, layerId?: string) => ({ ...createSurface('box', { id, name: id }), layerId }), prj = (id: string, layerId: string, parentId?: string) => ({ ...createProjector({ id, parentId }), layerId });
  const old = { ...emptyProject(), schemaVersion: 2, layers: [{ id: 'A', name: 'Option A' }, { id: 'B', name: 'Option B' }], activeLayerId: 'B',
    surfaces: [box('wall'), box('only A', 'A')], projectors: [prj('a', 'A', 'anc'), prj('b', 'B', 'line')],
    nodes: [{ id: 'anc', name: 'Anchor', type: 'anchor', position: [1, 0, 0], rotation: [0, 0, 0], visible: true }],
    effectors: [{ id: 'line', name: 'Line', effect: 'line', sourceIds: ['a', 'b'], visible: true, position: [0, 0, 0], count: 3, step: [2, 0, 0], angleDeg: 360, axis: 'x' }],
    measurements: [{ id: 'm', a: [0, 0, 0], b: [1, 0, 0], aAt: { id: 'only A', f: [0, 0, 0] }, bAt: { id: 'wall', f: [0, 0, 0] } }] };
  const b = parseProject(JSON.stringify(old)), a = inOption(b, 'A'), ids = (l: { id: string }[]) => l.map((x) => x.id);
  expect([b, a].map((p) => [ids(p.surfaces), ids(p.projectors), ids(p.nodes), p.effectors[0].sourceIds])).toEqual([[['wall'], ['b'], ['anc'], ['b']], [['wall', 'only A'], ['a'], ['anc'], ['a']]]);
  expect(b.measurements[0].aAt).toBeUndefined(); expect(b.measurements[0].bAt?.id).toBe('wall'); expect(a.measurements[0].aAt?.id).toBe('only A');
  expect(b.layers).toEqual([{ id: 'A', name: 'Option A', stage: expect.anything() }, { id: 'B', name: 'Option B' }]);
  expect(JSON.stringify(b)).not.toContain('layerId'); expect(parseProject(serializeProject(b))).toEqual(b);
});
