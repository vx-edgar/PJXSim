// What kind of thing an item is, for the scene list's filter and the selection filter, and what a click selects under it.
import { ancestors, findPosed, isLocked, onLockedLayer, isMeasurement, isCamera, isNode, isEffector, pickTarget, resolveScene, sortedChildren, type Posed } from './scene';
import { isStructure } from './structures';
import type { Project } from './types';

export type Kind = 'all' | 'projector' | 'surface' | 'model' | 'structure' | 'person' | 'seat' | 'camera' | 'effector' | 'folder' | 'instance' | 'measure' | 'part'; // part: only for the selection filter, single parts of imported models
export const KINDS: [Kind, string][] = [['all', 'Everything'], ['projector', 'Projectors'], ['surface', 'Surfaces'], ['model', 'Imported models'], ['structure', 'Structures'], ['person', 'People'], ['seat', 'Seats'], ['camera', 'Cameras'],
  ['effector', 'Effectors'], ['folder', 'Anchors and groups'], ['instance', 'Components'], ['measure', 'Measurements']];
export const kindOf = (x: Posed): Kind => ('pan' in x ? 'projector' : 'params' in x ? (x.kind === 'model' || x.kind === 'person' ? x.kind : isStructure(x.kind) ? 'structure' : 'surface') : 'eyeHeight' in x ? 'seat' : isCamera(x) ? 'camera'
  : isMeasurement(x) ? 'measure' : 'componentId' in x || (isNode(x) && x.component) ? 'instance' : isEffector(x) ? 'effector' : 'folder');

// A folder holding only measurements (e.g. the auto "Measurements" folder) reads as one.
export const onlyMeasures = (p: Project, x: Posed): boolean => { const c = sortedChildren(p, x.id); return c.length > 0 && c.every((k) => 'a' in k || (isNode(k) && onlyMeasures(p, k))); };
// The heading an item stands under in the scene list. The group an import makes holds the model's parts: it is the model, whatever else is
// put in it. So is a group of only such groups.
export function headOf(p: Project, x: Posed): Kind {
  const kind = kindOf(x);
  if (kind !== 'folder') return kind;
  if (onlyMeasures(p, x)) return 'measure';
  const c = isNode(x) && x.type === 'group' ? sortedChildren(p, x.id) : [];
  return c.some((k) => kindOf(k) === 'model') || (c.length > 0 && c.every((k) => headOf(p, k) === 'model')) ? 'model' : 'folder';
}

// The component an item is a part of, unless that one is open for editing: its parts can't be picked from outside.
const closedComponent = (p: Project, x: Posed, open?: string | null) => { const up = ancestors(p, x), cut = open ? up.findIndex((n) => n.id === open) : -1; return (cut >= 0 ? up.slice(0, cut) : up).some((n) => isNode(n) && n.component); };

// `hits`: what is under the mouse, nearest first. With a filter, the nearest unlocked thing of that kind, also behind others and inside a group.
export function pickKind(p: Project, hits: string[], kind: Kind, open?: string | null, anyLock = false): string | undefined {
  if (kind === 'part') kind = 'model';
  if (kind === 'all') return hits[0] && pickTarget(p, hits[0], open);
  for (const id of hits) {
    const x = findPosed(p, id);
    if (!x) continue;
    // itself, then what holds it (the outermost wins, like clicking a group), then an array it is a source of
    const up = [...ancestors(p, x)].reverse(), ids = new Set([id, ...up.map((n) => n.id)]);
    const found = [...(kindOf(x) === kind ? [x] : []), ...up.filter((n) => kindOf(n) === kind), ...(kind === 'effector' ? p.effectors.filter((e) => e.sourceIds.some((s) => ids.has(s))) : [])]
      .find((y) => !closedComponent(p, y, open) && (anyLock || !isLocked(p, y.id)));
    if (found) return found.id;
  }
}
// What a click picks where everything is locked: the group or item that holds the lock, so it can be seen in the Scene list and unlocked. Nothing on a locked layer.
export function pickLocked(p: Project, hits: string[], kind: Kind, open?: string | null): string | undefined {
  const free = hits.filter((id) => !onLockedLayer(p, id));
  if (kind !== 'all') return pickKind(p, free, kind, open, true);
  const id = hits[0], x = id === free[0] ? findPosed(p, id) : undefined, t = x && pickTarget(p, id, open);
  if (!x || !t || isLocked(p, t)) return t;
  return ([x, ...ancestors(p, x)] as Posed[]).reverse().find((y) => (y as { locked?: boolean }).locked && !closedComponent(p, y, open))?.id; // the lock is inside a group that isn't locked
}
// Every item of a kind that shows and isn't locked. Everything: the top of the scene list, which holds the rest, or what is in the open group.
export function allOfKind(p: Project, kind: Kind, open?: string | null): string[] {
  if (kind === 'part') kind = 'model';
  const shown = new Set<string>([...resolveScene(p).surfaces, ...resolveScene(p).projectors, ...resolveScene(p).seats, ...resolveScene(p).cameras].filter((x) => x.visible !== false).map((x) => x.id));
  return ([...p.projectors, ...p.surfaces, ...p.seats, ...p.cameras, ...p.effectors, ...p.nodes, ...p.instances, ...p.measurements] as Posed[])
    .filter((x) => (kind === 'all' ? (x.parentId || null) === (open || null) : kindOf(x) === kind) && !isLocked(p, x.id) && !closedComponent(p, x, open)
      && ('pan' in x || 'params' in x || 'eyeHeight' in x || isCamera(x) ? shown.has(x.id) : (x as { visible?: boolean }).visible !== false)).map((x) => x.id);
}
