// How sharp a projector's picture is where it lands, from the maker's focal length, F-number and chip size. An ESTIMATE of focus alone:
// a perfect lens filled with light; lens errors, corners and haze are not in it.
// Out of focus, a pixel spreads into a disc focal² ÷ (F-number × pixel on the chip) × |1/focus − 1/depth| pixels wide, depths along the lens axis.
// Sharpness = the contrast left in the finest detail (lines one pixel wide): 100 % in focus, 72 % at a one-pixel disc, 0 from about 2.4 pixels on.
// The analysis shaders work out the same (blurOf, sharpOf): keep them in step.
import type { LensSpec, ProjectorModel } from '../library/types';
import type { Projector, Vec3 } from './types';
import { basis } from './projector';
import { tipOffset } from './hardware';
import { dot, sub } from '../core/vec';

export interface Glass { focal: number; stop: number; reach: number } // mm, F-number, and focal² ÷ (F-number × pixel) in metres: focused there, a point at infinity spreads over one pixel
const pair = (s?: string) => { const n = (s?.match(/[\d.]+/g) ?? []).map(Number); return n.length ? [n[0], n[n.length - 1]] : null; };

// null when the maker's figures are not in the library.
export function glassOf(p: Projector, m?: Pick<ProjectorModel, 'chip'>, l?: Pick<LensSpec, 'info'>): Glass | null {
  const f = pair(l?.info?.focal), n = pair(l?.info?.fNumber), { throwMin, throwMax } = p.limits;
  if (!f || !n || !m?.chip) return null;
  const t = throwMax > throwMin ? Math.min(1, Math.max(0, (p.throwRatio - throwMin) / (throwMax - throwMin))) : 0;
  const focal = f[0] + (f[1] - f[0]) * t, stop = n[0] + (n[1] - n[0]) * t;
  const across = p.resX === 3840 ? 1920 : p.resX; // every 3840-wide model shifts a 1920-wide chip about; the chip's own pixels count
  const pixel = (m.chip * 25.4) / Math.hypot(1, p.resY / p.resX) / across;
  return { focal, stop, reach: (focal * focal) / (stop * pixel) / 1000 };
}

// The library tells what glass a projector has (library.ts); a share preview has no library, and no sharpness map.
let find: (p: Projector) => Glass | null = () => null;
export const useGlass = (f: typeof find) => { find = f; };
export const glass = (p: Projector) => find(p);

// The projector as the sharpness figures need it. depth: how far along the lens axis its image centre lands, which it is focused on unless a distance was typed.
export function focused(p: Projector, depth: number | null): Projector {
  const g = glass(p), at = p.focus == null ? depth : p.focus + tipOffset(p);
  return g && at && at > 0 ? { ...p, lens: { reach: g.reach, at } } : p;
}

export const blurOf = (l: { reach: number; at: number }, depth: number) => l.reach * Math.abs(1 / l.at - 1 / depth);
// Contrast that a disc of `blur` pixels leaves in one-pixel lines: 2·J1(x)/x with x = π·blur/2, as its series.
export function sharpOf(blur: number): number {
  if (blur >= 2.44) return 0;
  const q = ((Math.PI * blur) / 4) ** 2;
  return Math.max(0, 1 - (q / 2) * (1 - (q / 6) * (1 - (q / 12) * (1 - (q / 20) * (1 - (q / 30) * (1 - q / 42))))));
}
// 0–1 at a point its light reaches; null without the maker's figures.
export function sharpnessAt(p: Projector, point: Vec3, forward = basis(p).forward): number | null {
  const z = dot(sub(point, p.position), forward);
  return p.lens && z > 0 ? sharpOf(blurOf(p.lens, z)) : null;
}

export const SHARP = 0.7; // counts as sharp from here up
const SHARP_BLUR = 1.043; // the disc that leaves it
// From where to where a flat surface square to the lens stays sharp, metres from the lens front, as throw distances are shown; far is Infinity when there is no end.
export function sharpRange(p: Projector): { at: number; near: number; far: number } | null {
  if (!p.lens) return null;
  const { reach, at } = p.lens, k = (at * SHARP_BLUR) / reach, tip = tipOffset(p);
  return { at: at - tip, near: Math.max(0, at / (1 + k) - tip), far: k >= 1 ? Infinity : at / (1 - k) - tip };
}

// The map's colours, 0 to 100 %, evenly spread; the view, the legend and the reports blend smoothly through them.
export const SHARP_HEX = ['#e8202a', '#ff8c00', '#f2e01c', '#7fdc4a', '#0ea35c'];
export const SHARP_CSS = `linear-gradient(90deg, ${SHARP_HEX.join(', ')})`, GOOD_FIRST_CSS = SHARP_CSS.replace('90', '270'); // the second: green on the left, for stretch and acuity
