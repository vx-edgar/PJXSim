// Stands in for src/importers/load.ts in a share preview: opens the models src/share/pack-model.ts packed.
import * as THREE from 'three';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import type { Asset } from '../model/types';
import type { PackedGeo, PackedModel } from '../share/pack-model';
import { bytes } from '../share/payload';

function geometry(p: PackedGeo, line: boolean) {
  let g = new THREE.BufferGeometry(), stride = p.uv ? 20 : 12, v = new Uint8Array(p.n * stride), i = new Uint32Array(p.ni);
  if (p.n) {
    MeshoptDecoder.decodeVertexBuffer(v, p.n, stride, bytes(p.v));
    MeshoptDecoder[line ? 'decodeIndexSequence' : 'decodeIndexBuffer'](new Uint8Array(i.buffer), p.ni, 4, bytes(p.i));
  }
  const u16 = new Uint16Array(v.buffer), i8 = new Int8Array(v.buffer), f32 = new Float32Array(v.buffer);
  const pos = new Float32Array(p.n * 3), nrm = new Float32Array(p.n * 3), uv = new Float32Array(p.uv ? p.n * 2 : 0);
  for (let q = 0; q < p.n; q++) {
    const at = q * stride, l = Math.hypot(i8[at + 6], i8[at + 7], i8[at + 8]) || 1;
    for (let k = 0; k < 3; k++) {
      const s = u16[at / 2 + k] / 65535;
      pos[q * 3 + k] = p.box[k] * (1 - s) + p.box[k + 3] * s; nrm[q * 3 + k] = i8[at + 6 + k] / l;
    }
    if (p.uv) { uv[q * 2] = f32[at / 4 + 3]; uv[q * 2 + 1] = f32[at / 4 + 4]; }
  }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)).setIndex(new THREE.BufferAttribute(i, 1));
  if (p.uv) g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (p.flat) { g = g.toNonIndexed(); g.computeVertexNormals(); } else if (!line) g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  g.userData.facing = p.facing;
  return g;
}

const LINES: Record<string, typeof THREE.Line> = { LineSegments: THREE.LineSegments, LineLoop: THREE.LineLoop };
export async function parseEmbedded(a: Asset): Promise<THREE.Object3D> {
  await MeshoptDecoder.ready;
  const d = JSON.parse(a.data as string) as PackedModel, root = new THREE.Group(), lines = new Set(d.items.filter((x) => x.line).map((x) => x.g));
  const geos = d.geos.map((g, i) => geometry(g, lines.has(i)));
  for (const x of d.items) {
    const o = x.line ? new (LINES[x.line.type] ?? THREE.Line)(geos[x.g], new THREE.LineBasicMaterial({ color: x.line.color })) : new THREE.Mesh(geos[x.g]);
    o.name = x.name; o.matrixAutoUpdate = false; o.matrix.fromArray(x.m);
    root.add(o);
  }
  return root;
}
