import { describe, it, expect } from 'vitest';
import { dragCrop, editedSize, isEdited, NO_EDIT, quarterTurn, tone, turnedSize, type PictureEdit } from '../src/model/picture';

const close = (a: number[], b: number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 9));
describe('picture edits', () => {
  it('sizes follow the turn and the crop', () => {
    close(turnedSize(200, 100, { ...NO_EDIT, turn: 90 }), [100, 200]);
    close(turnedSize(100, 100, { ...NO_EDIT, straighten: 45 }), [100 * Math.SQRT2, 100 * Math.SQRT2]);
    close(editedSize(200, 100, { ...NO_EDIT, turn: 270, crop: [0, 0, 0.5, 0.25] }), [50, 50]);
  });
  it('a quarter turn keeps the crop on the same part, and four are none', () => {
    const e: PictureEdit = { ...NO_EDIT, crop: [0, 0, 0.5, 0.2] }; // top left, wide
    close(quarterTurn(e, true).crop, [0.8, 0, 0.2, 0.5]); close(quarterTurn(e, false).crop, [0, 0.5, 0.2, 0.5]);
    let f = e; for (let i = 0; i < 4; i++) f = quarterTurn(f, true); expect(f.turn).toBe(0); close(f.crop, e.crop);
  });
  it('the crop stays in the picture and never vanishes', () => {
    close(dragCrop([0.2, 0.2, 0.5, 0.5], '', 1, -1), [0.5, 0, 0.5, 0.5]);
    close(dragCrop([0.2, 0.2, 0.5, 0.5], 'nw', 1, -1), [0.68, 0, 0.02, 0.7]);
    close(dragCrop([0.2, 0.2, 0.5, 0.5], 'e', 0.1, 0.4), [0.2, 0.2, 0.6, 0.5]);
  });
  it('tones', () => {
    const px = (e: Partial<PictureEdit>) => { const p = Uint8ClampedArray.of(200, 100, 0, 255); tone(p, { ...NO_EDIT, ...e }); return [...p]; };
    expect(px({})).toEqual([200, 100, 0, 255]); expect(px({ brightness: 50 })).toEqual([100, 50, 0, 255]); expect(px({ contrast: 200 })).toEqual([255, 72, 0, 255]);
    const g = px({ grey: true }); expect(g[0]).toBe(g[2]); expect(g[0]).toBe(114);
    expect(px({ invert: true })).toEqual([55, 155, 255, 255]); expect(px({ invert: true, brightness: 50 })).toEqual([28, 78, 128, 255]);
  });
  it('knows when nothing was changed', () => { expect(isEdited({ ...NO_EDIT })).toBe(false); expect(isEdited({ ...NO_EDIT, grey: true })).toBe(true); expect(isEdited({ ...NO_EDIT, invert: true })).toBe(true); const { invert, ...old } = NO_EDIT; expect(isEdited(old)).toBe(false); });
});
