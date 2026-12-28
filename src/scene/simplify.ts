// The sums behind a light copy of a big model (light-model.ts): fewer triangles, the same shape seen from a little way off.
import { MeshoptSimplifier as M } from 'meshoptimizer/simplifier';

export interface Shape { pos: Float32Array; idx: Uint32Array; uv?: Float32Array } // uv: only when something is drawn by it
export interface LightShape { pos: Float32Array; nrm: Float32Array; uv?: Float32Array } // every three points a triangle

const MOST = 60_000, SHARE = 0.08; // triangles wanted: this share of them, at most so many
const ERROR = 0.004, LOOSE = 0.02; // how far the shape may move, of the model's size
const CREASE = Math.cos(0.6); // faces that meet at more than this angle keep their edge

export async function simplified({ pos, idx, uv }: Shape): Promise<LightShape> {
  await M.ready;
  // points at the same place count as one, so flat-shaded faces hold together; with a UV map only where that is the same too
  const place = M.generatePositionRemap(pos, 3);
  let same = place;
  if (uv) {
    const key = new Float32Array(pos.length); // a place number fits a float up to 16 million points
    for (let i = 0; i < place.length; i++) { key[i * 3] = place[i]; key[i * 3 + 1] = uv[i * 2]; key[i * 3 + 2] = uv[i * 2 + 1]; }
    same = M.generatePositionRemap(key, 3);
  }
  for (let i = 0; i < idx.length; i++) idx[i] = same[idx[i]];

  const want = Math.round(Math.min(MOST, idx.length / 3 * SHARE)) * 3;
  let out: Uint32Array;
  if (uv) {
    let lo = Infinity, hi = -Infinity;
    for (const v of uv) { if (v < lo) lo = v; if (v > hi) hi = v; }
    const w = 0.2 / (hi - lo || 1);
    [out] = M.simplifyWithAttributes(idx, pos, 3, uv, 2, [w, w], null, want, ERROR, ['Prune']);
  } else {
    [out] = M.simplify(idx, pos, 3, want, ERROR, ['Prune']);
    if (out.length > want * 2 || !out.length) [out] = M.simplifySloppy(idx, pos, 3, null, want, LOOSE); // none left: a million small boxes, each too small to keep
  }

  // slivers with no area have no side to face
  const v = (i: number, k: number) => pos[out[i] * 3 + k], flat = (i: number) => {
    const [ax, ay, az, bx, by, bz] = [1, 2].flatMap((c) => [0, 1, 2].map((k) => v(i + c, k) - v(i, k)));
    return Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx) < 1e-12;
  };
  out = out.filter((_, i) => !flat(i - i % 3));
  const n = out.length, tris = n / 3, p = new Float32Array(n * 3), nrm = new Float32Array(n * 3), face = new Float32Array(n), area = new Float32Array(tris);
  for (let i = 0; i < n; i++) p.set(pos.subarray(out[i] * 3, out[i] * 3 + 3), i * 3);
  for (let t = 0; t < tris; t++) {
    const a = t * 9, ux = p[a + 3] - p[a], uy = p[a + 4] - p[a + 1], uz = p[a + 5] - p[a + 2], vx = p[a + 6] - p[a], vy = p[a + 7] - p[a + 1], vz = p[a + 8] - p[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z);
    area[t] = l; if (l) { face[t * 3] = x / l; face[t * 3 + 1] = y / l; face[t * 3 + 2] = z / l; }
  }
  // smooth over the faces round a point, except across a crease
  const first = new Map<number, number>(), next = new Int32Array(n).fill(-1);
  for (let i = 0; i < n; i++) { const at = place[out[i]], f = first.get(at); if (f !== undefined) next[i] = f; first.set(at, i); }
  for (let i = 0; i < n; i++) {
    const t = (i - i % 3), fx = face[t], fy = face[t + 1], fz = face[t + 2];
    let x = 0, y = 0, z = 0;
    for (let j = first.get(place[out[i]])!; j >= 0; j = next[j]) {
      const o = j - j % 3;
      if (o === t || fx * face[o] + fy * face[o + 1] + fz * face[o + 2] > CREASE) { const a = area[o / 3]; x += face[o] * a; y += face[o + 1] * a; z += face[o + 2] * a; }
    }
    const l = Math.hypot(x, y, z) || 1;
    nrm[i * 3] = x / l; nrm[i * 3 + 1] = y / l; nrm[i * 3 + 2] = z / l;
  }
  const map = uv && new Float32Array(n * 2);
  if (map) for (let i = 0; i < n; i++) { map[i * 2] = uv![out[i] * 2]; map[i * 2 + 1] = uv![out[i] * 2 + 1]; }
  return { pos: p, nrm, ...(map && { uv: map }) };
}
