// Factories for project data. Surface params are metres; angleDeg (curved arc, dome slice) is degrees.
import { BRIGHT_MAX, PIXEL_MAX } from './photometry';
import type { Layer, Project, Seat, Surface, SurfaceKind, Vec3 } from './types';
import { newId } from '../core/ids';
import { resolveScene } from './scene';
import { folded } from './fold';
import { DEFAULT_SCREEN, screenById, screenFields, screenParams } from '../library/data/screens';

export const DEFAULT_PARAMS: Record<SurfaceKind, Record<string, number>> = {
  wall: { width: 6, height: 3.5 },
  floor: { width: 10, depth: 8 },
  box: { width: 1, height: 1, depth: 1 },
  column: { radius: 0.3, height: 3.5 },
  curved: { radius: 6, angleDeg: 90, height: 3 },
  dome: { radius: 5, angleDeg: 360 },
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

export const LABEL: Record<SurfaceKind, string> = { wall: 'Wall', floor: 'Floor', box: 'Box', column: 'Column', curved: 'Curved screen', dome: 'Dome', sphere: 'Sphere', model: 'Model', door: 'Door', screen: 'Motorized screen', person: 'Person',
  'truss-line': 'Truss line', 'truss-corner': 'Corner block', 'truss-square': 'Square truss', 'truss-circle': 'Truss circle', 'truss-tower': 'Truss tower', 'goal-post': 'Goal post', 'scaffold-tower': 'Layher tower' };
let count = 0;

export function createSurface(kind: SurfaceKind, fields: Partial<Surface> = {}): Surface {
  count++;
  return { id: newId('srf'), name: `${LABEL[kind]} ${count}`, kind, visible: true, position: [0, 0, 0], rotation: [0, 0, 0],
    ...(kind === 'scaffold-tower' ? { levels: [2] } : {}), ...(kind === 'screen' ? screenFields(screenById(DEFAULT_SCREEN)!) : {}), ...(kind === 'person' ? { person: 'man-standing' as const } : {}), ...fields, params: { ...DEFAULT_PARAMS[kind], ...fields.params } };
}

// What a new array or symmetry starts with.
export const EFFECT_START = { count: { line: 4, circle: 6, mirror: 4 }, step: [2, 0, 0] as Vec3, angleDeg: 360 };

export const createLayer = (name: string): Layer => ({ id: newId('lay'), name });
export const createSeat = (fields: Partial<Seat> = {}): Seat => ({ id: newId('seat'), name: 'Seat', position: [0, 0, 8], eyeHeight: 1.2, ...fields });

// The name a new saved view (or zone) gets: the first "View n" not taken yet.
export function nextViewName(views: { name: string }[], word = 'View') {
  let n = views.length + 1;
  while (views.some((v) => v.name === `${word} ${n}`)) n++;
  return `${word} ${n}`;
}

export function emptyProject(): Project {
  const layer = createLayer('Option A');
  return {
    schemaVersion: 3, id: newId('prj'), name: 'Untitled', surfaces: [], projectors: [], seats: [], cameras: [], measurements: [], nodes: [], effectors: [], instances: [], views: [],
    layers: [layer], activeLayerId: layer.id,
    settings: {
      mode: 'coverage', pixelUnit: 'mm', brightnessUnit: 'lux',
      ranges: { pixels: [0, PIXEL_MAX.mm], density: [0, PIXEL_MAX.density], brightness: [0, BRIGHT_MAX.lux], contrast: [0, BRIGHT_MAX.contrast] }, scaleRev: 1, efficiency: 1,
      snap: { on: true, move: 0.1, rotateDeg: 15 }, acuitySeatId: null, steps: 8,
    },
    assets: {}, sprinkles: {},
  };
}

// Projectors that shine: on the active option, switched on, effector copies included.
export const activeProjectors = (p: Project) => resolveScene(p).projectors;
// What the light does: a projector with a fold mirror shines as its mirror image (model/fold.ts). Analysis reads these.
// Solo isolates one projector, a single effector copy included. One that is gone or switched off counts as no solo.
export const soloed = (p: Project, solo: string | null | undefined) => (solo ? activeProjectors(p).find((x) => x.id === solo) : undefined);
export const litProjectors = (p: Project, solo: string | null = null) => { const one = soloed(p, solo); return (one ? [one] : activeProjectors(p)).map(folded); };
