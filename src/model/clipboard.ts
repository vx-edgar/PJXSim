// Copy / cut / paste / duplicate payloads. Pure data, unit-tested.
import type { Effector, Instance, Project, Projector, SceneNode, Seat, Surface, Vec3 } from './types';
import { descendants } from './scene';
import { newId } from '../core/ids';

// What copy / cut / duplicate carry: elements, nodes with everything under them, effectors whose sources come along.
export interface Clip { surfaces: Surface[]; projectors: Projector[]; seats: Seat[]; nodes: SceneNode[]; effectors: Effector[]; instances: Instance[]; assets: Project['assets']; }
export function collectClip(p: Project, ids: string[]): Clip {
  const take = new Set(ids);
  for (const id of ids) for (const d of descendants(p, id)) take.add(d.id);
  const c: Clip = { surfaces: [], projectors: [], seats: [], nodes: [], effectors: [], instances: [], assets: {} };
  c.surfaces = structuredClone(p.surfaces.filter((x) => take.has(x.id)));
  c.projectors = structuredClone(p.projectors.filter((x) => take.has(x.id)));
  c.seats = structuredClone(p.seats.filter((x) => take.has(x.id)));
  c.nodes = structuredClone(p.nodes.filter((x) => take.has(x.id)));
  c.effectors = structuredClone(p.effectors.filter((x) => take.has(x.id) && x.sourceIds.every((s) => take.has(s))));
  c.instances = structuredClone(p.instances.filter((x) => take.has(x.id))); // pasted instances stay linked to the same master
  c.nodes.forEach((n) => { if (n.component) delete n.component; }); // a pasted master is a plain group: one master per component
  for (const s of c.surfaces) if (s.model) c.assets[s.model.assetId] = p.assets[s.model.assetId];
  return c;
}

// Adds a fresh copy of clip to the draft, shifted by offset; returns the new top-level ids.
export function pasteClip(d: Project, clip: Clip, offset: Vec3): string[] {
  const map = new Map<string, string>();
  const all = [...clip.surfaces, ...clip.projectors, ...clip.seats, ...clip.nodes, ...clip.effectors, ...clip.instances];
  for (const x of all) map.set(x.id, newId('cp'));
  const exists = new Set([...d.nodes.map((n) => n.id)]);
  const fix = <T extends { id: string; parentId?: string; position: Vec3 }>(x: T): T => {
    const y = structuredClone(x);
    y.id = map.get(x.id)!;
    y.parentId = x.parentId && map.has(x.parentId) ? map.get(x.parentId) : x.parentId && exists.has(x.parentId) ? x.parentId : undefined;
    y.position = [x.position[0] + offset[0], x.position[1] + offset[1], x.position[2] + offset[2]];
    return y;
  };
  for (const [k, a] of Object.entries(clip.assets)) if (!d.assets[k] && a) d.assets[k] = a;
  d.surfaces.push(...clip.surfaces.map(fix));
  d.projectors.push(...clip.projectors.map(fix));
  d.seats.push(...clip.seats.map(fix));
  d.nodes.push(...clip.nodes.map(fix));
  d.instances.push(...clip.instances.filter((i) => d.nodes.some((n) => n.id === i.componentId)).map(fix));
  d.effectors.push(...clip.effectors.map((e) => ({ ...fix(e), sourceIds: e.sourceIds.map((s) => map.get(s)!) })));
  return all.filter((x) => !x.parentId || !map.has(x.parentId)).map((x) => map.get(x.id)!);
}

