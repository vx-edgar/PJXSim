// The scene as standard 3D files: SketchUp, DXF (AutoCAD), FBX, OBJ, COLLADA, STL, glTF.
// Pure: takes world-space meshes (metres, Y up, as three.js has them) and returns file bytes. No DOM or scene access.
// Most formats go through openskp's writers (they take its baked-scene shape); FBX has its own writer in fbx.ts.
import type { SkpScene, VffBuilder, VffGroupBuilder } from 'openskp';
import * as THREE from 'three';
import { writeFbx } from './fbx';

export interface ExportGroup { id: string; name: string; layer?: string } // a group, anchor, array or projector; layer: its own display layer
export interface ExportMesh {
  name: string;
  layer: string; // the display layer it shows on (its own or its group's), 'Default' when none
  groups?: ExportGroup[]; // the groups it sits in, outermost first
  color: [number, number, number]; // sRGB 0..1
  opacity?: number;
  positions: Float32Array; // world metres, Y up
  indices: Uint32Array; // triangles
}

export type Format3D = 'skp' | 'dxf' | 'fbx' | 'obj' | 'dae' | 'stl' | 'glb';
export const FORMATS_3D: { id: Format3D; label: string; note: string }[] = [
  { id: 'skp', label: 'SketchUp (.skp)', note: 'SketchUp 2021 and later' },
  { id: 'dxf', label: 'AutoCAD DXF (.dxf)', note: 'opens in AutoCAD; save as DWG there' },
  { id: 'fbx', label: 'FBX (.fbx)', note: '3ds Max, Maya, Cinema 4D, Blender, Unreal, Unity' },
  { id: 'obj', label: 'OBJ (.obj)', note: 'any 3D app' },
  { id: 'dae', label: 'COLLADA (.dae)', note: 'SketchUp, Vectorworks, Blender' },
  { id: 'stl', label: 'STL (.stl)', note: 'geometry only, for 3D printing and CAD' },
  { id: 'glb', label: 'glTF binary (.glb)', note: 'web, Blender, Unreal, Unity' },
];

const M_TO_IN = 39.37007874015748;

function normals(m: ExportMesh) {
  const n = new Float32Array(m.positions.length), p = m.positions, ix = m.indices;
  for (let t = 0; t < ix.length; t += 3) {
    const a = ix[t] * 3, b = ix[t + 1] * 3, c = ix[t + 2] * 3;
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const i of [a, b, c]) { n[i] += nx; n[i + 1] += ny; n[i + 2] += nz; }
  }
  for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; }
  return n;
}

// Names files and apps can take: unique, no odd characters.
export function uniqueNames(names: string[]) {
  const used = new Set<string>();
  return names.map((raw) => {
    const base = raw.replace(/[^\w\- ]+/g, '_').trim() || 'Item';
    let n = base;
    for (let i = 2; used.has(n.toLowerCase()); i++) n = `${base} ${i}`;
    used.add(n.toLowerCase());
    return n;
  });
}

// The groups as a tree: each node holds its subgroups and the meshes (by index) directly in it.
export interface GroupNode { name: string; layer?: string; groups: GroupNode[]; items: number[] }
export function groupTree(meshes: ExportMesh[]): GroupNode {
  const root: GroupNode = { name: '', groups: [], items: [] }, byPath = new Map<string, GroupNode>();
  meshes.forEach((m, i) => {
    let at = root, path = '';
    for (const g of m.groups ?? []) {
      path += `/${g.id}`;
      let next = byPath.get(path);
      if (!next) { next = { name: g.name, layer: g.layer, groups: [], items: [] }; byPath.set(path, next); at.groups.push(next); }
      at = next;
    }
    at.items.push(i);
  });
  return root;
}

// The meshes in openskp's baked-scene shape, which its writers take. byLayer: name each mesh after its layer (DXF layers).
export function toSkpScene(meshes: ExportMesh[], byLayer = false): SkpScene {
  const names = byLayer ? meshes.map((m) => m.layer) : uniqueNames(meshes.map((m) => [...(m.groups ?? []).map((g) => g.name), m.name].join(' - ')));
  const node = (name: string, layer: string) => ({ name, definitionName: name, layer, positionMm: [0, 0, 0] as [number, number, number], properties: {}, attributeDictionaries: {}, path: name });
  const prims = meshes.map((m, i) => ({ positions: m.positions, normals: normals(m), uvs: new Float32Array(m.positions.length / 3 * 2), indices: m.indices, materialIndex: i, geomName: names[i] }));
  return {
    sceneHierarchy: { ...node('Model', ''), nameIsGenerated: false, definitionAttributeDictionaries: {}, guid: '', children: [] },
    meshIndex: Object.fromEntries(meshes.map((m, i) => [names[i], node(names[i], m.layer)])),
    glbPrimitives: prims, surfacePrimitives: prims, curveSets: [],
    gltfMaterials: meshes.map((m, i) => ({ name: names[i], pbrMetallicRoughness: { baseColorFactor: [...m.color, m.opacity ?? 1], metallicFactor: 0, roughnessFactor: 1 }, ...(m.opacity !== undefined && m.opacity < 1 ? { alphaMode: 'BLEND' } : {}), doubleSided: true })),
    bounds: null, textures: [],
  } as unknown as SkpScene;
}

// Triangles that share a plane and touch become one SketchUp face, so a wall is one face, not two triangles.
// Returns polygons (outer loop + holes) as vertex positions, or null for a cluster whose outline isn't simple.
export function planarFaces(m: ExportMesh): { outer: number[][]; holes: number[][][]; smooth: boolean }[] {
  const p = m.positions, key = (i: number) => `${Math.round(p[i * 3] * 1e5)},${Math.round(p[i * 3 + 1] * 1e5)},${Math.round(p[i * 3 + 2] * 1e5)}`;
  const weld = new Map<string, number>(), pts: number[][] = [], vid: number[] = [];
  for (let i = 0; i < p.length / 3; i++) { const k = key(i); let w = weld.get(k); if (w === undefined) { w = pts.length; weld.set(k, w); pts.push([p[i * 3], p[i * 3 + 1], p[i * 3 + 2]]); } vid.push(w); }
  const tris: { v: number[]; n: number[]; d: number }[] = [];
  for (let t = 0; t < m.indices.length; t += 3) {
    const v = [vid[m.indices[t]], vid[m.indices[t + 1]], vid[m.indices[t + 2]]];
    if (v[0] === v[1] || v[1] === v[2] || v[0] === v[2]) continue;
    const [a, b, c] = v.map((i) => pts[i]), u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n);
    if (l < 1e-12) continue;
    n[0] /= l; n[1] /= l; n[2] /= l;
    tris.push({ v, n, d: n[0] * a[0] + n[1] * a[1] + n[2] * a[2] });
  }
  const byEdge = new Map<string, number[]>(), ek = (a: number, b: number) => (a < b ? `${a}_${b}` : `${b}_${a}`);
  tris.forEach((t, i) => { for (let e = 0; e < 3; e++) { const k = ek(t.v[e], t.v[(e + 1) % 3]); byEdge.set(k, [...(byEdge.get(k) ?? []), i]); } });
  const same = (a: typeof tris[0], b: typeof tris[0]) => a.n[0] * b.n[0] + a.n[1] * b.n[1] + a.n[2] * b.n[2] > 0.99999 && Math.abs(a.d - b.d) < 1e-5;
  const near = (a: typeof tris[0], b: typeof tris[0]) => Math.abs(a.n[0] * b.n[0] + a.n[1] * b.n[1] + a.n[2] * b.n[2]) > 0.7; // under ~45°: a curve
  const cluster = new Array(tris.length).fill(-1), out: ReturnType<typeof planarFaces> = [];
  for (let s = 0; s < tris.length; s++) {
    if (cluster[s] >= 0) continue;
    const members = [s]; cluster[s] = s;
    let smooth = true;
    for (let q = 0; q < members.length; q++) {
      const t = tris[members[q]];
      for (let e = 0; e < 3; e++) for (const o of byEdge.get(ek(t.v[e], t.v[(e + 1) % 3]))!) {
        if (o === members[q]) continue;
        if (cluster[o] < 0 && same(t, tris[o])) { cluster[o] = s; members.push(o); } else if (!same(t, tris[o]) && !near(t, tris[o])) smooth = false;
      }
    }
    // the outline: directed edges with no reverse in the cluster, chained into loops
    const dir = new Set<string>(), next = new Map<number, number[]>();
    for (const i of members) for (let e = 0; e < 3; e++) dir.add(`${tris[i].v[e]}>${tris[i].v[(e + 1) % 3]}`);
    for (const i of members) for (let e = 0; e < 3; e++) { const a = tris[i].v[e], b = tris[i].v[(e + 1) % 3]; if (!dir.has(`${b}>${a}`)) next.set(a, [...(next.get(a) ?? []), b]); }
    const loops: number[][][] = [];
    let simple = [...next.values()].every((x) => x.length === 1);
    while (simple && next.size) {
      const start = next.keys().next().value!, loop = [start];
      for (let v = next.get(start)![0]; v !== start;) {
        const after = next.get(v)?.[0];
        if (after === undefined || loop.length > next.size) { simple = false; break; } // the outline doesn't close on itself
        loop.push(v); v = after;
      }
      loop.forEach((v) => next.delete(v));
      loops.push(dropStraight(loop.map((v) => pts[v])));
    }
    const area = (l: number[][]) => { let x = 0, y = 0, z = 0; for (let i = 0; i < l.length; i++) { const a = l[i], b = l[(i + 1) % l.length]; x += a[1] * b[2] - a[2] * b[1]; y += a[2] * b[0] - a[0] * b[2]; z += a[0] * b[1] - a[1] * b[0]; } return Math.hypot(x, y, z); };
    if (!simple || !loops.length || loops.some((l) => l.length < 3)) {
      for (const i of members) out.push({ outer: tris[i].v.map((v) => pts[v]), holes: [], smooth });
      continue;
    }
    loops.sort((a, b) => area(b) - area(a));
    out.push({ outer: loops[0], holes: loops.slice(1), smooth: smooth && members.length === 1 });
  }
  return out;
}
// Points that sit on a straight run between their neighbours (a wall split into a grid) are dropped.
function dropStraight(l: number[][]) {
  const keep = l.filter((b, i) => {
    const a = l[(i + l.length - 1) % l.length], c = l[(i + 1) % l.length];
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - b[0], c[1] - b[1], c[2] - b[2]];
    const cr = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]);
    return cr > 1e-6 * Math.hypot(...u) * Math.hypot(...v) || u[0] * v[0] + u[1] * v[1] + u[2] * v[2] < 0;
  });
  return keep.length >= 3 ? keep : l;
}

// SketchUp: inches, Z up. Groups nest as in the scene, each item is a group of its own, display layers become tags
// (Default stays untagged), a material per colour.
async function toSkp(meshes: ExportMesh[]) {
  const { createVff } = await import('openskp');
  const b = createVff(), names = uniqueNames(meshes.map((m) => m.name));
  const tags = new Map<string, number>(), mats = new Map<string, number>();
  const tag = (l?: string) => { if (!l || l === 'Default') return undefined; if (!tags.has(l)) tags.set(l, b.addLayer(l)); return tags.get(l); };
  const up = (q: number[]): [number, number, number] => [q[0] * M_TO_IN, -q[2] * M_TO_IN, q[1] * M_TO_IN];
  type Holder = VffBuilder | VffGroupBuilder;
  const item = (at: Holder, i: number) => {
    const m = meshes[i], rgb = m.color.map((c) => Math.round(c * 255)), mk = `${rgb}|${m.opacity ?? 1}`;
    if (!mats.has(mk)) mats.set(mk, b.addMaterial(`Colour ${mats.size + 1}`, rgb, m.opacity ?? 1));
    const material = mats.get(mk)!;
    at.addGroup(names[i], (g) => {
      for (const f of planarFaces(m)) {
        const o = { material, backMaterial: material, softEdges: f.smooth, smoothEdges: f.smooth };
        try { g.addFace(f.outer.map(up), { ...o, holes: f.holes.map((h) => h.map(up)) }); }
        catch { try { g.addFace(f.outer.map(up), { ...o, autoTriangulate: true }); } catch { /* a sliver SketchUp can't hold: skip it */ } }
      }
    }, { layer: tag(m.layer) });
  };
  const fill = (at: Holder, t: GroupNode) => {
    for (const g of t.groups) at.addGroup(g.name || 'Group', (sub) => fill(sub, g), { layer: tag(g.layer) });
    for (const i of t.items) item(at, i);
  };
  fill(b, groupTree(meshes));
  return b.toBytes();
}

// DXF in millimetres (the usual metric drawing unit), on the display layers. DXF has no groups.
function patchDxfUnits(dxf: string) {
  return dxf.replace(/(\$INSUNITS\r?\n\s*70\r?\n)\s*\d+/, '$1     4').replace(/(\$MEASUREMENT\r?\n\s*70\r?\n)\s*\d+/, '$1     1');
}

// CAD formats want Z up: the data's (x, y, z) is (x, -z, y) there.
const zUp = (meshes: ExportMesh[]) => meshes.map((m) => {
  const p = new Float32Array(m.positions.length);
  for (let i = 0; i < p.length; i += 3) { p[i] = m.positions[i]; p[i + 1] = -m.positions[i + 2]; p[i + 2] = m.positions[i + 1]; }
  return { ...m, positions: p };
});

// glTF through three.js's own writer: named nodes nested like the scene's groups, each with its colour; the layer
// goes in the node's extras (glTF has no layers).
async function toGlb(meshes: ExportMesh[]) {
  const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js');
  const root = new THREE.Scene(), names = uniqueNames(meshes.map((m) => m.name)), holders = new Map<GroupNode, THREE.Object3D>();
  const build = (t: GroupNode, o: THREE.Object3D) => { holders.set(t, o); for (const g of t.groups) { const x = new THREE.Group(); x.name = g.name; if (g.layer) x.userData.layer = g.layer; o.add(x); build(g, x); } };
  const tree = groupTree(meshes), where = new Map<number, THREE.Object3D>();
  build(tree, root);
  for (const [t, o] of holders) for (const i of t.items) where.set(i, o);
  meshes.forEach((m, i) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(m.positions, 3)); g.setIndex(new THREE.BufferAttribute(m.indices, 1)); g.computeVertexNormals();
    const op = m.opacity ?? 1, mat = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(...m.color, THREE.SRGBColorSpace), roughness: 1, side: THREE.DoubleSide, transparent: op < 1, opacity: op });
    mat.name = names[i];
    const mesh = new THREE.Mesh(g, mat); mesh.name = names[i]; mesh.userData.layer = m.layer;
    where.get(i)!.add(mesh);
  });
  return new Uint8Array(await new GLTFExporter().parseAsync(root, { binary: true }) as ArrayBuffer);
}

// COLLADA with nested nodes for the groups; display layers in each node's layer attribute (SketchUp reads them as tags).
const xml = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const ncname = (t: string) => t.replace(/[^\w.-]+/g, '_').replace(/^(?=[\d.-])/, '_');
export function toDae(meshes: ExportMesh[]) {
  const z = zUp(meshes), names = uniqueNames(meshes.map((m) => m.name)), f = (x: number) => +x.toFixed(6);
  const fx: string[] = [], mats: string[] = [], geos: string[] = [];
  z.forEach((m, i) => {
    const a = m.opacity ?? 1;
    fx.push(`<effect id="fx${i}"><profile_COMMON><technique sid="common"><lambert><diffuse><color>${m.color.map(f).join(' ')} ${a}</color></diffuse><transparency><float>${a}</float></transparency></lambert></technique></profile_COMMON></effect>`);
    mats.push(`<material id="mat${i}" name="${xml(names[i])}"><instance_effect url="#fx${i}"/></material>`);
    const n = m.positions.length / 3;
    geos.push(`<geometry id="geo${i}" name="${xml(names[i])}"><mesh><source id="geo${i}-p"><float_array id="geo${i}-a" count="${n * 3}">${Array.from(m.positions, f).join(' ')}</float_array>`
      + `<technique_common><accessor source="#geo${i}-a" count="${n}" stride="3"><param name="X" type="float"/><param name="Y" type="float"/><param name="Z" type="float"/></accessor></technique_common></source>`
      + `<vertices id="geo${i}-v"><input semantic="POSITION" source="#geo${i}-p"/></vertices><triangles material="m" count="${m.indices.length / 3}"><input semantic="VERTEX" source="#geo${i}-v" offset="0"/><p>${m.indices.join(' ')}</p></triangles></mesh></geometry>`);
  });
  let id = 0;
  const layerAttr = (l?: string) => (l && l !== 'Default' ? ` layer="${xml(ncname(l))}"` : '');
  const node = (t: GroupNode): string => t.groups.map((g) => `<node id="n${id++}" name="${xml(g.name)}"${layerAttr(g.layer)}>${node(g)}</node>`).join('')
    + t.items.map((i) => `<node id="n${id++}" name="${xml(names[i])}"${layerAttr(meshes[i].layer)}><instance_geometry url="#geo${i}"><bind_material><technique_common><instance_material symbol="m" target="#mat${i}"/></technique_common></bind_material></instance_geometry></node>`).join('');
  const now = new Date().toISOString();
  return `<?xml version="1.0" encoding="utf-8"?>\n<COLLADA xmlns="http://www.collada.org/2005/11/COLLADASchema" version="1.4.1"><asset><contributor><authoring_tool>PJX Sim</authoring_tool></contributor><created>${now}</created><modified>${now}</modified><unit name="meter" meter="1"/><up_axis>Z_UP</up_axis></asset>`
    + `<library_effects>${fx.join('')}</library_effects><library_materials>${mats.join('')}</library_materials><library_geometries>${geos.join('')}</library_geometries>`
    + `<library_visual_scenes><visual_scene id="scene" name="PJX Sim">${node(groupTree(meshes))}</visual_scene></library_visual_scenes><scene><instance_visual_scene url="#scene"/></scene></COLLADA>\n`;
}

export async function export3d(format: Format3D, meshes: ExportMesh[]): Promise<{ data: Uint8Array | string; type: string }> {
  if (format === 'skp') return { data: await toSkp(meshes), type: 'application/vnd.sketchup.skp' };
  if (format === 'fbx') return { data: writeFbx(meshes, uniqueNames(meshes.map((m) => m.name)), groupTree(meshes)), type: 'application/octet-stream' };
  if (format === 'dae') return { data: toDae(meshes), type: 'model/vnd.collada+xml' };
  if (format === 'glb') return { data: await toGlb(meshes), type: 'model/gltf-binary' };
  const o = await import('openskp'), scene = toSkpScene(meshes), cad = () => toSkpScene(zUp(meshes));
  switch (format) {
    case 'dxf': return { data: patchDxfUnits(o.toDXF(toSkpScene(zUp(meshes), true), 1000)), type: 'application/dxf' };
    case 'obj': return { data: o.toOBJ(scene), type: 'text/plain' };
    case 'stl': return { data: o.toSTLBinary(cad()) as Uint8Array, type: 'model/stl' };
  }
}
