// Factories for project data. Surface params are metres; curved angleDeg is degrees.
import type { Layer, Project, Seat, Surface, SurfaceKind } from './types';
import { newId } from '../core/ids';
import { resolveScene } from './scene';
import { folded } from './fold';

export const DEFAULT_PARAMS: Record<SurfaceKind, Record<string, number>> = {
  wall: { width: 6, height: 3.5 },
  floor: { width: 10, depth: 8 },
  box: { width: 1, height: 1, depth: 1 },
  column: { radius: 0.3, height: 3.5 },
  curved: { radius: 6, angleDeg: 90, height: 3 },
  dome: { radius: 5 },
  sphere: { radius: 1 },
  model: {},
};

const LABEL: Record<SurfaceKind, string> = { wall: 'Wall', floor: 'Floor', box: 'Box', column: 'Column', curved: 'Curved screen', dome: 'Dome', sphere: 'Sphere', model: 'Model' };
let count = 0;

export function createSurface(kind: SurfaceKind, fields: Partial<Surface> = {}): Surface {
  count++;
  return { id: newId('srf'), name: `${LABEL[kind]} ${count}`, kind, visible: true, position: [0, 0, 0], rotation: [0, 0, 0],
    ...fields, params: { ...DEFAULT_PARAMS[kind], ...fields.params } };
}

export const createLayer = (name: string): Layer => ({ id: newId('lay'), name });
export const createSeat = (fields: Partial<Seat> = {}): Seat => ({ id: newId('seat'), name: 'Seat', position: [0, 0, 8], eyeHeight: 1.2, ...fields });

export function emptyProject(): Project {
  const layer = createLayer('Option A');
  return {
    schemaVersion: 2, id: newId('prj'), name: 'Untitled', surfaces: [], projectors: [], seats: [], measurements: [], nodes: [], effectors: [], instances: [], views: [],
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
export const litProjectors = (p: Project) => activeProjectors(p).map(folded);
