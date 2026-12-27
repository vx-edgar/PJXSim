// A light stand-in for a big model, drawn while the view or an item moves; the full model comes back when it stops.
import * as THREE from 'three';
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const LIGHT_LAYER = 3; // the stand-ins: never picked, counted or exported
export const HEAVY = 60_000; // triangles
const ERROR = 0.004; // of the model's size

export const triangles = (o: THREE.Object3D) => { let n = 0, parts = 0; o.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh) { parts++; n += (m.geometry.index?.count ?? m.geometry.getAttribute('position').count) / 3; } }); return { n, parts }; };

export async function lightModel(root: THREE.Object3D): Promise<THREE.BufferGeometry> {
  await MeshoptSimplifier.ready;
  root.updateWorldMatrix(true, true);
  const inv = root.matrixWorld.clone().invert(), meshes: { g: THREE.BufferGeometry; m: THREE.Matrix4 }[] = [];
  root.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh) meshes.push({ g: m.geometry, m: inv.clone().multiply(m.matrixWorld) }); });
  let nv = 0, ni = 0;
  for (const { g } of meshes) { const c = g.getAttribute('position').count; nv += c; ni += g.index?.count ?? c; }
  // one list of points, alike ones joined (so flat-shaded faces hold together)
  const pos = new Float32Array(nv * 3), idx = new Uint32Array(ni), v = new THREE.Vector3(); let p = 0, k = 0;
  for (const { g, m } of meshes) {
    const a = g.getAttribute('position'), at = p, count = g.index?.count ?? a.count, flip = m.determinant() < 0;
    for (let i = 0; i < a.count; i++, p++) v.fromBufferAttribute(a, i).applyMatrix4(m).toArray(pos, p * 3);
    for (let i = 0; i < count; i++) idx[k + (flip ? i - i % 3 + 2 - i % 3 : i)] = at + (g.index ? g.index.getX(i) : i);
    k += count;
  }
  const same = MeshoptSimplifier.generatePositionRemap(pos, 3); for (let i = 0; i < ni; i++) idx[i] = same[idx[i]];
  const TARGET = Math.round(Math.min(60000, ni / 3 * 0.08));
  let [out] = MeshoptSimplifier.simplify(idx, pos, 3, TARGET * 3, ERROR, ['Prune']);
  if (out.length > TARGET * 6) [out] = MeshoptSimplifier.simplifySloppy(idx, pos, 3, null, TARGET * 3, 0.02);
  const small = new Float32Array(out.length * 3); for (let i = 0; i < out.length; i++) small.set(pos.subarray(out[i] * 3, out[i] * 3 + 3), i * 3);
  return toCreasedNormals(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(small, 3)), 0.6);
}
