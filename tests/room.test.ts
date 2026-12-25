import { test, expect } from 'vitest';
import * as THREE from 'three';
import { emptyProject, createSurface } from '../src/model/project';
import { buildPreset, presetAnchor, PRESET_DIMS } from '../src/presets/presets';
import { resolveScene, moveNode } from '../src/model/scene';
import { hostWall, putInWall, resizeRoom, alongWall, setRoomDoor, roomDoor } from '../src/model/room';
import { buildSurfaceGeometry } from '../src/scene/primitives';
import { SCREENS, screenParams, screenById, screenFields, gainOf, fabricOf } from '../src/library/data/screens';
import { MATERIALS, materialOf, nearestMaterial } from '../src/library/data/materials';
import { near } from './helpers';

function room() {
  const p = emptyProject();
  p.surfaces = buildPreset('room', PRESET_DIMS.room);
  p.nodes = [presetAnchor('room', PRESET_DIMS.room, p.surfaces)];
  return p;
}
const part = (p: ReturnType<typeof room>, k: string) => p.surfaces.find((s) => s.roomPart === k)!;
const area = (g: THREE.BufferGeometry) => { const q = g.index ? g.toNonIndexed() : g, a = q.getAttribute('position'), v = [0, 1, 2].map(() => new THREE.Vector3()); let t = 0;
  for (let i = 0; i < a.count; i += 3) { v.forEach((x, k) => x.fromBufferAttribute(a, i + k)); t += v[1].sub(v[0]).cross(v[2].sub(v[0])).length() / 2; } return t; };

test('a door opens only the wall it stands in, and goes along when the room is resized and turned', () => {
  const p = room(), door = createSurface('door', { position: [0, 0, 0] });
  p.surfaces.push(door);
  expect(resolveScene({ ...p }).surfaces.some((s) => s.holes)).toBe(false); // in the middle of the room
  putInWall(door, part(p, 'right'), 2);
  let walls = resolveScene({ ...p }).surfaces.filter((s) => s.holes);
  expect(walls.map((s) => s.name)).toEqual(['Right wall']);
  near(area(buildSurfaceGeometry(walls[0])), 9 * 4 - 0.9 * 2.1, 1e-6);
  expect(part(p, 'right').holes).toBeUndefined(); // never stored
  moveNode(p, p.nodes[0].id, [5, 0, -3], [0, 0.7, 0]);
  putInWall(door, part(p, 'right'), 2);
  resizeRoom(p, p.nodes[0].id, { width: 20, depth: 6, height: 5 });
  expect(part(p, 'right').params).toEqual({ width: 6, height: 5 });
  expect(part(p, 'floor').params).toEqual({ width: 20, depth: 6 });
  expect(hostWall(p.surfaces, door)?.name).toBe('Right wall');
  near(alongWall(door, part(p, 'right'))[0], 2, 1e-6);
  const c = new THREE.Vector3(10, 0, 0).applyEuler(new THREE.Euler(0, 0.7, 0)).add(new THREE.Vector3(5, 0, -3));
  part(p, 'right').position.forEach((v, i) => near(v, c.toArray()[i], 1e-6));
  resizeRoom(p, p.nodes[0].id, { depth: 3 }); // no room for 2 m off the middle any more
  near(alongWall(door, part(p, 'right'))[0], 1.05, 1e-6);
});

test('the room door: on puts it open at 45° in the front wall, off closes the wall and keeps its settings', () => {
  const p = room(), id = p.nodes[0].id, cut = () => resolveScene({ ...p }).surfaces.filter((s) => s.holes).map((s) => s.name);
  setRoomDoor(p, id, true);
  expect(cut()).toEqual(['Front wall']);
  expect(roomDoor(p, id)).toMatchObject({ name: 'Door', params: { angleDeg: 45 } });
  putInWall(roomDoor(p, id)!, part(p, 'left'), 1);
  setRoomDoor(p, id, false);
  expect(cut()).toEqual([]);
  setRoomDoor(p, id, true);
  expect(cut()).toEqual(['Left wall']);
  expect(p.surfaces.filter((s) => s.kind === 'door')).toHaveLength(1);
});

test('a door hinged or opening the other way stays a proper solid', () => {
  for (const hinge of [0, 1]) for (const swing of [0, 1]) {
    const g = buildSurfaceGeometry(createSurface('door', { params: { width: 0.9, height: 2.1, angleDeg: 45, hinge, swing } }));
    g.computeBoundingBox(); const b = g.boundingBox!;
    expect(swing ? -b.min.z : b.max.z).toBeGreaterThan(0.5); near(b.max.y, 2.05, 1e-6);
    // each face's winding agrees with its normal
    const q = g.toNonIndexed(), a = q.getAttribute('position'), n = q.getAttribute('normal'), v = [0, 1, 2].map(() => new THREE.Vector3());
    for (let i = 0; i < a.count; i += 3) { v.forEach((x, k) => x.fromBufferAttribute(a, i + k)); expect(v[1].sub(v[0]).cross(v[2].sub(v[0])).dot(new THREE.Vector3().fromBufferAttribute(n, i))).toBeGreaterThan(0); }
  }
});

test('motorized screens: unique sizes, image inside the fabric, case at least as long as the fabric', () => {
  const all = SCREENS.flatMap((s) => s.sizes);
  expect(new Set(all.map((x) => x.id)).size).toBe(all.length);
  for (const x of all) { const p = screenParams(x); expect(p.width).toBeGreaterThan(0.5); expect(p.height).toBeGreaterThan(0.5); expect(x.caseLength).toBeGreaterThanOrEqual(x.w); }
  expect(screenParams(screenById('Projecta Elpro Concept 300x191')!)).toMatchObject({ width: 2.9, height: 1.81 }); // as printed: 181 x 290
});

test('motorized screens carry the gain their maker publishes', () => {
  const g = (id: string) => screenById(id)!.fabrics.map((f) => [f.name, f.gain]);
  expect(g('Projecta Elpro Concept 300x191')).toEqual([['Matte White', 1], ['High Contrast', 1.1], ['Datalux', 1.5]]);
  expect(g('Projecta Elpro Large Electrol 400x255')).toEqual([['Matte White', 1]]);
  expect(g('Elite SKT100XHW-E12')).toEqual([['MaxWhite Fiberglass', 1.1]]); expect(g('Elite SKT120UH-E10-AUHD')).toEqual([['AcousticPro UHD', 1]]);
  expect(g('Da-Lite Scenic Roller 914x914')).toEqual([['Matte White', 1]]);
  for (const f of SCREENS.flatMap((s) => s.sizes).flatMap((z) => z.fabrics)) expect(f.source).toMatch(/^https:/);
  expect(screenFields(screenById('Projecta Elpro Concept 200x129')!, 'Datalux')).toMatchObject({ fabric: 'Datalux', gain: 1.5 }); // another size keeps the fabric
  expect(screenFields(screenById('Elite SKT100XHW-E12')!, 'Datalux')).toMatchObject({ fabric: 'MaxWhite Fiberglass', gain: 1.1 });
  expect(gainOf({ screen: 'Elite SKT100XHW-E12' })).toBe(1.1); // saved before gain was kept
  expect(gainOf({})).toBe(1); expect(fabricOf({ screen: 'Elite SKT100XHW-E12', gain: 0.9 })).toBeUndefined();
});

test('usual materials: names are unique, darkest first, and a group starts at the nearest gain', () => {
  const names = MATERIALS.flatMap((g) => g.items.map((x) => x.name));
  expect(names.length).toBe(32); expect(new Set(names).size).toBe(32);
  for (const g of MATERIALS) expect(g.items.map((x) => x.gain)).toEqual(g.items.map((x) => x.gain).sort((a, b) => a - b));
  expect(nearestMaterial(MATERIALS[2], 1).name).toBe('White facade'); expect(materialOf('Concrete')).toMatchObject({ gain: 0.3, group: { name: 'Facades' } });
  expect(materialOf(undefined)).toBeUndefined(); expect(materialOf('Datalux')).toBeUndefined(); // a maker's fabric is not one of these
});
