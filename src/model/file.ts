// Project files: JSON with a top-level schemaVersion. Bump it on breaking changes and add a migration.
import type { Project, Surface, SurfaceKind, Units } from './types';
import { emptyProject } from './project';
import { createProjector } from './projector';

export const SCHEMA_VERSION = 2;
const NOT_A_PROJECT = 'Not a PJX Sim project file';

export const serializeProject = (p: Project) => JSON.stringify(p);

export function parseProject(text: string): Project {
  let raw: any;
  try { raw = JSON.parse(text); } catch { throw new Error(NOT_A_PROJECT); }
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.surfaces) || !Array.isArray(raw.projectors)) throw new Error(NOT_A_PROJECT);
  const v = raw.schemaVersion ?? 1;
  if (v > SCHEMA_VERSION) throw new Error(`This project was saved by a newer version of PJX Sim (schema ${v}). Update the app to open it.`);
  const p: Project = v === 1 ? fromV1(raw) : raw;
  const base = emptyProject();
  const out = { ...base, ...p, settings: { ...base.settings, ...p.settings } };
  // Effectors became folders: sources not yet inside one move into their effector (same folder as before).
  for (const e of out.effectors) for (const x of [...out.surfaces, ...out.projectors, ...out.seats, ...out.cameras])
    if (e.sourceIds.includes(x.id) && x.parentId === e.parentId) x.parentId = e.id;
  return out;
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
    id: x.id, name: x.name, color: x.color, layerId: p.activeLayerId, position: x.position, pan: x.pan ?? 0, tilt: x.tilt ?? 0, roll: x.roll ?? 0,
    throwRatio: x.throwRatio ?? 1.5, shiftH: x.shiftH ?? 0, shiftV: x.shiftV ?? 0, lumens: x.lumens ?? 10000, resX: x.resX ?? 1920, resY: x.resY ?? 1200,
    brand: 'Custom', model: 'Custom projector', lensName: 'Zoom lens',
    limits: { throwMin: Math.min(x.throwMin ?? 0.3, x.throwRatio ?? 1.5), throwMax: Math.max(x.throwMax ?? 10, x.throwRatio ?? 1.5), shiftHMin: -100, shiftHMax: 100, shiftVMin: -100, shiftVMax: 100 },
  }));
  return p;
}
