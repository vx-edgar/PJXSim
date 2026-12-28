import { expect, test } from 'vitest';
import * as THREE from 'three';
import { weld } from '../src/importers/weld';
import { fbxUnits } from '../src/importers/helper';

test('points that are alike become one, and every corner stays where it was', () => {
  const was = new THREE.SphereGeometry(3, 40, 30).toNonIndexed(), g = was.clone();
  weld(g);
  expect(g.getAttribute('position').count).toBeLessThan(was.getAttribute('position').count / 4);
  expect(g.index!.count).toBe(was.getAttribute('position').count);
  for (const k of ['position', 'normal', 'uv']) { const a = was.getAttribute(k), b = g.getAttribute(k); for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) expect(b.getComponent(g.index!.getX(i), c)).toBe(a.getComponent(i, c)); }
});

test('flat faces, with no points alike, stay as they are', () => {
  const g = new THREE.IcosahedronGeometry(1, 6); g.computeVertexNormals(); g.deleteAttribute('uv'); const n = g.getAttribute('position').count;
  weld(g); expect(g.index).toBeNull(); expect(g.getAttribute('position').count).toBe(n);
});

test('an FBX file is read in the unit it names', () => {
  expect(fbxUnits(1, 49_600)).toBe('cm'); expect(fbxUnits(100, 500)).toBe('m'); expect(fbxUnits(2.54, 4000)).toBe('in');
  expect(fbxUnits(1, 30)).toBe('m'); // says centimetres, but a 30 cm building is a slip of the app that wrote it
  expect(fbxUnits(undefined, 2000)).toBe('mm');
});
