// Factories for project data. Surface params are metres; curved angleDeg is degrees.
import type { Layer, Project, Projector, Seat, Surface, SurfaceKind } from './types';
import { newId } from '../core/ids';
import { ancestors, effectorOfCopy, findPosed, resolveScene, withContents } from './scene';
import { folded } from './fold';
import { DEFAULT_SCREEN, screenById, screenParams } from '../library/data/screens';

export const DEFAULT_PARAMS: Record<SurfaceKind, Record<string, number>> = {
  wall: { width: 6, height: 3.5 },
  floor: { width: 10, depth: 8 },
  box: { width: 1, height: 1, depth: 1 },
  column: { radius: 0.3, height: 3.5 },
  curved: { radius: 6, angleDeg: 90, height: 3 },
  dome: { radius: 5 },
  sphere: { radius: 1 },
  model: {},
  door: { width: 0.9, height: 2.1, angleDeg: 45, hinge: 0, swing: 0 }, // hinge 1 = on the other side, swing 1 = opens to the other side of the wall
  screen: screenParams(screenById(DEFAULT_SCREEN)!),
  person: {},
  'truss-line': { length: 6 },
  'truss-corner': { right: 2, front: 2, left: 0, back: 0 },
  'truss-square': { width: 4.08, depth: 4.08 },
  'truss-circle': { diameter: 6, parts: 8 },
  'truss-tower': { height: 4, plate: 0, plateSize: 0.8 },
  'goal-post': { span: 8, height: 4, plate: 0, plateSize: 0.8 },
  'scaffold-tower': { width: 2.07, depth: 2.07, height: 3, deck: 0.61 },
};

const LABEL: Record<SurfaceKind, string> = { wall: 'Wall', floor: 'Floor', box: 'Box', column: 'Column', curved: 'Curved screen', dome: 'Dome', sphere: 'Sphere', model: 'Model', door: 'Door', screen: 'Motorized screen', person: 'Person',
  'truss-line': 'Truss line', 'truss-corner': 'Corner block', 'truss-square': 'Square truss', 'truss-circle': 'Truss circle', 'truss-tower': 'Truss tower', 'goal-post': 'Goal post', 'scaffold-tower': 'Layher tower' };
let count = 0;

export function createSurface(kind: SurfaceKind, fields: Partial<Surface> = {}): Surface {
  count++;
  return { id: newId('srf'), name: `${LABEL[kind]} ${count}`, kind, visible: true, position: [0, 0, 0], rotation: [0, 0, 0],
    ...(kind === 'scaffold-tower' ? { levels: [2] } : {}), ...(kind === 'screen' ? { screen: DEFAULT_SCREEN } : {}), ...(kind === 'person' ? { person: 'man-standing' as const } : {}), ...fields, params: { ...DEFAULT_PARAMS[kind], ...fields.params } };
}

export const createLayer = (name: string): Layer => ({ id: newId('lay'), name });
export const createSeat = (fields: Partial<Seat> = {}): Seat => ({ id: newId('seat'), name: 'Seat', position: [0, 0, 8], eyeHeight: 1.2, ...fields });

// The name a new saved view gets: the first "View n" not taken yet.
export function nextViewName(views: { name: string }[]) {
  let n = views.length + 1;
  while (views.some((v) => v.name === `View ${n}`)) n++;
  return `View ${n}`;
}

export function emptyProject(): Project {
  const layer = createLayer('Option A');
  return {
    schemaVersion: 2, id: newId('prj'), name: 'Untitled', surfaces: [], projectors: [], seats: [], cameras: [], measurements: [], nodes: [], effectors: [], instances: [], views: [],
    layers: [layer], activeLayerId: layer.id,
    settings: {
      mode: 'coverage', pixelUnit: 'mm', brightnessUnit: 'lux',
      ranges: { pixels: [0, 6], brightness: [0, 1500] }, efficiency: 1,
      snap: { on: true, move: 0.1, rotateDeg: 15 }, acuitySeatId: null, steps: 8,
    },
    assets: {}, sprinkles: {},
  };
}

// Projectors that shine: on the active layer (or on every layer), switched on, effector copies included.
export const activeProjectors = (p: Project) => resolveScene(p).projectors;
// What the light does: a projector with a fold mirror shines as its mirror image (model/fold.ts). Analysis reads these.
// Solo lights one item's projectors. Anything in an effector solos as the whole effector (the outermost one), copies included.
export function soloScope(p: Project, id: string): string {
  const maker = effectorOfCopy(id); // a live copy: solo the effector or component that makes it
  if (maker) return soloScope(p, maker);
  const up = [id, ...ancestors(p, findPosed(p, id) ?? {}).map((n) => n.id)];
  const e = p.effectors.find((x) => x.id !== id && (up.includes(x.id) || x.sourceIds.some((s) => up.includes(s))));
  return e ? soloScope(p, e.id) : id;
}
export const soloName = (p: Project, id: string) => (findPosed(p, soloScope(p, id)) as { name?: string } | undefined)?.name ?? '';
// The projectors a solo leaves shining. None (deleted, switched off, or an item that holds no projector) counts as no solo.
export function soloed(p: Project, solo: string | null): Projector[] {
  if (!solo) return [];
  let ids = new Set([soloScope(p, solo)]);
  for (let n = 0; n !== ids.size;) { // what it holds, the sources of its effectors, what those hold, and so on
    n = ids.size;
    ids = new Set(withContents(p, [...ids, ...p.effectors.filter((e) => ids.has(e.id)).flatMap((e) => e.sourceIds)]));
  }
  return activeProjectors(p).filter((x) => ids.has(x.id) || ids.has(effectorOfCopy(x.id) ?? ''));
}
export const litProjectors = (p: Project, solo: string | null = null) => { const some = soloed(p, solo); return (some.length ? some : activeProjectors(p)).map(folded); };
