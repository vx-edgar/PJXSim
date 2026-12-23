// Simplified projector bodies and lenses, made from manufacturers' public 3D CAD by tools/library/ (our own
// low-poly meshes, about 8,000 triangles a body). Loaded once at start from public/library/<brand>-meshes.json.
// Body meshes: case centre at the origin, lens towards -Z. Lens meshes: origin on the axis at the lens front.
import * as THREE from 'three';

export interface Packed { q: number; p: string; i: string; i32?: boolean }
const packed = new Map<string, Packed>();
const built = new Map<string, THREE.BufferGeometry>();

const bytes = (b64: string) => { const s = atob(b64), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a.buffer; };

export function addMeshes(list: Record<string, Packed>) { for (const [k, v] of Object.entries(list)) packed.set(k, v); }

// The stored form of these meshes, to put in a share preview. Unknown keys are skipped.
export const packedMeshes = (keys: Iterable<string>) => Object.fromEntries([...keys].flatMap((k) => { const m = packed.get(k); return m ? [[k, m]] : []; })) as Record<string, Packed>;

export async function loadMeshes(files = ['panasonic']) {
  await Promise.all(files.map(async (f) => {
    try {
      const r = await fetch(`${import.meta.env.BASE_URL}library/${f}-meshes.json`);
      if (r.ok) addMeshes((await r.json()).meshes);
    } catch (e) { console.warn('library meshes', f, e); } // the plain case shapes still work
  }));
}

// Flat-shaded geometry (metres) for a mesh key, or null when it isn't loaded. Shared: copy it before changing it.
export function meshGeometry(key: string): THREE.BufferGeometry | null {
  let g = built.get(key);
  if (g) return g;
  const m = packed.get(key);
  if (!m) return null;
  const q = new Int16Array(bytes(m.p)), ib = bytes(m.i);
  g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(Float32Array.from(q, (v) => v * m.q), 3));
  g.setIndex(new THREE.BufferAttribute(m.i32 ? new Uint32Array(ib) : new Uint16Array(ib), 1));
  g = g.toNonIndexed();
  built.set(key, g);
  return g;
}
