import { test, expect } from 'vitest';
import * as THREE from 'three';
import { buildSurfaceGeometry } from '../src/scene/primitives';
import { createSurface } from '../src/model/project';
import { near } from './helpers';

const size = (g: THREE.BufferGeometry) => { g.computeBoundingBox(); return g.boundingBox!.getSize(new THREE.Vector3()); };

test('wall 6 x 3.5 is a flat 6 x 3.5 plane facing +Z', () => {
  const s = size(buildSurfaceGeometry(createSurface('wall', { params: { width: 6, height: 3.5 } })));
  near(s.x, 6); near(s.y, 3.5); near(s.z, 0);
});

test('curved screen normals point toward the centre', () => {
  const g = buildSurfaceGeometry(createSurface('curved', { params: { radius: 6, angleDeg: 90, height: 3 } }));
  const pos = g.getAttribute('position'), nor = g.getAttribute('normal');
  for (let i = 0; i < pos.count; i += 7) {
    const toCentre = new THREE.Vector3(-pos.getX(i), 0, -pos.getZ(i)).normalize();
    expect(toCentre.dot(new THREE.Vector3(nor.getX(i), nor.getY(i), nor.getZ(i)))).toBeGreaterThan(0.99);
  }
});

test('dome of radius 5 is 5 m tall and faces inward', () => {
  const g = buildSurfaceGeometry(createSurface('dome', { params: { radius: 5 } }));
  near(size(g).y, 5, 1e-6);
  const pos = g.getAttribute('position'), nor = g.getAttribute('normal');
  const i = Math.floor(pos.count / 2);
  expect(new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)).dot(new THREE.Vector3(nor.getX(i), nor.getY(i), nor.getZ(i)))).toBeLessThan(0);
});

test('floor 10 x 8 lies flat facing up', () => {
  const g = buildSurfaceGeometry(createSurface('floor', { params: { width: 10, depth: 8 } }));
  const s = size(g); near(s.x, 10); near(s.y, 0); near(s.z, 8);
  expect(g.getAttribute('normal').getY(0)).toBeCloseTo(1);
});
