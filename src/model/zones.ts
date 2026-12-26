// Zones: projects inside the project (Edgar). Each has its own scene, options, views and settings; the swap is in options.ts.
import type { Project, ZoneData } from './types';
import { newId } from '../core/ids';
import { inZone, stageOf, zoneData } from './options';
import { createLayer } from './project';

export const switchZone = (d: Project, id: string) => { Object.assign(d, inZone(d, id)); };

// A new zone, open at once. empty: nothing in it; model: the venue as it stands here, without its projectors, cameras and measurements; copy: everything.
// The first one makes what is there a zone too.
export function addZone(d: Project, name: string, from: 'empty' | 'model' | 'copy') {
  if (!d.zones) { d.activeZoneId = newId('zone'); d.zones = [{ id: d.activeZoneId, name: 'Zone 1' }]; d.schemaVersion = 4; }
  let data: ZoneData = structuredClone(zoneData(d));
  if (from === 'copy') {
    for (const l of data.layers) { const id = newId('lay'); if (l.id === data.activeLayerId) data.activeLayerId = id; l.id = id; } // ids of options are never shared (options.ts)
  } else {
    const layer = createLayer('Option A'), stage = stageOf(from === 'model' ? { ...data, projectors: [], cameras: [], measurements: [] } : undefined), { title: _, overview: __, assessment: ___, ...text } = data.report?.text ?? {};
    const left = new Set([...stage.surfaces, ...stage.seats, ...stage.nodes, ...stage.instances, ...stage.effectors].map((x) => x.id));
    for (const e of stage.effectors) e.sourceIds = e.sourceIds.filter((id) => left.has(id));
    stage.effectors = stage.effectors.filter((e) => e.sourceIds.length || stage.nodes.some((n) => n.parentId === e.id));
    data = { ...stage, layers: [layer], activeLayerId: layer.id, views: [], settings: { ...data.settings, acuitySeatId: null }, ...(from === 'model' && data.viewLayers && { viewLayers: data.viewLayers }), ...(data.report && { report: { ...data.report, text } }) };
  }
  const id = newId('zone');
  d.zones.push({ id, name, data });
  switchZone(d, id);
}

export function deleteZone(d: Project, id: string) {
  if (!d.zones || d.zones.length < 2) return;
  if (id === d.activeZoneId) { const i = d.zones.findIndex((z) => z.id === id); switchZone(d, (d.zones[i - 1] ?? d.zones[i + 1]).id); }
  d.zones = d.zones.filter((z) => z.id !== id);
}
