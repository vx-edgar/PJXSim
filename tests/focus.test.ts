import { expect, test } from 'vitest';
import { blurOf, focused, glassOf, sharpnessAt, sharpOf, sharpRange, SHARP, useGlass } from '../src/model/focus';
import { createProjector } from '../src/model/projector';
import panasonic from '../src/library/data/panasonic.json';
import type { ProjectorModel } from '../src/library/types';

const models = panasonic as unknown as ProjectorModel[];
const on = (model: string, lens: string, throwRatio: number) => {
  const m = models.find((x) => x.model === model)!, l = m.lenses.find((x) => x.name === lens)!;
  return { m, l, p: createProjector({ position: [0, 0, 0], throwRatio, resX: m.resX, resY: m.resY, limits: { throwMin: l.throwMin, throwMax: l.throwMax, shiftHMin: 0, shiftHMax: 0, shiftVMin: 0, shiftVMax: 0 } }) };
};

test('sharpness is the contrast a round blur leaves in one-pixel lines', () => {
  expect([0, 0.5, 1, 2, 2.44, 9].map((b) => +sharpOf(b).toFixed(3))).toEqual([1, 0.925, 0.722, 0.181, 0, 0]); // 2·J1(x)/x at x = π·b/2, from tables of J1
  let last = 1;
  for (let b = 0.01; b < 3; b += 0.01) { const s = sharpOf(b); expect(s).toBeLessThanOrEqual(last); expect(last - s).toBeLessThan(0.01); last = s; } // smooth, never back up
});

test('the lens figures come from the zoom, the F-number and the chip’s own pixels', () => {
  const { m, l, p } = on('PT-RQ35K2', 'ET-D75LE10', 1.3); // 3840 shown, from 1920 mirrors on a 0.96 in chip: 10.77 µm each
  const g = glassOf({ ...p, throwRatio: l.throwMin }, m, l)!, [wide] = l.info!.focal!.match(/[\d.]+/g)!.map(Number);
  expect([g.focal, g.stop]).toEqual([wide, 2.5]);
  expect(g.reach).toBeCloseTo((wide / 1000) ** 2 / (2.5 * 10.77e-6), 1);
  expect(glassOf(p, m, { info: {} })).toBeNull();
  expect(glassOf(p, { resX: 3840, resY: 2400 }, l)).toBeNull();
});

test('focus: on the image centre, or on a typed distance; sharp from here to there', () => {
  const { m, l, p } = on('PT-MZ20KL', 'ET-EMT850', 7);
  expect(focused(p, 20).lens).toBeUndefined(); // no library: nothing is guessed
  useGlass((x) => glassOf(x, m, l));
  const a = focused(p, 20), b = focused({ ...p, focus: 30 }, 20);
  expect([a.lens!.at, b.lens!.at]).toEqual([20, 30]);
  expect(focused(p, null).lens).toBeUndefined();
  expect(sharpnessAt(a, [0, 0, -20])).toBeCloseTo(1);
  expect(sharpnessAt(a, [3, 0, -20])).toBeCloseTo(1); // depth along the axis counts, not the slanted ray
  const r = sharpRange(a)!;
  for (const z of [r.near, r.far]) expect(sharpOf(blurOf(a.lens!, z))).toBeCloseTo(SHARP, 2);
  expect(r.near).toBeLessThan(20); expect(r.far).toBeGreaterThan(20);
  expect(sharpRange({ ...a, lens: { reach: 5, at: 20 } })!.far).toBe(Infinity);
  useGlass(() => null);
});

test('every Panasonic lens with figures fits its projector: focal length ÷ throw ratio is the chip’s width', () => {
  let n = 0;
  for (const m of models) for (const l of m.lenses) {
    const f = l.info?.focal?.match(/[\d.]+/g)?.map(Number);
    if (!f || !m.chip) continue;
    n++;
    const width = (m.chip * 25.4) / Math.hypot(1, m.resY / m.resX);
    for (const [mm, t] of [[f[0], l.throwMin], [f[f.length - 1], l.throwMax]]) expect(Math.abs(mm / t / width - 1), `${m.model} ${l.name}`).toBeLessThan(0.07);
  }
  expect(n).toBe(769);
});
