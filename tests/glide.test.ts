import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { between, poseOf } from '../src/scene/glide';

const at = (p: [number, number, number], t: [number, number, number], fov = 50) => { const c = new THREE.PerspectiveCamera(fov, 1.6, 0.05, 2000); c.position.set(...p); c.lookAt(...t); c.updateMatrixWorld(); return c; };
const top = () => { const c = new THREE.OrthographicCamera(-16, 16, 10, -10, -1000, 1000); c.up.set(0, 0, -1); c.position.set(0, 100, 0); c.lookAt(0, 0, 0); c.zoom = 0.8; c.updateProjectionMatrix(); c.updateMatrixWorld(); return c; };
const v = (...p: [number, number, number]) => new THREE.Vector3(...p), O = v(0, 0, 0);
const way = (a: ReturnType<typeof poseOf>, b: ReturnType<typeof poseOf>, k: number) => between(a, b, k, new THREE.PerspectiveCamera(50, 1.6), new THREE.OrthographicCamera(-16, 16, 10, -10), 10);
const sees = (c: THREE.Camera, p: THREE.Vector3) => { const q = p.clone().project(c); return [q.x, q.y]; };
const same = (a: THREE.Camera, b: THREE.Camera, digits = 5) => { for (const p of [O, v(2, 1, 3), v(-4, 2, 1)]) sees(a, p).forEach((x, i) => expect(x).toBeCloseTo(sees(b, p)[i], digits)); };

describe('glide between views', () => {
  const front = at([0, 2, 12], [0, 0, 0]), back = at([-3, 5, -9], [0, 0, 0]), seat = at([4, 1.2, 8], [0, 3, 0], 60), plan = top();
  it('starts and ends exactly on the two views, a seat and a flat view too', () => {
    const f = poseOf(front, O, O), s = poseOf(seat, null, O), p = poseOf(plan, O, O);
    same(way(f, s, 0), front); same(way(f, s, 1), seat); same(way(s, f, 1), front); same(way(p, p, 0.5), plan);
    same(way(f, p, 1), plan, 1.5); // drawn in very weak perspective until the last step
  });
  it('turns level, the short way round, and keeps its distance', () => {
    const c = way(poseOf(front, O, O), poseOf(back, O, O), 0.5), right = v(1, 0, 0).applyQuaternion(c.quaternion);
    expect(right.y).toBeCloseTo(0); expect(c.position.x).toBeLessThan(-5);
    expect(c.position.length()).toBeGreaterThan(10); expect(c.position.length()).toBeLessThan(13);
  });
});
