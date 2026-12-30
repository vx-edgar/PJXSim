import { readFileSync } from 'node:fs';
import { test, expect } from 'vitest';
import christie from '../src/library/data/christie.json';
import type { ProjectorModel } from '../src/library/types';
import { beamDirection, beamStart, lensFront } from '../src/model/hardware';
import { holePatches } from './holes';

const models = christie as unknown as ProjectorModel[];
const meshes: Record<string, { p: string; i: string; i32?: boolean; q: number }> = JSON.parse(readFileSync('public/library/christie-meshes.json', 'utf8')).meshes;
const bytes = (s: string) => { const b = Buffer.from(s, 'base64'); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const points = (k: string) => Float32Array.from(new Int16Array(bytes(meshes[k].p)), (v) => v * meshes[k].q);
const range = (P: Float32Array, a: number) => { let lo = Infinity, hi = -Infinity; for (let i = a; i < P.length; i += 3) { lo = Math.min(lo, P[i]); hi = Math.max(hi, P[i]); } return [lo, hi]; };

test('Christie: every shape is there, and every shape in the file is used', () => {
  const used = new Set(models.flatMap((m) => [m.body!.mesh!, ...m.lenses.flatMap((l) => l.shape?.mesh ?? [])]));
  expect(new Set(Object.keys(meshes))).toEqual(used);
  // only the Captiva has no lens of its own: its mirror is inside the case
  expect(models.filter((m) => m.lenses.some((l) => !l.shape)).map((m) => m.model)).toEqual(['Captiva DWU500S']);
});

test('Christie: each case has the size on its sheet, its lens front is where the drawing says', () => {
  for (const m of models) {
    const P = points(m.body!.mesh!), size = [0, 1, 2].map((a) => range(P, a)), b = m.body!;
    expect(Math.abs(size[0][1] - size[0][0] - b.width), m.model).toBeLessThan(0.007); // knobs and screws stand out a little
    expect(size[2][0], m.model).toBeCloseTo(-b.depth / 2, 2); // the front, which the lens stands out from
    expect(size[1][0], m.model).toBeCloseTo(-b.height / 2 - b.feet!, 3);
    for (const l of m.lenses) {
      expect(l.fit!.protrusion).toBe(l.info!.l1);
      if (l.shape) expect(Math.abs(range(points(l.shape.mesh!), 2)[0]), `${m.model} ${l.name}`).toBeLessThan(0.009); // the lens front is its origin
    }
  }
});

test('Christie: the beam starts inside the lens, and bent lenses send it the right way', () => {
  for (const m of models) for (const l of m.lenses) {
    const f = l.fit!, name = `${m.model} ${l.name}`, d = beamDirection(f), at = beamStart(m.body!, f);
    if (/140-133108/.test(l.id)) { expect(d[2], name).toBeCloseTo(1); continue; } // the mirror sends it back over the projector
    expect(d[f.turnYaw ? 0 : 2], name).toBeCloseTo(-1); // to the left, or straight ahead
    if (!l.shape) continue;
    const P = points(l.shape.mesh!), o = lensFront(m.body!, { ...f, exit: undefined });
    for (const a of [0, 1, 2]) { const [lo, hi] = range(P, a); expect(at[a] - o[a], name).toBeGreaterThan(lo - 0.002); expect(at[a] - o[a], name).toBeLessThan(hi + 0.002); }
  }
});

test('Christie: offsets are stored as a share of the whole image, half of the printed figure', () => {
  const lens = (m: string, id: string) => models.find((x) => x.model === m)!.lenses.find((l) => l.id === id)!;
  expect(lens('4K1000-KS', '140-165103')).toMatchObject({ throwMin: 1.24, throwMax: 1.98, shiftVMin: -51, shiftVMax: 51, shiftHMax: 24 }); // printed 102 / 48 %
  expect(lens('DWU1100-GS', '140-101103')).toMatchObject({ shiftVMax: 50, shiftHMax: 15 });
  expect(lens('4K22-HS', '900-300413')).toMatchObject({ shiftVMin: -30, shiftVMax: 60, shiftHMin: -4, shiftHMax: 12.5 });
  for (const m of models) for (const l of m.lenses) { expect(l.info!.source, m.model).toMatch(/^https:\/\/www\.christiedigital\.com\//); if (l.imageDiag) expect(l.imageDiag[0]).toBeLessThan(l.imageDiag[1]); }
});

test('Christie bodies and lenses have no holes you can see into', () => {
  for (const [key, m] of Object.entries(meshes)) {
    const i = bytes(m.i), sides = holePatches(points(key).map((v) => v * 1000), m.i32 ? new Uint32Array(i) : new Uint16Array(i));
    expect(Math.max(...sides), key).toBeLessThan(200);
  }
}, 120000);
