// The maths of the throw calculator (ui/ThrowCalc.tsx), from the same library and formulas as the stage, so "Open in 3D" gives the same figures. Metres; estimates for light.
import { applyModel, clampToLens, createProjector } from '../model/projector';
import { createSurface } from '../model/project';
import { imageOutside } from '../model/frustum';
import { chipPart, limitsFor, outputsOf, setOutput, shapesOf } from '../model/output';
import { clampShift } from '../model/shift';
import type { LensLimits, Projector, Surface } from '../model/types';
import { byThrow, findModel, imageLimits } from './library';
import type { LensSpec, ProjectorModel } from './types';

// What the person set: image width, its bottom edge over the floor, lens front to screen, lens over the floor.
export interface Plan { modelId: string; lensId: string; aspect: number; width: number; bottom: number; distance: number; lensHeight: number; ceiling: boolean; ambient: number; gain: number }
export interface LensFitting {
  lens: LensSpec; name: string; limits: LensLimits;
  near: number; far: number; move: number; // lens front to screen it covers this image from; move: how far to go to be in it (+ back, - closer)
  sizes?: [number, number]; size: 'big' | 'small' | null; // the maker's smallest and largest image (diagonal)
  shift: number; shiftTo: number; // vertical shift the image needs, as the projector counts it, and the nearest the lens can do
  ok: boolean;
}

// The image shape asked for, or the projector's own when it can't do it.
export const shapeFor = (m: ProjectorModel, aspect: number) => { const all = shapesOf(outputsOf(m)[0]); return all.find((s) => Math.abs(s.resX / s.resY / aspect - 1) < 0.01) ?? all[0]; };
export const sizeOf = (m: ProjectorModel | undefined, p: Plan) => { const s = m && shapeFor(m, p.aspect), a = s ? s.resX / s.resY : p.aspect; return { width: p.width, height: p.width / a }; };

export function fitLens(m: ProjectorModel, lens: LensSpec, p: Plan): LensFitting {
  const shape = shapeFor(m, p.aspect), limits = limitsFor(lens, chipPart(shape, m)), { width, height } = sizeOf(m, p), behind = lens.fit?.nodal ?? 0; // the beam starts this far behind the lens front
  const near = limits.throwMin * width - behind, far = limits.throwMax * width - behind, d = p.distance;
  const move = d < near - 0.005 ? near - d : d > far + 0.005 ? far - d : 0; // half a centimetre: typed distances are rounded
  const sizes = imageLimits({ ref: { modelId: m.id, lensId: lens.id }, ...shape }), size = imageOutside({ width, height }, sizes);
  const up = ((p.bottom + height / 2 - p.lensHeight) / height) * 100, shift = p.ceiling ? -up : up, shiftTo = clampShift(limits, 0, shift)[1];
  return { lens, name: lens.name.replace(/ · beam \w+$/, ''), limits, near, far, move, sizes, size, shift, shiftTo, ok: !move && !size && Math.abs(shift - shiftTo) < 0.5 };
}
// Every lens of a projector, shortest throw first. One that only differs in the way its beam leaves (up, down, left, right) is listed once.
export const fitLenses = (m: ProjectorModel, p: Plan) => byThrow(m.lenses).map((l) => fitLens(m, l, p)).filter((f, i, all) => all.findIndex((g) => g.name === f.name) === i);
export const bestLens = (fits: LensFitting[]) => fits.find((f) => f.ok) ?? [...fits].sort((a, b) => Math.abs(a.move) - Math.abs(b.move))[0];

export function luxOf(m: ProjectorModel, p: Plan) { const { w, h } = chipPart(shapeFor(m, p.aspect), m), i = sizeOf(m, p); return (m.lumens * w * h) / (i.width * i.height); }

// Every projector with a lens for this image from this place and enough light, the dimmest first.
export const findProjectors = (models: ProjectorModel[], p: Plan, atLeast: number) => models.flatMap((model) => {
  const lux = luxOf(model, p), lenses = lux >= atLeast ? fitLenses(model, p).filter((f) => f.ok) : [];
  return lenses.length ? [{ model, lux, lenses }] : [];
}).sort((a, b) => a.lux - b.lux);

// The changes that bring a lens back inside its limits.
export const moveInto = (f: LensFitting, d: number) => Math.min(f.far, Math.max(f.near, d));
export function resize(m: ProjectorModel, f: LensFitting, p: Plan): Plan { // the largest or smallest image, from as near to where the projector is as the lens allows
  const i = sizeOf(m, p), q = { ...p, width: f.sizes![f.size === 'big' ? 1 : 0] * (i.width / Math.hypot(i.width, i.height)) };
  return { ...q, distance: moveInto(fitLens(m, f.lens, q), p.distance) };
}
export function level(m: ProjectorModel, f: LensFitting, p: Plan): Plan { // the nearest lens height the shift allows; where that is under the floor, the image goes up instead
  const { height } = sizeOf(m, p), lensHeight = p.bottom + height / 2 - ((p.ceiling ? -f.shiftTo : f.shiftTo) / 100) * height;
  return { ...p, lensHeight: Math.max(0, lensHeight), bottom: p.bottom + Math.max(0, -lensHeight) };
}

// The same set-up as a scene: a screen facing the front and the projector square to it.
export function stageOf(p: Plan): { surfaces: Surface[]; projectors: Projector[] } {
  const m = findModel(p.modelId)!, f = fitLens(m, m.lenses.find((l) => l.id === p.lensId) ?? m.lenses[0], p), { width, height } = sizeOf(m, p), from = p.distance + (f.lens.fit?.nodal ?? 0);
  const set = setOutput(applyModel(createProjector({ name: 'PJ 1', position: [0, p.lensHeight, from], roll: p.ceiling ? Math.PI : 0 }), m, f.lens.id), m, shapeFor(m, p.aspect));
  return { surfaces: [createSurface('wall', { name: 'Screen', position: [0, p.bottom, 0], params: { width, height }, ...(p.gain !== 1 && { gain: p.gain }) })],
    projectors: [clampToLens({ ...set, throwRatio: from / width, shiftH: 0, shiftV: f.shift }).projector] };
}
