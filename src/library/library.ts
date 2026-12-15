// Built-in projector library (public spec sheets, Panasonic first) plus the user's own models in IndexedDB.
import { get, set } from 'idb-keyval';
import type { ProjectorModel } from './types';
import panasonic from './data/panasonic.json';
import other from './data/other.json';

const BUILT_IN = [...panasonic, ...other] as ProjectorModel[];
const KEY = 'customModels';
let custom: ProjectorModel[] = [];

export const allModels = (): ProjectorModel[] => [...BUILT_IN, ...custom];

export function searchModels(q: string, f: { brand?: string; minLumens?: number; minResX?: number } = {}) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return allModels().filter((m) => {
    const text = `${m.brand} ${m.model} ${m.lenses.map((l) => l.name).join(' ')}`.toLowerCase().replace(/[-\s]/g, '');
    return words.every((w) => text.includes(w.replace(/-/g, '')))
      && (!f.brand || m.brand === f.brand) && m.lumens >= (f.minLumens ?? 0) && m.resX >= (f.minResX ?? 0);
  });
}

export const brands = () => [...new Set(allModels().map((m) => m.brand))];
export const findModel = (id: string | null) => allModels().find((m) => m.id === id);

export async function loadCustomModels() {
  custom = (await get(KEY)) ?? [];
  return custom;
}
export async function saveCustomModel(m: ProjectorModel) {
  await loadCustomModels();
  custom = [...custom.filter((x) => x.id !== m.id), { ...m, custom: true }];
  await set(KEY, custom);
}
export async function deleteCustomModel(id: string) {
  custom = custom.filter((x) => x.id !== id);
  await set(KEY, custom);
}
export const exportCustomModels = async () => JSON.stringify(await loadCustomModels(), null, 1);
export async function importCustomModels(json: string): Promise<number> {
  const list = JSON.parse(json);
  if (!Array.isArray(list) || !list.every((m) => m && typeof m.model === 'string' && Array.isArray(m.lenses))) throw new Error('Not a PJX Sim projector list');
  for (const m of list) await saveCustomModel(m);
  return list.length;
}
