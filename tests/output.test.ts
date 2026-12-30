import { expect, test } from 'vitest';
import panasonic from '../src/library/data/panasonic.json';
import type { ProjectorModel } from '../src/library/types';
import { chipPart, outputName, outputOf, outputsOf, outputText, sameShape, setOutput, shapeName, shapesOf } from '../src/model/output';
import { applyModel, clampToLens, createProjector } from '../src/model/projector';
import { imageSizeAt } from '../src/model/frustum';
import { folded } from '../src/model/fold';
import { luxAt } from '../src/model/photometry';

const models = panasonic as unknown as ProjectorModel[], get = (name: string) => models.find((m) => m.model === name)!;
const on = (name: string, lens?: string) => { const m = get(name); return { m, p: applyModel(createProjector({ position: [0, 0, 0] }), m, m.lenses.find((l) => l.name === lens)?.id ?? m.lenses[0].id) }; };

test('every pixel-shifting Panasonic lists both resolutions and its chip', () => {
  for (const m of models) {
    expect(!!m.outputs, m.model).toBe(m.resX === 3840);
    expect(outputsOf(m)[0], m.model).toMatchObject({ resX: m.resX, resY: m.resY });
    if (m.outputs) expect([m.outputs[1].resX, m.outputs[1].resY]).toEqual(m.native);
    for (const o of outputsOf(m)) for (const s of shapesOf(o)) expect(outputOf(s, m), m.model).toBe(o);
  }
  expect(outputsOf(get('PT-RQ35K2')).map(outputName)).toEqual(['4K, Quad Pixel Drive on', 'WUXGA, native resolution']);
  expect(outputsOf(get('PT-RZ34K2')).map(outputName)).toEqual(['WUXGA, native resolution']);
  expect(shapesOf(get('PT-RQ35K2')).map((s) => `${shapeName(s)} ${s.resX}x${s.resY}`)).toEqual(['16:10 3840x2400', '16:9 3840x2160', '4:3 3200x2400']);
  expect(shapesOf(get('PT-LMX460')).map((s) => `${shapeName(s)} ${s.resX}x${s.resY}`)).toEqual(['4:3 1024x768', '16:10 1024x640', '16:9 1024x576']);
});

test('throw ranges per shape are the ones in the PT-RQ50K sheet', () => {
  const { m, p } = on('PT-RQ50K', 'ET-D3QW300'), range = (i: number) => { const L = setOutput(p, m, shapesOf(m)[i]).limits; return `${shapeName(shapesOf(m)[i])} ${L.throwMin.toFixed(2)}-${L.throwMax.toFixed(2)}`; };
  expect([0, 1, 2, 3].map(range)).toEqual(['17:9 1.11-1.70', '16:10 1.32-2.02', '16:9 1.18-1.81', '4:3 1.58-2.42']); // the sheet prints 2.43 for the last, from unrounded figures
});

test('pixel drive off: same image, half the pixels; lens and shape stay', () => {
  const { m, p } = on('PT-RQ35K2'), off = setOutput(p, m, sameShape(p, outputsOf(m)[1]));
  expect([off.resX, off.resY, off.throwRatio, off.lumens, off.chip]).toEqual([1920, 1200, p.throwRatio, p.lumens, undefined]);
  const end = { ...p, throwRatio: p.limits.throwMax, shiftV: p.limits.shiftVMax };
  for (const s of shapesOf(m)) { const q = setOutput(end, m, s); expect(clampToLens(q).clamped).toEqual([]); }
  expect(imageSizeAt(off, 10)).toEqual(imageSizeAt(p, 10));
  const wide = setOutput(off, m, { resX: 1920, resY: 1080 }), again = applyModel(wide, m, m.lenses[1].id);
  expect([again.resX, again.resY, again.chip]).toEqual([1920, 1080, wide.chip]);
  expect(sameShape(wide, outputsOf(m)[0])).toEqual({ resX: 3840, resY: 2160 });
  expect(outputText(wide, m)).toBe('16:9, 90 % of the chip, native resolution');
  expect(applyModel(wide, get('PT-RZ34K2'), get('PT-RZ34K2').lenses[0].id)).toMatchObject({ resX: 1920, resY: 1200 });
  expect('chip' in applyModel(wide, get('PT-RZ34K2'), get('PT-RZ34K2').lenses[0].id)).toBe(false);
});

test('another shape cuts the image, keeps its middle and its lux, and goes back without a trace', () => {
  const { m, p: p0 } = on('PT-RZ34K2'), p = { ...p0, shiftH: 5, shiftV: 20 };
  for (const s of shapesOf(m)) {
    const q = setOutput(p, m, s), a = imageSizeAt(p, 10), b = imageSizeAt(q, 10), part = chipPart(q, m);
    expect(b.width).toBeCloseTo(a.width * part.w, 6); expect(b.height).toBeCloseTo(a.height * part.h, 2);
    expect(q.shiftH * b.width).toBeCloseTo(p.shiftH * a.width, 6); expect(q.shiftV * b.height).toBeCloseTo(p.shiftV * a.height, 1);
    expect(luxAt(folded(q), [0.1, 0.8, -10], [0, 0, 1], 0.85)).toBeCloseTo(luxAt(folded(p), [0.1, 0.8, -10], [0, 0, 1], 0.85), 0);
    const back = setOutput(q, m, m);
    expect(back.throwRatio).toBeCloseTo(p.throwRatio, 9); expect(back.shiftV).toBeCloseTo(p.shiftV, 9);
    expect(back.limits).toEqual(p.limits); expect(back.lumens).toBe(p.lumens); expect(back.chip).toBeUndefined();
  }
});
