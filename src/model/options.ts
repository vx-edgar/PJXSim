// Design options: each holds a whole stage of its own. The project's own lists are the active option's; the others wait in
// `layers[].stage`, so everything that reads the project sees one option only. The same item may have the same id in several
// options (a duplicated option): they never meet.
import type { Project, Stage, ZoneData } from './types';

export const STAGE = ['surfaces', 'projectors', 'seats', 'cameras', 'measurements', 'nodes', 'effectors', 'instances'] as const;
export const stageOf = (x?: Partial<Stage>) => Object.fromEntries(STAGE.map((k) => [k, x?.[k] ?? []])) as unknown as Stage;
// Every option's items, in every zone.
export const everyStage = (p: Project): Stage[] => [p, ...(p.zones ?? []).flatMap((z) => z.data ?? [])].flatMap((x) => [x, ...x.layers.flatMap((l) => l.stage ?? [])]);

// Zones work the same way, one level up: the project's own fields are the open zone's, the others wait in `zones[].data`.
const OF_ZONE = [...STAGE, 'layers', 'activeLayerId', 'views', 'defaultViewId', 'viewLayers', 'activeViewLayerId', 'settings', 'report'] as const;
export const zoneData = (x: ZoneData) => Object.fromEntries(OF_ZONE.map((k) => [k, x[k]])) as unknown as ZoneData; // what a zone doesn't have is there as undefined, so it replaces the last zone's
export function inZone(p: Project, id?: string): Project {
  const to = p.zones?.find((z) => z.id === id);
  if (!to?.data || id === p.activeZoneId) return p;
  return { ...p, ...zoneData(to.data), activeZoneId: id, zones: p.zones!.map((z) => (z === to ? { id: z.id, name: z.name } : z.id === p.activeZoneId ? { ...z, data: zoneData(p) } : z)) };
}
// The options of every zone, under names that tell them apart. An option's id is its own in the whole project.
export const everyOption = (p: Project): { id: string; name: string; zone?: string }[] => !p.zones ? p.layers.map(({ id, name }) => ({ id, name }))
  : p.zones.flatMap((z) => { const ls = (z.data ?? p).layers; return ls.map((l) => ({ id: l.id, name: ls.length > 1 ? `${z.name} · ${l.name}` : z.name, zone: z.id })); });
// What a report is called: the project, and the zone it is about.
export const projectTitle = (p: Project) => { const z = p.zones?.find((x) => x.id === p.activeZoneId); return z ? `${p.name} · ${z.name}` : p.name; };

// The project as it is with this option on stage, in whichever zone it is. The active one (or one that isn't there) gives the project itself.
export function inOption(p: Project, id: string): Project {
  p = inZone(p, p.zones?.find((z) => z.data?.layers.some((l) => l.id === id))?.id);
  const to = p.layers.find((l) => l.id === id);
  if (!to || id === p.activeLayerId) return p;
  return { ...p, ...stageOf(to.stage), activeLayerId: id,
    layers: p.layers.map((l) => (l === to ? { id: l.id, name: l.name } : l.id === p.activeLayerId ? { ...l, stage: stageOf(p) } : l)) };
}
export const switchOption = (d: Project, id: string) => { Object.assign(d, inOption(d, id)); };

// A new option, on stage at once: empty, or with these items (copied). Returns its id.
export function addOption(d: Project, l: { id: string; name: string }, items?: Stage) {
  d.layers.push({ ...l, stage: structuredClone(stageOf(items)) });
  switchOption(d, l.id);
}
export function deleteOption(d: Project, id: string) {
  if (d.layers.length < 2) return;
  if (id === d.activeLayerId) switchOption(d, d.layers.find((l) => l.id !== id)!.id);
  d.layers = d.layers.filter((l) => l.id !== id);
}
// Anything in the project, on whichever option.
export const hasWork = (p: Project) => everyStage(p).some((s) => s.surfaces.length + s.projectors.length > 0);
