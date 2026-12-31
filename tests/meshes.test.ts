import 'fake-indexeddb/auto';
import { describe, it, expect, vi } from 'vitest';
import { addMeshes, meshesIn, onDevice, sizeOf, meshesReading, meshGeometry, packedMeshes } from '../src/library/meshes';
import { downloadBrand, loadBrands, missingFor } from '../src/library/brands';
import { hardwareGeometry } from '../src/scene/projector-mesh';
import { loadLibrary, allModels, onDeviceModels } from '../src/library/library';

vi.stubGlobal('document', { hidden: true }); // the progress bar asks
describe('library meshes', () => {
  it('hands out the stored form of the meshes asked for, and skips unknown ones', async () => {
    const a = { q: 1, p: '', i: '' }; addMeshes({ a, b: { q: 2, p: '', i: '' } });
    expect(await packedMeshes(new Set(['a', 'zz']))).toEqual({ a });
  });
  it('draws a brand that is not downloaded as boxes of the true size, asks for nothing, and keeps it once downloaded', async () => {
    await loadLibrary(); await loadBrands();
    const m = allModels().find((x) => x.brand === 'Christie')!, h = { body: m.body!, lens: m.lenses[0].shape, fit: m.lenses[0].fit }, key = m.body!.mesh!, size = sizeOf(key)!;
    const get = vi.fn(async (_: string) => new Response(JSON.stringify({ meshes: { [key]: { q: 0.001, p: btoa('\0'.repeat(18)), i: btoa('\0'.repeat(6)) } } })));
    vi.stubGlobal('fetch', get);
    expect(missingFor(m)).toBe('christie'); expect(onDeviceModels()).not.toContain(m); expect(onDeviceModels()[0].brand).toBe('Panasonic');
    const g = hardwareGeometry(h as any); g.body.computeBoundingBox();
    const b = g.body.boundingBox!; [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z].forEach((v, i) => expect(v).toBeCloseTo(size[i + 3] - size[i], 4));
    expect(g.lens).toBeTruthy();
    expect(get).not.toHaveBeenCalled();
    await downloadBrand('christie', 'Christie');
    expect(get).toHaveBeenCalledTimes(1); expect(missingFor(m)).toBeUndefined(); expect(onDeviceModels()).toContain(m);
    expect(meshGeometry(key)).toBeTruthy();
    onDevice.value = new Set(['panasonic']); await loadBrands(); // the next start
    expect(onDevice.value.has('christie')).toBe(true);
    vi.stubGlobal('fetch', undefined);
  });
  it('your own projector is a plain box until the part that cuts its corners is read, and then has them', async () => {
    const h = { body: { width: 0.5, height: 0.2, depth: 0.6, mountX: 0, mountY: 0.1, frontCuts: [0.05, 0.05, 0.05, 0.05] } } as any, before = meshesIn.value;
    const box = hardwareGeometry(h).body; expect(box.getAttribute('position').count).toBe(36);
    expect(meshesReading()).toHaveLength(1); await Promise.all(meshesReading()); expect(meshesIn.value).toBe(before + 1);
    const cut = hardwareGeometry(h).body; expect(cut.getAttribute('position').count).toBeGreaterThan(36);
    for (const g of [box, cut]) { g.computeBoundingBox(); const { min, max } = g.boundingBox!; expect(max.x - min.x).toBeCloseTo(0.5, 4); expect(max.z - min.z).toBeCloseTo(0.6, 4); }
  });
  it('a failed download leaves the boxes and can be tried again', async () => {
    vi.stubGlobal('fetch', async () => new Response('<html>', { status: 200 })); vi.spyOn(console, 'warn').mockImplementation(() => {});
    await downloadBrand('epson', 'Epson');
    expect(onDevice.value.has('epson')).toBe(false);
    vi.stubGlobal('fetch', undefined);
  });
  it("reads a brand's file once, when one of its shapes is first asked for, and says so", async () => {
    const box = { q: 0.001, p: btoa('\0'.repeat(18)), i: btoa('\0'.repeat(6)) };
    const get = vi.fn(async (_: string) => ({ ok: true, body: new Response(JSON.stringify({ meshes: { 'barco-x': box } })).body }));
    vi.stubGlobal('fetch', get);
    onDevice.value = new Set(['barco']);
    const before = meshesIn.value;
    expect(meshGeometry('barco-x')).toBeNull(); expect(meshGeometry('barco-lens-y')).toBeNull();
    expect(meshesReading()).toHaveLength(1);
    await Promise.all(meshesReading());
    expect(meshesIn.value).toBe(before + 1); expect(meshesReading()).toHaveLength(0);
    expect(meshGeometry('barco-x')).toBeTruthy(); expect(meshGeometry('barco-lens-y')).toBeNull();
    expect(get.mock.calls.map(([u]) => u.split('/').pop()!.split('?')[0])).toEqual(['barco-meshes.json']);
    vi.stubGlobal('fetch', undefined);
  });
});
