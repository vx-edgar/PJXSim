// @vitest-environment happy-dom
import { test, expect } from 'vitest';
import * as THREE from 'three';
import { export3d, planarFaces, uniqueNames, type ExportMesh, type Format3D } from '../src/export/formats';
import { loadModelFile } from '../src/importers/load';
import { unitScale, upAxisRotation } from '../src/importers/helper';

// A 4 x 2 x 1 m box sitting 3 m up, as world-space triangles.
function box(): ExportMesh {
  const g = new THREE.BoxGeometry(4, 2, 1).translate(0, 3, 0).toNonIndexed();
  const positions = g.getAttribute('position').array as Float32Array;
  return { name: 'Wall / box', layer: 'Stage', groups: [{ id: 'g1', name: 'Set', layer: 'Stage' }, { id: 'g2', name: 'Left side' }], color: [0.8, 0.8, 0.8], positions, indices: Uint32Array.from(positions.subarray(0, positions.length / 3), (_, i) => i) };
}

for (const f of ['skp', 'fbx', 'obj', 'dae', 'glb'] as Format3D[]) {
  test(`${f} opens again in PJX Sim at the same size and place`, async () => {
    const { data } = await export3d(f, [box()]);
    const r = await loadModelFile(new File([data as BlobPart], `scene.${f}`));
    const o = new THREE.Group().add(r.object);
    o.scale.setScalar(unitScale(r.surfaceModel.units)); o.rotation.set(...upAxisRotation(r.surfaceModel.upAxis)); o.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(o);
    const size = b.getSize(new THREE.Vector3()), mid = b.getCenter(new THREE.Vector3());
    for (const [got, want] of [[size.x, 4], [size.y, 2], [size.z, 1], [mid.y, 3]]) expect(got).toBeCloseTo(want, 3);
  });
}

test('DXF is in millimetres on the display layers', async () => {
  const { data } = await export3d('dxf', [box(), { ...box(), name: 'Floor', layer: 'Default', groups: [] }]);
  const t = data as string;
  expect(t).toMatch(/\$INSUNITS\r?\n\s*70\r?\n\s*4\b/);
  expect(t).toMatch(/\n\s*8\r?\nStage\r?\n/);
  expect(t).toMatch(/\n\s*8\r?\nDefault\r?\n/);
  expect(t).toContain('4000');
});

// Where the item sits after a round trip: its ancestors' names, outermost first.
const pathOf = (root: THREE.Object3D, leaf: string) => {
  let o = root.getObjectByName(leaf) ?? null; const out: string[] = [];
  for (o = o?.parent ?? null; o; o = o.parent) if (o.name) out.unshift(o.name.replace(/_/g, ' ')); // three's loaders turn spaces into _
  return out;
};
for (const f of ['fbx', 'dae', 'glb'] as Format3D[]) {
  test(`${f} keeps the groups`, async () => {
    const { data } = await export3d(f, [box()]);
    const r = await loadModelFile(new File([data as BlobPart], `scene.${f}`));
    const names: string[] = []; r.object.traverse((o) => names.push(o.name));
    const leaf = names.find((n) => /^Wall/.test(n))!;
    expect(pathOf(r.object, leaf).filter((n) => n === 'Set' || n === 'Left side')).toEqual(['Set', 'Left side']);
  });
}

test('layers: SketchUp tags, COLLADA layer attributes, FBX display layers', async () => {
  const { SkpFile } = await import('openskp');
  const skp = SkpFile.fromBuffer((await export3d("skp", [box()])).data as Uint8Array);
  const sc = skp.buildScene(), meta = Object.values(sc.meshIndex);
  expect(meta[0].path).toBe('ROOT / Set / Left side / Wall _ box'); // SketchUp groups nest as in the scene
  expect(meta[0].layer).toBe('Stage');
  expect(sc.sceneHierarchy.children.find((c) => c.name === 'Set')?.layer).toBe('Stage');
  expect((await export3d('dae', [box()])).data).toContain('layer="Stage"');
  expect(new TextDecoder().decode((await export3d('fbx', [box()])).data as Uint8Array)).toContain('Stage\x00\x01DisplayLayer');
});

test('STL is binary with every triangle', async () => {
  const { data } = await export3d('stl', [box()]);
  const v = new DataView((data as Uint8Array).buffer, (data as Uint8Array).byteOffset);
  expect(v.getUint32(80, true)).toBe(12);
});

test('coplanar triangles become one face: a box is six faces', () => {
  const f = planarFaces(box());
  expect(f.length).toBe(6);
  expect(f.every((x) => x.outer.length === 4 && !x.holes.length)).toBe(true);
});

test('names stay unique', () => {
  expect(uniqueNames(['A', 'a', 'B/1', ''])).toEqual(['A', 'a 2', 'B_1', 'Item']);
});
