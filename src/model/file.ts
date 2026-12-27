// Project files: JSON with a top-level schemaVersion. Bump it on breaking changes and add a migration.
import type { Project, Surface, SurfaceKind, Units } from './types';
import { emptyProject } from './project';
import { createProjector } from './projector';
import { STAGE, stageOf } from './options';
import { effectorOfCopy, untieEnd } from './scene';

export const SCHEMA_VERSION = 4;
const NOT_A_PROJECT = 'Not a PJxSim project file';

export const serializeProject = (p: Project) => JSON.stringify(p);
// The same file in pieces, one for each model or picture, so that a big project is never in memory a second time as one long text.
export const projectBlob = ({ assets, ...p }: Project) => new Blob([JSON.stringify(p).slice(0, -1), ',"assets":{', ...Object.entries(assets).map(([k, a], i) => new Blob([`${i ? ',' : ''}${JSON.stringify(k)}:`, JSON.stringify(a)])), '}}'], { type: 'application/octet-stream' });

export function parseProject(text: string): Project {
  let raw: any;
  try { raw = JSON.parse(text); } catch { throw new Error(NOT_A_PROJECT); }
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.surfaces) || !Array.isArray(raw.projectors)) throw new Error(NOT_A_PROJECT);
  const v = raw.schemaVersion ?? 1;
  if (v > SCHEMA_VERSION) throw new Error(`This project was saved by a newer version of PJxSim (schema ${v}). Update the app to open it.`);
  const p: Project = v === 1 ? fromV1(raw) : raw;
  const base = emptyProject();
  const out = { ...base, ...p, settings: { ...base.settings, ...p.settings } };
  for (const z of out.zones ?? []) if (z.data) z.data.settings = { ...base.settings, ...z.data.settings };
  if (v > 2) return out;
  // Effectors became folders: sources not yet inside one move into their effector (same folder as before).
  for (const e of out.effectors) for (const x of [...out.surfaces, ...out.projectors, ...out.seats, ...out.cameras])
    if (e.sourceIds.includes(x.id) && x.parentId === e.parentId) x.parentId = e.id;
  return v === 2 ? fromV2(out) : out;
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
    id: x.id, name: x.name, color: x.color, position: x.position, pan: x.pan ?? 0, tilt: x.tilt ?? 0, roll: x.roll ?? 0,
    throwRatio: x.throwRatio ?? 1.5, shiftH: x.shiftH ?? 0, shiftV: x.shiftV ?? 0, lumens: x.lumens ?? 10000, resX: x.resX ?? 1920, resY: x.resY ?? 1200,
    brand: 'Custom', model: 'Custom projector', lensName: 'Zoom lens',
    limits: { throwMin: Math.min(x.throwMin ?? 0.3, x.throwRatio ?? 1.5), throwMax: Math.max(x.throwMax ?? 10, x.throwRatio ?? 1.5), shiftHMin: -100, shiftHMax: 100, shiftVMin: -100, shiftVMax: 100 },
  }));
  return p;
}
