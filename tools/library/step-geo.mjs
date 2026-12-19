// Maker's 3D CAD (STEP, tessellated by step2bin.py) -> our own simplified meshes and measured facts.
// Body frame (as src/model/hardware.ts): origin at the case centre (the spec sheet's W x H x D), x right seen from
// behind, y up, lens towards -Z. Lens frame: origin on the lens axis at the lens's most forward point; lens along -Z.
// All lengths in mm here; meshes are packed as int16 in 0.5 mm steps and read in metres by src/library/meshes.ts.
import fs from 'fs';
import { MeshoptSimplifier as S } from 'meshoptimizer';
await S.ready;

// .bin from step2bin.py: a JSON header line, then float32 positions + uint32 indices per group. Turned into the body
// orientation on the way in: the CAD has the lens towards +Z, so x' = -x, z' = -z.
export function read(file) {
  const buf = fs.readFileSync(file), nl = buf.indexOf(10), hdr = JSON.parse(buf.subarray(0, nl).toString());
  let o = nl + 1; const P = [], I = [], G = []; // G: the file's part (STEP solid) of each triangle
  for (const [g, [nv, nt]] of hdr.groups.entries()) {
    for (let t = 0; t < nt; t++) G.push(g);
    const p = new Float32Array(buf.buffer.slice(buf.byteOffset + o, buf.byteOffset + o + nv * 12)); o += nv * 12;
    const ix = new Uint32Array(buf.buffer.slice(buf.byteOffset + o, buf.byteOffset + o + nt * 12)); o += nt * 12;
    const base = P.length / 3;
    for (let i = 0; i < p.length; i += 3) P.push(-p[i], p[i + 1], -p[i + 2]);
    for (const i of ix) I.push(i + base);
  }
  return { P: Float32Array.from(P), I: Uint32Array.from(I), G: Uint32Array.from(G) };
}
const vkey = (P, i) => `${Math.round(P[i * 3] * 2)},${Math.round(P[i * 3 + 1] * 2)},${Math.round(P[i * 3 + 2] * 2)}`; // 0.5 mm: files tessellate the same faces a hair apart
const vertSet = (m) => { const s = new Set(); for (const i of m.I) s.add(vkey(m.P, i)); return s; };
// triangles of m whose corners are all (or not all) in the vertex set
function split(m, set, inSet) {
  const out = [];
  for (let t = 0; t < m.I.length; t += 3) {
    const all = set.has(vkey(m.P, m.I[t])) && set.has(vkey(m.P, m.I[t + 1])) && set.has(vkey(m.P, m.I[t + 2]));
    if (all === inSet) out.push(m.I[t], m.I[t + 1], m.I[t + 2]);
  }
  return { P: m.P, I: Uint32Array.from(out) };
}
export function bbox({ P, I }) {
  const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
  for (const v of I) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], P[v * 3 + k]); mx[k] = Math.max(mx[k], P[v * 3 + k]); }
  return { mn, mx };
}
// area-weighted planes facing +k (s = 1) or -k (s = -1), 1 mm bins
function planes({ P, I }, k, s) {
  const h = new Map();
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
    const u = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], v = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const area = Math.hypot(...n) / 2; if (!(area > 0)) continue;
    if (s * n[k] / (2 * area) < 0.985) continue;
    const pos = Math.round((P[a + k] + P[b + k] + P[c + k]) / 3);
    h.set(pos, (h.get(pos) ?? 0) + area);
  }
  return h;
}
// The pair of opposite flat faces `size` apart (± tol) with the most area: the case faces the spec sheet measures.
function casePair(m, k, size, tol = 6) {
  const lo = planes(m, k, -1), hi = planes(m, k, 1);
  let best = null;
  for (const [a, A] of lo) for (const [b, B] of hi) {
    const d = b - a; if (Math.abs(d - size) > tol) continue;
    const score = Math.min(A, B) - Math.abs(d - size) * 10;
    if (!best || score > best.score) best = { lo: a, hi: b, score, size: d };
  }
  return best;
}
// Clean outer shell for a body: the CAD mesh is filled into a solid on an h mm grid (everything the outside can't reach,
// so vents, slots and screw holes narrower than h close up), its skin is taken with dual contouring on the CAD faces
// (sharp edges and corners, no smoothing) and simplified. Simplifying the raw CAD instead tore panels with vents into slivers.
export function shell({ P, I }, h = 3, targetTris = 8000, err = 1, r = +(process.env.BODY_CLOSE ?? 5), snap = true) {
  let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (const i of I) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], P[i * 3 + k]); mx[k] = Math.max(mx[k], P[i * 3 + k]); }
  const pad = (r + 3) * h; // room around the body for the closing below
  mn = mn.map((v) => v - pad);
  const n = [0, 1, 2].map((k) => Math.ceil((mx[k] + pad - mn[k]) / h) + 1), [nx, ny, nz] = n, at = (x, y, z) => x + nx * (y + ny * z);
  const g = new Uint8Array(nx * ny * nz); // 1 = surface, 2 = outside air
  const tris = new Map(); // cell -> CAD triangles through it (for the sharp-edge placement below)
  for (let t = 0; t < I.length; t += 3) { // mark every cell a triangle passes through (samples closer than h / 2)
    const [a, b, c] = [0, 1, 2].map((j) => [P[I[t + j] * 3], P[I[t + j] * 3 + 1], P[I[t + j] * 3 + 2]]);
    const len = Math.max(Math.hypot(...a.map((v, k) => v - b[k])), Math.hypot(...a.map((v, k) => v - c[k])), Math.hypot(...b.map((v, k) => v - c[k])));
    const m = Math.max(1, Math.ceil(len / (h * 0.4)));
    for (let i = 0; i <= m; i++) for (let j = 0; i + j <= m; j++) {
      const u = i / m, v = j / m, q = [0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * u + (c[k] - a[k]) * v);
      const cell = at(...q.map((x, k) => Math.floor((x - mn[k]) / h)));
      g[cell] = 1; const l = tris.get(cell); if (!l) tris.set(cell, [t]); else if (l[l.length - 1] !== t) l.push(t);
    }
  }
  const queue = new Int32Array(g.length); let qh = 0, qt = 0; // flood the outside air from a corner
  g[0] = 2; queue[qt++] = 0;
  const step = [1, -1, nx, -nx, nx * ny, -nx * ny];
  while (qh < qt) {
    const c = queue[qh++], x = c % nx, y = Math.floor(c / nx) % ny, z = Math.floor(c / (nx * ny));
    for (let d = 0; d < 6; d++) {
      if ((d === 0 && x === nx - 1) || (d === 1 && x === 0) || (d === 2 && y === ny - 1) || (d === 3 && y === 0) || (d === 4 && z === nz - 1) || (d === 5 && z === 0)) continue;
      const o = c + step[d];
      if (g[o] === 0) { g[o] = 2; queue[qt++] = o; }
    }
  }
  // air the flood reached through a big opening (lens hole, fan port) but that can't be seen from outside along any
  // axis is the inside of the case: make it solid. Otherwise each panel got an inner skin too, and the two skins of a
  // thin panel met after the pull-back below and flickered as lines.
  const seen = new Uint8Array(g.length);
  const sweep = (len, stride, lines) => {
    for (const s of lines) { for (let i = 0, c = s; i < len && g[c] === 2; i++, c += stride) seen[c] = 1;
      for (let i = 0, c = s + (len - 1) * stride; i < len && g[c] === 2; i++, c -= stride) seen[c] = 1; }
  };
  const lines = (a, b, f) => { const out = []; for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) out.push(f(i, j)); return out; };
  sweep(nx, 1, lines(ny, nz, (y, z) => at(0, y, z)));
  sweep(ny, nx, lines(nx, nz, (x, z) => at(x, 0, z)));
  sweep(nz, nx * ny, lines(nx, ny, (x, y) => at(x, y, 0)));
  const reach = g.slice(); // outside air as the flood found it, before hidden pockets (angled louvres) are filled
  for (let i = 0; i < g.length; i++) if (g[i] === 2 && !seen[i]) g[i] = 0;
  // closing (grow the solid by r cells, then shrink it back): vent grilles, slots and screw recesses narrower than about
  // 2 r cells fill in flush with their panel; the outline, chamfers, feet, handles and the lens bay stay as they are
  const grow = (into, from, it) => { // cells of value `into` next to a `from` cell take `from`; 6- and 26-neighbours in turn (rounder)
    const nb = it % 2 ? [-1, 0, 1].flatMap((a) => [-1, 0, 1].flatMap((b) => [-1, 0, 1].map((c) => a + nx * (b + ny * c)))).filter((o) => o) : step;
    const hit = [];
    for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
      const c = at(x, y, z); if (g[c] !== into) continue;
      for (const o of nb) if (g[c + o] === from) { hit.push(c); break; }
    }
    for (const c of hit) g[c] = from;
  };
  for (let i = 0; i < g.length; i++) if (g[i] !== 2) g[i] = 1; // 1 = solid
  for (let it = 0; it < r; it++) grow(2, 1, it); // air next to solid becomes solid
  for (let it = 0; it < r; it++) grow(1, 2, it); // solid next to air becomes air again
  const solid = (x, y, z) => g[at(x, y, z)] !== 2;
  // surface nets: one vertex per cell (8 grid points) that has both solid and air, one quad per solid/air grid edge
  const vid = new Int32Array(g.length).fill(-1), V = [];
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    let s = 0; for (let k = 0; k < 8; k++) s += solid(x + (k & 1), y + ((k >> 1) & 1), z + (k >> 2)) ? 1 : 0;
    if (s === 0 || s === 8) continue;
    vid[at(x, y, z)] = V.length / 3; V.push(mn[0] + (x + 1) * h, mn[1] + (y + 1) * h, mn[2] + (z + 1) * h);
  }
  const F = [];
  const quad = (a, b, c, d, flip) => { if ([a, b, c, d].some((v) => v < 0)) return; if (flip) F.push(a, c, b, a, d, c); else F.push(a, b, c, a, c, d); };
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const s0 = solid(x, y, z);
    if (x < nx - 1 && s0 !== solid(x + 1, y, z)) quad(vid[at(x, y - 1, z - 1)], vid[at(x, y, z - 1)], vid[at(x, y, z)], vid[at(x, y - 1, z)], !s0);
    if (y < ny - 1 && s0 !== solid(x, y + 1, z)) quad(vid[at(x - 1, y, z - 1)], vid[at(x - 1, y, z)], vid[at(x, y, z)], vid[at(x, y, z - 1)], !s0);
    if (z < nz - 1 && s0 !== solid(x, y, z + 1)) quad(vid[at(x - 1, y - 1, z)], vid[at(x, y - 1, z)], vid[at(x, y, z)], vid[at(x - 1, y, z)], !s0);
  }
  // Sharp edges (dual contouring): each skin vertex moves to the point that best fits the CAD faces where the skin
  // crosses between solid and air around it, so panel edges and corners come out crisp instead of rounded. Where no
  // CAD face lies along the crossing (a filled vent) the crossing only pulls the vertex to its middle, keeping the fill flat.
  const cadN = (t) => { const [a, b, c] = [0, 1, 2].map((j) => I[t + j] * 3); const u = [0, 1, 2].map((k) => P[b + k] - P[a + k]), v = [0, 1, 2].map((k) => P[c + k] - P[a + k]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n); return l ? n.map((x) => x / l) : null; };
  const hermite = (c0, c1, axis, sign) => { // edge between two cell centres, solid -> air along +axis * sign: [point, normal]
    const ctr = (c) => [c % nx, Math.floor(c / nx) % ny, Math.floor(c / (nx * ny))].map((i, k) => mn[k] + (i + 0.5) * h);
    const m = ctr(c0).map((v, k) => (v + ctr(c1)[k]) / 2);
    let best = null, bd = h;
    for (const t of [...(tris.get(c0) ?? []), ...(tris.get(c1) ?? [])]) {
      let n = cadN(t); if (!n) continue;
      if (n[axis] * sign < 0.35) continue; // across the crossing (a slat side) or facing inward (the back of a sheet-metal skin)
      const a = I[t] * 3, d = n[0] * (m[0] - P[a]) + n[1] * (m[1] - P[a + 1]) + n[2] * (m[2] - P[a + 2]);
      if (Math.abs(d) < bd) { bd = Math.abs(d); best = [m.map((v, k) => v - n[k] * d), n]; }
    }
    return best ?? [m, null];
  };
  const X = Float32Array.from(V), free = new Uint8Array(V.length / 3), plate = new Uint8Array(V.length / 3), clean = new Uint8Array(V.length / 3).fill(7); // clean: bit k = every CAD face here lies along axis k or more than 40 degrees off it (no gentle curve) // free: on a filled vent, laid flat below
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    const v = vid[at(x, y, z)]; if (v < 0) continue;
    for (let k = 0; k < 8; k++) { const c = at(x + (k & 1), y + ((k >> 1) & 1), z + (k >> 2)); if (reach[c] === 2 && g[c] !== 2) free[v] = 1; }
    if (free[v]) continue;
    const pts = [], nrm = [], axes = new Set();
    for (let k = 0; k < 3; k++) for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { // the block's 12 edges
      const o = [0, 0, 0]; o[(k + 1) % 3] = i; o[(k + 2) % 3] = j;
      const c0 = at(x + o[0], y + o[1], z + o[2]), c1 = c0 + (k === 0 ? 1 : k === 1 ? nx : nx * ny), s0 = g[c0] !== 2, s1 = g[c1] !== 2;
      if (s0 === s1) continue;
      axes.add(k);
      const [pt, n] = s0 ? hermite(c0, c1, k, 1) : hermite(c1, c0, k, -1); pts.push(pt); nrm.push(n); // n null: no CAD face here
    }
    // least squares: sum (n . (p - q))^2 + w |p - mass point|^2, kept inside the block (plus half a cell)
    const mp = [0, 1, 2].map((k) => pts.reduce((s, q) => s + q[k], 0) / pts.length), w = 0.05;
    const A = [[w, 0, 0], [0, w, 0], [0, 0, w]], B = mp.map((v) => v * w);
    pts.forEach((q, i) => { const n = nrm[i]; if (!n) return; const d = n[0] * q[0] + n[1] * q[1] + n[2] * q[2]; for (let r = 0; r < 3; r++) { B[r] += n[r] * d; for (let c = 0; c < 3; c++) A[r][c] += n[r] * n[c]; } });
    const det = (M) => M[0][0] * (M[1][1] * M[2][2] - M[1][2] * M[2][1]) - M[0][1] * (M[1][0] * M[2][2] - M[1][2] * M[2][0]) + M[0][2] * (M[1][0] * M[2][1] - M[1][1] * M[2][0]);
    const D = det(A), sol = [0, 1, 2].map((k) => det(A.map((row, r) => row.map((e, c) => (c === k ? B[r] : e)))) / D); // Cramer
    for (let k = 0; k < 3; k++) { const lo = mn[k] + ([x, y, z][k]) * h, hi = lo + 2 * h; X[v * 3 + k] = Number.isFinite(sol[k]) ? Math.min(hi, Math.max(lo, sol[k])) : mp[k]; }
    if (!nrm.some(Boolean)) free[v] = 1;
    clean[v] = [0, 1, 2].reduce((m, k) => (nrm.every((q) => !q || Math.abs(q[k]) > 0.998 || Math.abs(q[k]) < 0.75) ? m | (1 << k) : m), 0);
    if (axes.size === 1 && nrm.every((q) => !q || Math.abs(q[[...axes][0]]) > 0.9)) plate[v] = [...axes][0] + 1;
  }
  const nbr = Array.from({ length: V.length / 3 }, () => new Set());
  for (let t = 0; t < F.length; t += 3) for (let j = 0; j < 3; j++) { const a = F[t + j], b = F[t + (j + 1) % 3]; nbr[a].add(b); nbr[b].add(a); }
  // a filled vent is stretched like a membrane between the true panel around it: flat where the panel is flat
  for (let it = 0; it < 80; it++) for (let v = 0; v < free.length; v++) {
    if (!free[v] || !nbr[v].size) continue;
    for (let k = 0; k < 3; k++) { let a = 0; for (const u of nbr[v]) a += X[u * 3 + k]; X[v * 3 + k] = a / nbr[v].size; }
  }
  // Slot edges in a vent panel get pulled a millimetre or two proud by the slot walls (and the filled slots with them):
  // a maze of steps. Panels are found from vertices on flat spots (every crossing along one axis, CAD faces within 25
  // degrees of it) that share one plane; from them outward, a connected vertex within 2.5 mm of that plane moves onto it.
  // Real steps (more than 2.5 mm), edges and corners stay as they are; a gently curved face (4 to 40 degrees off the panel) stops it.
  const cnt = new Map(), at2 = (k, o) => cnt.get(k * 1e6 + o) ?? 0, on = new Int32Array(plate.length).fill(-1), seeds = [];
  for (let v = 0; v < plate.length; v++) if (plate[v]) { const k = plate[v] - 1, o = Math.round(X[v * 3 + k] * 2); cnt.set(k * 1e6 + o, at2(k, o) + 1); }
  for (let v = 0; v < plate.length; v++) if (plate[v]) { const k = plate[v] - 1, o = Math.round(X[v * 3 + k] * 2); let best = o; // the most shared plane within 2 mm
    for (let d = -4; d <= 4; d++) if (at2(k, o + d) > at2(k, best)) best = o + d;
    if (at2(k, best) >= 50) seeds.push([at2(k, best), v, k, best / 2]); }
  seeds.sort((p, r) => r[0] - p[0]); const q = []; // the biggest panels claim their vertices first
  if (snap) for (const [, v, k, x] of seeds) if (on[v] < 0) { X[v * 3 + k] = x; on[v] = k; q.push(v); }
  if (snap) for (let h0 = 0; h0 < q.length; h0++) { const v = q[h0], k = on[v];
    for (const u of nbr[v]) if (on[u] < 0 && clean[u] & (1 << k) && Math.abs(X[u * 3 + k] - X[v * 3 + k]) <= 2.5) { X[u * 3 + k] = X[v * 3 + k]; on[u] = k; q.push(u); } }
  const [out] = S.simplify(Uint32Array.from(F), X, 3, Math.min(F.length, targetTris * 3), err, ['ErrorAbsolute', 'Prune', 'Permissive']); // the skin is closed and consistent, so Permissive can't tear it (without it, the few non-manifold spots lock everything)
  const map = new Map(), W = [], J = [];
  // weld points that pack() would put on the same 0.5 mm spot and drop the triangles that collapse, so the hole check
  // below sees what the app will draw
  const spot = new Map(), weld = (i) => { const k = `${Math.round(X[i * 3] * 2)},${Math.round(X[i * 3 + 1] * 2)},${Math.round(X[i * 3 + 2] * 2)}`; if (!spot.has(k)) spot.set(k, i); return spot.get(k); };
  const all = [];
  for (let t = 0; t < out.length; t += 3) { const [a, b, c] = [weld(out[t]), weld(out[t + 1]), weld(out[t + 2])]; if (a !== b && b !== c && a !== c) all.push(a, b, c); }
  for (let k = 0, f; k < 4 && (f = fillHoles(all)).length; k++) all.push(...f); // a fan across a pinched spot can leave a smaller hole: go again
  for (const i of all) { if (!map.has(i)) { map.set(i, W.length / 3); W.push(X[i * 3], X[i * 3 + 1], X[i * 3 + 2]); } J.push(map.get(i)); }
  return { P: Float32Array.from(W), I: Uint32Array.from(J) };
}
export function pack(m) {
  const q = Int16Array.from(m.P, (v) => Math.round(v * 2));
  const idx = m.P.length / 3 > 65535 ? Uint32Array.from(m.I) : Uint16Array.from(m.I);
  return { q: 0.0005, p: Buffer.from(q.buffer).toString('base64'), i: Buffer.from(idx.buffer).toString('base64'), ...(idx instanceof Uint32Array && { i32: true }) };
}
const moved = (m, d) => { const P = Float32Array.from(m.P); for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) P[i + k] -= d[k]; return { P, I: m.I }; };

// Body from: a body-only file; or two body+lens files (what they share is the body); or one body+lens file and the
// case front (everything ahead of it on the lens axis is lens). Returns the case-centred mesh and the case centre.
export function body(src, [W, H, D], opt = {}) {
  let m, verts;
  if (src.file) { m = read(src.file); verts = vertSet(m); }
  else if (src.pair) { const a = read(src.pair[0]), b = read(src.pair[1]); verts = vertSet(b); m = split(a, verts, true); verts = vertSet(m); }
  else throw new Error('body source');
  const b = bbox(m), px = casePair(m, 0, W), py = casePair(m, 1, H), pz = casePair(m, 2, D);
  const mid = (p, k) => (p ? (p.lo + p.hi) / 2 : (b.mn[k] + b.mx[k]) / 2);
  let c = [mid(px, 0), mid(py, 1), mid(pz, 2)];
  if (opt.bottom != null) c[1] = b.mn[1] + opt.bottom + H / 2; // sizes that include the feet: case bottom = feet up
  let keep = m;
  let cut = null;
  if (opt.cutAhead) { // single file: drop the parts (STEP solids) that sit near the lens axis and reach ahead of the case
    // front: that is the lens, its rear inside the lens bay included (cutting at the case front left its stub in the bay)
    const f = c[2] - D / 2, [ax, ay, r] = opt.cutAhead, near = new Map(), lens = new Set();
    for (let t = 0; t < m.I.length; t++) {
      const i = m.I[t] * 3, g = m.G[Math.floor(t / 3)], inside = Math.hypot(m.P[i] - c[0] - ax, m.P[i + 1] - c[1] - ay) < r;
      near.set(g, (near.get(g) ?? true) && inside);
      if (inside && m.P[i + 2] < f - 1) lens.add(g);
    }
    const out = [], away = [];
    for (let t = 0; t < m.I.length; t += 3) (lens.has(m.G[t / 3]) && near.get(m.G[t / 3]) ? away : out).push(m.I[t], m.I[t + 1], m.I[t + 2]);
    keep = { P: m.P, I: Uint32Array.from(out) }; cut = { P: m.P, I: Uint32Array.from(away) };
  }
  const s = moved(shell(keep, +(process.env.BODY_CELL ?? 3), opt.tris ?? +(process.env.BODY_TRIS ?? 8000), opt.err ?? +(process.env.BODY_ERR ?? 1.5)), c), bb = bbox(s);
  return { c, verts, full: m, cut, found: [px?.size ?? null, py?.size ?? null, pz?.size ?? null],
    bbox: [bb.mn.map(Math.round), bb.mx.map(Math.round)], feet: Math.max(0, Math.round(-H / 2 - bb.mn[1])), mesh: pack(s), tris: s.I.length / 3 };
}

// The lens in a body+lens file (or, with `from: body.full`, the lens part of a single file). Measures the tip, the
// front element ring and which way a bent head points; `axis` (x, y in the body frame) is the body's lens mount.
export function lens(file, bodyInfo, D, opt = {}) {
  const raw = opt.from ?? read(file);
  const own = opt.from ? raw : split(raw, bodyInfo.verts, false);
  const s = moved(own, bodyInfo.c), front = -D / 2;
  const out = []; // what lies ahead of the case front (2 mm margin); the rest is inside the body
  for (let t = 0; t < s.I.length; t += 3) {
    const zs = [0, 1, 2].map((j) => s.P[s.I[t + j] * 3 + 2]);
    const xy = [0, 1, 2].map((j) => Math.hypot(s.P[s.I[t + j] * 3] - (opt.axis?.[0] ?? 0), s.P[s.I[t + j] * 3 + 1] - (opt.axis?.[1] ?? 0)));
    if ((opt.all || Math.min(...zs) < front + 2) && (!opt.radius || Math.max(...xy) < opt.radius)) out.push(s.I[t], s.I[t + 1], s.I[t + 2]);
  }
  const vis = keepLens({ P: s.P, I: Uint32Array.from(out) }, opt.axis ?? null, front);
  let tip = 1e9; for (const v of vis.I) tip = Math.min(tip, s.P[v * 3 + 2]);
  const fr = [1e9, 1e9, -1e9, -1e9];
  for (const v of vis.I) { const i = v * 3; if (s.P[i + 2] < tip + 4) { fr[0] = Math.min(fr[0], s.P[i]); fr[1] = Math.min(fr[1], s.P[i + 1]); fr[2] = Math.max(fr[2], s.P[i]); fr[3] = Math.max(fr[3], s.P[i + 1]); } }
  const ring = { c: [(fr[0] + fr[2]) / 2, (fr[1] + fr[3]) / 2], d: Math.max(fr[2] - fr[0], fr[3] - fr[1]) };
  const axis = opt.axis ?? ring.c, origin = [axis[0], axis[1], tip];
  const m = moved(shell(vis, +(process.env.LENS_CELL ?? 1.5), opt.tris ?? +(process.env.LENS_TRIS ?? 4000), opt.err ?? 0.8, 2, false), origin), bb = bbox(m);
  return { protrusion: Math.round(front - tip), ring: { c: ring.c.map(Math.round), d: Math.round(ring.d) },
    extent: [bb.mn.map(Math.round), bb.mx.map(Math.round)], mesh: pack(m), tris: m.I.length / 3, local: m };
}

// Keep the lens: split what lies ahead of the case into touching groups (4 mm), and keep the groups that reach 20 mm
// past the case front, come within 150 mm of the lens axis and are not specks. Drops case parts that differ between
// files (front grilles, a removed handle) and stray bits.
function keepLens(m, axis, front) {
  const g = 4, cell = (i) => `${Math.floor(m.P[i * 3] / g)},${Math.floor(m.P[i * 3 + 1] / g)},${Math.floor(m.P[i * 3 + 2] / g)}`;
  const tris = new Map();
  for (let t = 0; t < m.I.length; t += 3) for (let j = 0; j < 3; j++) { const k = cell(m.I[t + j]); (tris.get(k) ?? tris.set(k, []).get(k)).push(t); }
  const group = new Map(), groups = [];
  for (let t0 = 0; t0 < m.I.length; t0 += 3) {
    if (group.has(t0)) continue;
    const list = [t0], seen = new Set(); group.set(t0, groups.length);
    for (let q = 0; q < list.length; q++) {
      const t = list[q];
      for (let j = 0; j < 3; j++) {
        const [x, y, z] = cell(m.I[t + j]).split(',').map(Number);
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
          const k = `${x + a},${y + b},${z + c}`; if (seen.has(k)) continue; seen.add(k);
          for (const u of tris.get(k) ?? []) if (!group.has(u)) { group.set(u, groups.length); list.push(u); }
        }
      }
    }
    groups.push(list);
  }
  const ax = axis ?? [0, 0], out = [];
  for (const list of groups) {
    let minZ = 1e9, minD = 1e9;
    for (const t of list) for (let j = 0; j < 3; j++) { const i = m.I[t + j] * 3; minZ = Math.min(minZ, m.P[i + 2]); minD = Math.min(minD, Math.hypot(m.P[i] - ax[0], m.P[i + 1] - ax[1])); }
    if (list.length >= 30 && minZ < front - 20 && (!axis || minD < 150)) for (const t of list) out.push(m.I[t], m.I[t + 1], m.I[t + 2]);
  }
  return out.length ? { P: m.P, I: Uint32Array.from(out) } : m;
}

// The face of a bent lens head that the beam leaves through: the vertices furthest along `dir` (unit, lens frame),
// their centre. Returns [x, y, z] in the lens frame (mm).
export function exitFace(local, dir, depth = 4) {
  let best = -1e9; for (const v of local.I) best = Math.max(best, local.P[v * 3] * dir[0] + local.P[v * 3 + 1] * dir[1] + local.P[v * 3 + 2] * dir[2]);
  const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
  for (const v of local.I) {
    const p = [local.P[v * 3], local.P[v * 3 + 1], local.P[v * 3 + 2]];
    if (p[0] * dir[0] + p[1] * dir[1] + p[2] * dir[2] > best - depth) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], p[k]); mx[k] = Math.max(mx[k], p[k]); }
  }
  return mn.map((v, k) => Math.round((v + mx[k]) / 2));
}

// Simplifying past a non-manifold spot can leave a pinhole (a few edges used by one triangle only): close each such
// loop with a fan, wound to face the same way as the triangles around it. Returns the extra index triples.
export function fillHoles(I) {
  const own = new Map(), key = (a, b) => (a < b ? `${a},${b}` : `${b},${a}`); // edge -> [a, b] as its triangles run it, or null when shared
  for (let t = 0; t < I.length; t += 3) for (let j = 0; j < 3; j++) { const a = I[t + j], b = I[t + (j + 1) % 3], k = key(a, b); own.set(k, own.has(k) ? null : [a, b]); }
  const at = new Map(); // vertex -> its open edges (walked without regard to winding: a flipped sliver can break it)
  for (const [k, e] of own) if (e) for (const v of e) (at.get(v) ?? at.set(v, new Set()).get(v)).add(k);
  const add = [];
  for (const [k0, e0] of own) {
    if (!e0 || !at.get(e0[0])?.has(k0)) continue;
    const loop = [e0[0], e0[1]]; at.get(e0[0]).delete(k0); at.get(e0[1]).delete(k0);
    for (let v = e0[1]; v !== e0[0] && loop.length < 1000;) {
      const k = at.get(v)?.values().next().value; if (k === undefined) break;
      const [a, b] = own.get(k), w = a === v ? b : a; at.get(a).delete(k); at.get(b).delete(k);
      if (w !== e0[0]) loop.push(w); v = w;
    }
    for (let i = 1; i + 1 < loop.length; i++) add.push(loop[0], loop[i + 1], loop[i]); // reversed against the first edge's triangle
  }
  return add;
}
