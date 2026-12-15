import { test, expect } from 'vitest';
import { equipmentCsv } from '../src/report/csv';
import { emptyProject } from '../src/model/project';
import { createProjector } from '../src/model/projector';

const p = emptyProject();
const L = p.activeLayerId;
p.projectors.push(
  createProjector({ layerId: L, name: 'PJ "A", left', brand: 'Panasonic', model: 'PT-RQ35K2', lensName: 'ET-D3LES20', pan: 0.5235987756, position: [1, 2.5, 7] }),
  createProjector({ layerId: L, name: 'PJ B', brand: 'Panasonic', model: 'PT-RQ35K2', lensName: 'ET-D3LES20' }),
  createProjector({ layerId: 'other', name: 'PJ C' }),
);
const csv = equipmentCsv(p, L);
const lines = csv.split('\n');

test('header is exact', () => {
  expect(lines[0]).toBe('layer,name,brand,model,lens,lumens,resX,resY,x_m,y_m,z_m,pan_deg,tilt_deg,roll_deg,throw_ratio,shift_h_pct,shift_v_pct');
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
