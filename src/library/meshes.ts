// Simplified projector bodies and lenses, made from manufacturers' public 3D CAD by tools/library/ (our own
// meshes, up to 50,000 triangles a body). Each brand is one file, public/library/<brand>-meshes.json, read the
// first time one of its shapes is asked for: a box of its true size stands in until then, and `meshesIn` says when to draw again.
// Only Panasonic comes with the app; the others are downloads, kept on the device by brands.ts.
// Body meshes: case centre at the origin, lens towards -Z. Lens meshes: origin on the axis at the lens front.
import * as THREE from 'three';
import { signal } from '@preact/signals';
import library from 'virtual:library-files';

// n: [vertices, indices] of a mesh squeezed by tools/library/mesh-pack.mjs; without it p and i are plain int16 and uint16 (i32: uint32)
export interface Packed { q: number; p: string; i: string; i32?: boolean; n?: [number, number] }
const FILES: Record<string, string> = { pana: 'panasonic', barco: 'barco', christie: 'christie', epson: 'epson', digital: 'digital-projection', sony: 'sony', sharp: 'sharp-nec' }; // the first word of a mesh key -> its file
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
// Brands whose shapes this device has: until one is downloaded, its projectors stay boxes and nothing is asked for.
export const onDevice = signal<ReadonlySet<string>>(new Set(['panasonic']));
export const brandOf = (key?: string) => { const f = key && FILES[key.split('-')[0]]; return f && library.files[f] ? f : undefined; }; // the download this shape is in; none when it comes with the app
export type Meshes = Record<string, Packed>;
let read = async (f: string): Promise<Meshes> => {
  const r = await fetch(`${import.meta.env.BASE_URL}library/${f}-meshes.json`);
  return r.ok ? (await r.json()).meshes : {};
};
export const readWith = (fn: (f: string, shipped: typeof read) => Promise<Meshes>) => { const shipped = read; read = (f) => fn(f, shipped); };
let sizes: Record<string, number[]> = {};
export const loadSizes = async () => { sizes = (await import('virtual:library-sizes')).default; }; // once, before anything is drawn
export const sizeOf = (key: string): number[] | undefined => sizes[key];

const files = new Map<string, Promise<void>>(), reading = new Set<string>();
function ask(key: string) {
  const f = FILES[key.split('-')[0]];
  if (!f || packed.has(key) || !onDevice.peek().has(f)) return;
  return readOnce(f, async () => addMeshes(await read(f)));
}
// Reads something the shapes need, the first time it is asked for; `meshesIn` then has them drawn again.
export function readOnce(name: string, load: () => Promise<void>) {
  if (!files.has(name)) { reading.add(name); files.set(name, (async () => {
    try { await load(); } catch (e) { console.warn('library meshes', name, e); } // the boxes still work
    reading.delete(name); meshesIn.value++;
  })()); }
  return files.get(name);
}
export const meshesReading = () => [...reading].map((f) => files.get(f)!); // the files on their way

// Flat-shaded geometry (metres) for a mesh key, or null while its file is read (it starts that). Shared: copy it before changing it.
export function meshGeometry(key: string): THREE.BufferGeometry | null {
  let g = built.get(key);
  if (g) return g;
  const m = packed.get(key);
  if (!m) { void ask(key); return null; }
  const w = m.n ? 4 : 3, q = m.n ? new Int16Array(m.n[0] * w) : new Int16Array(bytes(m.p)); // w: numbers a vertex
  const i = m.n ? new Uint32Array(m.n[1]) : m.i32 ? new Uint32Array(bytes(m.i)) : new Uint16Array(bytes(m.i));
  if (m.n) {
    decoder.decodeVertexBuffer(new Uint8Array(q.buffer), m.n[0], 8, new Uint8Array(bytes(m.p)));
    decoder.decodeIndexBuffer(new Uint8Array(i.buffer), m.n[1], 4, new Uint8Array(bytes(m.i)));
  }
  const pos = new Float32Array(i.length * 3);
  i.forEach((v, k) => { for (let c = 0; c < 3; c++) pos[k * 3 + c] = q[v * w + c] * m.q; });
  g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  built.set(key, g);
  return g;
}
