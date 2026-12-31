// Real projector body and lens as three.js geometry, from model/hardware.ts.
// The case is what lies inside all three of its outlines (front, side, top), so chamfers and slopes on any view show.
// Geometry is centred on the case centre and turned into the projector's frame; the gizmo places it with `body`.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Hardware, Outline } from '../model/types';
import { bodyOutlines, bodyToBeam, lensFront, NO_FIT } from '../model/hardware';
import { meshesIn, meshGeometry, readOnce, sizeOf } from '../library/meshes';

const shape = (o: Outline) => new THREE.Shape(o.map(([x, y]) => new THREE.Vector2(x, y)));
// An outline pushed straight through `len`, centred on its own plane: local x, y = outline, z = through.
const prism = (o: Outline, len: number) => new THREE.ExtrudeGeometry(shape(o), { depth: len, bevelEnabled: false }).translate(0, 0, -len / 2);

// Stands in for a maker's shape that is not on this device (or still being read): a box or cylinder of its true size, as Boxy draws it.
function standIn(key: string, round = false) {
  const s = sizeOf(key);
  if (!s) return null;
  const g = round ? new THREE.CylinderGeometry(0.5, 0.5, 1, 24).rotateX(Math.PI / 2) : new THREE.BoxGeometry(1, 1, 1);
  g.deleteAttribute('uv');
  return g.scale(s[3] - s[0], s[4] - s[1], s[5] - s[2]).translate((s[0] + s[3]) / 2, (s[1] + s[4]) / 2, (s[2] + s[5]) / 2).toNonIndexed();
}

let csg: typeof import('three-bvh-csg') | undefined; // cuts a case from its outlines: only your own projectors need it, so it is read with the first one

const cache = new Map<string, { body: THREE.BufferGeometry; lens: THREE.BufferGeometry | null }>();

// The part of the case inside all three outlines.
function cutCase({ body: b }: Hardware, { Brush, Evaluator, INTERSECTION }: NonNullable<typeof csg>) {
  const o = bodyOutlines(b), m = 0.01;
  const front = prism(o.front, b.depth + m); // x right, y up, through z
  const side = prism(o.side, b.width + m).rotateY(-Math.PI / 2); // outline x -> +z (towards the back), through x
  const top = prism(o.top, b.height + m).rotateX(Math.PI / 2); // outline y -> +z, through y
  const ev = new Evaluator(); ev.attributes = ['position', 'normal'];
  const strip = (g: THREE.BufferGeometry) => { g.deleteAttribute('uv'); return new Brush(g); };
  return ev.evaluate(ev.evaluate(strip(front), strip(side), INTERSECTION), strip(top), INTERSECTION).geometry;
}

// Body frame geometry: case (with feet) and lens. See model/hardware.ts for the frames.
function buildInBodyFrame(h: Hardware) {
  const b = h.body, cad = b.mesh ? meshGeometry(b.mesh) ?? standIn(b.mesh) : null;
  const lensCad = h.lens?.mesh ? meshGeometry(h.lens.mesh) ?? standIn(h.lens.mesh, true) : null;
  const lens = lensCad ? lensCad.clone().rotateZ(((h.lens!.meshRoll ?? 0) * Math.PI) / 180).translate(...lensFront(b, h.fit ?? NO_FIT)) : lensFromShape(h);
  if (cad) return { body: cad.clone(), lens };
  if (!csg) void readOnce('csg', async () => { csg = await import('three-bvh-csg'); });
  const parts: THREE.BufferGeometry[] = [csg ? cutCase(h, csg) : new THREE.BoxGeometry(b.width, b.height, b.depth).deleteAttribute('uv')];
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

// A number for each corner of a list of triangles, the same for corners within 0.01 mm (the finest meshes are stored in
// steps of 0.02 mm). A hash table on whole numbers: with text as keys the big cases took seconds.
export function cornerIds(p: ArrayLike<number>) {
  const n = p.length / 3, size = 2 ** Math.ceil(Math.log2(n * 2 + 2)), first = new Int32Array(size).fill(-1), id = new Int32Array(n), q = Int32Array.from(p, (v) => Math.round(v * 1e5));
  for (let c = 0; c < n; c++) {
    const x = q[c * 3], y = q[c * 3 + 1], z = q[c * 3 + 2];
    let h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) >>> 0; h = (h ^ (h >>> 15)) & (size - 1);
    for (;; h = (h + 1) & (size - 1)) {
      const o = first[h]; if (o < 0) { first[h] = id[c] = c; break; }
      if (q[o * 3] === x && q[o * 3 + 1] === y && q[o * 3 + 2] === z) { id[c] = o; break; }
    }
  }
  return id;
}

// Smooth shading across faces closer than `angle`. Each face counts by its size (three's toCreasedNormals counts them all
// alike), so a flat panel stays flat up to a narrow rounded edge instead of showing streaks.
// Corners that end up alike become one point (an index), a third of the work for the graphics card.
export function creasedNormals(geo: THREE.BufferGeometry, angle = Math.PI / 6) {
  const g = geo.index ? geo.toNonIndexed() : geo, p = g.getAttribute('position').array, n = p.length / 9, least = Math.cos(angle), id = cornerIds(p);
  const N = new Float32Array(n * 3), size = new Float32Array(n);
  const pos = new Float32Array(p.length), out = new Float32Array(p.length), index = new Uint32Array(n * 3); let count = 0;
  const head = new Int32Array(n * 3).fill(-1), next = new Int32Array(n * 3); // the corners that share a place, as a chain
  const made = new Int32Array(n * 3).fill(-1), later = new Int32Array(n * 3); // the same for the points made of them
  for (let f = 0; f < n; f++) {
    const i = f * 9, ux = p[i + 3] - p[i], uy = p[i + 4] - p[i + 1], uz = p[i + 5] - p[i + 2], vx = p[i + 6] - p[i], vy = p[i + 7] - p[i + 1], vz = p[i + 8] - p[i + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.sqrt(x * x + y * y + z * z) || 1;
    N[f * 3] = x / l; N[f * 3 + 1] = y / l; N[f * 3 + 2] = z / l; size[f] = l;
    for (let c = f * 3; c < f * 3 + 3; c++) { next[c] = head[id[c]]; head[id[c]] = c; }
  }
  for (let c = 0; c < n * 3; c++) {
    const f = Math.floor(c / 3) * 3; let x = 0, y = 0, z = 0;
    for (let o = head[id[c]]; o >= 0; o = next[o]) {
      const e = Math.floor(o / 3), j = e * 3;
      if (N[f] * N[j] + N[f + 1] * N[j + 1] + N[f + 2] * N[j + 2] > least) { x += N[j] * size[e]; y += N[j + 1] * size[e]; z += N[j + 2] * size[e]; }
    }
    const l = Math.sqrt(x * x + y * y + z * z) || 1; x /= l; y /= l; z /= l;
    let v = -1; // a point made before, here and facing the same way
    for (let o = made[id[c]]; o >= 0 && v < 0; o = later[o]) if (Math.abs(out[o * 3] - x) + Math.abs(out[o * 3 + 1] - y) + Math.abs(out[o * 3 + 2] - z) < 1e-3) v = o;
    if (v < 0) { v = count++; for (let k = 0; k < 3; k++) pos[v * 3 + k] = p[c * 3 + k]; out[v * 3] = x; out[v * 3 + 1] = y; out[v * 3 + 2] = z; later[v] = made[id[c]]; made[id[c]] = v; }
    index[c] = v;
  }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos.slice(0, count * 3), 3))
    .setAttribute('normal', new THREE.BufferAttribute(out.slice(0, count * 3), 3)).setIndex(new THREE.BufferAttribute(index, 1));
}

// In the projector's frame, centred on the case centre (the gizmo adds the `body` offset). Cached by shape.
export function hardwareGeometry(h: Hardware) {
  const waiting = (h.body.mesh ? !meshGeometry(h.body.mesh) : !csg) || (h.lens?.mesh && !meshGeometry(h.lens.mesh));
  const key = (waiting ? meshesIn.peek() : '') + JSON.stringify(h); // a shape that isn't here yet: build again once more are read
  let g = cache.get(key);
  if (g) return g;
  const t = bodyToBeam(h.body, h.fit ?? NO_FIT), [r, u, f] = t.rows;
  const rot = new THREE.Matrix4().set(r[0], r[1], r[2], 0, u[0], u[1], u[2], 0, f[0], f[1], f[2], 0, 0, 0, 0, 1);
  const raw = buildInBodyFrame(h);
  g = { body: raw.body.applyMatrix4(rot), lens: raw.lens?.applyMatrix4(rot) ?? null };
  // maker's meshes: smooth shading across faces closer than 30°, so simplified flat panels read flat and chamfers stay crisp
  const shade = (geo: THREE.BufferGeometry, mesh?: string) => (mesh ? creasedNormals(geo) : (geo.computeVertexNormals(), geo));
  g = { body: shade(g.body, h.body.mesh), lens: g.lens && shade(g.lens, h.lens?.mesh) };
  cache.set(key, g);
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
