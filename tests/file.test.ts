import { test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { emptyProject, createSurface, activeProjectors, createLayer } from '../src/model/project';
import { serializeProject, parseProject } from '../src/model/file';
import { createProjector } from '../src/model/projector';

test('new project has one layer "Option A"', () => {
  const p = emptyProject();
  expect(p.layers.map((l) => l.name)).toEqual(['Option A']);
  expect(p.activeLayerId).toBe(p.layers[0].id);
});

test('round trip keeps the project', () => {
  const p = emptyProject();
  p.surfaces.push(createSurface('wall', { params: { width: 4, height: 2 } }));
  p.projectors.push(createProjector({ layerId: p.activeLayerId }));
  p.sprinkles.foo = { a: 1 };
  expect(parseProject(serializeProject(p))).toEqual(p);
});

test('rejects files that are not projects', () => {
  expect(() => parseProject('{}')).toThrow('Not a PJX Sim project file');
  expect(() => parseProject('not json')).toThrow('Not a PJX Sim project file');
});

test('rejects files from a newer version', () => {
  const p = { ...emptyProject(), schemaVersion: 3 };
  expect(() => parseProject(JSON.stringify(p))).toThrow('saved by a newer version');
});

test('opens a schema 1 file from the first build', () => {
  const p = parseProject(readFileSync(new URL('./fixtures/v1-sample.pjx.json', import.meta.url), 'utf8'));
  expect(p.schemaVersion).toBe(2);
  expect(p.layers[0].name).toBe('Option A');
  expect(p.projectors).toHaveLength(2);
  expect(p.projectors.every((x) => x.layerId === p.activeLayerId)).toBe(true);
  expect(p.projectors[0].brand).toBe('Custom');
  const wall = p.surfaces.find((s) => s.name === 'Back wall')!;
  expect(wall.kind).toBe('wall');
  expect(wall.params).toEqual({ width: 8, height: 4 });
  const model = p.surfaces.find((s) => s.kind === 'model')!;
  expect(p.assets[model.model!.assetId].data.length).toBeGreaterThan(10);
  expect(model.model!.units).toBe('mm');
});

test('activeProjectors only returns the active layer', () => {
  const p = emptyProject();
  const b = createLayer('Option B');
  p.layers.push(b);
  p.projectors.push(createProjector({ layerId: p.activeLayerId }), createProjector({ layerId: b.id }));
  expect(activeProjectors(p)).toHaveLength(1);
});
