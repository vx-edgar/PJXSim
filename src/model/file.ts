// Project files: JSON with a top-level schemaVersion. Bump it on breaking changes and add a migration.
import type { Asset, Project, Settings, Surface, SurfaceKind, Units } from './types';
import { emptyProject } from './project';
import { createProjector } from './projector';
import { STAGE, stageOf } from './options';
import { effectorOfCopy, untieEnd } from './scene';

export const SCHEMA_VERSION = 4;
const NOT_A_PROJECT = 'Not a PJxSim project file';

export const serializeProject = (p: Project) => JSON.stringify(p);

const MODEL = /^(obj|glb|gltf|dae|fbx|skp)$/i, STEP = 2 ** 22; // characters turned at a time; a multiple of 4
export const isModel = (a: Asset) => MODEL.test(a.format);
export function fromBase64(b64: string): Uint8Array<ArrayBuffer> {
  const bin = atob(b64), out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
// A model kept as text, by a version up to 1.5: its own bytes. What can't be read stays as it is, and says so when it is drawn.
export function lighten(a: Asset): Asset {
  if (typeof a.data !== 'string' || !a.data || !isModel(a)) return a;
  const parts: Uint8Array<ArrayBuffer>[] = [];
  try { for (let i = 0; i < a.data.length; i += STEP) parts.push(fromBase64(a.data.slice(i, i + STEP))); } catch { return a; }
  return { ...a, data: rawBlob(parts) };
}
const RAW = 'application/octet-stream';
export const rawBlob = (parts: BlobPart[]) => new Blob(parts, { type: RAW });

// The project file. Without models it is JSON, which every version opens. With models it is a package: a line that says so with the length
// of the JSON, the JSON, then each model's own bytes in the same order ({ bytes: length } stands in its place). Nothing is copied to make it.
const HEAD = /^PJxSim package (\d+) (\d+)\n/;
export function projectBlob(p: Project): Blob {
  const models = Object.values(p.assets).map((a) => a.data).filter((d): d is Blob => d instanceof Blob);
  if (!models.length) return new Blob([serializeProject(p)], { type: RAW });
  const json = new Blob([JSON.stringify({ ...p, assets: Object.fromEntries(Object.entries(p.assets).map(([k, a]) => [k, a.data instanceof Blob ? { ...a, data: { bytes: a.data.size } } : a])) })]);
  return new Blob([`PJxSim package 1 ${json.size}\n`, json, ...models], { type: RAW });
}
export async function readProject(file: Blob): Promise<Project> {
  const head = HEAD.exec(await file.slice(0, 64).text());
  if (!head) {
    const p = parseProject(await file.text());
    for (const k of Object.keys(p.assets)) p.assets[k] = lighten(p.assets[k]);
    return p;
  }
  if (+head[1] > 1) throw new Error('This project was saved by a newer version of PJxSim. Update the app to open it.');
  let at = head[0].length + +head[2];
  const p = parseProject(await file.slice(head[0].length, at).text());
  for (const a of Object.values(p.assets)) {
    const bytes: unknown = (a.data as unknown as { bytes?: number })?.bytes;
    if (bytes === undefined) continue;
    if (!Number.isSafeInteger(bytes) || (bytes as number) < 0 || at + (bytes as number) > file.size) throw new Error(`This project file is not complete: ${a.fileName} is missing. Copy or download it again`);
    a.data = rawBlob([await file.slice(at, at += bytes as number).arrayBuffer()]); // a copy: the file itself may be moved or saved over
  }
  return p;
}
// As one text with the models in it, for the Claude connector.
export async function projectText(p: Project): Promise<string> {
  const assets: Project['assets'] = {};
  for (const [k, a] of Object.entries(p.assets)) assets[k] = a.data instanceof Blob ? { ...a, data: toBase64(new Uint8Array(await a.data.arrayBuffer())) } : a;
  return serializeProject({ ...p, assets });
}
function toBase64(bytes: Uint8Array) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export function parseProject(text: string): Project {
  let raw: any;
  try { raw = JSON.parse(text); } catch { throw new Error(NOT_A_PROJECT); }
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.surfaces) || !Array.isArray(raw.projectors)) throw new Error(NOT_A_PROJECT);
  const v = raw.schemaVersion ?? 1;
  if (v > SCHEMA_VERSION) throw new Error(`This project was saved by a newer version of PJxSim (schema ${v}). Update the app to open it.`);
  const p: Project = v === 1 ? fromV1(raw) : raw;
  const base = emptyProject();
  const out = { ...base, ...p, settings: withRanges({ ...base.settings, ...p.settings }) };
  for (const z of out.zones ?? []) if (z.data) z.data.settings = withRanges({ ...base.settings, ...z.data.settings });
  if (v > 2) return out;
  // Effectors became folders: sources not yet inside one move into their effector (same folder as before).
  for (const e of out.effectors) for (const x of [...out.surfaces, ...out.projectors, ...out.seats, ...out.cameras])
    if (e.sourceIds.includes(x.id) && x.parentId === e.parentId) x.parentId = e.id;
  return v === 2 ? fromV2(out) : out;
}

// Up to 1.8.2 lux and nits shared one scale, and mm and px/m another, and both fitted themselves to the scene. One the person had typed stays with its unit; any other becomes the set maximum.
function withRanges({ autoRange, ...s }: Settings & { autoRange?: boolean }): Settings {
  const { pixels, brightness, contrast, density } = s.ranges, out = { ...emptyProject().settings.ranges };
  if (contrast && density) return s;
  const typed = (r: [number, number] | undefined, was: string) => autoRange === false && r && r.join() !== was; // was: the default of then
  const nits = s.brightnessUnit === 'nits', perM = s.pixelUnit === 'px/m';
  if (typed(brightness, nits ? '0,500' : '0,1500')) out.brightness = nits ? [brightness[0] * Math.PI, brightness[1] * Math.PI] : brightness;
  if (typed(pixels, perM ? '0,1000' : '0,6')) out[perM ? 'density' : 'pixels'] = pixels;
  return { ...s, ranges: out };
}

// Schema 2: one stage for all options, where a surface, projector or component copy could be on a single one (layerId).
// Every option gets its own copy of what it showed.
function fromV2(p: Project): Project {
  const stage = (id: string) => {
    const all = structuredClone(stageOf(p)), out = stageOf(), ids = new Set<string>();
    for (const k of STAGE) for (const { layerId, ...x } of all[k] as { id: string; layerId?: string }[]) if (!layerId || layerId === id) { (out[k] as { id: string }[]).push(x); ids.add(x.id); }
    for (const e of out.effectors) e.sourceIds = e.sourceIds.filter((s) => ids.has(s));
    for (const m of out.measurements) for (const k of ['aAt', 'bAt'] as const) if (m[k] && !ids.has(effectorOfCopy(m[k].id) ?? m[k].id)) untieEnd(p, m, k); // what it measures is on another option
    return out;
  };
  return { ...p, ...stage(p.activeLayerId), schemaVersion: 3, layers: p.layers.map((l) => (l.id === p.activeLayerId ? l : { ...l, stage: stage(l.id) })) };
}

// Schema 1 (first build): flat projector list, surface sizes as top-level fields.
const V1_PARAMS: Record<string, string[]> = { wall: ['width', 'height'], box: ['width', 'height', 'depth'], column: ['radius', 'height'], curved: ['radius', 'angle', 'height'] };

function fromV1(raw: any): Project {
  const p = emptyProject();
  p.name = raw.name ?? 'Untitled';
  p.settings.efficiency = raw.settings?.efficiency ?? 1;
  p.sprinkles = raw.sprinkles ?? {};
  p.surfaces = raw.surfaces.map((s: any): Surface => {
    const kind = (s.type in V1_PARAMS || s.type === 'model' ? s.type : 'wall') as SurfaceKind;
    const params: Record<string, number> = {};
    for (const k of V1_PARAMS[kind] ?? []) if (typeof s[k] === 'number') params[k === 'angle' ? 'angleDeg' : k] = s[k];
    const out: Surface = { id: s.id, name: s.name ?? kind, kind, visible: true, position: s.position ?? [0, 0, 0], rotation: s.rotation ?? [0, 0, 0], params };
    if (kind === 'model' && s.model) {
      p.assets[s.id] = { format: s.model.format, fileName: s.model.fileName, data: s.model.data };
      out.model = { assetId: s.id, units: (s.units ?? 'm') as Units, upAxis: 'y' };
    }
    return out;
  });
  p.projectors = raw.projectors.map((x: any) => createProjector({
    id: x.id, name: x.name, color: x.color, bodyColor: x.color, position: x.position, pan: x.pan ?? 0, tilt: x.tilt ?? 0, roll: x.roll ?? 0,
    throwRatio: x.throwRatio ?? 1.5, shiftH: x.shiftH ?? 0, shiftV: x.shiftV ?? 0, lumens: x.lumens ?? 10000, resX: x.resX ?? 1920, resY: x.resY ?? 1200,
    brand: 'Custom', model: 'Custom projector', lensName: 'Zoom lens',
    limits: { throwMin: Math.min(x.throwMin ?? 0.3, x.throwRatio ?? 1.5), throwMax: Math.max(x.throwMax ?? 10, x.throwRatio ?? 1.5), shiftHMin: -100, shiftHMax: 100, shiftVMin: -100, shiftVMax: 100 },
  }));
  return p;
}
