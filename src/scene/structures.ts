// One merged, low-poly mesh per structure (Edgar: "make sure that it is lite"): open 6-sided tubes and plain boxes,
// written straight into arrays (no object per tube). Local frame, Y up, standing on y = 0 unless it hangs.
import * as THREE from 'three';
import type { Surface } from '../model/types';
import { TRUSS, PLATE_THICK, LAYHER, ledgerLevels, CORNER_ARMS, wallBays } from '../model/structures';

type V = THREE.Vector3;
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const SIDES = 6, CHORD_R = TRUSS.chord / 2, DIAG_R = 0.009, HALF = TRUSS.size / 2 - CHORD_R;

class Builder {
  pos: number[] = []; nor: number[] = []; idx: number[] = [];
  constructor(readonly plain?: Builder) {} // takes the same structure as whole boxes, for the picture while something moves
  private vert(p: V, n: V) { this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); return this.pos.length / 3 - 1; }
  tube(a: V, b: V, r: number) {
    const d = b.clone().sub(a); if (d.lengthSq() < 1e-10) return;
    d.normalize();
    const u = Math.abs(d.y) < 0.9 ? v3(0, 1, 0).cross(d).normalize() : v3(1, 0, 0).cross(d).normalize(), w = d.clone().cross(u);
    const base = this.pos.length / 3;
    for (let i = 0; i < SIDES; i++) {
      const t = (i / SIDES) * Math.PI * 2, n = u.clone().multiplyScalar(Math.cos(t)).addScaledVector(w, Math.sin(t));
      this.vert(a.clone().addScaledVector(n, r), n); this.vert(b.clone().addScaledVector(n, r), n);
    }
    for (let i = 0; i < SIDES; i++) { const j = (i + 1) % SIDES, a0 = base + 2 * i, b0 = a0 + 1, a1 = base + 2 * j, b1 = a1 + 1; this.idx.push(a0, a1, b0, b0, a1, b1); }
  }
  box(c: V, sx: number, sy: number, sz: number) {
    const h = [sx / 2, sy / 2, sz / 2];
    for (let ax = 0; ax < 3; ax++) for (const sgn of [1, -1]) {
      const n = [0, 0, 0]; n[ax] = sgn;
      const a1 = (ax + 1) % 3, a2 = (ax + 2) % 3, base = this.pos.length / 3, nv = v3(n[0], n[1], n[2]);
      for (const [s1, s2] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = [0, 0, 0]; p[ax] = sgn * h[ax]; p[a1] = s1 * h[a1]; p[a2] = s2 * h[a2]; this.vert(v3(c.x + p[0], c.y + p[1], c.z + p[2]), nv); }
      if (sgn > 0) this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3); else this.idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
    }
  }
  disc(c: V, r: number, h: number, sides = 24) { // a flat round plate: top and rim
    const top = this.vert(v3(c.x, c.y + h, c.z), v3(0, 1, 0)), base = this.pos.length / 3;
    for (let i = 0; i < sides; i++) { const t = (i / sides) * Math.PI * 2; this.vert(v3(c.x + r * Math.cos(t), c.y + h, c.z + r * Math.sin(t)), v3(0, 1, 0)); }
    for (let i = 0; i < sides; i++) this.idx.push(top, base + ((i + 1) % sides), base + i);
    this.tube(v3(c.x, c.y, c.z), v3(c.x, c.y + h, c.z), r);
  }
  // A square truss along centre points P[k], each with a frame (u, w) across it: 4 chords, one zig-zag per face.
  truss(P: V[], U: V[], W: V[]) {
    const corner = (k: number, j: number) => { const [su, sw] = [[1, 1], [1, -1], [-1, -1], [-1, 1]][j]; return P[k].clone().addScaledVector(U[k], su * HALF).addScaledVector(W[k], sw * HALF); };
    for (let k = 0; k + 1 < P.length; k++) for (let j = 0; j < 4; j++) {
      this.tube(corner(k, j), corner(k + 1, j), CHORD_R);
      const j2 = (j + 1) % 4;
      if (k % 2 === 0) this.tube(corner(k, j), corner(k + 1, j2), DIAG_R); else this.tube(corner(k, j2), corner(k + 1, j), DIAG_R);
    }
  }
  ring(P: V[], U: V[], W: V[]) { // the four faces of a square truss along centre points P[k]
    const h = TRUSS.size / 2;
    for (const [A, a, B] of [[U, 1, W], [U, -1, W], [W, 1, U], [W, -1, U]] as const) for (let k = 0; k + 1 < P.length; k++) {
      const [p, q, r, s] = [[k, -h], [k + 1, -h], [k + 1, h], [k, h]].map(([i, b]) => this.vert(P[i].clone().addScaledVector(A[i], a * h).addScaledVector(B[i], b), A[i].clone().multiplyScalar(a)));
      this.idx.push(p, q, r, p, r, s);
    }
  }
  block(c: V) { // a 0.29 m corner block (box corner): its 12 edges
    this.plain?.box(c, TRUSS.size, TRUSS.size, TRUSS.size);
    const e = HALF, p = (x: number, y: number, z: number) => v3(c.x + x * e, c.y + y * e, c.z + z * e);
    for (const [i, j] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) { this.tube(p(i, -1, j), p(i, 1, j), CHORD_R); this.tube(p(-1, i, j), p(1, i, j), CHORD_R); this.tube(p(i, j, -1), p(i, j, 1), CHORD_R); }
  }
  straightTruss(a: V, b: V, up: V) {
    const d = b.clone().sub(a), n = Math.max(1, Math.round(d.length() / TRUSS.size)), w = d.clone().normalize().cross(up).normalize();
    const P = Array.from({ length: n + 1 }, (_, k) => a.clone().addScaledVector(d, k / n));
    this.truss(P, P.map(() => up), P.map(() => w));
    const long = (n: number) => Math.abs(n) > 1e-6 ? Math.abs(n) : TRUSS.size; // it runs along one axis
    this.plain?.box(a.clone().add(b).multiplyScalar(0.5), long(d.x), long(d.y), long(d.z));
  }
  plate(c: V, p: Record<string, number>) { if (p.plate === 1) this.disc(c, p.plateSize / 2, PLATE_THICK); else this.box(v3(c.x, c.y + PLATE_THICK / 2, c.z), p.plateSize, PLATE_THICK, p.plateSize); this.plain?.plate(c, p); }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setIndex(this.idx);
    return g;
  }
}

// `userData.plain` of the shape holds the structure as plain boxes (sync.ts draws them while something moves).
export function buildStructure(s: Surface): THREE.BufferGeometry {
  const plain = new Builder(), b = new Builder(plain), p = s.params, H = TRUSS.size / 2, X = v3(1, 0, 0), Y = v3(0, 1, 0);
  switch (s.kind) {
    case 'truss-line': b.straightTruss(v3(-p.length / 2, H, 0), v3(p.length / 2, H, 0), Y); break;
    case 'truss-corner': { // a 0.29 m box (its 12 edges) with an arm out of each used face
      b.block(v3(0, H, 0));
      const dir = { right: v3(1, 0, 0), left: v3(-1, 0, 0), front: v3(0, 0, 1), back: v3(0, 0, -1) };
      for (const k of CORNER_ARMS) if (p[k] > 0) { const d = dir[k]; b.straightTruss(v3(0, H, 0).addScaledVector(d, H), v3(0, H, 0).addScaledVector(d, H + p[k]), Y); }
      break;
    }
    case 'truss-square': { // 4 corner blocks, straight truss between them
      const x = p.width / 2 - H, z = p.depth / 2 - H, c = [v3(-x, H, -z), v3(x, H, -z), v3(x, H, z), v3(-x, H, z)];
      for (const k of c) b.block(k);
      for (let i = 0; i < 4; i++) { const a = c[i], e = c[(i + 1) % 4], d = e.clone().sub(a).normalize(); b.straightTruss(a.clone().addScaledVector(d, H), e.clone().addScaledVector(d, -H), Y); }
      break;
    }
    case 'truss-circle': {
      const R = p.diameter / 2 - H, n = 64; // 8 steps per 45°, whatever the split (parts only change the piece list)
      const P: V[] = [], W: V[] = [];
      for (let k = 0; k <= n; k++) { const t = (k / n) * Math.PI * 2; P.push(v3(R * Math.cos(t), H, R * Math.sin(t))); W.push(v3(Math.cos(t), 0, Math.sin(t))); }
      b.truss(P, P.map(() => Y), W); plain.ring(P, P.map(() => Y), W);
      break;
    }
    case 'truss-tower': b.plate(v3(0, 0, 0), p); b.straightTruss(v3(0, PLATE_THICK, 0), v3(0, PLATE_THICK + p.height, 0), X); break;
    case 'goal-post': {
      const x = p.span / 2 + H, top = PLATE_THICK + p.height + TRUSS.size;
      for (const sx of [-x, x]) { b.plate(v3(sx, 0, 0), p); b.straightTruss(v3(sx, PLATE_THICK, 0), v3(sx, top - TRUSS.size, 0), X); b.block(v3(sx, top - H, 0)); } // upright, corner block on top
      b.straightTruss(v3(-p.span / 2, top - H, 0), v3(p.span / 2, top - H, 0), Y);
      break;
    }
    case 'scaffold-tower': {
      // a wall of `bays` bays along X (1 = a tower); uprights on two lines, front (z = d) and back (z = -d)
      const bays = wallBays(p), W = p.width, x0 = -(bays * W) / 2, d = p.depth / 2, j = LAYHER.jack, h = p.height, r = LAYHER.tube / 2, levels = s.levels ?? [];
      plain.box(v3(0, (j + h) / 2, 0), bays * W + 2 * r, j + h, p.depth + 2 * r);
      const xs = Array.from({ length: bays + 1 }, (_, i) => x0 + i * W);
      for (const x of xs) for (const z of [-d, d]) { b.box(v3(x, 0.003, z), 0.15, 0.006, 0.15); b.tube(v3(x, 0, z), v3(x, j, z), 0.019); b.tube(v3(x, j, z), v3(x, j + h, z), r); }
      for (const l of ledgerLevels(h, levels)) {
        for (let i = 0; i < bays; i++) for (const z of [-d, d]) b.tube(v3(xs[i], j + l, z), v3(xs[i + 1], j + l, z), r);
        for (const x of xs) b.tube(v3(x, j + l, -d), v3(x, j + l, d), r);
      }
      for (let y0 = 0.5, k = 0; y0 < h - 1e-9; y0 += 2, k++) { // one diagonal per face per 2 m lift, zig-zag
        const y1 = Math.min(y0 + 2, h), brace = (a: V, e: V, up: boolean) => b.tube(v3(a.x, j + (up ? y0 : y1), a.z), v3(e.x, j + (up ? y1 : y0), e.z), r);
        for (let i = 0; i < bays; i++) { brace(v3(xs[i], 0, -d), v3(xs[i + 1], 0, -d), (i + k) % 2 === 0); brace(v3(xs[i + 1], 0, d), v3(xs[i], 0, d), (i + k) % 2 === 0); }
        brace(v3(xs[bays], 0, -d), v3(xs[bays], 0, d), (bays + k) % 2 === 0); brace(v3(xs[0], 0, d), v3(xs[0], 0, -d), (bays + 1 + k) % 2 === 0);
      }
      const n = Math.floor(p.depth / p.deck + 1e-9), t = 0.04;
      for (const l of levels) for (let i = 0; i < bays; i++) for (let k = 0; k < n; k++) b.box(v3(x0 + W * (i + 0.5), j + l - t / 2, -d + p.deck * (k + 0.5) + (p.depth - n * p.deck) / 2), W, t, p.deck * 0.98);
      break;
    }
  }
  const g = b.geometry(), boxes = g.userData.plain = plain.geometry();
  g.addEventListener('dispose', () => boxes.dispose());
  return g;
}
