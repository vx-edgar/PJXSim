// The Digital Projection library: what its spec sheets, drawings and 3D files say (src/library/data/digital-projection*.json).
import { readFileSync } from 'fs';
import { expect, test } from 'vitest';
import list from '../src/library/data/digital-projection.json';
import type { ProjectorModel } from '../src/library/types';
import { holePatches } from './holes';

const models = list as unknown as ProjectorModel[];
const meshes: Record<string, { p: string; i: string; i32?: boolean; q: number }> = JSON.parse(readFileSync('public/library/digital-projection-meshes.json', 'utf8')).meshes;
const lens = (model: string, name: string) => models.find((m) => m.model === model)!.lenses.find((l) => l.name.startsWith(name))!;

test('23 models, each with its sheet, its body and lenses that have a shape and a place on it', () => {
  expect(models).toHaveLength(23);
  expect(new Set(models.map((m) => m.id)).size).toBe(23);
  for (const m of models) {
    expect(m.source).toMatch(/^https:\/\/www\.digitalprojection\.com\//);
    expect(meshes[m.body!.mesh!], m.model).toBeTruthy();
    for (const l of m.lenses) {
      const at = `${m.model} ${l.name}`;
      expect(l.throwMin, at).toBeGreaterThan(0); expect(l.throwMax, at).toBeGreaterThanOrEqual(l.throwMin);
      expect(l.shiftVMax, at).toBeGreaterThanOrEqual(l.shiftVMin); expect(l.shiftHMax, at).toBeGreaterThanOrEqual(l.shiftHMin);
      expect(l.fit, at).toBeTruthy();
      if (!l.builtIn) expect(meshes[l.shape!.mesh!], at).toBeTruthy();
    }
  }
  const used = new Set(models.flatMap((m) => [m.body!.mesh, ...m.lenses.map((l) => l.shape?.mesh)]));
  expect(Object.keys(meshes).filter((k) => !used.has(k))).toEqual([]);
});

test('lenses stick out as far as the drawings print', () => {
  expect(lens('M-Vision 27000 WU', '120-624').fit!.protrusion).toBe(0.1395);
  expect(lens('TITAN Laser 47000 WUXGA', '105-608').fit!.protrusion).toBe(0.205);
  expect(lens('TITAN Luma 37000 WUXGA', '105-608').fit!.protrusion).toBe(0.221);
  expect(lens('INSIGHT Laser 8K (Gen II)', '115-627').fit!.protrusion).toBe(0.2245);
});

test('bent lenses send the beam to the left, the mirror lens back over the case', () => {
  const bent = lens('TITAN Laser 37000 WUXGA', '120-510');
  expect(bent).toMatchObject({ name: '120-510 · beam left', fit: { turnYaw: 90 } });
  expect(bent.fit!.exit![0]).toBeCloseTo(-0.1039 - 0.198, 2); // 198 mm beside the lens axis
  expect(-bent.fit!.exit![2]).toBeCloseTo(0.9693 / 2 + 0.139, 2); // 139 mm ahead of the case
  const mirror = lens('E-Vision Laser 15000 WU', '117-341').fit!;
  expect(mirror.turnYaw).toBe(180); expect(mirror.exit![1]).toBeGreaterThan(0.05);
});

test('models with pixel shifting list both resolutions in one shape, the most pixels first', () => {
  for (const m of models) {
    if (m.resX === 1920) { expect(m.outputs, m.model).toBeUndefined(); continue; }
    const [full, own] = m.outputs!;
    expect(full).toMatchObject({ resX: m.resX, resY: m.resY });
    expect([own.name, own.resX * 2, own.resY * 2], m.model).toEqual(['native resolution', m.resX, m.resY]);
    expect(own.resX <= m.native![0] && own.resY <= m.native![1], m.model).toBe(true);
  }
});

for (const [key, m] of Object.entries(meshes).filter(([k]) => !k.includes('-lens-'))) test(`${key} has no holes you can see into`, () => {
  const buf = (s: string) => { const b = Buffer.from(s, 'base64'); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
  const P = Float32Array.from(new Int16Array(buf(m.p)), (v) => v * m.q * 1000);
  const [right, left, top, bottom, back] = holePatches(P, m.i32 ? new Uint32Array(buf(m.i)) : new Uint16Array(buf(m.i))); // 6th: the front, where the lens goes
  expect(Math.max(right, left, top, back)).toBeLessThan(200);
  expect(bottom).toBeLessThan(500); // the TITAN and INSIGHT feet are hollow from below, 24 mm across
}, 60000);
