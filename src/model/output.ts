// What a projector can send out: its output resolutions (pixel shifting on or off), each with the image shapes that fit on its chip.
// An image of another shape uses only part of the chip, so on the wall it is narrower or lower, with that part's share of the light.
// Its throw ratio and lens shift (%) count for the image itself, as in the makers' sheets. Lumens stay the rated ones: `chip` holds the share that is used (model/fold.ts counts it).
import type { LensSpec, ProjectorModel } from '../library/types';
import type { LensLimits, Projector } from './types';
import { clampShift } from './shift';

type Pixels = { resX: number; resY: number };
export type Output = Pixels & { name?: string }; // name: the projector's own setting, like "Quad Pixel Drive on"; none = the chip's own pixels
const NATIVE = 'native resolution';

const SHAPES: [string, number][] = [['4:3', 4 / 3], ['5:4', 5 / 4], ['16:10', 1.6], ['16:9', 16 / 9], ['17:9', 4096 / 2160]];
const near = (a: number, b: number) => Math.abs(a / b - 1) < 0.01;
const ratio = (r: Pixels) => r.resX / r.resY;
export const shapeName = (r: Pixels) => SHAPES.find(([, a]) => near(ratio(r), a))?.[0] ?? `${ratio(r).toFixed(2)}:1`;
const NAMES: Record<string, string> = { '1024x768': 'XGA', '1280x800': 'WXGA', '1400x1050': 'SXGA+', '1920x1080': 'Full HD', '1920x1200': 'WUXGA', '2560x1600': 'WQXGA' };
export const outputName = (o: Output) => [NAMES[`${o.resX}x${o.resY}`] ?? (o.resX >= 3840 && o.resX <= 4096 ? '4K' : `${o.resX} × ${o.resY}`), o.name ?? NATIVE].join(', ');

export const outputsOf = (m: ProjectorModel): Output[] => m.outputs ?? [m];
const even = (n: number) => 2 * Math.round(n / 2);
// The largest image of each usual shape on this output, its own shape first.
export function shapesOf(o: Output): Pixels[] {
  const own = ratio(o);
  return [{ resX: o.resX, resY: o.resY }, ...([1.6, 16 / 9, 4 / 3].filter((a) => !near(a, own))
    .map((a) => (a < own ? { resX: even(o.resY * a), resY: o.resY } : { resX: o.resX, resY: even(o.resX / a) })))];
}
// The output a projector is set to: the one that holds its pixels, whatever their shape.
export const outputOf = (p: Pixels, m: ProjectorModel): Output | undefined => outputsOf(m).find((o) => shapesOf(o).some((s) => s.resX === p.resX && s.resY === p.resY));

// The part of the chip's width and height that an image of this shape uses.
export function chipPart(p: Pixels, m: Pixels) {
  const k = ratio(p) / ratio(m);
  return Math.abs(k - 1) < 0.002 ? { w: 1, h: 1 } : { w: Math.min(1, k), h: Math.min(1, 1 / k) };
}
// What a projector holds about its output; `chip` only when part of the chip stays dark.
export function outputFields(r: Pixels, m: ProjectorModel): Pixels & { chip?: number } {
  const { w, h } = chipPart(r, m);
  return { resX: r.resX, resY: r.resY, chip: w * h < 1 ? w * h : undefined };
}

// The lens's range for an image that uses this part of the chip.
export function limitsFor(l: LensSpec, { w, h }: { w: number; h: number }): LensLimits {
  const by = (v: number, k: number) => (k === 1 ? v : +(v / k).toFixed(3));
  return { throwMin: by(l.throwMin, w), throwMax: by(l.throwMax, w), shiftHMin: by(l.shiftHMin, w), shiftHMax: by(l.shiftHMax, w), shiftVMin: by(l.shiftVMin, h), shiftVMax: by(l.shiftVMax, h),
    ...(l.shiftCutH && l.shiftCutV && { shiftCutH: by(l.shiftCutH, w), shiftCutV: by(l.shiftCutV, h) }) };
}

// Another resolution or shape on the same projector: zoom, shift and place stay as they are, so the image keeps its centre on the chip and only its edges move.
export function setOutput(p: Projector, m: ProjectorModel, { resX, resY }: Pixels): Projector {
  const was = chipPart(p, m), part = chipPart({ resX, resY }, m), w = part.w / was.w, h = part.h / was.h;
  const lens = m.lenses.find((l) => l.id === p.ref.lensId), limits = lens && limitsFor(lens, part), zoom = p.throwRatio / w;
  const [shiftH, shiftV] = limits ? clampShift(limits, p.shiftH / w, p.shiftV / h) : [p.shiftH / w, p.shiftV / h]; // only against the rounding of the limits
  return { ...p, ...outputFields({ resX, resY }, m), shiftH, shiftV,
    throwRatio: limits ? Math.min(limits.throwMax, Math.max(limits.throwMin, zoom)) : zoom, ...(limits && { limits }) };
}
// The same shape on another output of the projector, or its own shape when it has no such one.
export const sameShape = (p: Pixels, o: Output) => shapesOf(o).find((s) => near(ratio(s), ratio(p))) ?? o;

// "16:9, 90 % of the chip, Quad Pixel Drive on": what the report says under the pixels.
export function outputText(p: Pixels, m?: ProjectorModel) {
  if (!m) return shapeName(p);
  const { w, h } = chipPart(p, m), o = outputOf(p, m);
  return [shapeName(p), w * h < 1 && `${Math.round(100 * w * h)} % of the chip`, o && (o.name ?? NATIVE)].filter(Boolean).join(', ');
}
