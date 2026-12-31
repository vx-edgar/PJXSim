import { test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { emptyProject, createSurface } from '../src/model/project';
import { serializeProject, parseProject, projectBlob, readProject, projectText } from '../src/model/file';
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
  expect((p.assets[model.model!.assetId].data as string).length).toBeGreaterThan(10);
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

// Imported models: a package with their own bytes, no text.
const RAW = new Uint8Array([0, 255, 10, 13, 128, 65]), bytes = async (d: string | Blob) => new Uint8Array(await (d as Blob).arrayBuffer());
const withModels = () => {
  const p = emptyProject(); p.name = 'Müsée 展';
  p.assets.pic = { format: 'image/png', fileName: 'pic.png', data: 'AAAA' };
  p.assets.a = { format: 'glb', fileName: 'a.glb', data: new Blob([RAW]) };
  p.assets.b = { format: 'obj', fileName: 'b.obj', data: new Blob(['v 0 0 0']) };
  return p;
};

test('a project with models is a package that opens with the same bytes', async () => {
  const p = withModels(), file = projectBlob(p), back = await readProject(file);
  expect(back.name).toBe(p.name); expect(back.assets.pic).toEqual(p.assets.pic);
  expect(await bytes(back.assets.a.data)).toEqual(RAW); expect(await (back.assets.b.data as Blob).text()).toBe('v 0 0 0');
  expect(await (await readProject(projectBlob(back))).assets.a.fileName).toBe('a.glb');
  await expect(readProject(file.slice(0, file.size - 3))).rejects.toThrow('not complete');
  await expect(readProject(new Blob(['PJxSim package 2 5\n{}{}{']))).rejects.toThrow('newer version');
});

test('without models the file is JSON as before, and older files with models as text open', async () => {
  const p = emptyProject();
  expect(parseProject(await projectBlob(p).text())).toEqual(p);
  const old = await projectText(withModels()), back = await readProject(new Blob([old]));
  expect(JSON.parse(old).assets.a.data).toBe(btoa(String.fromCharCode(...RAW)));
  expect(await bytes(back.assets.a.data)).toEqual(RAW); expect(back.assets.pic.data).toBe('AAAA');
});

test('colour scales of an older file: a typed one stays with its unit, one that fitted itself becomes the set maximum', () => {
  const open = (settings: object) => parseProject(JSON.stringify({ ...emptyProject(), settings: { ...emptyProject().settings, ...settings } })).settings.ranges;
  expect(open({ ranges: { pixels: [0, 4], brightness: [525.5, 528] } })).toEqual({ pixels: [0, 10], density: [0, 500], brightness: [0, 500], contrast: [0, 16] });
  expect(open({ autoRange: false, ranges: { pixels: [0, 6], brightness: [0, 1000] } }).brightness).toEqual([0, 1000]);
  expect(open({ autoRange: false, ranges: { pixels: [0, 6], brightness: [0, 1500] } }).brightness).toEqual([0, 500]); // the old default, never typed
  expect(open({ autoRange: false, brightnessUnit: 'nits', ranges: { pixels: [0, 6], brightness: [0, 300] } })).toMatchObject({ brightness: [0, 300 * Math.PI] });
  expect(open({ autoRange: false, ranges: { pixels: [0, 4], brightness: [0, 900] } })).toMatchObject({ pixels: [0, 4], density: [0, 500] });
  expect(open({ autoRange: false, pixelUnit: 'px/m', ranges: { pixels: [0, 300], brightness: [0, 900] } })).toMatchObject({ pixels: [0, 10], density: [0, 300] });
  const now = { pixels: [0, 6], density: [0, 1000], brightness: [0, 900], contrast: [0, 50] };
  expect(open({ ranges: now })).toEqual(now);
});
