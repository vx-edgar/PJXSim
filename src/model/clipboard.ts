// Copy / cut / paste / duplicate payloads. Pure data, unit-tested.
import { assetsOf } from './picture';
import type { CalCamera, Effector, Instance, Project, Projector, SceneNode, Seat, Surface, Vec3 } from './types';
import { ancestors, descendants, folderOf, groupAround, makeMaster, nestsInItself } from './scene';
import { newId } from '../core/ids';

// What copy / cut / duplicate carry: elements, nodes with everything under them, effectors whose sources come along.
export interface Clip { surfaces: Surface[]; projectors: Projector[]; seats: Seat[]; cameras: CalCamera[]; nodes: SceneNode[]; effectors: Effector[]; instances: Instance[]; assets: Project['assets'];
  masters?: Clip; } // the components the instances are copies of, for an option or zone that doesn't have them
const asProject = (c: Clip) => ({ ...c, measurements: [] }) as unknown as Project; // for the helpers that only look at items
const slice = (p: Project, take: Set<string>): Clip => {
  const of = <T extends { id: string }>(list: T[]) => structuredClone(list.filter((x) => take.has(x.id)));
  return { surfaces: of(p.surfaces), projectors: of(p.projectors), seats: of(p.seats), cameras: of(p.cameras), nodes: of(p.nodes), effectors: of(p.effectors.filter((x) => x.sourceIds.every((s) => take.has(s)))), instances: of(p.instances), assets: {} };
};
// Copying a component copy gives another linked copy, like SketchUp. Cut (cut = true) moves the component itself
// when no copy of it stays behind, so nothing is lost.
export function collectClip(p: Project, ids: string[], cut = false): Clip {
  const take = new Set(ids);
  for (const id of ids) for (const d of descendants(p, id)) take.add(d.id);
  const linked = p.nodes.filter((n) => n.component && take.has(n.id) && (!cut || p.instances.some((i) => i.componentId === n.id && !take.has(i.id))));
  const copies: Instance[] = [];
  for (const n of linked) {
    if (ancestors(p, n).some((a) => linked.includes(a as SceneNode))) continue; // a component inside one of them comes with it
    for (const x of [n, ...descendants(p, n.id)]) take.delete(x.id);
    copies.push({ id: n.id, name: n.name, componentId: n.id, position: [...n.position], rotation: [...n.rotation], visible: n.visible, pivot: n.pivot,
      ...(n.scale && { scale: [...n.scale] as Vec3 }), ...(n.parentId && { parentId: n.parentId }) }); // id only names it in the clip; paste gives a new one
  }
  const c = slice(p, take);
  c.instances.unshift(...copies); // pasted copies stay linked to the same component
  const need = new Set<string>(), add = (list: Instance[]) => { for (const i of list) if (!need.has(i.componentId) && !take.has(i.componentId)) {
    const all = [i.componentId, ...descendants(p, i.componentId).map((x) => x.id)];
    for (const id of all) need.add(id);
    add(p.instances.filter((x) => all.includes(x.id)));
  } };
  add(c.instances);
  if (need.size) c.masters = slice(p, need);
  for (const s of [...c.surfaces, ...c.masters?.surfaces ?? []]) for (const id of assetsOf(s)) if (id) c.assets[id] = p.assets[id];
  for (const x of [...c.projectors, ...c.masters?.projectors ?? []]) { const id = x.patternOptions?.imageAssetId; if (id) c.assets[id] = p.assets[id]; }
  return c;
}

export const itemsOf = (c: Clip) => [...c.surfaces, ...c.projectors, ...c.seats, ...c.cameras, ...c.nodes, ...c.effectors, ...c.instances];
// What the clip's projectors sit in and would leave or stay in when copied: anchors, groups, structures and arrays outside the clip.
export function holdersOf(p: Project, clip: Clip, open: string | null = null): string[] { // open: the group being worked in, where a copy simply stays
  if (!clip.projectors.length) return [];
  const inClip = new Set(itemsOf(clip).map((x) => x.id)), names = new Set<string>();
  for (const x of itemsOf(clip)) {
    if (x.parentId && inClip.has(x.parentId)) continue;
    const f = folderOf(p, x.parentId);
    for (const h of [...(f && f.id !== open ? [f] : []), ...p.effectors.filter((e) => !inClip.has(e.id) && e.sourceIds.includes(x.id))]) names.add(h.name);
  }
  return [...names];
}
// Paste goes where the person works, like SketchUp: into the open group, or out to the scene when nothing is open. An anchor on that same
// level keeps its items. Null: the clip stays with what holds the originals.
export function pasteInto(p: Project, clip: Clip, open: string | null): { parentId?: string } | null {
  const inClip = new Set(itemsOf(clip).map((x) => x.id)), tops = itemsOf(clip).filter((x) => !x.parentId || !inClip.has(x.parentId));
  return tops.every((x) => (x.parentId && folderOf(p, x.parentId) ? groupAround(p, x) : null) === open) ? null : { parentId: open ?? undefined };
}
// Puts items in a folder, or takes them out of all; false when a component would end up inside itself, and then they go to the scene. Mutates the draft.
export function putIn(d: Project, ids: string[], parentId?: string): boolean {
  const ok = !nestsInItself(d, ids, parentId);
  for (const x of itemsOf(d as Clip)) if (ids.includes(x.id)) { if (parentId && ok) x.parentId = parentId; else delete x.parentId; }
  return ok;
}
// Takes these items out of whatever holds them. `standIn` (old id → new id) takes their place as an array's source.
export function release(d: Project, ids: string[], standIn: Record<string, string> = {}) {
  for (const x of itemsOf(d as Clip)) if (ids.includes(x.id)) delete x.parentId;
  for (const e of d.effectors) e.sourceIds = e.sourceIds.flatMap((s) => (!ids.includes(s) ? [s] : standIn[s] ? [standIn[s]] : []));
}

// Adds a fresh copy of clip to the draft, shifted by offset; returns the new top-level ids. `place` is the person's answer
// about what holds the originals: 'inside' stays in it (arrays too), 'outside' goes to the scene.
export function pasteClip(d: Project, clip: Clip, offset: Vec3, place?: 'inside' | 'outside'): string[] {
  const map = new Map<string, string>(), comps = new Map<string, string>(); // old id → new id; component → the one made here
  const all = itemsOf(clip);
  // a component keeps its id where that is free, so the next paste there links to it
  for (const x of all) map.set(x.id, 'component' in x && x.component && !d.nodes.some((n) => n.id === x.id) ? x.id : newId('cp'));
  const exists = { has: (id: string) => place !== 'outside' && (place === 'inside' ? !!folderOf(d, id) : d.nodes.some((n) => n.id === id)) };
  const fix = <T extends { id: string; parentId?: string; position: Vec3 }>(x: T): T => {
    const y = structuredClone(x);
    y.id = map.get(x.id)!;
    y.parentId = x.parentId && map.has(x.parentId) ? map.get(x.parentId) : x.parentId && exists.has(x.parentId) ? x.parentId : undefined;
    const on = y as { viewLayerId?: string }; if (on.viewLayerId && !d.viewLayers?.some((l) => l.id === on.viewLayerId)) delete on.viewLayerId; // another zone has display layers of its own
    y.position = [x.position[0] + offset[0], x.position[1] + offset[1], x.position[2] + offset[2]];
    return y;
  };
  // an array copied whole takes its projectors' aim lock points along: they are relative to it
  const arrayed = new Set(clip.effectors.flatMap((e) => [e.id, ...e.sourceIds].flatMap((id) => [id, ...descendants(asProject(clip), id).map((x) => x.id)])));
  const lock = (x: Projector): Projector => (x.aimLock && arrayed.has(x.id) ? { ...x, aimLock: x.aimLock.map((v, i) => v + offset[i]) as Vec3 } : x);
  for (const [k, a] of Object.entries(clip.assets)) if (!d.assets[k] && a) d.assets[k] = a;
  d.surfaces.push(...clip.surfaces.map(fix));
  d.projectors.push(...clip.projectors.map((x) => fix(lock(x))));
  d.seats.push(...clip.seats.map(fix));
  d.cameras.push(...clip.cameras.map(fix));
  d.nodes.push(...clip.nodes.map(fix));
  const own = new Set(clip.nodes.map((n) => n.id));
  for (const i of clip.instances) {
    const y = fix(i), from = i.componentId, has = (id?: string) => !!id && d.nodes.some((n) => n.id === id && n.component);
    y.componentId = own.has(from) ? map.get(from)! : comps.get(from) ?? from;
    d.instances.push(y);
    if (has(y.componentId)) continue;
    // the component isn't here: it comes along, and this copy becomes the one that holds its parts
    const m = clip.masters, [id] = m ? pasteClip(d, { ...slice(asProject(m), new Set([from, ...descendants(asProject(m), from).map((x) => x.id)])), assets: clip.assets, masters: m }, [0, 0, 0], 'outside') : [];
    if (has(id)) { d.instances.find((x) => x.id === y.id)!.componentId = id; makeMaster(d, y.id); comps.set(from, id); map.set(i.id, id); }
    d.instances = d.instances.filter((x) => x.id !== y.id);
  }
  d.effectors.push(...clip.effectors.map((e) => ({ ...fix(e), sourceIds: e.sourceIds.map((s) => map.get(s)!) })));
  if (place === 'inside') for (const e of d.effectors) if (!clip.effectors.some((c) => map.get(c.id) === e.id)) e.sourceIds.push(...e.sourceIds.filter((s) => map.has(s)).map((s) => map.get(s)!));
  return all.filter((x) => !x.parentId || !map.has(x.parentId)).map((x) => map.get(x.id)!);
}

