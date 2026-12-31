// Real projector body and lens as three.js geometry, from model/hardware.ts.
// The case is what lies inside all three of its outlines (front, side, top), so chamfers and slopes on any view show.
// Geometry is centred on the case centre and turned into the projector's frame; the gizmo places it with `body`.
import * as THREE from 'three';
import { Brush, Evaluator, INTERSECTION } from 'three-bvh-csg';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Hardware, Outline } from '../model/types';
import { bodyOutlines, bodyToBeam, lensFront, NO_FIT } from '../model/hardware';
import { meshGeometry } from '../library/meshes';

const shape = (o: Outline) => new THREE.Shape(o.map(([x, y]) => new THREE.Vector2(x, y)));
// An outline pushed straight through `len`, centred on its own plane: local x, y = outline, z = through.
const prism = (o: Outline, len: number) => new THREE.ExtrudeGeometry(shape(o), { depth: len, bevelEnabled: false }).translate(0, 0, -len / 2);

const cache = new Map<string, { body: THREE.BufferGeometry; lens: THREE.BufferGeometry | null }>();

// Body frame geometry: case (with feet) and lens. See model/hardware.ts for the frames.
function buildInBodyFrame(h: Hardware) {
  const b = h.body, cad = b.mesh ? meshGeometry(b.mesh) : null;
  const lensCad = h.lens?.mesh ? meshGeometry(h.lens.mesh) : null;
  const lens = lensCad ? lensCad.clone().rotateZ(((h.lens!.meshRoll ?? 0) * Math.PI) / 180).translate(...lensFront(b, h.fit ?? NO_FIT)) : lensFromShape(h);
  if (cad) return { body: cad.clone(), lens };
  const o = bodyOutlines(b), m = 0.01;
  const front = prism(o.front, b.depth + m); // x right, y up, through z
  const side = prism(o.side, b.width + m).rotateY(-Math.PI / 2); // outline x -> +z (towards the back), through x
  const top = prism(o.top, b.height + m).rotateX(Math.PI / 2); // outline y -> +z, through y
  const ev = new Evaluator(); ev.attributes = ['position', 'normal'];
  const strip = (g: THREE.BufferGeometry) => { g.deleteAttribute('uv'); return new Brush(g); };
  let cased = ev.evaluate(strip(front), strip(side), INTERSECTION);
  cased = ev.evaluate(cased, strip(top), INTERSECTION);
  const parts: THREE.BufferGeometry[] = [cased.geometry];
  if (b.feet && b.feet > 0) { // four feet, inset from the corners
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const r = Math.min(b.width, b.depth) * 0.06;
      parts.push(new THREE.CylinderGeometry(r, r, b.feet, 16).deleteAttribute('uv').translate(sx * (b.width / 2 - r * 2), -b.height / 2 - b.feet / 2, sz * (b.depth / 2 - r * 2)));
    }
  }
  const body = mergeGeometries(parts.map((g) => g.index ? g.toNonIndexed() : g));
  return { body, lens };
}

// A lens turned from its barrel steps (and a box head), when there is no CAD mesh.
function lensFromShape(h: Hardware) {
  const b = h.body;
  let lens: THREE.BufferGeometry | null = null;
  if (h.lens) {
    const f = h.fit ?? NO_FIT, [lx, ly, lz] = lensFront(b, f), lp: THREE.BufferGeometry[] = [];
    const head = h.lens.head;
    let z = lz + (head?.size[2] ?? 0); // walk backwards from the lens front, behind any head
    for (const [d, len] of h.lens.barrel) {
      lp.push(new THREE.CylinderGeometry(d / 2, d / 2, len, 32).rotateX(Math.PI / 2).translate(lx, ly, z + len / 2));
      z += len;
    }
    const blk = h.lens.block;
    if (blk) { lp.push(new THREE.BoxGeometry(blk[0], blk[1], blk[2]).translate(lx, ly, z + blk[2] / 2)); z += blk[2]; }
    if (head) { // a box behind the lens front that turns the beam: periscope sideways, mirror back over the body
      const [w, hh, d] = head.size;
      lp.push(new THREE.BoxGeometry(w, hh, d).translate(lx, ly + (head.kind === 'mirror' ? hh / 2 - (h.lens.barrel[0]?.[0] ?? 0) / 2 : 0), lz + d / 2)); // ends at the lens front: L1 includes it
    }
    if (lp.length) lens = mergeGeometries(lp.map((g) => { g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; }));
  }
  return lens;
}

// Smooth shading across faces closer than `angle`. Each face counts by its size (three's toCreasedNormals counts them all
// alike), so a flat panel stays flat up to a narrow rounded edge instead of showing streaks.
export function creasedNormals(geo: THREE.BufferGeometry, angle = Math.PI / 6) {
  const g = geo.index ? geo.toNonIndexed() : geo, p = g.getAttribute('position').array, n = p.length / 9, least = Math.cos(angle);
  const N = new Float32Array(n * 3), size = new Float32Array(n), out = new Float32Array(p.length), at = new Map<string, number[]>(), keys: string[] = [];
  for (let f = 0; f < n; f++) {
    const i = f * 9, [ux, uy, uz, vx, vy, vz] = [p[i + 3] - p[i], p[i + 4] - p[i + 1], p[i + 5] - p[i + 2], p[i + 6] - p[i], p[i + 7] - p[i + 1], p[i + 8] - p[i + 2]];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1;
    N[f * 3] = x / l; N[f * 3 + 1] = y / l; N[f * 3 + 2] = z / l; size[f] = l;
    for (let c = 0; c < 3; c++) { const k = keys[f * 3 + c] = `${Math.round(p[i + c * 3] * 1e5)},${Math.round(p[i + c * 3 + 1] * 1e5)},${Math.round(p[i + c * 3 + 2] * 1e5)}`; const list = at.get(k); if (list) list.push(f); else at.set(k, [f]); }
  }
  for (let c = 0; c < n * 3; c++) {
    const f = Math.floor(c / 3) * 3; let x = 0, y = 0, z = 0;
    for (const e of at.get(keys[c])!) if (N[f] * N[e * 3] + N[f + 1] * N[e * 3 + 1] + N[f + 2] * N[e * 3 + 2] > least) { x += N[e * 3] * size[e]; y += N[e * 3 + 1] * size[e]; z += N[e * 3 + 2] * size[e]; }
    const l = Math.hypot(x, y, z) || 1; out[c * 3] = x / l; out[c * 3 + 1] = y / l; out[c * 3 + 2] = z / l;
  }
  return g.setAttribute('normal', new THREE.BufferAttribute(out, 3));
}

// In the projector's frame, centred on the case centre (the gizmo adds the `body` offset). Cached by shape.
export function hardwareGeometry(h: Hardware) {
  const key = JSON.stringify(h);
  let g = cache.get(key);
  if (g) return g;
  const t = bodyToBeam(h.body, h.fit ?? NO_FIT), [r, u, f] = t.rows;
  const rot = new THREE.Matrix4().set(r[0], r[1], r[2], 0, u[0], u[1], u[2], 0, f[0], f[1], f[2], 0, 0, 0, 0, 1);
  const raw = buildInBodyFrame(h);
  g = { body: raw.body.applyMatrix4(rot), lens: raw.lens?.applyMatrix4(rot) ?? null };
  // maker's meshes: smooth shading across faces closer than 30°, so simplified flat panels read flat and chamfers stay crisp
  const shade = (geo: THREE.BufferGeometry, mesh?: string) => (mesh ? creasedNormals(geo) : (geo.computeVertexNormals(), geo));
  g = { body: shade(g.body, h.body.mesh), lens: g.lens && shade(g.lens, h.lens?.mesh) };
  const waiting = (h.body.mesh && !meshGeometry(h.body.mesh)) || (h.lens?.mesh && !meshGeometry(h.lens.mesh));
  if (!waiting) cache.set(key, g); // a CAD mesh not loaded yet: build again once it is
  return g;
}

// Soft grey shading with no scene lights: a small matcap, tinted by the material colour.
let matcap: THREE.Texture | null = null;
export function shadedMaterial(color: THREE.ColorRepresentation) {
  if (!matcap) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d')!, gr = x.createRadialGradient(24, 20, 4, 32, 32, 34);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.6, '#b8b8b8'); gr.addColorStop(1, '#4a4a4a');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    matcap = new THREE.CanvasTexture(c); matcap.colorSpace = THREE.SRGBColorSpace;
  }
  return new THREE.MeshMatcapMaterial({ color, matcap, side: THREE.DoubleSide }); // a face the simplifier turned over would otherwise show as a hole
}
