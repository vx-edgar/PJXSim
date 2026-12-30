// A model of very many parts, joined into a few pieces. Every part is one more thing to draw, for the view and for every projector's
// shadows, and takes memory of its own: 20,000 small ones held 2 GB and drew 10 times a second. Such a model is one item in the
// Scene list anyway (importFiles in actions.ts lists parts only up to 200). Its parts keep their names, for the 3D file export.
import * as THREE from 'three';
import { hasPart, partName } from '../importers/helper';
import type { SurfaceModel } from '../model/types';

export const MANY = 200;
const POINTS = 65_000; // in a piece: few enough for a 16-bit index
export interface PartRange { name: string; from: number; count: number } // corners in the piece's index

// The joined model, to stand where `root` stands (a loader may have turned or scaled that), or null when it has too few parts to be worth it. Leaves `root` as it is.
export function joinParts(root: THREE.Object3D): THREE.Group | null {
  root.updateMatrixWorld(true);
  const home = root.matrix.clone().multiply(root.matrixWorld.clone().invert()), parts: THREE.Mesh[] = [], rest: THREE.Object3D[] = [];
  root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { if (m.geometry.getAttribute('position')?.count) parts.push(m); } else if ((o as THREE.Line).isLine || (o as THREE.Points).isPoints) rest.push(o); });
  if (parts.length <= MANY || parts.some((m) => (m as THREE.SkinnedMesh).isSkinnedMesh || (m as THREE.InstancedMesh).isInstancedMesh)) return null;
  const out = new THREE.Group(), count = (m: THREE.Mesh) => m.geometry.getAttribute('position').count;
  for (const o of rest) { const c = o.clone(false); home.clone().multiply(o.matrixWorld).decompose(c.position, c.quaternion, c.scale); out.add(c); }
  for (let i = 0; i < parts.length;) {
    let n = 0, k = i;
    do n += count(parts[k++]); while (k < parts.length && n + count(parts[k]) <= POINTS);
    out.add(piece(parts.slice(i, k), n, home));
    i = k;
  }
  return out;
}

function piece(parts: THREE.Mesh[], points: number, home: THREE.Matrix4): THREE.Mesh {
  const corners = parts.reduce((n, m) => n + (m.geometry.index?.count ?? m.geometry.getAttribute('position').count), 0);
  const pos = new Float32Array(points * 3), nrm = new Int16Array(points * 4), idx = points > 65_535 ? new Uint32Array(corners) : new Uint16Array(corners);
  const at = new THREE.Matrix4(), turn = new THREE.Matrix3(), v = new THREE.Vector3(), names: PartRange[] = [];
  let p = 0, c = 0;
  for (const m of parts) {
    const g = m.geometry;
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    const a = g.getAttribute('position'), b = g.getAttribute('normal'), index = g.index, from = p, first = c, n = index?.count ?? a.count;
    at.multiplyMatrices(home, m.matrixWorld); turn.getNormalMatrix(at);
    const mirrored = at.determinant() < 0; // its faces keep their side
    for (let i = 0; i < a.count; i++, p++) {
      v.fromBufferAttribute(a, i).applyMatrix4(at).toArray(pos, p * 3);
      v.fromBufferAttribute(b, i).applyMatrix3(turn).normalize();
      nrm[p * 4] = Math.round(v.x * 32767); nrm[p * 4 + 1] = Math.round(v.y * 32767); nrm[p * 4 + 2] = Math.round(v.z * 32767);
    }
    for (let i = 0; i < n; i++, c++) { const q = mirrored ? i - i % 3 + 2 - i % 3 : i; idx[c] = from + (index ? index.getX(q) : q); }
    names.push({ name: partName(m), from: first, count: n });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)).setAttribute('normal', new THREE.BufferAttribute(nrm, 4, true)).setIndex(new THREE.BufferAttribute(idx, 1));
  g.userData.parts = names;
  return new THREE.Mesh(g);
}

// Leaves in `root` only the parts the surface has: whole meshes, or the pieces of a joined one (then with points of its own, so its box is right).
export function keepParts(root: THREE.Object3D, model: SurfaceModel) {
  if (!model.part && !model.without?.length) return;
  const drop: THREE.Object3D[] = [];
  root.traverse((c) => {
    const m = c as THREE.Mesh, names = m.isMesh && (m.geometry.userData.parts as PartRange[] | undefined);
    if (!m.isMesh) return;
    if (!names) { if (!hasPart(model, partName(m))) drop.push(m); return; }
    const kept = names.filter((x) => hasPart(model, x.name));
    if (!kept.length) drop.push(m); else if (kept.length < names.length) m.geometry = cutOut(m.geometry, kept);
  });
  drop.forEach((c) => c.removeFromParent());
}
function cutOut(g: THREE.BufferGeometry, kept: PartRange[]): THREE.BufferGeometry {
  const from = g.index!, pos = g.getAttribute('position'), nrm = g.getAttribute('normal'), to = new Int32Array(pos.count).fill(-1), idx = new Uint32Array(kept.reduce((n, x) => n + x.count, 0)), old: number[] = [];
  let c = 0;
  const names = kept.map((x) => { const first = c; for (let i = x.from; i < x.from + x.count; i++) { const q = from.getX(i); if (to[q] < 0) to[q] = old.push(q) - 1; idx[c++] = to[q]; } return { ...x, from: first }; });
  const p = new Float32Array(old.length * 3), n = new Int16Array(old.length * 4);
  old.forEach((q, i) => { for (let k = 0; k < 3; k++) { p[i * 3 + k] = pos.getComponent(q, k); n[i * 4 + k] = Math.round(nrm.getComponent(q, k) * 32767); } });
  const out = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(p, 3)).setAttribute('normal', new THREE.BufferAttribute(n, 4, true)).setIndex(new THREE.BufferAttribute(idx, 1));
  out.userData.parts = names;
  return out;
}
// The name of the part a ray met.
export function partAt(hit: THREE.Intersection): string {
  const names = (hit.object as THREE.Mesh).geometry.userData.parts as PartRange[] | undefined, corner = (hit.faceIndex ?? 0) * 3;
  return names?.find((x) => corner >= x.from && corner < x.from + x.count)?.name ?? partName(hit.object);
}
