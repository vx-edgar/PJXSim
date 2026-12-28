// The OBJ, COLLADA and FBX loaders give every triangle three points of its own. Points that are alike in place, normal and UV
// become one here, as a GLB file has them: a sixth of the points, so far less memory and quicker drawing. The picture stays the same.
import * as THREE from 'three';

const USED = ['position', 'normal', 'uv']; // the rest (colours, skinning) is never drawn

export function weld(g: THREE.BufferGeometry): void {
  if (g.index || Object.keys(g.morphAttributes).length || g.getAttribute('skinIndex')) return;
  for (const k of Object.keys(g.attributes)) if (!USED.includes(k)) g.deleteAttribute(k);
  const attrs = USED.map((k) => g.getAttribute(k)).filter(Boolean) as THREE.BufferAttribute[], n = attrs[0]?.count ?? 0;
  if (n < 36 || attrs.some((a) => !(a.array instanceof Float32Array) || (a as unknown as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute)) return;
  const parts = attrs.map((a) => ({ a, size: a.itemSize, bits: new Uint32Array(a.array.buffer, a.array.byteOffset, a.array.length) }));
  let room = 1024; while (room < n * 1.5) room *= 2;
  const table = new Int32Array(room).fill(-1), first = new Uint32Array(n), index = new Uint32Array(n); // table: hash -> new point; first: new point -> where it was
  let count = 0;
  for (let i = 0; i < n; i++) {
    let h = 0;
    for (const { size, bits } of parts) for (let k = i * size, end = k + size; k < end; k++) { h = Math.imul(h ^ bits[k], 0x9e3779b1); h ^= h >>> 15; }
    for (let at = h & (room - 1); ; at = (at + 1) & (room - 1)) {
      const was = table[at];
      if (was < 0) { table[at] = count; first[count] = i; index[i] = count++; break; }
      if (parts.every(({ size, bits }) => { for (let k = 0; k < size; k++) if (bits[first[was] * size + k] !== bits[i * size + k]) return false; return true; })) { index[i] = was; break; }
    }
  }
  if (count > n * 0.8) return; // hardly any alike
  for (const { a, size } of parts) {
    const out = new Float32Array(count * size), from = a.array as Float32Array;
    for (let i = 0; i < count; i++) for (let k = 0; k < size; k++) out[i * size + k] = from[first[i] * size + k];
    g.setAttribute(USED.find((k) => g.getAttribute(k) === a)!, new THREE.BufferAttribute(out, size, a.normalized));
  }
  g.setIndex(new THREE.BufferAttribute(count > 65_535 ? index : new Uint16Array(index), 1));
}
