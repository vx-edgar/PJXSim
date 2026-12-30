// Each shape seen from its six sides on a 1 mm grid: where the nearest face is seen from behind, you look through a hole
// into the inside. Returns the largest such patch (mm²) per side, not counting seams between panels.
export function holePatches(P: Float32Array, I: Uint16Array | Uint32Array) {
  const out: number[] = [];
  for (const ax of [0, 1, 2]) for (const sgn of [1, -1]) {
    const u = (ax + 1) % 3, w = (ax + 2) % 3, lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
    for (let i = 0; i < P.length; i += 3) { lo[0] = Math.min(lo[0], P[i + u]); lo[1] = Math.min(lo[1], P[i + w]); hi[0] = Math.max(hi[0], P[i + u]); hi[1] = Math.max(hi[1], P[i + w]); }
    const W = Math.ceil(hi[0] - lo[0]) + 1, H = Math.ceil(hi[1] - lo[1]) + 1, Z = new Float32Array(W * H).fill(-Infinity), B = new Uint8Array(W * H);
    for (let t = 0; t < I.length; t += 3) {
      const v = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3], X = v.map((i) => P[i + u] - lo[0]), Y = v.map((i) => P[i + w] - lo[1]);
      const area = (X[1] - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (Y[1] - Y[0]); if (Math.abs(area) < 1e-9) continue;
      const kind = area * sgn < 0 ? 1 : 2;
      for (let y = Math.max(0, Math.ceil(Math.min(...Y))); y <= Math.min(H - 1, Math.floor(Math.max(...Y))); y++)
        for (let x = Math.max(0, Math.ceil(Math.min(...X))); x <= Math.min(W - 1, Math.floor(Math.max(...X))); x++) {
          const l0 = ((X[1] - x) * (Y[2] - y) - (X[2] - x) * (Y[1] - y)) / area, l1 = ((X[2] - x) * (Y[0] - y) - (X[0] - x) * (Y[2] - y)) / area;
          if (l0 < 0 || l1 < 0 || l0 + l1 > 1) continue;
          const z = sgn * (l0 * P[v[0] + ax] + l1 * P[v[1] + ax] + (1 - l0 - l1) * P[v[2] + ax]), o = y * W + x;
          if (z > Z[o] + (kind === B[o] ? 0 : kind === 2 ? -0.3 : 0.3)) { Z[o] = z; B[o] = kind; }
        }
    }
    const E = B.map((k, o) => +(k === 1 && [1, 2, -1, -2, W, 2 * W, -W, -2 * W].every((d) => B[o + d] === 1))); // seams up to 3 mm wide drop out
    let big = 0;
    for (let s = 0; s < B.length; s++) {
      if (B[s] !== 1) continue;
      const list = [s]; let wide = 0, open = false; B[s] = 3;
      for (let k = 0; k < list.length; k++) {
        const o = list[k], x = o % W; wide += E[o];
        for (const e of [x < W - 1 ? o + 1 : -1, x > 0 ? o - 1 : -1, o + W, o - W]) { if (e < 0 || e >= B.length || B[e] === 0) open = true; else if (B[e] === 1) { B[e] = 3; list.push(e); } }
      }
      if (!open) big = Math.max(big, wide); // a patch that reaches the outline is a gap between parts (a cable hook), not a hole in a panel
    }
    out.push(big);
  }
  return out;
}
