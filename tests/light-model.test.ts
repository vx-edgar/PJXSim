// The light copies of big models (src/scene/simplify.ts) and the quicker rays against models of many parts (src/scene/parts.ts).
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { acceleratedRaycast, computeBoundsTree } from 'three-mesh-bvh';
import { simplified } from '../src/scene/simplify';
import { quickRays } from '../src/scene/parts';

const shape = (g: THREE.BufferGeometry, uv = false) => ({ pos: new Float32Array(g.getAttribute('position').array), idx: Uint32Array.from(g.index!.array), ...(uv && { uv: new Float32Array(g.getAttribute('uv').array) }) });

describe('light copy of a model', () => {
  it('a ball keeps its shape and its smooth look with a tenth of the triangles', async () => {
    const s = await simplified(shape(new THREE.SphereGeometry(5, 200, 100)));
    expect(s.pos.length / 9).toBeLessThan(5000); expect(s.pos.length / 9).toBeGreaterThan(100);
    for (let i = 0; i < s.pos.length; i += 3) {
      const [x, y, z] = s.pos.subarray(i, i + 3);
      expect(Math.hypot(x, y, z)).toBeCloseTo(5, 1);
      expect((x * s.nrm[i] + y * s.nrm[i + 1] + z * s.nrm[i + 2]) / 5).toBeGreaterThan(0.95); // it still faces outward
    }
  });
  it('a box keeps its sharp edges', async () => {
    const s = await simplified(shape(new THREE.BoxGeometry(4, 3, 2, 40, 40, 40)));
    for (let i = 0; i < s.nrm.length; i += 3) expect(Math.max(...[0, 1, 2].map((k) => Math.abs(s.nrm[i + k])))).toBeCloseTo(1, 3);
    const b = new THREE.Box3().setFromArray([...s.pos]).getSize(new THREE.Vector3());
    expect(b.toArray().map((v) => +v.toFixed(2))).toEqual([4, 3, 2]);
  });
  it('a picture stays in its place, also where its map is cut', async () => {
    const s = await simplified(shape(new THREE.CylinderGeometry(3, 3, 6, 200, 60, true), true));
    expect(s.pos.length / 9).toBeLessThan(12000);
    for (let i = 0; i < s.pos.length / 3; i++) {
      expect(s.uv![i * 2 + 1]).toBeCloseTo((s.pos[i * 3 + 1] + 3) / 6, 1); // v runs up
      const t = i - i % 3, us = [0, 1, 2].map((k) => s.uv![(t + k) * 2]);
      expect(Math.max(...us) - Math.min(...us)).toBeLessThan(0.5); // no triangle reaches back over the cut
    }
  });
});

describe('rays against a model of many parts', () => {
  THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree; THREE.Mesh.prototype.raycast = acceleratedRaycast;
  it('hit the same spots as three.js trying every part', () => {
    const build = () => {
      const g = new THREE.Group(), wild = (s: number) => { const x = Math.sin(s * 127.1) * 43758.5; return x - Math.floor(x); };
      for (let i = 0; i < 150; i++) {
        const m = new THREE.Mesh(i % 2 ? new THREE.SphereGeometry(0.6, 24, 16) : new THREE.BoxGeometry(1, 2, 0.5), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
        m.position.set(wild(i) * 10 - 5, wild(i + 200) * 10 - 5, wild(i + 400) * 10 - 5); m.rotation.set(i, i * 2, 0);
        g.add(m);
      }
      const root = new THREE.Group(); root.add(g);
      root.position.set(3, 1, -2); root.rotation.set(0.3, 1, 0); root.scale.set(-1.5, 1.5, 1.5); root.updateMatrixWorld(true);
      return { root, g };
    };
    const plain = build(), quick = build(); quickRays(quick.g);
    for (const first of [true, false]) for (let i = 0; i < 60; i++) {
      const rc = new THREE.Raycaster(new THREE.Vector3(Math.cos(i) * 30, i % 7 - 3, Math.sin(i) * 30)); rc.firstHitOnly = first;
      rc.ray.direction.set(3 + i % 5 - 2, 1 + i % 3 - 1, -2 + i % 4 - 2).sub(rc.ray.origin).normalize();
      const a = rc.intersectObject(plain.root, true), b = rc.intersectObject(quick.root, true);
      if (first) { a.splice(1); b.splice(1); }
      expect(b.map((h) => +h.distance.toFixed(4))).toEqual(a.map((h) => +h.distance.toFixed(4)));
      if (a[0]) expect(quick.g.children.indexOf(b[0].object)).toBe(plain.g.children.indexOf(a[0].object));
    }
  });
});
