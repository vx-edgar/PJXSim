import { test, expect } from 'vitest';
import { createProjector } from '../src/model/projector';
import { brightestLux, contrastRatio, contrastWord, luxAt, nitsFromLux, pixelSizeAt, pixelDensityAt, acuityAt, pixelShapeAt } from '../src/model/photometry';
import type { Vec3 } from '../src/model/types';
import { near } from './helpers';
import { valueOf } from '../src/ui/Legend';

const p = createProjector({ position: [0, 0, 5], throwRatio: 1, resX: 1920, resY: 1080, lumens: 10000 });
const wallN: Vec3 = [0, 0, 1];
const area = 5 * 5 * 1080 / 1920;

test('pixel size on a square-on wall is uniform', () => {
  near(pixelSizeAt(p, [0, 0, 0], wallN)!, 5000 / 1920);
  near(pixelSizeAt(p, [2, 1, 0], wallN)!, 5000 / 1920);
});

test('lux estimate = lumens / area on a square-on wall', () => {
  near(luxAt(p, [0, 0, 0], wallN), 10000 / area);
  near(luxAt(p, [2, -1, 0], wallN), 10000 / area);
  near(luxAt(p, [0, 0, 0], wallN, 0.8), 8000 / area);
});

test('Coverage compares projectors by the lux at their image centre: twice as far is a quarter, half the lumens is half', () => {
  const far = { ...p, id: 'far', position: [0, 0, 10] as Vec3 }, weak = { ...p, id: 'weak', lumens: 5000 };
  const wall = () => ({ point: [0, 0, 0] as Vec3, normal: wallN });
  const top = brightestLux([far, p, weak], wall);
  near(top, 10000 / area);
  near(luxAt(far, [0, 0, 0], wallN) / top, 0.25); near(luxAt(weak, [0, 0, 0], wallN) / top, 0.5);
  near(brightestLux([p, far], (id) => (id === 'far' ? wall() : null)), 10000 / area / 4); // one that misses the surfaces doesn't count
  expect(brightestLux([], wall)).toBe(0);
});

test('back face gets no light and no pixels', () => {
  expect(luxAt(p, [0, 0, 0], [0, 0, -1])).toBe(0);
  expect(pixelSizeAt(p, [0, 0, 0], [0, 0, -1])).toBeNull();
});

test('oblique 60 deg surface: lux halves, pixel area doubles', () => {
  const n: Vec3 = [0, Math.sin(Math.PI / 3), Math.cos(Math.PI / 3)];
  near(luxAt(p, [0, 0, 0], n), 10000 / area * 0.5, 1e-6);
  near(pixelSizeAt(p, [0, 0, 0], n)! ** 2, (5000 / 1920) ** 2 * 2, 1e-6);
});

test('pixel shape: square straight on, twice as long as wide at 60 degrees, and long × short is the pixel area', () => {
  const flat = pixelShapeAt(p, [0, 0, 0], wallN)!;
  near(flat.stretch, 1); near(flat.long, 5000 / 1920);
  for (const n of [[0, Math.sin(Math.PI / 3), 0.5], [Math.sin(Math.PI / 3), 0, 0.5]] as Vec3[]) {
    const s = pixelShapeAt(p, [0, 0, 0], n)!;
    near(s.stretch, 2, 1e-6); near(s.long, (2 * 5000) / 1920, 1e-6); near(s.short, 5000 / 1920, 1e-6);
  }
  const shifted = createProjector({ position: [2, 3, 5], pan: 0.5, tilt: -0.4, roll: 0.3, throwRatio: 0.8, shiftV: 30, resX: 1920, resY: 1200 }), at: Vec3 = [0.5, 1, 0];
  const s = pixelShapeAt(shifted, at, wallN), mm = pixelSizeAt(shifted, at, wallN);
  expect(mm).not.toBeNull(); near(Math.sqrt(s!.long * s!.short), mm!, 1e-6);
  expect(pixelShapeAt(p, [0, 0, 0], [0, 0, -1])).toBeNull();
});

test('nits for a matte surface = lux / pi', () => {
  near(nitsFromLux(Math.PI * 100), 100);
});

test('pixel density at TR 1, 5 m, 1920 wide = 384 px/m', () => {
  near(pixelDensityAt(p, [0, 0, 0], wallN)!, 384, 1e-6);
});

test('acuity: 2.604 mm pixel seen from 10 m is about 0.895 arcmin', () => {
  near(acuityAt(p, [0, 0, 0], wallN, [0, 0, 10])!, 0.895, 0.001);
});

test('ambient light never changes the projector lux, it lowers the contrast', () => {
  const x = { lux: 300, pix: 1 }, s = (brightnessUnit: string, ambient: number) => ({ pixelUnit: 'mm', brightnessUnit, ambient });
  expect(valueOf(s('lux', 750), 'brightness', x)).toBe(300);
  near(valueOf(s('nits', 750), 'brightness', x), 300 / Math.PI);
  near(valueOf(s('contrast', 100), 'brightness', x), 4);
  near(valueOf(s('contrast', 300), 'brightness', x), 2);
  expect(Number.isFinite(valueOf(s('contrast', 0), 'brightness', x))).toBe(true); // a dark room
  expect([contrastRatio(300, 750), 4, 7, 21].map(contrastWord)).toEqual(['washed out', 'weak', 'readable', 'strong']);
});

test('gain scales nits, never lux; a gain above 1 raises the Coverage reference, one below leaves it', () => {
  near(nitsFromLux(500), 159.15, 0.01); near(nitsFromLux(500, 1.3), 206.9, 0.01);
  const at = (gain?: number) => brightestLux([p], () => ({ point: [0, 0, 0], normal: wallN, gain }));
  near(at(0.5), at()); near(at(1.5), 1.5 * at());
  expect(valueOf({ pixelUnit: 'mm', brightnessUnit: 'nits' }, 'brightness', { lux: Math.PI, gain: 0.8, pix: 1 })).toBeCloseTo(0.8, 6);
  expect(valueOf({ pixelUnit: 'mm', brightnessUnit: 'contrast', ambient: 10 }, 'brightness', { lux: 90, gain: 0.3, pix: 1 })).toBeCloseTo(10, 6);
});
