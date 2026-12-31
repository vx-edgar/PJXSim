import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { caught, type Rect } from '../src/scene/marquee';

const camera = new THREE.PerspectiveCamera(90, 1, 0.1, 100); camera.updateMatrixWorld(); // at 0, looking along -Z: 10 m away the view is 20 m wide
const wall = (x: number, w: number, z = -10) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w)); m.position.set(x, 0, z); return m; };
const middle: Rect = [-0.2, -0.2, 0.2, 0.2]; // 4 m wide at 10 m

describe('what a marquee takes', () => {
  it('all inside, partly inside, outside', () => {
    expect(caught(wall(0, 2), camera, middle)).toBe('in');
    expect(caught(wall(2, 2), camera, middle)).toBe('part');
    expect(caught(wall(6, 2), camera, middle)).toBe('out');
  });
  it('a wall round the whole rectangle is touched, with no corner of it inside', () => expect(caught(wall(0, 16), camera, middle)).toBe('part'));
  it('its shape counts, not its box: a ball fits where its box would not, and a corner of the box alone is not a touch', () => {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24)); ball.position.z = -10; ball.rotation.set(0.6, 0.6, 0);
    expect(caught(ball, camera, [-0.11, -0.11, 0.11, 0.11])).toBe('in');
    expect(caught(ball, camera, [0.085, 0.085, 0.3, 0.3])).toBe('out');
  });
  it('nothing behind the camera, and a floor that runs under it is still touched', () => {
    expect(caught(wall(0, 2, 10), camera, middle)).toBe('out');
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200)); floor.rotation.x = -Math.PI / 2; floor.position.y = -2;
    expect(caught(floor, camera, [-0.2, -0.9, 0.2, -0.5])).toBe('part');
    expect(caught(floor, camera, [-0.2, 0.2, 0.2, 0.6])).toBe('out');
  });
  it('a group counts as one; what is hidden does not count; a line is touched where it passes', () => {
    const g = new THREE.Group(), far = wall(6, 1); g.add(wall(0, 1), far);
    expect(caught(g, camera, middle)).toBe('part'); far.visible = false; expect(caught(g, camera, middle)).toBe('in');
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-9, 0, -10), new THREE.Vector3(9, 0, -10)]));
    expect(caught(line, camera, middle)).toBe('part'); line.position.y = 5; expect(caught(line, camera, middle)).toBe('out');
  });
  it('copies drawn in one go each stand in their own place', () => {
    const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial(), 2);
    m.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0, 0, -10)); m.setMatrixAt(1, new THREE.Matrix4().makeTranslation(6, 0, -10));
    expect(caught(m, camera, middle)).toBe('part'); m.count = 1; expect(caught(m, camera, middle)).toBe('in');
  });
});
