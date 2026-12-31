// The projector brands that are a download: only Panasonic's 3D shapes come with the app (Edgar: a small installer). Specs of
// every brand are always in the app, so a project gives the same figures without the download; its projectors are boxes of
// their true size until then. A downloaded brand is kept on this device and works offline.
import { get, keys, set } from 'idb-keyval';
import { signal } from '@preact/signals';
import library from 'virtual:library-files';
import { progress, toast } from '../core/platform';
import { addMeshes, brandOf, loadSizes, meshesIn, onDevice, readWith, type Meshes } from './meshes';
import type { ProjectorModel } from './types';

interface Kept { hash: string; meshes: Meshes }
const KEY = 'brand:';

// The download a model's 3D shape is in, when this device does not have it.
export const missingFor = (m: Pick<ProjectorModel, 'body' | 'lenses'>) => {
  const f = brandOf(m.body?.mesh ?? m.lenses.find((l) => l.shape?.mesh)?.shape?.mesh);
  return f && !onDevice.value.has(f) ? f : undefined;
};
export const megabytes = (f: string) => `${Math.max(1, Math.round(library.files[f].gz / 1e6))} MB`;

export async function loadBrands() {
  await loadSizes();
  const kept = (await keys()).flatMap((k) => (typeof k === 'string' && k.startsWith(KEY) && library.files[k.slice(KEY.length)] ? [k.slice(KEY.length)] : []));
  onDevice.value = new Set([...onDevice.value, ...kept]);
}

async function fetchBrand(f: string, at: (part: number) => void): Promise<Meshes> {
  const { hash, bytes } = library.files[f];
  const r = await fetch(`${library.from || `${import.meta.env.BASE_URL}library/`}${f}-meshes.json?${hash}`);
  if (!r.ok || !r.body) throw new Error(`${r.status}`);
  const parts: Uint8Array<ArrayBuffer>[] = [], from = r.body.getReader();
  for (let n = 0; ;) { const { done, value } = await from.read(); if (done) break; parts.push(value as Uint8Array<ArrayBuffer>); at(Math.min(1, (n += value.length) / bytes)); }
  return JSON.parse(await new Blob(parts).text()).meshes;
}
const keep = (f: string, meshes: Meshes) => set(KEY + f, { hash: library.files[f].hash, meshes } satisfies Kept);

// A brand on this device, read when one of its shapes is first drawn. After an app update that changed it: the new file, or the old one while offline.
readWith(async (f, shipped) => {
  if (!library.files[f]) return shipped(f);
  const kept = await get<Kept>(KEY + f);
  if (kept?.hash === library.files[f].hash) return kept.meshes;
  try { const meshes = await fetchBrand(f, () => {}); await keep(f, meshes).catch(() => {}); return meshes; } catch (e) { if (kept) return kept.meshes; throw e; }
});

export const downloading = signal<ReadonlySet<string>>(new Set());
export async function downloadBrand(f: string, name: string) {
  if (downloading.value.has(f) || onDevice.value.has(f)) return;
  downloading.value = new Set([...downloading.value, f]);
  const bar = progress(`Downloading ${name}…`, 0);
  try {
    const meshes = await fetchBrand(f, (at) => void bar.step(at));
    await keep(f, meshes).catch(() => toast(`${name} is here until you close PJxSim: there is no room to keep it on this device`, 8000));
    await addMeshes(meshes);
    onDevice.value = new Set([...onDevice.value, f]);
    meshesIn.value++; // the boxes become the real shapes
  } catch (e) { console.warn('brand', f, e); toast(navigator.onLine ? `Could not download ${name}. Try again in a moment` : `Downloading ${name} needs internet`, 6000); }
  bar.close();
  downloading.value = new Set([...downloading.value].filter((x) => x !== f));
}
