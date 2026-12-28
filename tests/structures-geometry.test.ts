import { test, expect } from 'vitest';
import * as THREE from 'three';
import { buildStructure } from '../src/scene/structures';
import { createSurface } from '../src/model/project';
import { STRUCTURE_KINDS } from '../src/model/structures';
import { near } from './helpers';

const size = (g: THREE.BufferGeometry) => { g.computeBoundingBox(); return g.boundingBox!.getSize(new THREE.Vector3()); };
const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.getAttribute('position').count) / 3;

test('every structure builds one mesh with normals', () => {
  for (const k of STRUCTURE_KINDS) {
    const g = buildStructure(createSurface(k));
    expect(tris(g), k).toBeGreaterThan(0);
    expect(g.getAttribute('normal'), k).toBeTruthy();
  }
});

test('sizes match the fields', () => {
  const line = size(buildStructure(createSurface('truss-line')));
  near(line.x, 6, 0.02); // slanted diagonals poke out by their radius near(line.y, 0.29, 0.01); near(line.z, 0.29, 0.01);
  const ring = size(buildStructure(createSurface('truss-circle')));
  near(ring.x, 6, 0.02); near(ring.z, 6, 0.02); near(ring.y, 0.29, 0.01);
  const sc = buildStructure(createSurface('scaffold-tower'));
  const s = size(sc);
  near(s.x, 2.07 + 0.15, 0.01); near(s.z, 2.07 + 0.15, 0.01); // bay centre to centre, plus the 150 mm jack plates
  near(s.y, 3 + 0.2, 0.03); // top tubes add their radius
  sc.computeBoundingBox(); near(sc.boundingBox!.min.y, 0, 1e-6);
  const gp = size(buildStructure(createSurface('goal-post')));
  near(gp.x, 8 + 0.29 + 0.8, 0.01); // span, tower centres 0.145 m outside it, plates centred on them
  near(gp.y, 0.01 + 4 + 0.29, 0.02);
});

test('corner block: arms reach out from the block faces', () => {
  const g = buildStructure(createSurface('truss-corner', { params: { right: 2, left: 1, front: 0, back: 0 } }));
  g.computeBoundingBox();
  near(g.boundingBox!.max.x, 0.145 + 2, 0.02); near(g.boundingBox!.min.x, -0.145 - 1, 0.02);
  near(g.boundingBox!.max.z, 0.145, 0.02); near(g.boundingBox!.min.y, 0, 0.02);
});

test('big structures stay light', () => {
  for (const s of [createSurface('scaffold-tower', { params: { height: 20 }, levels: [2, 6, 10, 14, 18] }), createSurface('truss-line', { params: { length: 60 } }), createSurface('truss-circle', { params: { diameter: 10, parts: 12 } })]) {
    const t = performance.now(), g = buildStructure(s);
    expect(performance.now() - t, s.kind).toBeLessThan(100);
    expect(tris(g), s.kind).toBeLessThan(200_000);
  }
});

test('square truss and Layher wall build inside their outside size', () => {
  const sq = buildStructure(createSurface('truss-square', { params: { width: 6.08, depth: 3.08 } }));
  sq.computeBoundingBox();
  expect(sq.boundingBox!.max.x - sq.boundingBox!.min.x).toBeCloseTo(6.08, 1);
  const w = buildStructure(createSurface('scaffold-tower', { params: { width: 2.07, depth: 1.09, height: 3, deck: 0.32, bays: 3 } }));
  w.computeBoundingBox();
  expect(w.boundingBox!.max.x - w.boundingBox!.min.x).toBeGreaterThan(6.2);
});

test('the plain boxes drawn while something moves stand where the structure does', () => {
  for (const k of STRUCTURE_KINDS) {
    const g = buildStructure(createSurface(k)), p = g.userData.plain as THREE.BufferGeometry;
    g.computeBoundingBox(); p.computeBoundingBox();
    const slack = k === 'scaffold-tower' ? 0.08 : 0.03; // the feet of a scaffold stick out of its box
    for (const e of ['min', 'max'] as const) for (const a of ['x', 'y', 'z'] as const) near(p.boundingBox![e][a], g.boundingBox![e][a], slack);
    expect(tris(p), k).toBeLessThan(tris(g) / 4);
    const pos = p.getAttribute('position'), n = p.getAttribute('normal');
    expect(pos.array.every(Number.isFinite) && n.array.every(Number.isFinite), k).toBe(true);
  }
});
