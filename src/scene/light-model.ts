// A light copy of a big model, drawn while the view or an item moves; the full model comes back when it stops (sync.ts).
// Made in the background, one model at a time. Never picked, counted or exported.
import * as THREE from 'three';
import { createSlicer } from '../core/slice';
import type { LightShape, Shape } from './simplify';
import LightWorker from './light-worker?worker&inline'; // inline: a share preview is one file

// Every mesh in one list of points, as they stand in `root`.
async function joined(root: THREE.Object3D, withUv: boolean): Promise<Shape> {
  root.updateWorldMatrix(true, true);
  const inv = root.matrixWorld.clone().invert(), meshes: { g: THREE.BufferGeometry; m: THREE.Matrix4 }[] = [], slice = createSlicer();
  root.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh && m.geometry.getAttribute('position')) meshes.push({ g: m.geometry, m: inv.clone().multiply(m.matrixWorld) }); });
  let points = 0, corners = 0;
  for (const { g } of meshes) { const c = g.getAttribute('position').count; points += c; corners += g.index?.count ?? c; }
  const pos = new Float32Array(points * 3), idx = new Uint32Array(corners), uv = withUv ? new Float32Array(points * 2) : undefined, v = new THREE.Vector3();
  let p = 0, k = 0;
  for (const { g, m } of meshes) {
    const a = g.getAttribute('position'), t = uv && g.getAttribute('uv'), index = g.index, at = p, count = index?.count ?? a.count, turned = m.determinant() < 0;
    for (let i = 0; i < a.count; i++, p++) {
      if (i % 4096 === 0 && slice.due()) await slice.rest();
      v.fromBufferAttribute(a, i).applyMatrix4(m).toArray(pos, p * 3);
      if (t) { uv![p * 2] = t.getX(i); uv![p * 2 + 1] = t.getY(i); }
    }
    for (let i = 0; i < count; i++) {
      if (i % 16384 === 0 && slice.due()) await slice.rest();
      idx[k + (turned ? i - i % 3 + 2 - i % 3 : i)] = at + (index ? index.getX(i) : i); // a mirrored part keeps its faces turned the right way
    }
    k += count;
  }
  return { pos, idx, uv };
}

let worker: Worker | undefined, waiting = 0;
const inWorker = (s: Shape) => new Promise<LightShape>((done, fail) => {
  const w = worker ??= new LightWorker();
  w.onmessage = (e: MessageEvent<LightShape>) => done(e.data);
  w.onerror = (e) => fail(new Error(e.message));
  w.postMessage(s, [s.pos.buffer, s.idx.buffer, ...(s.uv ? [s.uv.buffer] : [])]);
});
const endWorker = () => { worker?.terminate(); worker = undefined; }; // its memory grows with the model and is only given back at its end

let queue: Promise<unknown> = Promise.resolve();
// null: none could be made (too big for the memory, or no workers here), so the model is always drawn in full.
export function lightModel(root: THREE.Object3D, withUv: boolean): Promise<THREE.BufferGeometry | null> {
  waiting++;
  const job = queue.then(async () => {
    const s = await inWorker(await joined(root, withUv)), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(s.pos, 3)).setAttribute('normal', new THREE.BufferAttribute(s.nrm, 3));
    if (s.uv) g.setAttribute('uv', new THREE.BufferAttribute(s.uv, 2));
    return s.pos.length ? g : null;
  }).catch((e) => { console.warn('No light copy of this model:', e); endWorker(); return null; }).finally(() => { if (!--waiting) endWorker(); });
  queue = job;
  return job;
}
