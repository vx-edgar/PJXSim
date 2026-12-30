import { describe, it, test, expect } from 'vitest';
import * as THREE from 'three';
import { joinParts, keepParts, partAt } from '../src/scene/join-parts';

// n little boxes in a row, every third one mirrored, inside a turned group
function many(n: number) {
  const root = new THREE.Group(), g = new THREE.BoxGeometry(1, 2, 3);
  root.rotation.y = 0.3; root.position.set(4, 0, 0);
  for (let i = 0; i < n; i++) { const m = new THREE.Mesh(g); m.name = `box ${i}`; m.position.x = i * 2; if (i % 3 === 0) m.scale.x = -1; root.add(m); }
  return root;
}
const volume = (o: THREE.Object3D) => { // of all faces, signed: a face turned the wrong way changes it
  let sum = 0; const t = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  o.updateMatrixWorld(true);
  o.traverse((c) => { const m = c as THREE.Mesh; if (!m.isMesh) return; const p = m.geometry.getAttribute('position'), ix = m.geometry.index!, flip = m.matrixWorld.determinant() < 0 ? -1 : 1;
    for (let i = 0; i < ix.count; i += 3) { t.forEach((v, k) => v.fromBufferAttribute(p, ix.getX(i + k)).applyMatrix4(m.matrixWorld)); sum += flip * t[0].dot(t[1].clone().cross(t[2])) / 6; } });
  return sum;
};

test('a model of a few parts stays as it is', () => { expect(joinParts(many(200))).toBeNull(); });

test('thousands of parts become a few pieces of the same shape, in the same place, with their names', () => {
  const was = many(6000), now = joinParts(was)!, holder = new THREE.Group();
  holder.add(now); holder.updateMatrixWorld(true);
  expect(now.children.length).toBeLessThan(5);
  const a = new THREE.Box3().setFromObject(was, true), b = new THREE.Box3().setFromObject(holder, true);
  for (const k of ['min', 'max'] as const) expect(a[k].distanceTo(b[k])).toBeLessThan(0.01);
  expect(volume(holder)).toBeCloseTo(volume(was), 0); expect(volume(was)).toBeCloseTo(36000, 0);
  const names = now.children.flatMap((m) => (m as THREE.Mesh).geometry.userData.parts);
  expect(names.map((x) => x.name)).toEqual(Array.from({ length: 6000 }, (_, i) => `box ${i}`));
  for (const m of now.children as THREE.Mesh[]) for (let i = 0, n = m.geometry.getAttribute('normal'); i < n.count; i += 97) expect(new THREE.Vector3().fromBufferAttribute(n, i).length()).toBeCloseTo(1, 3);
});

describe('parts taken out of a joined model', () => {
  const joined = () => { const g = new THREE.Group(); for (let i = 0; i < 201; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1)); m.name = `p${i}`; m.position.x = i * 2; g.add(m); } return joinParts(g)!; };
  const box = (o: THREE.Object3D) => new THREE.Box3().setFromObject(o);
  it('one part has its own box, the rest lacks it', () => {
    const one = joined(), rest = joined(), model = { assetId: 'a', units: 'm' as const, upAxis: 'y' as const };
    keepParts(one, { ...model, part: 'p200' }); keepParts(rest, { ...model, without: ['p200'] });
    expect(box(one).min.x).toBeCloseTo(399.5); expect(box(one).max.x).toBeCloseTo(400.5);
    expect(box(rest).min.x).toBeCloseTo(-0.5); expect(box(rest).max.x).toBeCloseTo(398.5);
    const ray = new THREE.Raycaster(new THREE.Vector3(20, 0, 5), new THREE.Vector3(0, 0, -1));
    expect(partAt(ray.intersectObject(rest, true)[0])).toBe('p10');
  });
});
