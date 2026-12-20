// What the view shows, as world-space meshes for the 3D file export: surfaces and models, projector bodies and,
// if asked, each beam as an open pyramid from the lens to its image corners.
import * as THREE from 'three';
import type { Project } from '../model/types';
import type { Sync } from '../scene/sync';
import { resolveScene } from '../model/scene';
import type { ExportMesh } from './formats';

const shown = (o: THREE.Object3D | null): boolean => !o || (o.visible && shown(o.parent));
const rgb = (c: THREE.ColorRepresentation): [number, number, number] => { const x = new THREE.Color(c).getRGB(new THREE.Color(), THREE.SRGBColorSpace); return [x.r, x.g, x.b]; };

function bake(m: THREE.Mesh): { positions: Float32Array; indices: Uint32Array } | null {
  const pos = m.geometry.getAttribute('position');
  if (!pos?.count) return null;
  m.updateWorldMatrix(true, false);
  const v = new THREE.Vector3(), positions = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld); positions.set([v.x, v.y, v.z], i * 3); }
  const ix = m.geometry.getIndex(), indices = ix ? Uint32Array.from(ix.array) : Uint32Array.from({ length: pos.count }, (_, i) => i);
  if (m.matrixWorld.determinant() < 0) for (let t = 0; t < indices.length; t += 3) [indices[t + 1], indices[t + 2]] = [indices[t + 2], indices[t + 1]]; // a mirror flips the winding
  return { positions, indices };
}

export function collectMeshes(sync: Sync, project: Project, opts: { beams: boolean }): ExportMesh[] {
  const scene = resolveScene(project), out: ExportMesh[] = [];
  const name = new Map<string, string>([...scene.surfaces, ...scene.projectors].map((x) => [x.id, x.name]));
  const { surfaces, projectors } = sync.exportRoots();
  for (const [id, root] of surfaces) {
    if (!shown(root)) continue;
    const parts: THREE.Mesh[] = [];
    root.traverse((c) => { if ((c as THREE.Mesh).isMesh && shown(c)) parts.push(c as THREE.Mesh); });
    parts.forEach((m) => {
      const g = bake(m);
      if (g) out.push({ name: parts.length > 1 && m.name ? `${name.get(id) ?? 'Surface'} ${m.name}` : name.get(id) ?? 'Surface', layer: 'Surfaces', color: [0.85, 0.85, 0.85], ...g });
    });
  }
  const pj = new Map(scene.projectors.map((x) => [x.id, x]));
  for (const [id, gz] of projectors) {
    const x = pj.get(id);
    if (!x || !shown(gz)) continue;
    const { box, lens, lines } = gz.userData as { box: THREE.Mesh; lens: THREE.Mesh; lines: THREE.LineSegments };
    const b = bake(box), l = bake(lens);
    if (b) out.push({ name: x.name, layer: 'Projectors', color: rgb(x.color), ...b });
    if (l) out.push({ name: `${x.name} lens`, layer: 'Projectors', color: [0.23, 0.23, 0.23], ...l });
    if (opts.beams) {
      // the beam lines hold lens, corner i, corner i, corner i+1 for each side: lens + the 4 corners make the pyramid
      lines.updateWorldMatrix(true, false);
      const a = lines.geometry.getAttribute('position'), p = (i: number) => new THREE.Vector3().fromBufferAttribute(a, i).applyMatrix4(lines.matrixWorld).toArray();
      const positions = new Float32Array([p(0), p(1), p(5), p(9), p(13)].flat());
      out.push({ name: `${x.name} beam`, layer: 'Beams', color: rgb(x.color), opacity: 0.3, positions, indices: new Uint32Array([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 1]) });
    }
  }
  return out;
}
