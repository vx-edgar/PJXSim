import { test, expect } from 'vitest';
import { equipmentCsv } from '../src/report/csv';
import { emptyProject } from '../src/model/project';
import { createProjector } from '../src/model/projector';
import { modelTotals } from '../src/model/stack';

const p = emptyProject();
const L = p.activeLayerId;
p.projectors.push(
  createProjector({ name: 'PJ "A", left', brand: 'Panasonic', model: 'PT-RQ35K2', lensName: 'ET-D3LES20', pan: 0.5235987756, position: [1, 2.5, 7] }),
  createProjector({ name: 'PJ B', brand: 'Panasonic', model: 'PT-RQ35K2', lensName: 'ET-D3LES20' }),
);
const csv = equipmentCsv(p, L);
const lines = csv.split('\n');

test('header is exact', () => {
  expect(lines[0]).toBe('layer,name,brand,model,lens,lumens,resX,resY,x_m,y_m,z_m,pan_deg,tilt_deg,roll_deg,throw_ratio,shift_h_pct,shift_v_pct,'
    + 'lens_throw_min,lens_throw_max,lens_shift_h_min,lens_shift_h_max,lens_shift_v_min,lens_shift_v_max,'
    + 'throw_distance_m,image_w_m,image_h_m,pixel_mm_centre,lux_centre_estimate,child_of,test_pattern,colour,'
    + 'mirror_distance_m,mirror_tilt_deg,mirror_turn_deg,mirror_w_mm,mirror_h_mm,mirror_reflect_pct,stack_units,stack_side,stack_gap_m,ambient_lux,contrast_centre_estimate,surface_gain,nits_centre_estimate,pixel_stretch_centre,focal_mm,f_number,focus_m,sharp_from_m_estimate,sharp_to_m_estimate');
});

test('angles in degrees, names quoted when needed', () => {
  expect(lines[1]).toContain('"PJ ""A"", left"');
  expect(lines[1].split(',').includes('30.0')).toBe(true);
});

test('only the chosen layer, then a quantity summary', () => {
  expect(csv).not.toContain('PJ C');
  const i = lines.indexOf('brand,model,lens,quantity');
  expect(i).toBeGreaterThan(0);
  expect(lines[i + 1]).toBe('Panasonic,PT-RQ35K2,ET-D3LES20,2');
});

test('model totals: one line per model and lens, stacked units and their lumens counted', () => {
  const a = { brand: 'Panasonic', model: 'PT-MZ682L', lensName: 'ET-ELU20', lumens: 6500 };
  const t = modelTotals([createProjector(a), createProjector({ ...a, stack: { units: 2, side: 'top' }, throwRatio: 1.8 }), createProjector({ ...a, lensName: 'ET-ELW22' })]);
  expect(t.map((e) => [e.x.lensName, e.n, e.lumens])).toEqual([['ET-ELU20', 3, 19500], ['ET-ELW22', 1, 6500]]);
  expect(t[0].list.map((x) => x.throwRatio)).toEqual([createProjector(a).throwRatio, 1.8]);
});

test('facts at the image centre: a 1.5:1 lens 6 m from a flat wall makes a 4 m wide image', async () => {
  const { projectorFacts } = await import('../src/report/facts');
  const prj = createProjector({ position: [0, 0, 6], throwRatio: 1.5, resX: 1920, resY: 1200, lumens: 10000 });
  // wall at z = 0 facing +z
  const probe = (o: number[], d: number[]) => { const t = -o[2] / d[2]; return { point: [o[0] + d[0] * t, o[1] + d[1] * t, 0] as [number, number, number], normal: [0, 0, 1] as [number, number, number], distance: t }; };
  const f = projectorFacts(prj, probe, 1);
  expect(f.imageW).toBeCloseTo(4, 6);
  expect(f.imageH).toBeCloseTo(2.5, 6);
  expect(f.pixelMm).toBeCloseTo(4000 / 1920, 3);
  expect(f.lux).toBeCloseTo(10000 / 10, 0);
  const csv2 = equipmentCsv({ ...p, projectors: [prj] }, L, (q) => projectorFacts(q, probe, 1));
  expect(csv2.split('\n')[1]).toContain(',6.000,4.000,2.500,2.08,1000,');
  expect(csv2.split('\n')[1]).toMatch(/,0,,,\d*,1\.00,,,,,$/); // dark room: no contrast figure
  const lit = equipmentCsv({ ...p, settings: { ...p.settings, ambient: 250 }, projectors: [prj] }, L, (q) => projectorFacts(q, probe, 1));
  expect(lit.split('\n')[1]).toMatch(/,250,5\.0,,\d*,1\.00,,,,,$/);
});

test('positions are written with Z up (height last)', () => {
  // the projector at data [1, 2.5, 7] (Y up) is x 1, y -7, z 2.5
  expect(lines[1]).toContain(',1.000,-7.000,2.500,');
});
