// The stored form of a library mesh: q (metres a step), p (vertices) and i (triangles) as base64, squeezed with meshoptimizer
// (n = [vertices, indices]) to about a third. Without n they are plain int16 / uint16 (i32: uint32), as the build scripts write them.
//
// Run: node tools/library/mesh-pack.mjs public/library/<brand>-meshes.json [more.json ...]
// squeezes that file, after adding the meshes of the others ("key=file.json#key" renames one).
import fs from 'fs';
import { pathToFileURL } from 'url';
import { MeshoptEncoder as E } from 'meshoptimizer/encoder';
import { MeshoptDecoder as D } from 'meshoptimizer/decoder';
await Promise.all([E.ready, D.ready]);

const bytes = (s) => new Uint8Array(Buffer.from(s, 'base64')), text = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64');

export function pack(m) {
  if (m.n) return m;
  const p = new Int16Array(bytes(m.p).buffer), i = Uint32Array.from(new (m.i32 ? Uint32Array : Uint16Array)(bytes(m.i).buffer));
  const [to, n] = E.reorderMesh(i, true, true), v = new Int16Array(n * 4); // i follows the new order; 4 numbers a vertex: the encoder wants steps of 4 bytes
  to.forEach((t, k) => { if (t !== 0xffffffff) v.set(p.subarray(k * 3, k * 3 + 3), t * 4); });
  return { q: m.q, n: [n, i.length], p: text(E.encodeVertexBuffer(new Uint8Array(v.buffer), n, 8)), i: text(E.encodeIndexBuffer(new Uint8Array(i.buffer), i.length, 4)) };
}

export function unpack(m) {
  if (!m.n) return m;
  const v = new Int16Array(m.n[0] * 4), i = new Uint32Array(m.n[1]);
  D.decodeVertexBuffer(new Uint8Array(v.buffer), m.n[0], 8, bytes(m.p)); D.decodeIndexBuffer(new Uint8Array(i.buffer), m.n[1], 4, bytes(m.i));
  return { q: m.q, p: text(v.filter((_, k) => k % 4 !== 3)), i: text(i), i32: true };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [file, ...more] = process.argv.slice(2), all = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const m of more) {
    const [to, from] = m.includes('=') ? m.split('=') : ['', m], [f, key] = from.split('#'), add = JSON.parse(fs.readFileSync(f, 'utf8')).meshes;
    Object.assign(all.meshes, key ? { [to]: add[key] } : add);
  }
  for (const [k, m] of Object.entries(all.meshes)) all.meshes[k] = pack(m);
  fs.writeFileSync(file, JSON.stringify(all));
  console.log(Object.keys(all.meshes).length, 'meshes', (fs.statSync(file).size / 1e6).toFixed(2), 'MB');
}
