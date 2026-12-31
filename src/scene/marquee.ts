// What a rectangle drawn over the view takes, as in CAD (scene/interact.ts draws it).
import * as THREE from 'three';

export type Rect = [number, number, number, number]; // left, bottom, right, top; -1 to 1 over the view
type V = [number, number, number, number]; // a corner as the camera sees it, before the division by w

// How far a corner is inside each side of the rectangle, and in front of the camera; negative: outside.
const SIDES: ((v: V, r: Rect) => number)[] = [(v, r) => v[0] - r[0] * v[3], (v, r) => r[2] * v[3] - v[0], (v, r) => v[1] - r[1] * v[3], (v, r) => r[3] * v[3] - v[1], (v) => v[2] + v[3]];
const code = (v: V, r: Rect) => SIDES.reduce((c, side, i) => (side(v, r) < 0 ? c | (1 << i) : c), 0); // 0: inside

// Does a triangle, or a line of two corners, reach into the rectangle? Cut off at one side after the other: is anything left?
export function reaches(shape: V[], r: Rect): boolean {
  let pts = shape;
  for (const side of SIDES) {
    const next: V[] = [];
    pts.forEach((a, i) => {
      const b = pts[(i + 1) % pts.length], da = side(a, r), db = side(b, r);
      if (da >= 0) next.push(a);
      if (da >= 0 !== db >= 0) next.push(a.map((x, k) => x + (b[k] - x) * da / (da - db)) as V);
    });
    if (!next.length) return false;
    pts = next;
  }
  return true;
}

// 'in': all of it is inside the rectangle; 'part': some of it; 'out': nothing.
export function caught(root: THREE.Object3D, camera: THREE.Camera, r: Rect): 'in' | 'part' | 'out' {
  let some = false, all = true;
  const eye = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), m = new THREE.Matrix4(), one = new THREE.Matrix4(), v = new THREE.Vector4();
  const seen = (x: number, y: number, z: number): V => v.set(x, y, z, 1).applyMatrix4(m).toArray() as V;
  function shape(o: THREE.Mesh) {
    const g = o.geometry, pos = g.getAttribute('position'), index = g.index;
    if (o.isMesh) { // its box first: most things are well inside or well outside
      const { min, max } = g.boundingBox ?? (g.computeBoundingBox(), g.boundingBox!);
      const codes = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => code(seen(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z), r));
      if (codes.every((c) => !c)) { some = true; return; }
      if (codes.reduce((a, b) => a & b)) { all = false; return; }
    }
    const n = index?.count ?? pos.count, size = o.isMesh ? 3 : 2, step = o.isMesh ? 3 : (o as unknown as THREE.LineSegments).isLineSegments ? 2 : 1;
    for (let i = 0; i + size <= n && !(some && !all); i += step) {
      const pts: V[] = [], codes: number[] = [];
      for (let k = i; k < i + size; k++) { const at = index ? index.getX(k) : k, p = seen(pos.getX(at), pos.getY(at), pos.getZ(at)); pts.push(p); codes.push(code(p, r)); }
      if (codes.some((c) => c)) all = false;
      if (!some && !codes.reduce((a, b) => a & b)) some = codes.includes(0) || reaches(pts, r);
    }
  }
  root.updateWorldMatrix(true, true);
  root.traverseVisible((c) => {
    const o = c as THREE.InstancedMesh, mat = o.material as THREE.Material | undefined;
    if (!(o.isMesh || (c as unknown as THREE.Line).isLine) || mat?.visible === false || !o.geometry.getAttribute('position')?.count || (some && !all)) return;
    for (let i = 0; i < (o.isInstancedMesh ? o.count : 1); i++) {
      m.multiplyMatrices(eye, o.matrixWorld);
      if (o.isInstancedMesh) { o.getMatrixAt(i, one); m.multiply(one); }
      shape(o);
    }
  });
  return !some ? 'out' : all ? 'in' : 'part';
}
