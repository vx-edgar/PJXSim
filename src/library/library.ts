// Built-in projector library (public spec sheets, Panasonic first) plus the user's own models in IndexedDB.
import { get, set } from 'idb-keyval';
import { insideShift } from '../model/shift';
import { missingFor } from './brands';
import type { LensSpec, ProjectorModel } from './types';
import { glassOf, useGlass } from '../model/focus';
import { useImageLimits } from '../model/frustum';
import { chipPart, limitsFor } from '../model/output';
import type { Projector } from '../model/types';

let BUILT_IN: ProjectorModel[] = [];
// Each brand's data is its own chunk, loaded once at start-up before the UI shows (its 3D shapes come later: meshes.ts).
// In the order the Library lists them; a brand with no file yet is left out.
const BRANDS = ['panasonic', 'barco', 'christie', 'epson', 'digital-projection', 'sony', 'sharp-nec'];
const DATA = import.meta.glob<ProjectorModel[]>(['./data/panasonic.json', './data/barco.json', './data/christie.json', './data/epson.json', './data/digital-projection.json', './data/sony.json', './data/sharp-nec.json'], { import: 'default' });
export async function loadLibrary() {
  BUILT_IN = (await Promise.all(BRANDS.map((b) => DATA[`./data/${b}.json`]?.() ?? []))).flat();
}
const KEY = 'customModels';
let custom: ProjectorModel[] = [];

export const allModels = (): ProjectorModel[] => [...BUILT_IN, ...custom];
export const onDeviceModels = () => allModels().filter((m) => !missingFor(m)); // what the lists offer: a brand that is not downloaded has one line instead

export function searchModels(q: string, f: { brand?: string; minLumens?: number; minResX?: number } = {}) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return allModels().filter((m) => {
    const text = `${m.brand} ${m.model} ${m.series ?? ''} ${m.lenses.map((l) => l.name).join(' ')}`.toLowerCase().replace(/[-\s]/g, '');
    return words.every((w) => text.includes(w.replace(/-/g, '')))
      && (!f.brand || m.brand === f.brand) && m.lumens >= (f.minLumens ?? 0) && m.resX >= (f.minResX ?? 0);
  });
}

export const brands = () => [...new Set(allModels().map((m) => m.brand))];
export const findModel = (id: string | null) => allModels().find((m) => m.id === id);
useGlass((p) => { const m = findModel(p.ref.modelId); return glassOf(p, m, m?.lenses.find((l) => l.id === p.ref.lensId)); });
// The maker's smallest and largest image (diagonal, m) for a projector's model and lens; none for a custom lens.
export function imageLimits(p: Pick<Projector, 'ref' | 'resX' | 'resY'>): [number, number] | undefined {
  const m = findModel(p.ref.modelId), d = m?.lenses.find((l) => l.id === p.ref.lensId)?.imageDiag;
  if (!m || !d) return undefined;
  const { w, h } = chipPart(p, m), k = Math.hypot(w * m.resX, h * m.resY) / Math.hypot(m.resX, m.resY); // the sheet's sizes are for the whole chip
  return [d[0] * k, d[1] * k];
}
useImageLimits(imageLimits);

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
  if (!Array.isArray(list) || !list.every((m) => m && typeof m.model === 'string' && Array.isArray(m.lenses))) throw new Error('Not a PJxSim projector list');
  for (const m of list) await saveCustomModel(m);
  return list.length;
}

// Library lenses that can do this throw ratio and shift: the same projector first, then the same brand, then others.
export function suggestLenses(p: { throwRatio: number; shiftH: number; shiftV: number; brand: string; resX?: number; resY?: number; ref: { modelId: string | null } }, models = onDeviceModels(), max = 6) {
  const fits = (m: ProjectorModel, lens: LensSpec) => {
    const l = p.resX && p.resY && m.id === p.ref.modelId ? limitsFor(lens, chipPart({ resX: p.resX, resY: p.resY }, m)) : lens;
    return p.throwRatio >= l.throwMin - 1e-9 && p.throwRatio <= l.throwMax + 1e-9 && insideShift(l, p.shiftH, p.shiftV);
  };
  const rank = (m: ProjectorModel) => (m.id === p.ref.modelId ? 0 : m.brand === p.brand ? 1 : 2);
  return models.flatMap((m) => m.lenses.filter((l) => fits(m, l)).map((lens) => ({ model: m, lens })))
    .sort((a, b) => rank(a.model) - rank(b.model) || (a.lens.throwMax - a.lens.throwMin) - (b.lens.throwMax - b.lens.throwMin))
    .slice(0, max);
}

// Lenses in the order every list shows them: shortest throw first. The model's own order stays, its first lens is the one a new projector gets.
export const byThrow = (lenses: LensSpec[]) => [...lenses].sort((a, b) => a.throwMin - b.throwMin || a.throwMax - b.throwMax);
export const throwText = (l: LensSpec) => (l.throwMin === l.throwMax ? `${l.throwMin}` : `${l.throwMin}–${l.throwMax}`);
