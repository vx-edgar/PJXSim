import 'fake-indexeddb/auto';
import { test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadLibrary, allModels } from '../src/library/library';
import { insideShift } from '../src/model/shift';

await loadLibrary();
const barco = allModels().filter((m) => m.brand === 'Barco' && m.series);
const meshes = JSON.parse(readFileSync('public/library/barco-meshes.json', 'utf8')).meshes;
const lens = (model: string, id: string) => barco.find((m) => m.model === model)!.lenses.find((l) => l.id === id)!;

test('Barco: every body and lens shape is in the mesh file, and the first lens is a usual zoom near 2:1', () => {
  expect(barco).toHaveLength(67);
  for (const m of barco) {
    expect(meshes[m.body!.mesh!], m.model).toBeTruthy();
    expect(m.lenses[0].throwMin, m.model).toBeLessThanOrEqual(2.4);
    expect(m.lenses[0].throwMax, m.model).toBeGreaterThanOrEqual(2);
    for (const l of m.lenses) {
      expect(meshes[l.shape!.mesh!], `${m.model} ${l.name}`).toBeTruthy();
      expect(insideShift(l, 0, l.shiftVMax), `${m.model} ${l.name}`).toBe(true);
    }
  }
});

test('Barco: lens shift is half of what the lens calculator prints (it counts in half images)', () => {
  expect(lens('G62-W14', 'g-122')).toMatchObject({ shiftVMin: -50, shiftVMax: 50, shiftHMax: 15 });
  expect(lens('I600-4K15', 'ild-080')).toMatchObject({ shiftVMin: -40, shiftVMax: 55 });
});

test('Barco: G and ILD lenses stand on the other bodies as far out as their shared mount puts them; the F80 shows 16:10 with part of its chip', () => {
  expect(lens('G50-W8', 'g-122').fit!.protrusion).toBeCloseTo(0.024, 3);
  expect(lens('G62-W14', 'g-290').fit!.protrusion).toBeCloseTo(0.089, 3); // 52 on the G50, 37 more on the G62
  expect(lens('G62-W14', 'g-036').fit).toMatchObject({ protrusion: 0.297, turnYaw: 180 });
  expect(lens('I90-4K26', 'ild-080').fit!.protrusion).toBeCloseTo(0.185, 3);
  expect(lens('F70-4K8', 'fldp-17-25').fit!.protrusion).toBeCloseTo(0.0864, 4); // drawn on TDE8892
  expect(lens('F80-Q12', 'gld-212-318')).toMatchObject({ throwMin: 2, throwMax: 3 });
  expect(lens('F80-4K12', 'gld-212-318')).toMatchObject({ throwMin: 2.12, throwMax: 3.18 });
});

test('Barco: lenses drawn from a 3D file stand out as far as in it; pixel-shifting models also offer their native pixels', () => {
  expect(lens('G100-W22', 'gc-150').fit!.protrusion).toBeCloseTo(0.042, 2); // the calculator says 42.02 mm
  expect(lens('I600-4K15', 'ild-037').fit).toMatchObject({ protrusion: 0.329, turnYaw: -90 });
  const uhd = barco.filter((m) => 'outputs' in m).map((m) => m.model);
  expect(uhd).toEqual(barco.map((m) => m.model).filter((n) => /4K/.test(n) && !n.startsWith('QDX-N4K')));
});

test("Barco TLD+: throw distances follow the calculator, constant included (width x ratio + constant)", () => {
  const throwAt = (name: string, width: number) => { const l = lens('QDX-W45', name); return l.throwMin * width - l.fit!.nodal; };
  expect(throwAt('tld-750', 5)).toBeCloseTo(6.92 * 5 + 0.58, 6);
  expect(throwAt('tld-200', 5)).toBeCloseTo(1.89 * 5 + 0.11, 6);
  expect(lens('QDX-W45', 'tld-065').fit!.nodal).toBe(0.14); // behind the lens front, as on most lenses
});
