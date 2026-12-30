import 'fake-indexeddb/auto';
import { test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadLibrary, allModels } from '../src/library/library';
import { insideShift } from '../src/model/shift';

await loadLibrary();
const barco = allModels().filter((m) => m.brand === 'Barco' && m.series);
const meshes = JSON.parse(readFileSync('public/library/barco-meshes.json', 'utf8')).meshes;
const lens = (model: string, id: string) => barco.find((m) => m.model === model)!.lenses.find((l) => l.id === id)!;

test('Barco: every body and lens shape is in the mesh file, and the first lens covers a 2:1 throw', () => {
  expect(barco).toHaveLength(26);
  for (const m of barco) {
    expect(meshes[m.body!.mesh!], m.model).toBeTruthy();
    expect(m.lenses[0].throwMin, m.model).toBeLessThanOrEqual(2);
    expect(m.lenses[0].throwMax, m.model).toBeGreaterThanOrEqual(2);
    for (const l of m.lenses) {
      expect(l.shape!.mesh ? !!meshes[l.shape!.mesh] : l.shape!.barrel.length > 0, `${m.model} ${l.name}`).toBe(true);
      expect(insideShift(l, 0, l.shiftVMax), `${m.model} ${l.name}`).toBe(true);
    }
  }
});

test('Barco: lens shift is half of what the lens calculator prints (it counts in half images)', () => {
  expect(lens('G62-W14', 'g-122')).toMatchObject({ shiftVMin: -50, shiftVMax: 50, shiftHMax: 15 });
  expect(lens('I600-4K15', 'ild-080')).toMatchObject({ shiftVMin: -40, shiftVMax: 55 });
});

test('Barco: lenses drawn from a 3D file stand out as far as in it; pixel-shifting models also offer their native pixels', () => {
  expect(lens('G100-W22', 'gc-150').fit!.protrusion).toBeCloseTo(0.042, 2); // the calculator says 42.02 mm
  expect(lens('I600-4K15', 'ild-037').fit).toMatchObject({ protrusion: 0.329, turnYaw: -90 });
  const uhd = barco.filter((m) => 'outputs' in m).map((m) => m.model);
  expect(uhd).toEqual(['I600-4K8', 'I600-4K10', 'I600-4K15', 'I65-4K10', 'I65-4K13', 'I65-4K16', 'QDX-4K35', 'QDX-4K45']);
});
