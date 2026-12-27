// Calibration cameras: what they see, worked out like a projector's beam run backwards.
import { Euler, Quaternion } from 'three';
import type { CalCamera, Project, Projector, Vec3 } from './types';
import type { CameraKit, CameraLens } from '../library/data/cameras';
import { PALETTE, aimAt } from './projector';
import { optics, pixelSizeAt } from './photometry';
import { resolveScene } from './scene';
import { newId } from '../core/ids';

const half = (deg: number) => Math.tan((deg * Math.PI) / 360);
// Picture size at a distance square to the lens, from the published angles.
export const cameraPicture = (c: Pick<CalCamera, 'fovH' | 'fovV'>, distance: number) => ({ width: 2 * half(c.fovH) * distance, height: 2 * half(c.fovV) * distance });
export const cameraAspect = (c: Pick<CalCamera, 'fovH' | 'fovV'>) => half(c.fovH) / half(c.fovV);
// Square pixels and the published width angle should give the published height. Where VIOSO prints a taller one, that extra height is unsure.
export const fovMismatch = (c: Pick<CalCamera, 'fovH' | 'fovV' | 'resX' | 'resY'>) => cameraAspect(c) / (c.resX / c.resY) < 0.95;
export const squarePixelFovV = (c: Pick<CalCamera, 'fovH' | 'resX' | 'resY'>) => (Math.atan((half(c.fovH) * c.resY) / c.resX) * 360) / Math.PI;

const specsOf = (k: CameraKit, l: CameraLens) => ({ model: k.model, lens: l.id, sensor: k.sensor, resX: k.resX, resY: k.resY, fps: k.fps, fovH: l.fovH, fovV: l.fovV, multicam: k.multicam, source: k.source });
export const createCamera = (k: CameraKit, l: CameraLens, n: number, fields: Partial<CalCamera> = {}): CalCamera =>
  ({ id: newId('cam'), name: `Camera ${n}`, color: PALETTE[(n + 3) % PALETTE.length], position: [0, 3, 6], rotation: [0, 0, 0], ...specsOf(k, l), ...fields });
export const setKit = (c: CalCamera, k: CameraKit, l: CameraLens) => Object.assign(c, specsOf(k, l));

// The camera as a lens the beam maths, shadow maps and look-through view already understand: same place, aim and angles of view.
// shortcut: straight-line (rectilinear) optics; VIOSO publishes no distortion figures, so the edges of the ultra-wide kits are approximate.
export function cameraLens(c: CalCamera): Projector {
  const e = new Euler().setFromQuaternion(new Quaternion().setFromEuler(new Euler(...c.rotation, 'XYZ')), 'YXZ');
  return { id: c.id, name: c.name, color: c.color, position: c.position, pan: e.y, tilt: e.x, roll: e.z,
    throwRatio: 1 / (2 * half(c.fovH)), shiftH: 0, shiftV: 0, resX: c.resX, resY: c.resX / cameraAspect(c), lumens: 1, brand: 'VIOSO', model: c.model, lensName: c.lens,
    limits: { throwMin: 0, throwMax: 0, shiftHMin: 0, shiftHMax: 0, shiftVMin: 0, shiftVMax: 0 }, ref: { modelId: null, lensId: null } };
}
// The whole picture in a view of another shape: the view shows a little more on two sides (ui/Panes.tsx draws the picture's edge).
export function fitLens(lens: Projector, aspect: number): Projector {
  const k = (aspect * lens.resY) / lens.resX, wide = Math.max(k, 1), tall = Math.max(1 / k, 1);
  return { ...lens, throwRatio: lens.throwRatio / wide, resY: lens.resX / aspect, shiftH: lens.shiftH / wide, shiftV: lens.shiftV / tall }; // shift is in % of the picture, so it shrinks as the view grows
}
// Pixel size on the surface in mm (square root of one pixel's footprint), or null outside the picture.
export function cameraPixelAt(c: CalCamera, point: Vec3, normal: Vec3): number | null {
  const lens = cameraLens(c), mm = pixelSizeAt(lens, point, normal);
  return mm === null ? null : mm * Math.sqrt(lens.resY / c.resY);
}
export const cameraLenses = (p: Project) => resolveScene(p).cameras.map(cameraLens);

// Turns the camera to look at a point, level with the horizon.
export function aimCamera(c: CalCamera, target: Vec3) {
  const { pan, tilt } = aimAt(c, target), e = new Euler(tilt, pan, 0, 'YXZ').reorder('XYZ');
  c.rotation = [e.x, e.y, e.z];
}

// ---- what a camera sees of a projector's image ----
export interface Spot { point: Vec3; normal: Vec3; mm: number; } // a point of the image on a surface, and the projector's pixel size there
export interface CameraView { seen: number; hidden: number; ratio: { min: number; avg: number } | null; } // % of the image; camera pixels per projector pixel (along one side)

// One camera, or several together (each spot counts for the camera that sees it best).
export function cameraView(spots: Spot[], cams: CalCamera[], blocked: (lens: Projector, point: Vec3) => boolean): CameraView {
  const list = cams.map((c) => { const lens = cameraLens(c); return { lens, o: optics(lens), k: Math.sqrt(lens.resY / c.resY) }; });
  let seen = 0, hidden = 0, sum = 0, min = Infinity;
  for (const s of spots) {
    let best = 0, shaded = false;
    for (const { lens, o, k } of list) {
      const toLens = lens.position.map((v, i) => v - s.point[i]), front = toLens.reduce((a, v, i) => a + v * s.normal[i], 0) > 0;
      const mm = front ? pixelSizeAt(lens, s.point, s.normal, o) : null; // behind the lit side: it sees the back of the surface
      if (mm === null) continue;
      if (blocked(lens, s.point)) { shaded = true; continue; }
      best = Math.max(best, s.mm / (mm * k));
    }
    if (best) { seen++; sum += best; min = Math.min(min, best); } else if (shaded) hidden++;
  }
  const pct = (n: number) => (spots.length ? (100 * n) / spots.length : 0);
  return { seen: pct(seen), hidden: pct(hidden), ratio: seen ? { min, avg: sum / seen } : null };
}
