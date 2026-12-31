// Maker's 3D CAD (STEP, tessellated by step2bin.py) -> our own simplified meshes and measured facts.
// Body frame (as src/model/hardware.ts): origin at the case centre (the spec sheet's W x H x D), x right seen from
// behind, y up, lens towards -Z. Lens frame: origin on the lens axis at the lens's most forward point; lens along -Z.
// All lengths in mm here; meshes are packed as int16 in 0.25 mm steps and read in metres by src/library/meshes.ts.
import fs from 'fs';
import { MeshoptSimplifier as S } from 'meshoptimizer';
await S.ready;

// .bin from step2bin.py: a JSON header line, then float32 positions + uint32 indices per group. Turned into the body
// orientation on the way in: the CAD has the lens towards +Z, so x' = -x, z' = -z. `turn` keeps the CAD's own x, z
// (half a turn more), for a body whose screen side is the CAD's -Z (PT-CMZ50). Or `turn` = [front, up]: those directions
// in the CAD's own axes, for files drawn any other way round.
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const axes = (turn) => (Array.isArray(turn) ? [cross(turn[0], turn[1]), turn[1], turn[0].map((v) => -v)] : [[turn ? 1 : -1, 0, 0], [0, 1, 0], [0, 0, turn ? 1 : -1]]);
// `groups`: only the parts in these [first, last] ranges. `skip`: parts of the file to leave out, by number (surfaces that came out broken).
export function read(file, turn = false, groups = null, skip = []) {
  const buf = fs.readFileSync(file), nl = buf.indexOf(10), hdr = JSON.parse(buf.subarray(0, nl).toString());
  let o = nl + 1; const ax = axes(turn), P = [], I = [], G = []; // G: the file's part (STEP solid) of each triangle
  for (const [g, [nv, nt]] of hdr.groups.entries()) {
    const p = new Float32Array(buf.buffer.slice(buf.byteOffset + o, buf.byteOffset + o + nv * 12)); o += nv * 12;
    const ix = new Uint32Array(buf.buffer.slice(buf.byteOffset + o, buf.byteOffset + o + nt * 12)); o += nt * 12;
    if (skip.includes(g)) continue;
    if (groups && !groups.some(([a, b]) => g >= a && g <= b)) continue;
    for (let t = 0; t < nt; t++) G.push(g);
    const base = P.length / 3;
    for (let i = 0; i < p.length; i += 3) for (const a of ax) P.push(a[0] * p[i] + a[1] * p[i + 1] + a[2] * p[i + 2]);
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
// triangles of m in the vertex set, and whole parts (STEP solids) that mostly are: a few triangles of a panel can come
// out a hair different in the other file (cutting only by triangle left a hole in the RQ45K top panel)
function shared(m, set) {
  const n = new Map(), inSet = new Map(), all = [];
  for (let t = 0; t < m.I.length; t += 3) {
    const g = m.G[t / 3]; n.set(g, (n.get(g) ?? 0) + 1);
    if ((all[t / 3] = [0, 1, 2].every((j) => set.has(vkey(m.P, m.I[t + j]))))) inSet.set(g, (inSet.get(g) ?? 0) + 1);
  }
  const out = []; for (let t = 0; t < m.I.length; t += 3) if (all[t / 3] || (inSet.get(m.G[t / 3]) ?? 0) >= n.get(m.G[t / 3]) / 2) out.push(m.I[t], m.I[t + 1], m.I[t + 2]);
  return { P: m.P, I: Uint32Array.from(out), G: m.G };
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
// The maker's CAD as designed, ready to draw (no rebuilt surface): points welded, the faces nobody can see left out (hole
// walls inside a filled vent, the back of a panel, parts deep inside), vent slots that sit between faces closed, then a
// light simplify (0.2 mm off the CAD at most) and a weld on the 0.25 mm grid pack() stores.
export function direct({ P: P0, I: I0 }, h = 2, err = +(process.env.CAD_ERR ?? 0.2), slot = 40) {
  const ids = new Map(), P = [], at0 = new Int32Array(P0.length / 3).fill(-1);
  const weld = (i) => { if (at0[i] >= 0) return at0[i];
    const k = `${Math.round(P0[i * 3] * 20)},${Math.round(P0[i * 3 + 1] * 20)},${Math.round(P0[i * 3 + 2] * 20)}`; // 0.05 mm
    let v = ids.get(k); if (v === undefined) { v = P.length / 3; ids.set(k, v); P.push(P0[i * 3], P0[i * 3 + 1], P0[i * 3 + 2]); }
    return (at0[i] = v); };
  const I = []; for (let t = 0; t < I0.length; t += 3) { const a = weld(I0[t]), b = weld(I0[t + 1]), c = weld(I0[t + 2]); if (a !== b && b !== c && a !== c) I.push(a, b, c); }
  const pt = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
  // What can be seen: fill an h mm grid with the faces, flood the air from outside; a face is seen when stepping out
  // along its normal from it (centre, near a corner or the middle of an edge) reaches that air before any closed-in air.
  let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
  for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], P[i + k]); mx[k] = Math.max(mx[k], P[i + k]); }
  mn = mn.map((v) => v - 4 * h);
  const [nx, ny, nz] = [0, 1, 2].map((k) => Math.ceil((mx[k] + 4 * h - mn[k]) / h) + 1), at = (x, y, z) => x + nx * (y + ny * z);
  const cell = (p) => at(Math.floor((p[0] - mn[0]) / h), Math.floor((p[1] - mn[1]) / h), Math.floor((p[2] - mn[2]) / h));
  const g = new Uint8Array(nx * ny * nz); // 1 = a face passes, 2 = outside air
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, c] = [pt(I[t]), pt(I[t + 1]), pt(I[t + 2])], d = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
    const m = Math.max(1, Math.ceil(Math.max(d(a, b), d(a, c), d(b, c)) / (h * 0.4)));
    for (let i = 0; i <= m; i++) for (let j = 0; i + j <= m; j++) { const u = i / m, v = j / m, w = 1 - u - v; g[cell([0, 1, 2].map((k) => a[k] * w + b[k] * u + c[k] * v))] = 1; }
  }
  const q = [0]; g[0] = 2;
  const steps = [1, -1, nx, -nx, nx * ny, -nx * ny];
  while (q.length) { const c = q.pop(); for (const o of steps) { const e = c + o; if (e >= 0 && e < g.length && g[e] === 0) { g[e] = 2; q.push(e); } } }
  const seen = [];
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, c] = [pt(I[t]), pt(I[t + 1]), pt(I[t + 2])], u = [0, 1, 2].map((k) => b[k] - a[k]), v = [0, 1, 2].map((k) => c[k] - a[k]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n); if (!l) continue;
    const out = [[1 / 3, 1 / 3, 1 / 3], [0.8, 0.1, 0.1], [0.1, 0.8, 0.1], [0.1, 0.1, 0.8], [0.49, 0.49, 0.02], [0.49, 0.02, 0.49], [0.02, 0.49, 0.49]].some(([wa, wb, wc]) => {
      const p = [0, 1, 2].map((k) => a[k] * wa + b[k] * wb + c[k] * wc);
      for (let s = h / 2; s <= 4 * h; s += h / 2) { const x = g[cell(p.map((x, k) => x + (n[k] / l) * s))]; if (x === 2) return true; if (x === 0) return false; }
      return false;
    });
    if (out) seen.push(I[t], I[t + 1], I[t + 2]);
  }
  // Vent slots that run between faces (no hole in one face to fill) are left as open loops: close the small flat ones
  const own = new Map(), key = (a, b) => (a < b ? a * 4294967296 + b : b * 4294967296 + a);
  for (let t = 0; t < seen.length; t += 3) for (let j = 0; j < 3; j++) { const a = seen[t + j], b = seen[t + (j + 1) % 3], k = key(a, b); own.set(k, own.has(k) ? null : [a, b]); }
  const ends = new Map(); for (const e of own.values()) if (e) for (const v of e) (ends.get(v) ?? ends.set(v, []).get(v)).push(e);
  const used = new Set();
  for (const e0 of own.values()) {
    if (!e0 || used.has(e0)) continue;
    const loop = [e0[0]]; used.add(e0); let v = e0[1], ok = true;
    while (v !== e0[0]) {
      loop.push(v); const next = (ends.get(v) ?? []).filter((e) => !used.has(e));
      if (next.length !== 1 || loop.length > 400) { ok = false; break; }
      used.add(next[0]); v = next[0][0] === v ? next[0][1] : next[0][0];
    }
    if (!ok) continue;
    const pts = loop.map(pt), c = [0, 1, 2].map((k) => pts.reduce((x, p) => x + p[k], 0) / pts.length);
    if (pts.some((p) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) > 60)) continue; // a slot, not an outline
    let n = [0, 0, 0]; pts.forEach((p, i) => { const r = pts[(i + 1) % pts.length]; n[0] += (p[1] - r[1]) * (p[2] + r[2]); n[1] += (p[2] - r[2]) * (p[0] + r[0]); n[2] += (p[0] - r[0]) * (p[1] + r[1]); });
    const nl = Math.hypot(...n); if (!nl) continue; n = n.map((x) => x / nl);
    if (pts.some((p) => Math.abs((p[0] - c[0]) * n[0] + (p[1] - c[1]) * n[1] + (p[2] - c[2]) * n[2]) > 1)) continue; // not flat
    const ci = P.length / 3; P.push(...c);
    for (let i = 0; i < loop.length; i++) seen.push(loop[(i + 1) % loop.length], loop[i], ci); // runs against the edge's own triangle
  }
  const [simple] = S.simplify(Uint32Array.from(seen), Float32Array.from(P), 3, 0, err, ['ErrorAbsolute']);
  const spot = new Map(), map = new Map(), W = [], J = [];
  const snap = (i) => { const k = `${Math.round(P[i * 3] * 4)},${Math.round(P[i * 3 + 1] * 4)},${Math.round(P[i * 3 + 2] * 4)}`; if (!spot.has(k)) spot.set(k, i); return spot.get(k); };
  for (let t = 0; t < simple.length; t += 3) {
    const [a, b, c] = [snap(simple[t]), snap(simple[t + 1]), snap(simple[t + 2])]; if (a === b || b === c || a === c) continue;
    for (const i of [a, b, c]) { if (!map.has(i)) { map.set(i, W.length / 3); W.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); } J.push(map.get(i)); }
  }
  return capVents({ P: Float32Array.from(W), I: Uint32Array.from(J) }, 0.5, slot);
}

// The CAD with its detail kept: open vents with their depth, buttons, sockets, screws. What `direct` does, but the vent lids sit
// `recess` mm inside, a face stays when it is seen from one of many sides, and lettering (relief under `flat` mm on a flat
// panel: logos, socket names) is pressed into its panel.
export function fine({ P: P0, I: I0 }, { err = 0.05, slot = 40, recess = 4, flat = 0.6, step = 0.02, max = 40000, panel = 2500, plain = [] } = {}) {
  const P = Float32Array.from(P0), gone = new Set();
  // the logo's place on the case: its points go on the smooth panel round it. [axis, side, u0, w0, u1, w1], in the file's own place
  for (const [k, s, u0, w0, u1, w1] of plain) {
    const u = (k + 1) % 3, w = (k + 2) % 3, ring = [], g = 3; // the panel's height at points just outside the place
    for (let i = 0; i <= 20; i++) { const x = u0 + (u1 - u0) * i / 20, y = w0 + (w1 - w0) * i / 20; ring.push([x, w0 - g], [x, w1 + g], [u0 - g, y], [u1 + g, y]); }
    const z = ring.map(() => -1e9);
    for (let t = 0; t < I0.length; t += 3) {
      const [a, b, c] = [I0[t] * 3, I0[t + 1] * 3, I0[t + 2] * 3], A = (P[b + u] - P[a + u]) * (P[c + w] - P[a + w]) - (P[c + u] - P[a + u]) * (P[b + w] - P[a + w]); if (Math.abs(A) < 1e-6) continue;
      ring.forEach(([x, y], r) => { const p = ((P[b + u] - x) * (P[c + w] - y) - (P[c + u] - x) * (P[b + w] - y)) / A, q = ((P[c + u] - x) * (P[a + w] - y) - (P[a + u] - x) * (P[c + w] - y)) / A; if (p >= 0 && q >= 0 && p + q <= 1) z[r] = Math.max(z[r], s * (p * P[a + k] + q * P[b + k] + (1 - p - q) * P[c + k])); });
    }
    const cu = (u0 + u1) / 2, cw = (w0 + w1) / 2, R = Math.max(u1 - u0, w1 - w0), row = (x, y) => { x = (x - cu) / R; y = (y - cw) / R; return [1, x, y, x * x, x * y, y * y]; };
    const M = Array.from({ length: 6 }, () => Array(7).fill(0)); // least squares: a gently bowed panel
    ring.forEach(([x, y], r) => { if (z[r] < -1e8) return; const f = row(x, y); for (let i = 0; i < 6; i++) { for (let j = 0; j < 6; j++) M[i][j] += f[i] * f[j]; M[i][6] += f[i] * z[r]; } });
    for (let i = 0; i < 6; i++) { M[i][i] += 1e-9; for (let j = 0; j < 6; j++) if (j !== i) { const q = M[j][i] / M[i][i]; for (let c = i; c < 7; c++) M[j][c] -= q * M[i][c]; } }
    const mid = z.filter((v) => v > -1e8).sort((a, b) => a - b), m0 = mid[mid.length >> 1], even = z.filter((v) => Math.abs(v - m0) < 0.1).length > z.length / 2;
    const fit = even ? [m0, 0, 0, 0, 0, 0] : M.map((r, i) => r[6] / r[i]), on = new Uint8Array(P.length / 3);
    for (let i = 0; i < P.length; i += 3) if (P[i + u] > u0 && P[i + u] < u1 && P[i + w] > w0 && P[i + w] < w1) { const h = row(P[i + u], P[i + w]).reduce((x, v, j) => x + v * fit[j], 0); if (s * P[i + k] > h - 1.6) { P[i + k] = s * h; on[i / 3] = 1; } }
    for (let t = 0; t < I0.length; t += 3) if (on[I0[t]] && on[I0[t + 1]] && on[I0[t + 2]]) { const [a, b, c] = [I0[t] * 3, I0[t + 1] * 3, I0[t + 2] * 3]; if (s * ((P[b + u] - P[a + u]) * (P[c + w] - P[a + w]) - (P[c + u] - P[a + u]) * (P[b + w] - P[a + w])) < 1e-3) gone.add(t); }
  }
  if (flat) for (const k of [0, 1, 2]) for (const s of [1, -1]) {
    const bent = new Uint8Array(P.length / 3); // points of glass and other slopes stay: only flat tops and upright walls are lettering
    if (panel < 2500) for (let t = 0; t < I0.length; t += 3) {
      const [a, b, c] = [I0[t] * 3, I0[t + 1] * 3, I0[t + 2] * 3], n = cross([0, 1, 2].map((j) => P[b + j] - P[a + j]), [0, 1, 2].map((j) => P[c + j] - P[a + j])), l = Math.hypot(...n), f = Math.abs(n[k]) / l;
      if (l > 1e-6 && f > 0.35 && f < 0.99999) bent[a / 3] = bent[b / 3] = bent[c / 3] = 1;
    }
    const u = (k + 1) % 3, w = (k + 2) % 3, at = new Map(); // flat panels facing this way, by place in 0.1 mm steps: area and outline
    for (let t = 0; t < I0.length; t += 3) {
      const [a, b, c] = [I0[t] * 3, I0[t + 1] * 3, I0[t + 2] * 3], A = ((P[b + u] - P[a + u]) * (P[c + w] - P[a + w]) - (P[c + u] - P[a + u]) * (P[b + w] - P[a + w])) / 2 * s;
      if (A <= 0 || Math.max(P[a + k], P[b + k], P[c + k]) - Math.min(P[a + k], P[b + k], P[c + k]) > 0.02) continue;
      const z = Math.round(P[a + k] * 10), o = at.get(z) ?? at.set(z, { A: 0, z: P[a + k], b: [1e9, 1e9, -1e9, -1e9] }).get(z);
      o.A += A; for (const i of [a, b, c]) { o.b[0] = Math.min(o.b[0], P[i + u]); o.b[1] = Math.min(o.b[1], P[i + w]); o.b[2] = Math.max(o.b[2], P[i + u]); o.b[3] = Math.max(o.b[3], P[i + w]); }
    }
    for (const o of [...at.values()].filter((o) => o.A > panel).sort((a, b) => a.A - b.A)) // the biggest last: it has the last word
      for (let i = 0; i < P.length; i += 3) if (!bent[i / 3] && Math.abs(P[i + k] - o.z) < flat && P[i + u] > o.b[0] && P[i + u] < o.b[2] && P[i + w] > o.b[1] && P[i + w] < o.b[3]) P[i + k] = o.z;
    const flatAt = new Set([...at.values()].filter((o) => o.A > panel).map((o) => Math.fround(o.z)));
    for (let t = 0; t < I0.length; t += 3) { // the walls of pressed-in letters: nothing left of them
      const [a, b, c] = [I0[t] * 3, I0[t + 1] * 3, I0[t + 2] * 3]; if (P[a + k] !== P[b + k] || P[a + k] !== P[c + k] || !flatAt.has(P[a + k])) continue;
      if (Math.abs((P[b + u] - P[a + u]) * (P[c + w] - P[a + w]) - (P[c + u] - P[a + u]) * (P[b + w] - P[a + w])) < 1e-3) gone.add(t);
    }
  }
  const weld = (P, I, step) => {
    const ids = new Map(), W = [], J = [], to = new Int32Array(P.length / 3).fill(-1), N = 1 / step;
    const at = (i) => { if (to[i] >= 0) return to[i]; const k = `${Math.round(P[i * 3] * N)},${Math.round(P[i * 3 + 1] * N)},${Math.round(P[i * 3 + 2] * N)}`; let v = ids.get(k); if (v === undefined) { v = W.length / 3; ids.set(k, v); W.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); } return (to[i] = v); };
    for (let t = 0; t < I.length; t += 3) { const a = at(I[t]), b = at(I[t + 1]), c = at(I[t + 2]); if (a !== b && b !== c && a !== c) J.push(a, b, c); }
    return { P: Float32Array.from(W), I: Uint32Array.from(J) };
  };
  const whole = weld(P, I0.filter((_, i) => !gone.has(i - (i % 3))), 0.05), m = slot ? capVents(whole, 0.5, slot, recess) : whole, I = visible(m);
  let simple; // no more than `max` triangles: the finest cases get a little rougher, 0.5 mm at most
  do { [simple] = S.simplify(I, m.P, 3, 0, err, ['ErrorAbsolute']); err *= 1.25; } while (simple.length > max * 3 && err < 0.6);
  const r = weld(m.P, simple, step);
  return panel < 2500 ? { P: r.P, I: withoutStrips(r) } : r;
}

// Leaves out loose strips under 0.6 mm wide: marks the CAD has standing in the air round a lens.
function withoutStrips({ P, I }) {
  const up = Int32Array.from({ length: P.length / 3 }, (_, i) => i), root = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let t = 0; t < I.length; t += 3) { up[root(I[t])] = root(I[t + 1]); up[root(I[t + 2])] = root(I[t + 1]); }
  const at = new Map();
  for (let t = 0; t < I.length; t += 3) {
    const k = root(I[t]), o = at.get(k) ?? at.set(k, { A: 0, a: [1e9, 1e9, 1e9], b: [-1e9, -1e9, -1e9] }).get(k), [p, q, r] = [0, 1, 2].map((j) => [0, 1, 2].map((c) => P[I[t + j] * 3 + c]));
    o.A += Math.hypot(...cross(q.map((v, c) => v - p[c]), r.map((v, c) => v - p[c]))) / 2;
    for (const v of [p, q, r]) for (let c = 0; c < 3; c++) { o.a[c] = Math.min(o.a[c], v[c]); o.b[c] = Math.max(o.b[c], v[c]); }
  }
  const strip = (k) => { const o = at.get(k), l = Math.hypot(...o.b.map((v, c) => v - o.a[c])); return l > 2 && o.A < 0.6 * l; };
  return I.filter((_, i) => !strip(root(I[i - (i % 3)])));
}

// Leaves out the small loose chips at the mount end (the last `deep` mm) of a stored, unpacked mesh, and what sticks out over
// its flange there: bits of the case's own
// connector block that come along where the maker's file has lens and case in one piece.
export function withoutChips(m, deep = 75, few = 60, flange = 78.5) {
  const bytes = (s) => new Uint8Array(Buffer.from(s, 'base64')).buffer, p = new Int16Array(bytes(m.p)), i = new (m.i32 ? Uint32Array : Uint16Array)(bytes(m.i));
  const same = new Map(), v = Array.from({ length: p.length / 3 }, (_, k) => { const s = p.slice(k * 3, k * 3 + 3).join(); if (!same.has(s)) same.set(s, k); return same.get(s); });
  const up = v.map((_, k) => k), root = (k) => { while (up[k] !== k) k = up[k] = up[up[k]]; return k; }, n = new Map(), front = new Map();
  for (let t = 0; t < i.length; t += 3) { up[root(v[i[t]])] = root(v[i[t + 1]]); up[root(v[i[t + 2]])] = root(v[i[t + 1]]); }
  let end = -1e9; for (const k of i) end = Math.max(end, p[k * 3 + 2]);
  i.forEach((k, t) => { const r = root(v[k]); if (t % 3 === 0) n.set(r, (n.get(r) ?? 0) + 1); front.set(r, Math.min(front.get(r) ?? 1e9, p[k * 3 + 2])); });
  const from = end - deep / 1000 / m.q, out = (k) => p[k * 3 + 2] > from && Math.hypot(p[k * 3], p[k * 3 + 1]) * m.q * 1000 > flange;
  const keep = i.filter((_, t) => { const a = t - t % 3, r = root(v[i[a]]); return (n.get(r) >= few || front.get(r) < from) && !(out(i[a]) || out(i[a + 1]) || out(i[a + 2])); });
  return { ...m, i: Buffer.from(keep.buffer).toString('base64') };
}

// The triangles that show from outside, looking from 74 directions (depth pictures on a px mm grid).
export function visible({ P, I }, px = 0.7) {
  const dirs = [], keep = new Uint8Array(I.length / 3);
  for (let x = -2; x <= 2; x++) for (let y = -2; y <= 2; y++) for (let z = -2; z <= 2; z++) if (Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) === 2 && !(x % 2 === 0 && y % 2 === 0 && z % 2 === 0 && Math.abs(x) + Math.abs(y) + Math.abs(z) > 6)) dirs.push([x, y, z]);
  const n = P.length / 3, X = new Float32Array(n), Y = new Float32Array(n), Z = new Float32Array(n);
  for (const d0 of dirs) {
    const l = Math.hypot(...d0), d = d0.map((v) => v / l), up = Math.abs(d[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0];
    let a = cross(up, d); const al = Math.hypot(...a); a = a.map((v) => v / al); const b = cross(d, a); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let i = 0; i < n; i++) { const [p, q, r] = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]; X[i] = p * a[0] + q * a[1] + r * a[2]; Y[i] = p * b[0] + q * b[1] + r * b[2]; Z[i] = p * d[0] + q * d[1] + r * d[2]; if (X[i] < x0) x0 = X[i]; if (X[i] > x1) x1 = X[i]; if (Y[i] < y0) y0 = Y[i]; if (Y[i] > y1) y1 = Y[i]; }
    const W = Math.ceil((x1 - x0) / px) + 2, H = Math.ceil((y1 - y0) / px) + 2, map = new Float32Array(W * H).fill(-1e9);
    for (let i = 0; i < n; i++) { X[i] = (X[i] - x0) / px; Y[i] = (Y[i] - y0) / px; }
    for (let t = 0; t < I.length; t += 3) {
      const [i, j, k] = [I[t], I[t + 1], I[t + 2]], ar = (X[j] - X[i]) * (Y[k] - Y[i]) - (X[k] - X[i]) * (Y[j] - Y[i]); if (Math.abs(ar) < 1e-7) continue;
      const ya = Math.max(0, Math.ceil(Math.min(Y[i], Y[j], Y[k]))), yb = Math.floor(Math.max(Y[i], Y[j], Y[k])), xa = Math.ceil(Math.min(X[i], X[j], X[k])), xb = Math.floor(Math.max(X[i], X[j], X[k]));
      for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) {
        const p = ((X[j] - x) * (Y[k] - y) - (X[k] - x) * (Y[j] - y)) / ar, q = ((X[k] - x) * (Y[i] - y) - (X[i] - x) * (Y[k] - y)) / ar; if (p < 0 || q < 0 || p + q > 1) continue;
        const z = p * Z[i] + q * Z[j] + (1 - p - q) * Z[k], o = y * W + x; if (z > map[o]) map[o] = z;
      }
    }
    for (let t = 0; t < I.length; t += 3) {
      if (keep[t / 3]) continue; const [i, j, k] = [I[t], I[t + 1], I[t + 2]];
      const ar = Math.abs((X[j] - X[i]) * (Y[k] - Y[i]) - (X[k] - X[i]) * (Y[j] - Y[i])) * px * px, u = [0, 1, 2].map((c) => P[j * 3 + c] - P[i * 3 + c]), v = [0, 1, 2].map((c) => P[k * 3 + c] - P[i * 3 + c]);
      const face = ar / (Math.hypot(...cross(u, v)) || 1); if (face < 0.35) continue; // close to on edge from here
      const tol = 0.15 + px * Math.sqrt(1 - Math.min(1, face * face)) / face * 0.75; // how much the depth changes within a grid step on a slanted face
      for (const [p, q] of [[1 / 3, 1 / 3], [0.8, 0.1], [0.1, 0.8], [0.1, 0.1], [0.49, 0.49], [0.02, 0.49], [0.49, 0.02]]) {
        const r = 1 - p - q, x = Math.round(p * X[i] + q * X[j] + r * X[k]), y = Math.round(p * Y[i] + q * Y[j] + r * Y[k]);
        if (p * Z[i] + q * Z[j] + r * Z[k] >= map[y * W + x] - tol) { keep[t / 3] = 1; break; }
      }
    }
  }
  return I.filter((_, i) => keep[Math.floor(i / 3)]);
}

// Look at the shape from the six sides on a px mm grid. A small patch where the nearest face is seen from behind is
// a slot into the inside (vent slats that are separate faces): cover it with a flat lid just in front of what shows through it.
// recess: how far (mm) behind the panel the lid sits, so the slots keep their depth.
export function capVents({ P, I }, px = 0.5, maxSlot = 40, recess = 0) {
  const out = [...P], J = [...I];
  for (const ax of [0, 1, 2]) for (const sgn of [1, -1]) {
    const u = (ax + 1) % 3, w = (ax + 2) % 3, lo = [1e9, 1e9], hi = [-1e9, -1e9];
    for (let i = 0; i < P.length; i += 3) { lo[0] = Math.min(lo[0], P[i + u]); lo[1] = Math.min(lo[1], P[i + w]); hi[0] = Math.max(hi[0], P[i + u]); hi[1] = Math.max(hi[1], P[i + w]); }
    const W = Math.ceil((hi[0] - lo[0]) / px) + 1, H = Math.ceil((hi[1] - lo[1]) / px) + 1, Z = new Float32Array(W * H).fill(-Infinity), B = new Uint8Array(W * H);
    for (let t = 0; t < I.length; t += 3) {
      const [a, b, c] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3], X = [a, b, c].map((i) => (P[i + u] - lo[0]) / px), Y = [a, b, c].map((i) => (P[i + w] - lo[1]) / px);
      const area = (X[1] - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (Y[1] - Y[0]); if (Math.abs(area) < 1e-9) continue;
      const kind = area * sgn < 0 ? 1 : 2; // 1 = seen from behind
      for (let y = Math.max(0, Math.ceil(Math.min(...Y))); y <= Math.min(H - 1, Math.floor(Math.max(...Y))); y++)
        for (let x = Math.max(0, Math.ceil(Math.min(...X))); x <= Math.min(W - 1, Math.floor(Math.max(...X))); x++) {
          const l0 = ((X[1] - x) * (Y[2] - y) - (X[2] - x) * (Y[1] - y)) / area, l1 = ((X[2] - x) * (Y[0] - y) - (X[0] - x) * (Y[2] - y)) / area, l2 = 1 - l0 - l1;
          if (l0 < 0 || l1 < 0 || l2 < 0) continue;
          const z = sgn * (l0 * P[a + ax] + l1 * P[b + ax] + l2 * P[c + ax]);
          const o = y * W + x, tie = kind === B[o] ? 0 : kind === 2 ? -0.3 : 0.3; // a face on a face seen from behind wins
          if (z > Z[o] + tie) { Z[o] = z; B[o] = kind; }
        }
    }
    // right through the body (a grille on both sides): a gap the outline goes round is a slot too
    const air = new Uint8Array(W * H), way = [];
    const go = (p) => { if (B[p] === 0 && !air[p]) { air[p] = 1; way.push(p); } };
    for (let x = 0; x < W; x++) { go(x); go((H - 1) * W + x); } for (let y = 0; y < H; y++) { go(y * W); go(y * W + W - 1); }
    while (way.length) { const p = way.pop(), x = p % W; if (x) go(p - 1); if (x < W - 1) go(p + 1); if (p >= W) go(p - W); if (p < W * (H - 1)) go(p + W); }
    for (let p = 0; p < W * H; p++) if (B[p] === 0 && !air[p]) B[p] = 1;
    const done = new Uint8Array(W * H);
    for (let s = 0; s < W * H; s++) {
      if (B[s] !== 1 || done[s]) continue;
      const comp = [s], ring = []; done[s] = 1; let open = 0;
      for (let k = 0; k < comp.length; k++) {
        const p = comp[k], x = p % W, y = (p - x) / W;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) { open++; continue; }
          const e = Y * W + X; if (B[e] === 0) open++; else if (B[e] === 2) ring.push(Z[e]); else if (!done[e]) { done[e] = 1; comp.push(e); }
        }
      }
      if (open * 10 > ring.length || ring.length < 8) continue; // at the outline, not in a panel (a hair-thin seam that runs out to it does not count)
      const span = (f) => { let lo = 1e9, hi = -1e9; for (const p of comp) { const v = f(p); if (v < lo) lo = v; if (v > hi) hi = v; } return [lo, hi]; }; // a loop: a big patch is too long for Math.max(...)
      const [x0, x1] = span((p) => p % W), [y0, y1] = span((p) => Math.floor(p / W));
      if (Math.min(x1 - x0, y1 - y0) * px > maxSlot) continue;
      ring.sort((p, q) => p - q); const d = ring[Math.floor(ring.length * 0.05)], top = ring[Math.floor(ring.length * 0.95)];
      // a ring that is not one flat panel: a socket or a lever window with walls; still closed, at the foot of its walls
      const back = span((p) => Z[p])[1]; if (back > top + 5) continue; // more than a face that peeks out of its slot
      const inC = new Set(comp), lid = sgn * Math.max(back + 0.6, Math.min(top, d - 0.3) - recess); // 0.6: clear of it after packing to 0.25 mm steps // in front of what shows through
      if (recess) { // well behind the panel: one plate, where nothing round the slot lies deeper than it
        const X0 = Math.max(0, x0 - 2), X1 = Math.min(W - 1, x1 + 2), Y0 = Math.max(0, y0 - 2), Y1 = Math.min(H - 1, y1 + 2); let hidden = true;
        for (let y = Y0; y <= Y1 && hidden; y++) for (let x = X0; x <= X1; x++) { const e = y * W + x; if (!inC.has(e) && Z[e] < sgn * lid + 0.2) { hidden = false; break; } }
        if (hidden) { inC.clear(); for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) inC.add(y * W + x); comp.length = 0; comp.push(Y0 * W + X0); }
      }
      for (const p of comp.sort((p, q) => p - q)) { // grow rectangles: run along the row, then down while the same run holds
        if (!inC.has(p)) continue; const x0 = p % W, y0 = (p - x0) / W; let x1 = x0, y1 = y0;
        while (inC.has(y0 * W + x1 + 1)) x1++;
        const row = (y) => { for (let x = x0; x <= x1; x++) if (!inC.has(y * W + x)) return false; return true; };
        while (row(y1 + 1)) y1++;
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) inC.delete(y * W + x);
        const v = out.length / 3, cs = [[x0 - 0.5, y0 - 0.5], [x1 + 0.5, y0 - 0.5], [x1 + 0.5, y1 + 0.5], [x0 - 0.5, y1 + 0.5]];
        for (const [cx, cy] of cs) { const q = []; q[ax] = lid; q[u] = lo[0] + cx * px; q[w] = lo[1] + cy * px; out.push(...q); }
        J.push(...(sgn > 0 ? [v, v + 1, v + 2, v, v + 2, v + 3] : [v, v + 2, v + 1, v, v + 3, v + 2]));
      }
    }
  }
  return { P: Float32Array.from(out), I: Uint32Array.from(J) };
}

export function pack(m, step = 0.25) { // step: the grid the points are stored on, mm
  const q = Int16Array.from(m.P, (v) => Math.round(v / step));
  const idx = m.P.length / 3 > 65535 ? Uint32Array.from(m.I) : Uint16Array.from(m.I);
  return { q: step / 1000, p: Buffer.from(q.buffer).toString('base64'), i: Buffer.from(idx.buffer).toString('base64'), ...(idx instanceof Uint32Array && { i32: true }) };
}
const moved = (m, d) => { const P = Float32Array.from(m.P); for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) P[i + k] -= d[k]; return { P, I: m.I }; };

// Parts (STEP solids) smaller than `size` mm across left out: screws, pins, connector contacts.
function withoutSmall(m, size) {
  const at = new Map();
  m.I.forEach((v, i) => { const g = m.G[Math.floor(i / 3)], b = at.get(g) ?? at.set(g, [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]).get(g); for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], m.P[v * 3 + k]); b[k + 3] = Math.max(b[k + 3], m.P[v * 3 + k]); } });
  return { ...m, I: m.I.filter((v, i) => { const b = at.get(m.G[Math.floor(i / 3)]); return Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]) >= size; }) };
}
// The opening round the lens as a round hole `depth` mm deep with a floor, so nobody looks into the body past the lens.
// What stands in it (the lens mount's own small parts, within `r` of the axis) is left out.
function lensBay(m, [x, y], front, r, depth) {
  const far = new Map();
  m.I.forEach((v, i) => { const g = m.G[Math.floor(i / 3)]; far.set(g, Math.max(far.get(g) ?? 0, Math.hypot(m.P[v * 3] - x, m.P[v * 3 + 1] - y))); });
  const I = [...m.I.filter((v, i) => far.get(m.G[Math.floor(i / 3)]) >= r)];
  let lip = [1e9, 0]; for (const v of I) { const z = m.P[v * 3 + 2]; if (z < front + depth) { const d = Math.hypot(m.P[v * 3] - x, m.P[v * 3 + 1] - y); if (d < lip[0]) lip = [d, z]; } }
  const P = [...m.P], n = 48, c = P.length / 3, R = lip[0] / Math.cos(Math.PI / n);
  P.push(x, y, front + depth);
  for (let i = 0; i < n; i++) { const a = (i / n) * 2 * Math.PI; for (const z of [lip[1], front + depth]) P.push(x + R * Math.cos(a), y + R * Math.sin(a), z); }
  for (let i = 0; i < n; i++) { const a = c + 1 + i * 2, b = c + 1 + ((i + 1) % n) * 2; I.push(c, b + 1, a + 1, a, a + 1, b, b, a + 1, b + 1); }
  return { P: Float32Array.from(P), I: Uint32Array.from(I) };
}

// A plain box `inset` mm inside the case behind each grille (front and back), `deep` mm deep: open slats then show one even dark
// depth, where lids gap by gap would not line up.
function behindSlats(m, c, [W, H, D], [inset, deep]) {
  const P = [...m.P], I = [...m.I], x = W / 2 - inset, y = H / 2 - inset, z = D / 2 - inset;
  for (const [z0, z1] of [[-z, -z + deep], [z - deep, z]]) {
    const v = P.length / 3;
    for (const pz of [z0, z1]) for (const [px, py] of [[-x, -y], [x, -y], [x, y], [-x, y]]) P.push(c[0] + px, c[1] + py, c[2] + pz);
    for (const [a, b, d, e] of [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [2, 3, 7, 6], [1, 2, 6, 5], [3, 0, 4, 7]]) I.push(v + a, v + b, v + d, v + a, v + d, v + e);
  }
  return { P: Float32Array.from(P), I: Uint32Array.from(I) };
}

// single file: the parts (STEP solids) that sit within r of the lens axis and reach ahead of the case front: that is the
// lens, its rear inside the lens bay included (cutting at the case front left its stub in the bay). { keep, cut }
export function aheadOf(m, ax, ay, r, front) {
  const near = new Map(), lens = new Set();
  for (let t = 0; t < m.I.length; t++) {
    const i = m.I[t] * 3, g = m.G[Math.floor(t / 3)], inside = Math.hypot(m.P[i] - ax, m.P[i + 1] - ay) < r;
    near.set(g, (near.get(g) ?? true) && inside);
    if (inside && m.P[i + 2] < front - 1) lens.add(g);
  }
  const out = [], away = [];
  for (let t = 0; t < m.I.length; t += 3) (lens.has(m.G[t / 3]) && near.get(m.G[t / 3]) ? away : out).push(m.I[t], m.I[t + 1], m.I[t + 2]);
  return { keep: { P: m.P, I: Uint32Array.from(out), G: m.G }, cut: { P: m.P, I: Uint32Array.from(away) } };
}

// Body from: a body-only file; or two body+lens files (what they share is the body); or one body+lens file and the
// case front (everything ahead of it on the lens axis is lens). Returns the case-centred mesh and the case centre.
export function body(src, [W, H, D], opt = {}) {
  let m, verts;
  if (src.file) { m = read(src.file, opt.turn, opt.groups, opt.skip); verts = vertSet(m); }
  else if (src.pair) { const a = read(src.pair[0]), b = read(src.pair[1]); verts = vertSet(b); m = split(a, verts, true); verts = vertSet(m); }
  else throw new Error('body source');
  const b = bbox(m), px = casePair(m, 0, W), py = casePair(m, 1, H), pz = casePair(m, 2, D);
  const mid = (p, k) => (p ? (p.lo + p.hi) / 2 : (b.mn[k] + b.mx[k]) / 2);
  let c = [mid(px, 0), mid(py, 1), mid(pz, 2)];
  if (opt.top != null) c[1] = opt.top - H / 2; // the case top in the CAD, where a bulge or feet mislead the search
  if (opt.bottom != null) c[1] = b.mn[1] + opt.bottom + H / 2; // sizes that include the feet: case bottom = feet up
  if (opt.at) c = axes(opt.turn).map((a) => a[0] * opt.at[0] + a[1] * opt.at[1] + a[2] * opt.at[2]); // the case centre in the CAD's own axes, when no pair of flat faces shows it (a bowed front)
  if (opt.measure) return { c };
  const cutAhead = (m) => aheadOf(m, c[0] + opt.cutAhead[0], c[1] + opt.cutAhead[1], opt.cutAhead[2], c[2] - D / 2);
  let keep = m, cut = null;
  if (opt.cutAhead) ({ keep, cut } = cutAhead(m));
  // what is drawn comes from the same CAD with its vent holes filled (step2bin.py with a vent area), when given
  if (src.cad) {
    const a = read(src.cad[0], opt.turn, opt.groups, opt.skip); keep = src.cad[1] ? shared(a, vertSet(read(src.cad[1]))) : a;
    if (opt.cutAhead) keep = cutAhead(keep).keep;
  }
  if (opt.small) keep = withoutSmall(keep, opt.small);
  if (opt.bay) keep = lensBay(keep, [c[0] + opt.cutAhead[0], c[1] + opt.cutAhead[1]], c[2] - D / 2, opt.cutAhead[2], opt.bay);
  if (opt.slats) keep = behindSlats(keep, c, [W, H, D], opt.slats);
  if (opt.floor) { // a round plate [x, y, radius, mm behind the front] at the end of an empty lens bay
    const [x, y, r, z] = opt.floor, v = keep.P.length / 3, P = [...keep.P, c[0] + x, c[1] + y, c[2] - D / 2 + z], I = [...keep.I];
    for (let i = 0; i < 48; i++) { const a = i / 24 * Math.PI; P.push(c[0] + x + r * Math.cos(a), c[1] + y + r * Math.sin(a), c[2] - D / 2 + z); I.push(v, v + 1 + ((i + 1) % 48), v + 1 + i); }
    keep = { P: Float32Array.from(P), I: Uint32Array.from(I) };
  }
  if (opt.fine?.plain) opt = { ...opt, fine: { ...opt.fine, plain: opt.fine.plain.map(([k, s, u0, w0, u1, w1]) => { const u = c[(k + 1) % 3], w = c[(k + 2) % 3]; return [k, s, u0 + u, w0 + w, u1 + u, w1 + w]; }) } }; // given round the case centre
  let shape = opt.fine?.rough ? keep : opt.fine ? fine(keep, opt.fine) : direct(keep, 2, opt.err, opt.slot);
  if (opt.err) shape = direct(shape, 2, opt.err, opt.slot); // again: what the vent lids now hide goes too
  const s = moved(shape, c), bb = bbox(s);
  return { c, verts, full: m, cut, found: [px?.size ?? null, py?.size ?? null, pz?.size ?? null],
    bbox: [bb.mn.map(Math.round), bb.mx.map(Math.round)], feet: Math.max(0, Math.round(-H / 2 - bb.mn[1])), mesh: pack(s, opt.fine && (opt.fine.step ?? 0.02)), tris: s.I.length / 3 };
}

// The lens in a body+lens file (or, with `from: body.full`, the lens part of a single file). Measures the tip, the
// front element ring and which way a bent head points; `axis` (x, y in the body frame) is the body's lens mount.
// Each face both ways round, so a part whose faces look inwards in the CAD (a mirrored half) is not taken for hidden
const bothWays = (I) => { const n = I.length, out = new Uint32Array(2 * n); out.set(I); for (let i = 0; i < n; i++) out[n + i] = I[i - (i % 3) + 2 - (i % 3)]; return out; };
export function lens(file, bodyInfo, D, opt = {}) {
  const raw = opt.from ?? read(file);
  const own = opt.from ? raw : split(raw, bodyInfo.verts, false);
  const s = moved(own, bodyInfo.c), front = -D / 2;
  const out = []; // what lies ahead of the case front (2 mm margin); the rest is inside the body
  for (let t = 0; t < s.I.length; t += 3) {
    const zs = [0, 1, 2].map((j) => s.P[s.I[t + j] * 3 + 2]);
    const xy = [0, 1, 2].map((j) => Math.hypot(s.P[s.I[t + j] * 3] - (opt.axis?.[0] ?? 0), s.P[s.I[t + j] * 3 + 1] - (opt.axis?.[1] ?? 0)));
    if ((opt.all || Math.min(...zs) < front + (opt.deep ?? 2)) && (!opt.radius || Math.max(...xy) < opt.radius)) out.push(s.I[t], s.I[t + 1], s.I[t + 2]);
  }
  // a lens set back in the bay (negative L1, e.g. ET-ELW21): nothing ahead of the case, take its parts round the axis
  if (!out.length && !opt.all) return lens(file, bodyInfo, D, { ...opt, from: own, all: true, radius: opt.radius ?? 150 });
  // whole: the parts are picked by hand already (a housing of a few big flat faces looks like stray bits)
  const vis = opt.whole ? { P: s.P, I: bothWays(out) } : keepLens({ P: s.P, I: Uint32Array.from(out) }, opt.axis ?? null, front);
  let tip = 1e9; for (const v of vis.I) tip = Math.min(tip, s.P[v * 3 + 2]);
  const fr = [1e9, 1e9, -1e9, -1e9];
  for (const v of vis.I) { const i = v * 3; if (s.P[i + 2] < tip + 4) { fr[0] = Math.min(fr[0], s.P[i]); fr[1] = Math.min(fr[1], s.P[i + 1]); fr[2] = Math.max(fr[2], s.P[i]); fr[3] = Math.max(fr[3], s.P[i + 1]); } }
  const ring = { c: [(fr[0] + fr[2]) / 2, (fr[1] + fr[3]) / 2], d: Math.max(fr[2] - fr[0], fr[3] - fr[1]) };
  const axis = opt.axis ?? ring.c, origin = [axis[0], axis[1], tip];
  const m = opt.measure ? { P: new Float32Array(3), I: new Uint32Array(3) } : moved(opt.fine ? fine(vis, opt.fine) : direct(vis, 2, opt.err), origin), bb = bbox(m);
  if (opt.plate && !opt.measure) { // [inner radius, outer radius, mm behind the lens front]: a plain ring over cut-out lettering
    const [a, b, z] = opt.plate, N = 72, n = m.P.length / 3, P = [...m.P], I = [...m.I];
    for (let k = 0; k < N; k++) { const t = k / N * 2 * Math.PI, c = Math.cos(t), s = Math.sin(t), i = n + 2 * k, j = n + 2 * ((k + 1) % N); P.push(a * c, a * s, z, b * c, b * s, z); I.push(i, j, i + 1, i + 1, j, j + 1); }
    m.P = Float32Array.from(P); m.I = Uint32Array.from(I);
  }
  return { protrusion: Math.round(front - tip), ring: { c: ring.c.map(Math.round), d: Math.round(ring.d) },
    extent: [bb.mn.map(Math.round), bb.mx.map(Math.round)], mesh: pack(m, opt.fine && (opt.fine.step ?? 0.02)), tris: m.I.length / 3, local: m };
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

