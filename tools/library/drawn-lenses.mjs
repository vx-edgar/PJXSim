// Lenses Panasonic publishes no 3D file for, modelled from the dimension drawings in their spec files (mm). Lengths that
// are not printed are measured on the drawing. Adds them to public/library/panasonic-meshes.json next to the CAD ones.
// Lens frame: origin on the axis at the lens front, z back into the projector, y up, x right seen from behind.
// Run: node tools/library/drawn-lenses.mjs, then build-panasonic-library.py.
import fs from 'fs';

const FILE = new URL('../../public/library/panasonic-meshes.json', import.meta.url), Q = 0.00025, N = 48;
const all = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const mesh = () => ({ p: [], i: [] });
const join = (...ms) => ms.reduce((o, m) => { const n = o.p.length; o.p.push(...m.p); o.i.push(...m.i.map((k) => k + n)); return o; }, mesh());
const map = (m, f) => ({ p: m.p.map(f), i: m.i });

// A profile of [radius, z] points, from the middle of the glass out and back, turned round the axis.
function turned(profile) {
  const m = mesh();
  for (const [r, z] of profile) for (let k = 0; k < N; k++) { const a = (k / N) * 2 * Math.PI; m.p.push([r * Math.cos(a), r * Math.sin(a), z]); }
  for (let j = 0; j + 1 < profile.length; j++) for (let k = 0; k < N; k++) {
    const a = j * N + k, b = j * N + ((k + 1) % N);
    m.i.push(a, a + N, b, b, a + N, b + N);
  }
  return m;
}
// Bulging glass: apex at z0, rim of radius r at z1.
const glass = (r, z0, z1) => [0, 0.25, 0.5, 0.75, 1].map((t) => [Math.max(0.05, r * t), z0 + (z1 - z0) * t * t]);

const unpack = (key) => {
  const m = all.meshes[key], b = (s) => { const x = Buffer.from(s, 'base64'); return x.buffer.slice(x.byteOffset, x.byteOffset + x.length); };
  const q = new Int16Array(b(m.p)), i = m.i32 ? new Uint32Array(b(m.i)) : new Uint16Array(b(m.i)), p = [];
  for (let k = 0; k < q.length; k += 3) p.push([q[k], q[k + 1], q[k + 2]].map((v) => v * m.q * 1000));
  return { p, i: [...i] };
};
function save(key, m) {
  // drop triangles with no area (the folded front of the CAD part, the tip of the glass)
  const at = (k) => m.p[k].map((v) => Math.round(v / 1000 / Q)), i = [];
  for (let t = 0; t < m.i.length; t += 3) {
    const [a, b, c] = [at(m.i[t]), at(m.i[t + 1]), at(m.i[t + 2])], u = b.map((v, k) => v - a[k]), w = c.map((v, k) => v - a[k]);
    if (Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) > 1e-6) i.push(m.i[t], m.i[t + 1], m.i[t + 2]);
  }
  const b64 = (a) => Buffer.from(a.buffer).toString('base64');
  all.meshes[key] = { q: Q, p: b64(new Int16Array(m.p.flatMap((_, k) => at(k)))), i: b64(new Uint16Array(i)) };
  console.log(key, i.length / 3, 'triangles');
}

// ET-C1T700 / C1T800 / C1T900: the same motor unit and mount as the ET-C1S600 (its CAD; both drawings print 59 / 76 / 78 mm),
// set further back, behind a longer front barrel: 61 mm of 102.5 mm diameter, then the 110 mm ring.
const s600 = unpack('pana-lens-c1s600');
const tele = (back) => join(turned([...glass(43, 12, 22), [45, 4], [47.5, 0], [50, 0], [51.25, 1.5], [51.25, 61], [55, 61]]),
  map(s600, ([x, y, z]) => [x, y, Math.max(61, z + back)]));
save('pana-lens-c1t700', tele(50)); // C1T800: the same drawing within 1 mm
save('pana-lens-c1t900', tele(55));

// ET-C1U090, beam to the left: glass 286 mm from the lens axis, a bend with a flat 45° corner, then the neck into the case.
// a runs along the arm away from the glass, b away from the case, both from the centre of the bend (65 mm behind the front).
{
  const R = 53, K = 22, put = (a, b, c) => [a, c, 65 - b]; // K: the corner is cut where a + b = K
  const ring = [...Array(N)].map((_, k) => { const t = (k / N) * 2 * Math.PI; return [R * Math.cos(t), R * Math.sin(t)]; });
  const end = (o) => Math.min(o, K - o);
  const arm = map(turned([...glass(63, -286, -269), [65, -269], [65, -258], [61, -253], [44, -235], [43, -225], [54.5, -208], [54.5, -67], [52, -67], [52, -60], [R, -60]]), ([x, y, z]) => put(z, x, y));
  const neck = map(turned([[R, 53], [48, 53], [48, 150]]), ([x, y, z]) => put(x, -z, y));
  const bend = mesh();
  const strip = (from, to) => { const n = bend.p.length; bend.p.push(...from, ...to); for (let k = 0; k < N; k++) { const j = (k + 1) % N; bend.i.push(n + k, n + N + k, n + j, n + j, n + N + k, n + N + j); } };
  strip(ring.map(([o, c]) => put(-60, o, c)), ring.map(([o, c]) => put(end(o), o, c)));
  strip(ring.map(([o, c]) => put(o, -53, c)), ring.map(([o, c]) => put(o, end(o), c)));
  const rim = [...ring.filter(([o]) => o > K / 2).map(([o, c]) => put(K - o, o, c)), ...ring.filter(([o]) => o > K / 2).map(([o, c]) => put(o, K - o, c))];
  const u = (p) => Math.atan2(p[1], p[0] - K / 2); rim.sort((p, q) => u(p) - u(q));
  const n = bend.p.length; bend.p.push(put(K / 2, K / 2, 0), ...rim); rim.forEach((_, k) => bend.i.push(n, n + 1 + k, n + 1 + ((k + 1) % rim.length)));
  save('pana-lens-c1u090', join(arm, neck, bend));
}

// Built-in zoom of PT-VW360 / VX430: a slightly tapered 77 mm ring, 24 mm out of the case.
save('pana-lens-vw360', turned([...glass(30, 5, 10), [32, 3], [35.5, 0], [37, 0], [37.5, 1], [37.5, 7], [38.5, 9], [38.5, 34]]));
// PT-LB426 / LW376 series: rings round a small glass, level with the case front but for a 2 mm collar.
save('pana-lens-lb426', turned([...glass(14, 0.6, 1.4), [15, 0.6], [17, 0.6], [17.5, 1.4], [22, 1.4], [22.5, 0.6], [24, 0.6], [25, 1.4], [35, 0.4], [36, 0], [38.5, 0], [39, 0.5], [39, 8]]));
// PT-TW381R / TX440 series: a window in the sloped face of the hood with the top half of a big round glass in it.
{
  const slope = (y) => (y + 10.5) * 0.449 - 1; // the hood's face in the side view, 1 mm in front of it
  const win = [[-67, 0], [-60, 24], [-48, 46], [-30, 62], [30, 62], [51, 40], [62, 16], [67, 0]].map(([x, y]) => [x, y, slope(y)]);
  const face = { p: [[0, 0, slope(0)], ...win], i: win.slice(1).flatMap((_, k) => [0, k + 2, k + 1]) };
  const dome = turned(glass(42, 2, 16));
  save('pana-lens-tw381', join(face, map(dome, ([x, y, z]) => [x, Math.max(0, y), z])));
}
fs.writeFileSync(FILE, JSON.stringify(all));
