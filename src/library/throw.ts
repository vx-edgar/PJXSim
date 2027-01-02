// The maths of the throw calculator (ui/ThrowCalc.tsx), from the same library and formulas as the stage, so "Open in 3D" gives the same figures. Metres; estimates for light.
import { applyModel, clampToLens, createProjector } from '../model/projector';
import { createSurface } from '../model/project';
import { imageOutside } from '../model/frustum';
import { chipPart, limitsFor, outputsOf, setOutput, shapesOf } from '../model/output';
import { clampShift, shiftOutline } from '../model/shift';
import { bodyToBeam, lensFront, mountPoint, toBeam, NO_FIT } from '../model/hardware';
import type { BodyShape, LensLimits, Projector, Surface, Vec3 } from '../model/types';
import { byThrow, findModel, imageLimits } from './library';
import type { LensSpec, ProjectorModel } from './types';

// What the person set: image width, its bottom edge over the floor, lens front to screen, lens over the floor and beside the middle of the screen (+ right, facing it).
export interface Plan { modelId: string; lensId: string; aspect: number; width: number; bottom: number; distance: number; lensHeight: number; side: number; ceiling: boolean; ambient: number; gain: number }
export interface LensFitting {
  lens: LensSpec; name: string; limits: LensLimits;
  near: number; far: number; move: number; // lens front to screen it covers this image from; move: how far to go to be in it (+ back, - closer)
  sizes?: [number, number]; size: 'big' | 'small' | null; // the maker's smallest and largest image (diagonal)
  shift: number; shiftTo: number; shiftH: number; shiftHTo: number; // vertical and horizontal shift the image needs, as the projector counts it, and the nearest the lens can do
  stand: number; // how low the lens can be with the body and its feet on the floor
  ok: boolean;
}

// The image shape asked for, or the projector's own when it can't do it.
export const shapeFor = (m: ProjectorModel, aspect: number) => { const all = shapesOf(outputsOf(m)[0]); return all.find((s) => Math.abs(s.resX / s.resY / aspect - 1) < 0.01) ?? all[0]; };
export const sizeOf = (m: ProjectorModel | undefined, p: Plan) => { const s = m && shapeFor(m, p.aspect), a = s ? s.resX / s.resY : p.aspect; return { width: p.width, height: p.width / a }; };

export function fitLens(m: ProjectorModel, lens: LensSpec, p: Plan): LensFitting {
  const shape = shapeFor(m, p.aspect), limits = limitsFor(lens, chipPart(shape, m)), { width, height } = sizeOf(m, p), behind = lens.fit?.nodal ?? 0; // the beam starts this far behind the lens front
  const near = limits.throwMin * width - behind, far = limits.throwMax * width - behind, d = p.distance, stand = standOf(m, lens, p.ceiling);
  const move = d < near - 0.005 ? near - d : d > far + 0.005 ? far - d : 0; // half a centimetre: typed distances are rounded
  const sizes = imageLimits({ ref: { modelId: m.id, lensId: lens.id }, ...shape }), size = imageOutside({ width, height }, sizes);
  const up = ((p.bottom + height / 2 - Math.max(stand, p.lensHeight)) / height) * 100, shift = p.ceiling ? -up : up, shiftH = ((p.ceiling ? 100 : -100) * p.side) / width || 0, [shiftHTo, shiftTo] = clampShift(limits, shiftH, shift);
  return { lens, name: lens.name.replace(/ · beam \w+$/, ''), limits, near, far, move, sizes, size, shift, shiftTo, shiftH, shiftHTo, stand, ok: !move && !size && Math.abs(shift - shiftTo) < 0.5 && Math.abs(shiftH - shiftHTo) < 0.5 };
}
// Every lens of a projector, shortest throw first. One that only differs in the way its beam leaves (up, down, left, right) is listed once, as the one that leaves the body level.
export const fitLenses = (m: ProjectorModel, p: Plan) => byThrow(m.lenses).map((l) => fitLens(m, l, p)).filter((f, _, all) => { const same = all.filter((g) => g.name === f.name); return f === (same.find((g) => !g.lens.fit?.turnPitch) ?? same[0]); });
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
// From where to where a lens shifts up and down (axis 1) at this much sideways, or sideways (axis 0) at this much up or down.
function spanOf(L: LensLimits, axis: 0 | 1, other: number) {
  const o = shiftOutline(L), c = 1 - axis, at = Math.min(Math.max(...o.map((a) => a[c])), Math.max(Math.min(...o.map((a) => a[c])), other));
  const on = o.flatMap((a, i) => { const b = o[(i + 1) % o.length], d = b[c] - a[c], t = d ? (at - a[c]) / d : 0; return t < -1e-9 || t > 1 + 1e-9 || (!d && Math.abs(at - a[c]) > 1e-9) ? [] : d ? [a[axis] + t * (b[axis] - a[axis])] : [a[axis], b[axis]]; });
  return [Math.min(...on), Math.max(...on)];
}
// How high the lens can stand for this image, lowest and highest, and how far beside the middle of the screen, left and right.
export const sidesOf = (f: LensFitting, p: Plan, width: number) => spanOf(f.limits, 0, f.shiftTo).map((h) => ((p.ceiling ? 1 : -1) * h * width) / 100).sort((a, b) => a - b) as [number, number];
export const heightsOf = (f: LensFitting, p: Plan, height: number) => spanOf(f.limits, 1, f.shiftHTo).map((v) => Math.max(f.stand, p.bottom + height / 2 - ((p.ceiling ? -1 : 1) * v * height) / 100)).sort((a, b) => a - b) as [number, number];
// The plan with the projector where its lens can throw this image from: its distance, and its shift up, down and sideways.
export function within(m: ProjectorModel, p: Plan): Plan { const f = fitLens(m, m.lenses.find((l) => l.id === p.lensId) ?? m.lenses[0], p), q = { ...p, distance: moveInto(f, p.distance), lensHeight: Math.max(f.stand, p.lensHeight) }; return Math.hypot(f.shift - f.shiftTo, f.shiftH - f.shiftHTo) < 1e-6 ? q : level(m, f, q); }
// The plan with a lens that fits where the projector stands: the one it has as long as that fits, else the shortest that does, else the nearest.
export function withLens(m: ProjectorModel, p: Plan): Plan { const fits = fitLenses(m, p), f = fits.find((x) => x.ok && x.lens.id === p.lensId) ?? bestLens(fits); return { ...p, lensId: f.lens.id, lensHeight: Math.max(f.stand, p.lensHeight) }; }
export function level(m: ProjectorModel, f: LensFitting, p: Plan): Plan { // the nearest place the shift allows; where the body would sink into the floor, the image goes up instead
  const { width, height } = sizeOf(m, p), lensHeight = p.bottom + height / 2 - ((p.ceiling ? -f.shiftTo : f.shiftTo) / 100) * height;
  return { ...p, side: ((p.ceiling ? 1 : -1) * f.shiftHTo * width) / 100 || 0, lensHeight: Math.max(f.stand, lensHeight), bottom: p.bottom + Math.max(0, f.stand - lensHeight) };
}

// The projector as it stands with this lens, in metres from the lens front: x right seen from behind, y up, z away from the screen. Periscope and mirror lenses turn the body to the side or around; on the ceiling all of it is upside down.
export function bodyOf(m: ProjectorModel, lens: LensSpec, ceiling: boolean) {
  const b: BodyShape = m.body ?? { width: 0.5, height: 0.2, depth: 0.5, mountX: 0, mountY: 0.1 }, fit = lens.fit ?? NO_FIT, t = bodyToBeam(b, fit), { width: w, height: h, depth: d } = b;
  const at = (q: Vec3): Vec3 => { const [x, y, z] = toBeam(t, q), turn = ceiling ? -1 : 1; return [turn * x, turn * y, z + fit.nodal]; };
  const box = (x: number, y: number, z: number, rx: number, ry: number, rz: number) => { const a = at([x - rx, y - ry, z - rz]), c = at([x + rx, y + ry, z + rz]); return [a.map((v, i) => Math.min(v, c[i])), a.map((v, i) => Math.max(v, c[i]))] as [Vec3, Vec3]; };
  const mount = mountPoint(b), front = fit.exit ?? lensFront(b, fit), foot = b.feet || 0.04;
  return { size: Math.max(w, d), case: box(0, 0, 0, w / 2, h / 2, d / 2), feet: [-1, 1].flatMap((i) => [-1, 1].map((j) => box(i * w * 0.36, -h / 2 - foot / 2, j * d * 0.36, 0.03, foot / 2, 0.03))), lens: ([mount, [mount[0], mount[1], front[2]], front] as Vec3[]).map(at) };
}

// How far the lowest part of the projector, its feet too, is under the lens front.
export const standOf = (m: ProjectorModel, lens: LensSpec, ceiling: boolean) => { const b = bodyOf(m, lens, ceiling); return Math.max(0, ...[b.case, ...b.feet].map(([low]) => -low[1])); };

// What is free around a body that stands between its lens and the screen (mirror lenses): from the screen to it, and from the nearest edge of the image to it, up or down. Null for the others, whose lens comes first.
export function gapsOf(p: Plan, height: number, body: ReturnType<typeof bodyOf>) {
  const near = p.distance + body.case[0][2]; if (body.case[0][2] > -0.01) return null;
  const all = [body.case, ...body.feet].flat().concat(body.lens).map((v) => p.lensHeight + v[1]), low = Math.min(...all), high = Math.max(...all), top = p.bottom + height;
  return { near, edge: high < p.bottom ? [high, p.bottom] : low > top ? [top, low] : null };
}

// The same set-up as a scene: a screen facing the front and the projector square to it.
export function stageOf(p: Plan): { surfaces: Surface[]; projectors: Projector[] } {
  const m = findModel(p.modelId)!, f = fitLens(m, m.lenses.find((l) => l.id === p.lensId) ?? m.lenses[0], p), { width, height } = sizeOf(m, p), from = p.distance + (f.lens.fit?.nodal ?? 0);
  const set = setOutput(applyModel(createProjector({ name: 'PJ 1', position: [p.side, p.lensHeight, from], roll: p.ceiling ? Math.PI : 0 }), m, f.lens.id), m, shapeFor(m, p.aspect));
  return { surfaces: [createSurface('wall', { name: 'Screen', position: [0, p.bottom, 0], params: { width, height }, ...(p.gain !== 1 && { gain: p.gain }) })],
    projectors: [clampToLens({ ...set, throwRatio: from / width, shiftH: f.shiftH, shiftV: f.shift }).projector] };
}
