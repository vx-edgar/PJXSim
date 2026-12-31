// Simplified projector bodies and lenses, made from manufacturers' public 3D CAD by tools/library/ (our own
// low-poly meshes, about 8,000 triangles a body). Each brand is one file, public/library/<brand>-meshes.json, read the
// first time one of its shapes is asked for: a box of its true size stands in until then, and `meshesIn` says when to draw again.
// Only Panasonic comes with the app; the others are downloads, kept on the device by brands.ts.
// Body meshes: case centre at the origin, lens towards -Z. Lens meshes: origin on the axis at the lens front.
import * as THREE from 'three';
import { signal } from '@preact/signals';
import library from 'virtual:library-files';

export interface Packed { q: number; p: string; i: string; i32?: boolean }
const FILES: Record<string, string> = { pana: 'panasonic', barco: 'barco', christie: 'christie', epson: 'epson', digital: 'digital-projection', sony: 'sony', sharp: 'sharp-nec' }; // the first word of a mesh key -> its file
const packed = new Map<string, Packed>();
const built = new Map<string, THREE.BufferGeometry>();

const bytes = (b64: string) => { const s = atob(b64), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a.buffer; };

export function addMeshes(list: Record<string, Packed>) { for (const [k, v] of Object.entries(list)) packed.set(k, v); }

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
  if (!files.has(f)) { reading.add(f); files.set(f, (async () => {
    try { addMeshes(await read(f)); } catch (e) { console.warn('library meshes', f, e); } // the boxes still work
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
  const q = new Int16Array(bytes(m.p)), ib = bytes(m.i);
  g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(Float32Array.from(q, (v) => v * m.q), 3));
  g.setIndex(new THREE.BufferAttribute(m.i32 ? new Uint32Array(ib) : new Uint16Array(ib), 1));
  g = g.toNonIndexed();
  built.set(key, g);
  return g;
}
