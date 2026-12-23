// What kind of thing an item is, for the scene list's filter and the tool bar's selection filter, and what a click selects under it.
import { ancestors, findPosed, isLocked, isMeasurement, isCamera, isNode, isEffector, pickTarget, resolveScene, type Posed } from './scene';
import { isStructure } from './structures';
import type { Project } from './types';

export type Kind = 'all' | 'projector' | 'surface' | 'model' | 'structure' | 'person' | 'seat' | 'camera' | 'effector' | 'folder' | 'instance' | 'measure';
export const KINDS: [Kind, string][] = [['all', 'Everything'], ['projector', 'Projectors'], ['surface', 'Surfaces'], ['model', 'Imported models'], ['structure', 'Structures'], ['person', 'People'], ['seat', 'Seats'], ['camera', 'Cameras'],
  ['effector', 'Effectors'], ['folder', 'Anchors and groups'], ['instance', 'Components'], ['measure', 'Measurements']];
export const kindOf = (x: Posed): Kind => ('pan' in x ? 'projector' : 'params' in x ? (x.kind === 'model' || x.kind === 'person' ? x.kind : isStructure(x.kind) ? 'structure' : 'surface') : 'eyeHeight' in x ? 'seat' : isCamera(x) ? 'camera'
  : isMeasurement(x) ? 'measure' : 'componentId' in x || (isNode(x) && x.component) ? 'instance' : isEffector(x) ? 'effector' : 'folder');

// The component an item is a part of, unless that one is open for editing: its parts can't be picked from outside.
const closedComponent = (p: Project, x: Posed, open?: string | null) => { const up = ancestors(p, x), cut = open ? up.findIndex((n) => n.id === open) : -1; return (cut >= 0 ? up.slice(0, cut) : up).some((n) => isNode(n) && n.component); };

// `hits`: what is under the mouse, nearest first. With a filter, the nearest unlocked thing of that kind, also behind others and inside a group.
export function pickKind(p: Project, hits: string[], kind: Kind, open?: string | null, anyLock = false): string | undefined {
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
// Every item of a kind that shows and isn't locked. Everything: the top of the scene list, which holds the rest.
export function allOfKind(p: Project, kind: Kind, open?: string | null): string[] {
  const shown = new Set<string>([...resolveScene(p).surfaces, ...resolveScene(p).projectors, ...resolveScene(p).seats, ...resolveScene(p).cameras].filter((x) => x.visible !== false).map((x) => x.id));
  return ([...p.projectors, ...p.surfaces, ...p.seats, ...p.cameras, ...p.effectors, ...p.nodes, ...p.instances, ...p.measurements] as Posed[])
    .filter((x) => (kind === 'all' ? !x.parentId : kindOf(x) === kind) && !isLocked(p, x.id) && !closedComponent(p, x, open)
      && ('pan' in x || 'params' in x || 'eyeHeight' in x || isCamera(x) ? shown.has(x.id) : (x as { visible?: boolean }).visible !== false)).map((x) => x.id);
}
