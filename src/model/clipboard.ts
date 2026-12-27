// Copy / cut / paste / duplicate payloads. Pure data, unit-tested.
import { assetsOf } from './picture';
import type { CalCamera, Effector, Instance, Project, Projector, SceneNode, Seat, Surface, Vec3 } from './types';
import { descendants, folderOf } from './scene';
import { newId } from '../core/ids';

// What copy / cut / duplicate carry: elements, nodes with everything under them, effectors whose sources come along.
export interface Clip { surfaces: Surface[]; projectors: Projector[]; seats: Seat[]; cameras: CalCamera[]; nodes: SceneNode[]; effectors: Effector[]; instances: Instance[]; assets: Project['assets']; }
// Copying a component copy gives another linked copy, like SketchUp. Cut (cut = true) moves the component itself
// when no copy of it stays behind, so nothing is lost.
export function collectClip(p: Project, ids: string[], cut = false): Clip {
  const take = new Set(ids);
  for (const id of ids) for (const d of descendants(p, id)) take.add(d.id);
  const c: Clip = { surfaces: [], projectors: [], seats: [], cameras: [], nodes: [], effectors: [], instances: [], assets: {} };
  const linked = p.nodes.filter((n) => n.component && take.has(n.id) && (!cut || p.instances.some((i) => i.componentId === n.id && !take.has(i.id))));
  for (const n of linked) {
    for (const x of [n, ...descendants(p, n.id)]) take.delete(x.id);
    c.instances.push({ id: n.id, name: n.name, componentId: n.id, position: [...n.position], rotation: [...n.rotation], visible: n.visible, pivot: n.pivot,
      ...(n.scale && { scale: [...n.scale] as Vec3 }), ...(n.parentId && { parentId: n.parentId }) }); // id only names it in the clip; paste gives a new one
  }
  c.surfaces = structuredClone(p.surfaces.filter((x) => take.has(x.id)));
  c.projectors = structuredClone(p.projectors.filter((x) => take.has(x.id)));
  c.seats = structuredClone(p.seats.filter((x) => take.has(x.id)));
  c.cameras = structuredClone(p.cameras.filter((x) => take.has(x.id)));
  c.nodes = structuredClone(p.nodes.filter((x) => take.has(x.id)));
  c.effectors = structuredClone(p.effectors.filter((x) => take.has(x.id) && x.sourceIds.every((s) => take.has(s))));
  c.instances.push(...structuredClone(p.instances.filter((x) => take.has(x.id)))); // pasted copies stay linked to the same component
  for (const s of c.surfaces) for (const id of assetsOf(s)) if (id) c.assets[id] = p.assets[id];
  return c;
}

const itemsOf = (c: Clip) => [...c.surfaces, ...c.projectors, ...c.seats, ...c.cameras, ...c.nodes, ...c.effectors, ...c.instances];
// What the clip's projectors sit in and would leave or stay in when copied: anchors, groups, structures and arrays outside the clip.
export function holdersOf(p: Project, clip: Clip): string[] {
  if (!clip.projectors.length) return [];
  const inClip = new Set(itemsOf(clip).map((x) => x.id)), names = new Set<string>();
  for (const x of itemsOf(clip)) {
    if (x.parentId && inClip.has(x.parentId)) continue;
    const f = folderOf(p, x.parentId);
    for (const h of [...(f ? [f] : []), ...p.effectors.filter((e) => !inClip.has(e.id) && e.sourceIds.includes(x.id))]) names.add(h.name);
  }
  return [...names];
}
// Takes these items out of whatever holds them. `standIn` (old id → new id) takes their place as an array's source.
export function release(d: Project, ids: string[], standIn: Record<string, string> = {}) {
  for (const x of itemsOf(d as Clip)) if (ids.includes(x.id)) delete x.parentId;
  for (const e of d.effectors) e.sourceIds = e.sourceIds.flatMap((s) => (!ids.includes(s) ? [s] : standIn[s] ? [standIn[s]] : []));
}

// Adds a fresh copy of clip to the draft, shifted by offset; returns the new top-level ids. `place` is the person's answer
// about what holds the originals: 'inside' stays in it (arrays too), 'outside' goes to the scene.
export function pasteClip(d: Project, clip: Clip, offset: Vec3, place?: 'inside' | 'outside'): string[] {
  const map = new Map<string, string>();
  const all = itemsOf(clip);
  for (const x of all) map.set(x.id, newId('cp'));
  const exists = { has: (id: string) => place !== 'outside' && (place === 'inside' ? !!folderOf(d, id) : d.nodes.some((n) => n.id === id)) };
  const fix = <T extends { id: string; parentId?: string; position: Vec3 }>(x: T): T => {
    const y = structuredClone(x);
    y.id = map.get(x.id)!;
    y.parentId = x.parentId && map.has(x.parentId) ? map.get(x.parentId) : x.parentId && exists.has(x.parentId) ? x.parentId : undefined;
    y.position = [x.position[0] + offset[0], x.position[1] + offset[1], x.position[2] + offset[2]];
    return y;
  };
  // an array copied whole takes its projectors' aim lock points along: they are relative to it
  const arrayed = new Set(clip.effectors.flatMap((e) => [e.id, ...e.sourceIds].flatMap((id) => [id, ...descendants({ ...clip, measurements: [] } as unknown as Project, id).map((x) => x.id)])));
  const lock = (x: Projector): Projector => (x.aimLock && arrayed.has(x.id) ? { ...x, aimLock: x.aimLock.map((v, i) => v + offset[i]) as Vec3 } : x);
  for (const [k, a] of Object.entries(clip.assets)) if (!d.assets[k] && a) d.assets[k] = a;
  d.surfaces.push(...clip.surfaces.map(fix));
  d.projectors.push(...clip.projectors.map((x) => fix(lock(x))));
  d.seats.push(...clip.seats.map(fix));
  d.cameras.push(...clip.cameras.map(fix));
  d.nodes.push(...clip.nodes.map(fix));
  d.instances.push(...clip.instances.filter((i) => d.nodes.some((n) => n.id === i.componentId)).map(fix));
  d.effectors.push(...clip.effectors.map((e) => ({ ...fix(e), sourceIds: e.sourceIds.map((s) => map.get(s)!) })));
  if (place === 'inside') for (const e of d.effectors) if (!clip.effectors.some((c) => map.get(c.id) === e.id)) e.sourceIds.push(...e.sourceIds.filter((s) => map.has(s)).map((s) => map.get(s)!));
  return all.filter((x) => !x.parentId || !map.has(x.parentId)).map((x) => map.get(x.id)!);
}

