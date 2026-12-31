// Simplified projector bodies and lenses, made from manufacturers' public 3D CAD by tools/library/ (our own
// meshes, up to 50,000 triangles a body). Each brand is one file, public/library/<brand>-meshes.json, read the
// first time one of its shapes is asked for: a plain case stands in until then, and `meshesIn` says when to draw again.
// Body meshes: case centre at the origin, lens towards -Z. Lens meshes: origin on the axis at the lens front.
import * as THREE from 'three';
import { signal } from '@preact/signals';

// n: [vertices, indices] of a mesh squeezed by tools/library/mesh-pack.mjs; without it p and i are plain int16 and uint16 (i32: uint32)
export interface Packed { q: number; p: string; i: string; i32?: boolean; n?: [number, number] }
const FILES: Record<string, string> = { pana: 'panasonic', barco: 'barco', christie: 'christie', epson: 'epson', digital: 'digital-projection' }; // the first word of a mesh key -> its file
const packed = new Map<string, Packed>();
const built = new Map<string, THREE.BufferGeometry>();

const bytes = (b64: string) => { const s = atob(b64), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a.buffer; };

let decoder: typeof import('meshoptimizer/decoder').MeshoptDecoder;
export async function addMeshes(list: Record<string, Packed>) {
  if (!decoder && Object.values(list).some((m) => m.n)) { const { MeshoptDecoder } = await import('meshoptimizer/decoder'); await MeshoptDecoder.ready; decoder = MeshoptDecoder; }
  for (const [k, v] of Object.entries(list)) packed.set(k, v);
}

// The stored form of these meshes, to put in a share preview. Unknown keys are skipped.
export async function packedMeshes(keys: Set<string>) {
  await Promise.all([...keys].map(ask));
  return Object.fromEntries([...keys].flatMap((k) => { const m = packed.get(k); return m ? [[k, m]] : []; })) as Record<string, Packed>;
}

export const meshesIn = signal(0); // how many brands' files have been read
const files = new Map<string, Promise<void>>(), reading = new Set<string>();
function ask(key: string) {
  const f = FILES[key.split('-')[0]];
  if (!f || packed.has(key)) return;
  if (!files.has(f)) { reading.add(f); files.set(f, (async () => {
    try {
      const r = await fetch(`${import.meta.env.BASE_URL}library/${f}-meshes.json`);
      if (r.ok) await addMeshes((await r.json()).meshes);
    } catch (e) { console.warn('library meshes', f, e); } // the plain case shapes still work
    reading.delete(f); meshesIn.value++;
  })()); }
  return files.get(f);
}
export const meshesReading = () => [...reading].map((f) => files.get(f)!); // the files on their way

// Flat-shaded geometry (metres) for a mesh key, or null while its file is read (it starts that). Shared: copy it before changing it.
export function meshGeometry(key: string): THREE.BufferGeometry | null {
  let g = built.get(key);
  if (g) return g;
  const m = packed.get(key);
  if (!m) { void ask(key); return null; }
  let q = new Int16Array(bytes(m.p)), i = m.n ? new Uint32Array(m.n[1]) : m.i32 ? new Uint32Array(bytes(m.i)) : new Uint16Array(bytes(m.i)), w = 3; // w: numbers a vertex
  if (m.n) {
    const from = q.buffer; w = 4; q = new Int16Array(m.n[0] * w);
    decoder.decodeVertexBuffer(new Uint8Array(q.buffer), m.n[0], 8, new Uint8Array(from));
    decoder.decodeIndexBuffer(new Uint8Array(i.buffer), m.n[1], 4, new Uint8Array(bytes(m.i)));
  }
  const pos = new Float32Array(i.length * 3);
  i.forEach((v, k) => { for (let c = 0; c < 3; c++) pos[k * 3 + c] = q[v * w + c] * m.q; });
  g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  built.set(key, g);
  return g;
}
