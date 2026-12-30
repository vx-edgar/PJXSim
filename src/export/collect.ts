// What the view shows, as world-space meshes for the 3D file export: surfaces and models, projector bodies and,
// if asked, each beam as an open pyramid from the lens to its image corners; each with its groups and display layer.
import * as THREE from 'three';
import type { Project } from '../model/types';
import type { Sync } from '../scene/sync';
import { ancestors, resolveScene } from '../model/scene';
import type { ExportGroup, ExportMesh } from './formats';
import type { PartRange } from '../scene/join-parts';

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

// One part out of a joined piece, with only its own points.
function cut(g: { positions: Float32Array; indices: Uint32Array }, x: PartRange) {
  const own = g.indices.slice(x.from, x.from + x.count);
  let lo = Infinity, hi = 0; for (const i of own) { if (i < lo) lo = i; if (i > hi) hi = i; } // a part's points stand together
  return { positions: g.positions.slice(lo * 3, (hi + 1) * 3), indices: own.map((i) => i - lo) };
}

export function collectMeshes(sync: Sync, project: Project, opts: { beams: boolean }): ExportMesh[] {
  const scene = resolveScene(project), out: ExportMesh[] = [];
  const name = new Map<string, string>([...scene.surfaces, ...scene.projectors].map((x) => [x.id, x.name]));
  // groups and display layers: an instance's copies sit in the instance; an array's copies in the array's folder
  const layerName = (x: { viewLayerId?: string }) => (x.viewLayerId ? project.viewLayers?.find((l) => l.id === x.viewLayerId)?.name : undefined);
  const placeOf = (x: { id: string; parentId?: string; viewLayerId?: string }) => {
    const inst = project.instances.find((i) => x.id.startsWith(`${i.id}~`));
    const chain = [...(inst ? [inst, ...ancestors(project, inst)] : ancestors(project, x))].reverse();
    const groups: ExportGroup[] = chain.map((n) => ({ id: n.id, name: n.name, layer: layerName(n) }));
    const layer = layerName(x) ?? [...groups].reverse().find((g) => g.layer)?.layer ?? 'Default'; // shown on its group's layer when it has none
    return { groups, layer };
  };
  const posed = new Map([...scene.surfaces, ...scene.projectors].map((x) => [x.id, x]));
  const { surfaces, projectors } = sync.exportRoots();
  for (const [id, root] of surfaces) {
    if (!shown(root)) continue;
    const parts: THREE.Mesh[] = [];
    root.traverse((c) => { if ((c as THREE.Mesh).isMesh && shown(c)) parts.push(c as THREE.Mesh); });
    const self: { id: string; parentId?: string; viewLayerId?: string } = posed.get(id) ?? { id }, at = placeOf(self), own = name.get(id) ?? 'Surface';
    if (parts.length > 1 || parts[0]?.geometry.userData.parts) at.groups = [...at.groups, { id, name: own, layer: layerName(self) }]; // a model's parts sit in a group named after it
    const glass = root.userData.through ? { opacity: 1 - root.userData.through } : {};
    parts.forEach((m, k) => {
      const g = bake(m), names = m.geometry.userData.parts as PartRange[] | undefined;
      if (g && names) for (const x of names) out.push({ name: x.name, ...at, ...glass, color: [0.85, 0.85, 0.85], ...cut(g, x) }); // joined for the view: each part on its own again
      else if (g) out.push({ name: parts.length > 1 ? m.name || `${own} ${k + 1}` : own, ...at, ...(m.userData.structure ? {} : glass), color: [0.85, 0.85, 0.85], ...g });
    });
  }
  const pj = new Map(scene.projectors.map((x) => [x.id, x]));
  for (const [id, gz] of projectors) {
    const x = pj.get(id);
    if (!x || !shown(gz)) continue;
    const { box, lens, lines } = gz.userData as { box: THREE.Mesh; lens: THREE.Mesh; lines: THREE.LineSegments };
    const place = placeOf(x), at = { layer: place.layer, groups: [...place.groups, { id, name: x.name, layer: layerName(x) }] }; // body, lens and beam in a group named after the projector
    // a stack's other cases hang on the first one's body and lens
    const parts = (m: THREE.Mesh, what: string, color: [number, number, number]) => [m, ...m.children as THREE.Mesh[]].forEach((c, i) => {
      const b = bake(c);
      if (b) out.push({ name: `${x.name} ${what}${i ? ` ${i + 1}` : ''}`, ...at, color, ...b });
    });
    parts(box, 'body', rgb(x.bodyColor ?? x.color)); parts(lens, 'lens', [0.23, 0.23, 0.23]);
    if (opts.beams) {
      // the beam lines hold lens, corner i, corner i, corner i+1 for each side: lens + the 4 corners make the pyramid
      lines.updateWorldMatrix(true, false);
      const a = lines.geometry.getAttribute('position'), p = (i: number) => new THREE.Vector3().fromBufferAttribute(a, i).applyMatrix4(lines.matrixWorld).toArray();
      const positions = new Float32Array([p(0), p(1), p(5), p(9), p(13)].flat());
      out.push({ name: `${x.name} beam`, ...at, layer: 'Beams', color: rgb(x.color), opacity: 0.3, positions, indices: new Uint32Array([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 1]) });
    }
  }
  return out;
}
