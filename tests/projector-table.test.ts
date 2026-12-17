import { test, expect } from 'vitest';
import { isProjectorTable, parseProjectorTable } from '../src/importers/projector-table';

const HEAD = 'Projector_Name,Projector_Qte(Stack),Projector_Native-Rez-X,Projector_Native-Rez-Y,Projector_Lumens(lux),Projector_Brightness(%),Projector_Total_Lumens(lux),Projector_Trow-Ratio,Lens_Shift-H(%),Lens_Shift-V(%),Lens_X,Lens_Y,Lens_Z,Pitch(deg),Yaw(deg),Roll(deg),Target_X,Target_Y,Target_Z,Target_Distance,Target_Width,Target_Height,Target_Illuminance,Target_DPI,Unit_Dim,Unit_Illuminance';

test('reads a Mapping Matter projector table (Z up, units, target aim)', () => {
  const text = `${HEAD}\nPJ 1,2,3840,2160,20000,100,40000,1.2,5,-10,0,-1000,5000,0,0,0,0,9000,5000,10,8,4.5,500,50,mm,lux\nbad,1,1920,1080,1,1,1,,0,0,0,0,0,0,0,0,,,,,,,,,m,lux\n`;
  expect(isProjectorTable(text)).toBe(true);
  const { projectors, skipped } = parseProjectorTable(text);
  expect(skipped).toEqual([{ line: 3, reason: 'throw ratio is missing' }]);
  const p = projectors[0];
  expect(p).toMatchObject({ name: 'PJ 1', resX: 3840, resY: 2160, lumens: 40000, throwRatio: 1.2, shiftH: 5, shiftV: -10 });
  // Z up 5 m, Y (depth) -1 m -> data Y up: [0, 5, 1]
  expect(p.position.map((v) => +v.toFixed(6))).toEqual([0, 5, 1]);
  // target straight ahead at +Y (data -Z), same height: pan 0, tilt 0
  expect(Math.abs(p.pan)).toBeLessThan(1e-9);
  expect(Math.abs(p.tilt)).toBeLessThan(1e-9);
});

test('semicolon tables, no target: pitch / yaw in degrees', () => {
  const text = HEAD.replace(/,/g, ';') + '\nA;1;1920;1200;10000;50;;0,9;0;0;1;2;3;-10;30;0;;;;;;;;;m;lux';
  const [p] = parseProjectorTable(text).projectors;
  expect(p.throwRatio).toBe(0.9);
  expect(p.lumens).toBe(5000);
  expect(p.pan).toBeCloseTo(Math.PI / 6);
  expect(p.tilt).toBeCloseTo(-Math.PI / 18);
});

test('a spec list is not a projector table', () => {
  expect(isProjectorTable('Brand,Model,Lumens,Resolution,Throw Ratio\n')).toBe(false);
});
