import { test, expect } from 'vitest';
import { buildPreset } from '../src/presets/presets';
import { placeProjectors } from '../src/presets/placement';
import { toLocal, basis } from '../src/model/projector';
import { imageSizeAt } from '../src/model/frustum';
import type { ProjectorModel } from '../src/library/types';
import { near } from './helpers';

const model: ProjectorModel = { id: 'm', brand: 'Acme', model: 'X', lumens: 20000, resX: 1920, resY: 1200, source: 'https://x',
  lenses: [{ id: 'l', name: 'L', throwMin: 1.0, throwMax: 1.0, shiftHMin: -10, shiftHMax: 10, shiftVMin: -50, shiftVMax: 50 }] };

test('flat preset makes one wall of the given size', () => {
  const s = buildPreset('flat', { width: 10, height: 3 });
  expect(s).toHaveLength(1);
  expect(s[0].params).toEqual({ width: 10, height: 3 });
});

test('room preset makes four walls and a floor', () => {
  expect(buildPreset('room', { width: 10, depth: 8, height: 4 }).map((s) => s.kind).sort()).toEqual(['floor', 'wall', 'wall', 'wall', 'wall']);
});

test('two projectors on a 10 m wall with 15 % overlap tile the width', () => {
  const { projectors, warnings } = placeProjectors({ target: 'flat', dims: { width: 10, height: 3 }, model, lensId: 'l', count: 2, overlapPct: 15, arrangement: 'row' });
  const w = 10 / (2 - 0.15);
  expect(projectors).toHaveLength(2);
  const xs = projectors.map((p) => p.position[0]).sort((a, b) => a - b);
  near(xs[0], -(w - 0.15 * w) / 2, 1e-6);
  near(xs[1], (w - 0.15 * w) / 2, 1e-6);
  for (const p of projectors) {
    near(basis(p).forward[2], -1, 1e-9); // square-on to the wall
    near(imageSizeAt(p, p.position[2]).width, w, 1e-6);
  }
  expect(warnings).toEqual([]);
});

test('warns when the image is shorter than the wall', () => {
  const { warnings } = placeProjectors({ target: 'flat', dims: { width: 10, height: 6 }, model, lensId: 'l', count: 2, overlapPct: 15, arrangement: 'row' });
  expect(warnings).toContain('Image is shorter than the wall: add a row or pick a wider lens');
});

test('room ring: one projector per wall, aimed at its centre', () => {
  const dims = { width: 10, depth: 8, height: 4 };
  const { projectors } = placeProjectors({ target: 'room', dims, model, lensId: 'l', count: 4, overlapPct: 15, arrangement: 'ring' });
  expect(projectors).toHaveLength(4);
  const centres: [number, number, number][] = [[0, 2, -4], [0, 2, 4], [-5, 2, 0], [5, 2, 0]];
  for (const c of centres) {
    const p = projectors.find((q) => { const l = toLocal(q, c); return Math.abs(l.x) < 1e-6 && Math.abs(l.y) < 1e-6 && l.z > 0; });
    expect(p, `nobody aims at ${c}`).toBeDefined();
  }
});
