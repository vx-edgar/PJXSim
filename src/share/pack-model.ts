// An imported model as a share preview needs it: only the shapes of the parts on stage, packed tight. Materials, pictures and
// other parts stay out: the stage shows a model in the projectors' light only. src/viewer/load.ts opens it.
import * as THREE from 'three';
import { MeshoptEncoder } from 'meshoptimizer/encoder';
import type { Asset, Project } from '../model/types';
import { partName } from '../importers/helper';
import { parseEmbedded } from '../importers/load';

export interface PackedGeo { box: number[]; n: number; v: string; uv: boolean; flat: boolean; ni: number; i: string; facing: number[] } // v: per point 3 × 16-bit place in the box, 3 × 8-bit normal, then UV; flat: the normals are the triangles' own, so they stay out
export interface PackedItem { g: number; m: number[]; name: string; line?: { type: string; color: number } }
export interface PackedModel { geos: PackedGeo[]; items: PackedItem[] }
interface Welded { box: number[]; stride: number; data: Uint8Array; index: Uint32Array; uv: boolean; flat: boolean; facing: number[]; line: boolean }

const text = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };

// Every corner's normal is its triangle's own (SketchUp, OBJ without normals): leaving them out lets the triangles share points.
function isFlat(g: THREE.BufferGeometry): boolean {
  const pos = g.getAttribute('position') as THREE.BufferAttribute, nrm = g.getAttribute('normal') as THREE.BufferAttribute, ix = g.index, count = ix ? ix.count : pos.count;
  const t = new THREE.Triangle(), n = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i + 2 < count; i += 3) {
    const at = [0, 1, 2].map((k) => (ix ? ix.getX(i + k) : i + k));
    t.setFromAttributeAndIndices(pos, at[0], at[1], at[2]).getNormal(n);
    if (n.lengthSq() && at.some((q) => c.fromBufferAttribute(nrm, q).normalize().dot(n) < 0.9999)) return false;
  }
  return true;
}

// Points that are alike once rounded become one.
function weld(g: THREE.BufferGeometry, keepUv: boolean, line: boolean): Welded {
  const pos = g.getAttribute('position'), nrm = line ? undefined : g.getAttribute('normal'), uvs = keepUv && !line ? g.getAttribute('uv') : undefined;
  const b = new THREE.Box3().setFromBufferAttribute(pos as THREE.BufferAttribute), lo = b.min.toArray(), size = b.getSize(new THREE.Vector3()).toArray();
  const stride = uvs ? 20 : 12, words = stride / 4, all = new Uint8Array(pos.count * stride), u16 = new Uint16Array(all.buffer), i8 = new Int8Array(all.buffer), f32 = new Float32Array(all.buffer), u32 = new Uint32Array(all.buffer);
  const flat = !!nrm && isFlat(g), facing = [0, 0, 0], to = new Uint32Array(pos.count), n = new THREE.Vector3();
  let bits = 1; while (bits < pos.count * 2) bits *= 2;
  const table = new Int32Array(bits).fill(-1);
  let kept = 0;
  for (let p = 0; p < pos.count; p++) {
    const at = kept * words;
    u32.fill(0, at, at + words);
    for (let k = 0; k < 3; k++) u16[at * 2 + k] = size[k] ? Math.round((pos.getComponent(p, k) - lo[k]) / size[k] * 65535) : 0;
    if (nrm) {
      n.fromBufferAttribute(nrm as THREE.BufferAttribute, p); for (let k = 0; k < 3; k++) facing[k] += n.getComponent(k);
      n.normalize(); if (!flat) for (let k = 0; k < 3; k++) i8[at * 4 + 6 + k] = Math.round(n.getComponent(k) * 127);
    }
    if (uvs) { f32[at + 3] = uvs.getX(p); f32[at + 4] = uvs.getY(p); }
    let h = 0; for (let w = 0; w < words; w++) { h = Math.imul(h ^ u32[at + w], 0x9e3779b1); h ^= h >>> 15; }
    for (h &= bits - 1; ; h = (h + 1) & (bits - 1)) {
      const q = table[h];
      if (q < 0) { table[h] = kept; to[p] = kept++; break; }
      let same = true; for (let w = 0; w < words && same; w++) same = u32[q * words + w] === u32[at + w];
      if (same) { to[p] = q; break; }
    }
  }
  const src = g.index, count = src ? src.count : pos.count, index = new Uint32Array(count);
  for (let i = 0; i < count; i++) index[i] = to[src ? src.getX(i) : i];
  let out = index;
  if (!line) { // triangles that rounding closed
    let w = 0;
    for (let i = 0; i + 2 < count; i += 3) { const [x, y, z] = [index[i], index[i + 1], index[i + 2]]; if (x !== y && y !== z && x !== z) { index[w++] = x; index[w++] = y; index[w++] = z; } }
    out = index.slice(0, w);
  }
  return { box: [...lo, ...b.max.toArray()], stride, data: all.slice(0, kept * stride), index: out, uv: !!uvs, flat, facing, line };
}

function encode(w: Welded, index: Uint32Array): PackedGeo {
  const base = { box: w.box, uv: w.uv, flat: w.flat, facing: w.facing };
  if (!index.length) return { ...base, n: 0, v: '', ni: 0, i: '' };
  const own = index.slice(), [to, n] = MeshoptEncoder.reorderMesh(own, false, true), v = new Uint8Array(n * w.stride); // own is renumbered in place; the triangles keep their order, which see-through Wireframe shows
  for (let q = 0; q < to.length; q++) if (to[q] !== 0xffffffff) v.set(w.data.subarray(q * w.stride, (q + 1) * w.stride), to[q] * w.stride);
  const ib = new Uint8Array(own.buffer);
  return { ...base, n, v: text(MeshoptEncoder.encodeVertexBuffer(v, n, w.stride)), ni: own.length, i: text(w.line ? MeshoptEncoder.encodeIndexSequence(ib, own.length, 4) : MeshoptEncoder.encodeIndexBuffer(ib, own.length, 4)) };
}

interface Model { asset: Asset; welded: Welded[]; items: PackedItem[] }
function collect(root: THREE.Object3D, asset: Asset, parts: Set<string> | null, content: boolean): Model {
  const welded: Welded[] = [], items: PackedItem[] = [], at = new Map<string, number>(), turned = /^(gl(b|tf)|skp)$/.test(asset.format.toLowerCase());
  root.updateMatrixWorld(true);
  root.traverseVisible((o) => {
    const m = o as THREE.Mesh, line = (o as THREE.Line).isLine === true;
    if (!m.isMesh && !line) return;
    const name = partName(o);
    if (!line && parts && !parts.has(name)) return;
    const g = m.geometry; if (!g.getAttribute('position')?.count) return;
    if (!line && !g.getAttribute('normal')) g.computeVertexNormals();
    const mats = [m.material].flat() as THREE.MeshStandardMaterial[], uv = content && !(asset.format.toLowerCase() === 'skp' && !mats.some((x) => x.map)); // as hasUv in src/scene/sync.ts
    const key = `${g.uuid}/${uv}`;
    if (!at.has(key)) { at.set(key, welded.length); welded.push(weld(g, uv, line)); }
    items.push({ g: at.get(key)!, m: o.matrixWorld.toArray(), name, ...(line ? { line: { type: o.type, color: mats[0].color?.getHex() ?? 0 } } : {}) });
  });
  return { asset: { format: turned ? 'glb' : 'obj', fileName: asset.fileName, data: '' }, welded, items }; // format: only which way up its UVs are
}

// Every imported model the project shows, packed. Over `room` (characters in the file) shapes lose their smallest details until they fit.
export async function packModels(p: Project, room: number, original: Project['assets']): Promise<{ assets: Project['assets']; thinned: boolean }> {
  await MeshoptEncoder.ready;
  const models = new Map<string, Model>();
  for (const id of new Set(p.surfaces.flatMap((s) => (s.model ? [s.model.assetId] : [])))) {
    const on = p.surfaces.filter((s) => s.model?.assetId === id), a = original[id];
    if (!a) continue;
    models.set(id, collect(await parseEmbedded(a), a, on.every((s) => s.model!.part) ? new Set(on.map((s) => s.model!.part!)) : null, on.some((s) => s.image || s.video || s.pattern)));
  }
  const pack = (shrink: (w: Welded) => Uint32Array) => Object.fromEntries([...models].map(([id, m]) => [id, { ...m.asset, data: JSON.stringify({ geos: m.welded.map((w) => encode(w, shrink(w))), items: m.items } satisfies PackedModel) }]));
  const size = (a: Project['assets']) => Object.values(a).reduce((n, x) => n + (x.data as string).length, 0);
  let assets = pack((w) => w.index);
  if (size(assets) <= room) return { assets, thinned: false };
  const { MeshoptSimplifier } = await import('meshoptimizer/simplifier');
  await MeshoptSimplifier.ready;
  for (let part = 1, n = 0; n < 5 && size(assets) > room; n++) {
    part *= room / size(assets) * 0.9;
    assets = pack((w) => {
      if (w.line || w.index.length < 300) return w.index;
      const u16 = new Uint16Array(w.data.buffer), pos = new Float32Array(w.data.length / w.stride * 3), step = w.stride / 2;
      for (let q = 0; q < pos.length / 3; q++) for (let k = 0; k < 3; k++) pos[q * 3 + k] = u16[q * step + k] / 65535 * (w.box[k + 3] - w.box[k]);
      return MeshoptSimplifier.simplify(w.index, pos, 3, Math.floor(w.index.length * part / 3) * 3, 0.02, ['Permissive'])[0]; // never further off than 2% of the part's size
    });
  }
  return { assets, thinned: true };
}
