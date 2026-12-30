// Edits of a picture (crop, turn, brightness, contrast, grey, invert): the sums, without any drawing. The drawing is in ui/PictureDialog.tsx.
import type { Surface } from './types';

// Every file in project.assets a surface needs.
export const assetsOf = (s: Surface) => [s.model?.assetId, s.image, s.plan, s.planFrom?.asset];

export type Crop = [x: number, y: number, w: number, h: number]; // shares (0 to 1) of the turned picture, from its top left
export interface PictureEdit { turn: 0 | 90 | 180 | 270; straighten: number; crop: Crop; brightness: number; contrast: number; grey: boolean; invert?: boolean; } // clockwise degrees; percent, 100 = as it is
export const NO_EDIT: PictureEdit = { turn: 0, straighten: 0, crop: [0, 0, 1, 1], brightness: 100, contrast: 100, grey: false, invert: false };
export const isEdited = (e: PictureEdit) => JSON.stringify({ ...NO_EDIT, ...e }) !== JSON.stringify(NO_EDIT);

// The picture's size once turned: the box round it.
export function turnedSize(w: number, h: number, e: PictureEdit): [number, number] {
  const a = (e.turn + e.straighten) * Math.PI / 180, s = Math.abs(Math.sin(a)), c = Math.abs(Math.cos(a));
  return [w * c + h * s, w * s + h * c];
}
export function editedSize(w: number, h: number, e: PictureEdit): [number, number] { const [W, H] = turnedSize(w, h, e); return [W * e.crop[2], H * e.crop[3]]; }

// A quarter turn, with the crop staying on the same part of the picture.
export function quarterTurn(e: PictureEdit, clockwise: boolean): PictureEdit {
  const [x, y, w, h] = e.crop;
  return { ...e, turn: ((e.turn + (clockwise ? 90 : 270)) % 360) as PictureEdit['turn'], crop: clockwise ? [1 - y - h, x, h, w] : [y, 1 - x - w, h, w] };
}

// The crop after dragging it by its middle ('') or by a side or corner ('n', 'se'…); it stays in the picture.
const LEAST = 0.02;
export function dragCrop([x, y, w, h]: Crop, grip: string, dx: number, dy: number): Crop {
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  if (!grip) return [clamp(x + dx, 0, 1 - w), clamp(y + dy, 0, 1 - h), w, h];
  let r = x + w, b = y + h;
  if (grip.includes('w')) x = clamp(x + dx, 0, r - LEAST);
  if (grip.includes('e')) r = clamp(r + dx, x + LEAST, 1);
  if (grip.includes('n')) y = clamp(y + dy, 0, b - LEAST);
  if (grip.includes('s')) b = clamp(b + dy, y + LEAST, 1);
  return [x, y, r - x, b - y];
}

// Grey, then inverted, then brightness, then contrast round the middle, on RGBA bytes.
export function tone(px: Uint8ClampedArray, e: PictureEdit) {
  if (e.brightness === 100 && e.contrast === 100 && !e.grey && !e.invert) return;
  const at = Uint8ClampedArray.from({ length: 256 }, (_, v) => ((e.invert ? 255 - v : v) * e.brightness / 100 - 127.5) * e.contrast / 100 + 127.5);
  for (let i = 0; i < px.length; i += 4) {
    if (e.grey) px[i] = px[i + 1] = px[i + 2] = 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
    px[i] = at[px[i]]; px[i + 1] = at[px[i + 1]]; px[i + 2] = at[px[i + 2]];
  }
}
