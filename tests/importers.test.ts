// @vitest-environment happy-dom
import { test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { loadModelFile, parseEmbedded } from '../src/importers/load';
import { guessUnits, unitScale, upAxisRotation, placementOffset } from '../src/importers/helper';

const file = (name: string) => new File([readFileSync(`tests/fixtures/${name}`)], name);
const extent = (o: THREE.Object3D) => new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3());

for (const name of ['box.obj', 'box.glb', 'box.dae', 'box.fbx', 'box.skp']) {
  test(`imports ${name}`, async () => {
    const r = await loadModelFile(file(name));
    expect(r.parts.length).toBeGreaterThan(0);
    expect(Math.max(...extent(r.object).toArray())).toBeGreaterThan(0.5);
    expect(r.asset.fileName).toBe(name);
    const again = await parseEmbedded(r.asset);
    expect(extent(again).toArray()).toEqual(extent(r.object).toArray());
  });
}

test('SketchUp files come in as metres, Y-up', async () => {
  const r = await loadModelFile(file('box.skp'));
  expect(r.surfaceModel.units).toBe('m');
  expect(r.surfaceModel.upAxis).toBe('y');
});

test('unsupported extension gives a clear message', async () => {
  await expect(loadModelFile(new File(['x'], 'thing.3ds'))).rejects.toThrow("PJxSim can't open .3ds files. Use OBJ, GLB, glTF, DAE, FBX or SKP.");
});

test('a .gltf with its shapes in a second file asks for a GLB', async () => {
  await expect(loadModelFile(new File(['{"asset":{"version":"2.0"},"buffers":[{"byteLength":4,"uri":"site.bin"}]}'], 'site.gltf'))).rejects.toThrow('Export it as GLB');
});

test('a broken SketchUp file explains the DAE route', async () => {
  await expect(loadModelFile(file('corrupt.skp'))).rejects.toThrow("This SketchUp file couldn't be read. In SketchUp, use File → Export → 3D Model → COLLADA (.dae) and import that.");
});

test('unit helpers', () => {
  expect(guessUnits(2000)).toBe('mm');
  expect(guessUnits(300)).toBe('cm');
  expect(guessUnits(12)).toBe('m');
  expect(unitScale('in')).toBe(0.0254);
  expect(upAxisRotation('z')).toEqual([-Math.PI / 2, 0, 0]);
  expect(upAxisRotation('y')).toEqual([0, 0, 0]);
  const box = new THREE.Box3(new THREE.Vector3(1, 2, 3), new THREE.Vector3(3, 4, 5));
  expect(placementOffset(box, 'floor')).toEqual([-2, -2, -4]);
  expect(placementOffset(box, 'centre')).toEqual([-2, -3, -4]);
});
