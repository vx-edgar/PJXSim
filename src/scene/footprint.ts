// Outlines of surfaces seen from above, for the small plans of the project map.
import * as THREE from 'three';
import type { Project, Surface } from '../model/types';
import { hull, type Flat } from '../model/zone-map';
import { matrixOf } from '../model/scene';
import { isStructure } from '../model/structures';
import { buildSurfaceGeometry } from './primitives';
import { buildStructure } from './structures';
import { parseEmbedded } from '../importers/load';
import { hasPart, partName, unitScale, upAxisRotation } from '../importers/helper';

const MOST = 20e6; // bytes: a bigger model that is not in memory is left out rather than read for one small picture

function outline(root: THREE.Object3D, s: Surface): Flat[] {
  const k = s.scale ?? [1, 1, 1], f = s.flip ?? [1, 1, 1], at = matrixOf(s).multiply(new THREE.Matrix4().makeScale(k[0] * f[0], k[1] * f[1], k[2] * f[2]));
  if (s.model) at.multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...upAxisRotation(s.model.upAxis)))).multiply(new THREE.Matrix4().makeScale(...(Array(3).fill(unitScale(s.model.units)) as [number, number, number])));
  root.updateMatrixWorld(true);
  const v = new THREE.Vector3(), m = new THREE.Matrix4(); let pts: Flat[] = [];
  root.traverse((c) => {
    const pos = (c as THREE.Mesh).isMesh && (c as THREE.Mesh).geometry.getAttribute('position');
    if (!pos || (s.model && !(c as THREE.Mesh).geometry.userData.parts && !hasPart(s.model, partName(c)))) return;
    m.multiplyMatrices(at, c.matrixWorld);
    const step = Math.ceil(pos.count / 20000), own: Flat[] = []; // of a big part, some of its points tell enough
    for (let i = 0; i < pos.count; i += step) { v.fromBufferAttribute(pos, i).applyMatrix4(m); own.push([v.x, v.z]); }
    pts = hull([...pts, ...hull(own)]);
  });
  return pts;
}

export type Footprint = { id: string; surface: Surface; line: Flat[] };
// inMemory: a model the 3D view has already read. missing: models left out because they are too big to read here.
export async function footprints(p: Project, surfaces: Surface[], inMemory: (s: Surface) => Promise<THREE.Object3D> | undefined): Promise<{ list: Footprint[]; missing: number }> {
  const list: Footprint[] = [], read = new Map<string, THREE.Object3D | null>(); let missing = 0;
  for (const s of surfaces) {
    if (s.kind === 'person') continue;
    if (!s.model) {
      const g = isStructure(s.kind) ? buildStructure(s) : buildSurfaceGeometry(s);
      list.push({ id: s.id, surface: s, line: outline(new THREE.Mesh(g), s) }); g.dispose();
      continue;
    }
    const id = s.model.assetId, a = p.assets[id];
    let o = read.get(id) ?? (await inMemory(s)?.catch(() => null));
    if (!o && a && !read.has(id)) { // of a zone not opened yet: read, measured and let go
      const size = typeof a.data === 'string' ? a.data.length * 0.75 : a.data.size;
      o = size > MOST ? null : await parseEmbedded(a).catch(() => null);
      read.set(id, o);
    }
    if (o) list.push({ id: s.id, surface: s, line: outline(o, s) }); else missing++;
  }
  return { list, missing };
}
