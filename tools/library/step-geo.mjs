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
  let o = nl + 1; const P = [], I = [];
  for (const [nv, nt] of hdr.groups) {
    const p = new Float32Array(buf.buffer.slice(buf.byteOffset + o, buf.byteOffset + o + nv * 12)); o += nv * 12;
    const ix = new Uint32Array(buf.buffer.slice(buf.byteOffset + o, buf.byteOffset + o + nt * 12)); o += nt * 12;
    const base = P.length / 3;
    for (let i = 0; i < p.length; i += 3) P.push(-p[i], p[i + 1], -p[i + 2]);
    for (const i of ix) I.push(i + base);
  }
  return { P: Float32Array.from(P), I: Uint32Array.from(I) };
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
function simplify({ P, I }, targetTris, err) {
  const remap = S.generatePositionRemap(P, 3);
  const [out] = S.simplify(Uint32Array.from(I, (i) => remap[i]), P, 3, Math.min(I.length, targetTris * 3), err, ['ErrorAbsolute', 'Prune', 'Permissive']);
  const map = new Map(), V = [], J = [];
  for (const i of out) { if (!map.has(i)) { map.set(i, V.length / 3); V.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); } J.push(map.get(i)); }
  return { P: Float32Array.from(V), I: Uint32Array.from(J) };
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
  if (opt.cutAhead) { // single file: drop what lies ahead of the case front near the lens axis (that is the lens)
    const f = c[2] - D / 2, [ax, ay, r] = opt.cutAhead, out = [];
    for (let t = 0; t < m.I.length; t += 3) {
      const vs = [0, 1, 2].map((j) => m.I[t + j] * 3);
      const lensy = vs.every((i) => m.P[i + 2] < f - 1 && Math.hypot(m.P[i] - c[0] - ax, m.P[i + 1] - c[1] - ay) < r);
      if (!lensy) out.push(m.I[t], m.I[t + 1], m.I[t + 2]);
    }
    keep = { P: m.P, I: Uint32Array.from(out) };
  }
  const s = moved(simplify(keep, opt.tris ?? 8000, opt.err ?? 3), c), bb = bbox(s);
  return { c, verts, full: m, found: [px?.size ?? null, py?.size ?? null, pz?.size ?? null],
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
    if (Math.min(...zs) < front + 2 && (!opt.radius || Math.max(...xy) < opt.radius)) out.push(s.I[t], s.I[t + 1], s.I[t + 2]);
  }
  const vis = keepLens({ P: s.P, I: Uint32Array.from(out) }, opt.axis ?? null, front);
  let tip = 1e9; for (const v of vis.I) tip = Math.min(tip, s.P[v * 3 + 2]);
  const fr = [1e9, 1e9, -1e9, -1e9];
  for (const v of vis.I) { const i = v * 3; if (s.P[i + 2] < tip + 4) { fr[0] = Math.min(fr[0], s.P[i]); fr[1] = Math.min(fr[1], s.P[i + 1]); fr[2] = Math.max(fr[2], s.P[i]); fr[3] = Math.max(fr[3], s.P[i + 1]); } }
  const ring = { c: [(fr[0] + fr[2]) / 2, (fr[1] + fr[3]) / 2], d: Math.max(fr[2] - fr[0], fr[3] - fr[1]) };
  const axis = opt.axis ?? ring.c, origin = [axis[0], axis[1], tip];
  const m = moved(simplify(vis, opt.tris ?? 2500, opt.err ?? 1.2), origin), bb = bbox(m);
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
