// @vitest-environment happy-dom
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { packModels } from '../src/share/pack-model';
import { parseEmbedded as open } from '../src/viewer/load';
import { parseEmbedded } from '../src/importers/load';
import { emptyProject } from '../src/model/project';
import { takePictures, putPictures } from '../src/share/payload';

const b64 = (s: string | Uint8Array) => Buffer.from(s).toString('base64');
const show = (parts: (string | undefined)[], extra = {}) => ({ ...emptyProject(), surfaces: parts.map((part, i) => ({ id: `s${i}`, kind: 'model', visible: true, model: { assetId: 'a', part, units: 'm', upAxis: 'y' }, ...extra })) }) as any;
const meshes = (o: THREE.Object3D) => { const out: THREE.Mesh[] = []; o.updateMatrixWorld(true); o.traverse((c) => { if ((c as THREE.Mesh).isMesh) out.push(c as THREE.Mesh); }); return out; };
const corners = (m: THREE.Mesh) => { const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry, p = g.getAttribute('position'), n = g.getAttribute('normal');
  return Array.from({ length: p.count }, (_, i) => [...new THREE.Vector3().fromBufferAttribute(p as any, i).applyMatrix4(m.matrixWorld).toArray(), n.getX(i), n.getY(i), n.getZ(i)].map((v) => (Math.round(v * 50) / 50 + 0).toFixed(2)).join()); };
const triangles = (m: THREE.Mesh) => { const c = corners(m); return Array.from({ length: c.length / 3 }, (_, i) => c.slice(i * 3, i * 3 + 3).sort().join(' ')); };

describe('packed models', () => {
  for (const f of ['box.obj', 'box.glb', 'box.dae', 'box.fbx', 'box.skp']) it(`${f} keeps its shape, names and size`, async () => {
    const a = { format: f.split('.')[1], fileName: f, data: b64(readFileSync(`tests/fixtures/${f}`)) };
    const { assets, thinned } = await packModels(show([undefined]), 1e6, { a });
    const was = await parseEmbedded(a), now = await open(assets.a), before = meshes(was), after = meshes(now);
    expect(thinned).toBe(false);
    for (const m of before) if (!m.geometry.getAttribute('normal')) m.geometry.computeVertexNormals();
    expect(after.map((m) => m.name)).toEqual(before.map((m) => m.name || m.parent?.name || 'Part'));
    expect(after.flatMap(triangles)).toEqual(before.flatMap(triangles)); // in the same order: see-through Wireframe shows it
    expect(new THREE.Box3().setFromObject(now).getSize(new THREE.Vector3()).toArray().map((v) => v.toFixed(4))).toEqual(new THREE.Box3().setFromObject(was).getSize(new THREE.Vector3()).toArray().map((v) => v.toFixed(4)));
  });

  const two = 'o wall\nv 0 0 0\nv 1 0 0\nv 1 1 0\nvt 0 0\nvt 1 0\nvt 1 1\nf 1/1 2/2 3/3\no secret\nv 0 0 5\nv 1 0 5\nv 1 1 5\nf 4/1 5/2 6/3\n', a = { format: 'obj', fileName: 'two.obj', data: b64(two) };
  it('only the parts on stage travel; UVs only when content needs them', async () => {
    const one = (await packModels(show(['wall']), 1e6, { a })).assets.a;
    expect(one.data).not.toContain('secret');
    expect(meshes(await open(one)).map((m) => [m.name, !!m.geometry.getAttribute('uv')])).toEqual([['wall', false]]);
    const both = meshes(await open((await packModels(show(['wall', undefined], { image: 'i' }), 1e6, { a })).assets.a));
    expect(both.map((m) => m.name)).toEqual(['wall', 'secret']);
    expect(both[0].geometry.getAttribute('uv').count).toBe(3);
  });

  it('a model too big for the room is thinned until it fits, and keeps its size', async () => {
    const g = new THREE.PlaneGeometry(10, 6, 200, 200), p = g.getAttribute('position'), n = g.index!;
    let obj = 'o relief\n';
    for (let i = 0; i < p.count; i++) obj += `v ${p.getX(i)} ${p.getY(i)} ${Math.sin(p.getX(i) * 3) * Math.cos(p.getY(i) * 2) * 0.2}\n`;
    for (let i = 0; i < n.count; i += 3) obj += `f ${n.getX(i) + 1} ${n.getX(i + 1) + 1} ${n.getX(i + 2) + 1}\n`;
    const big = { format: 'obj', fileName: 'r.obj', data: b64(obj) }, full = await packModels(show([undefined]), 1e8, { a: big });
    const room = Math.round((full.assets.a.data as string).length / 4), { assets, thinned } = await packModels(show([undefined]), room, { a: big });
    expect(thinned).toBe(true); expect((assets.a.data as string).length).toBeLessThanOrEqual(room);
    const s = new THREE.Box3().setFromObject(await open(assets.a)).getSize(new THREE.Vector3());
    expect(s.x).toBeCloseTo(10, 1); expect(s.y).toBeCloseTo(6, 1); expect(s.z).toBeGreaterThan(0.36);
    expect((full.assets.a.data as string).length).toBeLessThan(big.data.length / 4);
  });
});

it('the report keeps each picture once and gets them all back', () => {
  const x = 'data:image/jpeg;base64,AAAA', y = 'data:image/jpeg;base64,BB+/', html = `<img src="${x}"><img src="${y}"><p>pjx</p><img src="${x}">`, t = takePictures(html);
  expect(t.pictures).toEqual([x, y]); expect(t.report).not.toContain('base64'); expect(putPictures(t.report, t.pictures)).toBe(html);
});
