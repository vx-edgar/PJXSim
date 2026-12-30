import { describe, it, expect, vi } from 'vitest';
import { addMeshes, meshesIn, meshesReading, meshGeometry, packedMeshes } from '../src/library/meshes';

describe('library meshes', () => {
  it('hands out the stored form of the meshes asked for, and skips unknown ones', async () => {
    const a = { q: 1, p: '', i: '' }; addMeshes({ a, b: { q: 2, p: '', i: '' } });
    expect(await packedMeshes(new Set(['a', 'zz']))).toEqual({ a });
  });
  it("reads a brand's file once, when one of its shapes is first asked for, and says so", async () => {
    const box = { q: 0.001, p: btoa('\0'.repeat(18)), i: btoa('\0'.repeat(6)) };
    const get = vi.fn(async (_: string) => ({ ok: true, json: async () => ({ meshes: { 'barco-x': box } }) }));
    vi.stubGlobal('fetch', get);
    const before = meshesIn.value;
    expect(meshGeometry('barco-x')).toBeNull(); expect(meshGeometry('barco-lens-y')).toBeNull();
    expect(meshesReading()).toHaveLength(1);
    await Promise.all(meshesReading());
    expect(meshesIn.value).toBe(before + 1); expect(meshesReading()).toHaveLength(0);
    expect(meshGeometry('barco-x')).toBeTruthy(); expect(meshGeometry('barco-lens-y')).toBeNull();
    expect(get.mock.calls.map(([u]) => u.split('/').pop())).toEqual(['barco-meshes.json']);
    vi.unstubAllGlobals();
  });
});
