// Test patterns for domes and globes only. Each is one picture of all directions round the centre: across = the bearing
// (0° in the middle, to the right as you look at it), down = from straight up to straight down. The analysis shader looks
// it up by direction, so it fits any radius or slice, and lines are widened towards the poles to look even on the ball.
import * as THREE from 'three';
import type { Surface, Vec3 } from '../model/types';

const PICTURES = ['globe-degrees', 'globe-compass', 'globe-mesh'] as const;
export const GLOBE_MOVING = ['globe-sweep', 'globe-chase', 'globe-wave'] as const; // the same three pictures, with light moving over them in the shader
export const GLOBE_PATTERNS = [...PICTURES, ...GLOBE_MOVING] as const;
export const globeClock = () => (performance.now() / 1000) % 24; // seconds; 24 = a whole number of rounds of all three
export const globeIndex = (pattern?: string) => (GLOBE_PATTERNS as readonly string[]).indexOf(pattern ?? '');
export const isGlobe = (s: Pick<Surface, 'kind'>) => s.kind === 'dome' || s.kind === 'sphere';

const RAD = Math.PI / 180;
export const direction = (az: number, el: number): Vec3 => [Math.sin(az * RAD) * Math.cos(el * RAD), Math.sin(el * RAD), Math.cos(az * RAD) * Math.cos(el * RAD)];
// What a surface's own normal is multiplied by to give that direction. A dome is seen from inside, so its front is the far
// side (-Z) and its normals point in; flip undoes a mirrored copy, so its text still reads.
export const globeAxes = (s: Pick<Surface, 'kind' | 'flip'>): Vec3 => { const [x, y, z] = s.flip ?? [1, 1, 1]; return s.kind === 'dome' ? [-x, -y, z] : [x, y, z]; };

// The 20 equal triangles of an icosahedron with a corner straight up, as [bearing, height] corners.
const upper = (i: number) => [i * 72, 26.565], lower = (i: number) => [i * 72 + 36, -26.565], UP = [0, 90], DOWN = [0, -90];
const five = [0, 1, 2, 3, 4];
export const TRIANGLES: Vec3[][] = [
  ...five.map((i) => [UP, upper(i), upper(i + 1)]), ...five.map((i) => [upper(i), lower(i), upper(i + 1)]),
  ...five.map((i) => [lower(i), lower(i + 1), upper(i + 1)]), ...five.map((i) => [DOWN, lower(i), lower(i + 1)]),
].map((t) => t.map(([az, el]) => direction(az, el)));
const unit = (v: number[]) => { const l = Math.hypot(...v); return v.map((x) => x / l) as Vec3; };
const mid = (a: Vec3, b: Vec3) => unit(a.map((x, i) => x + b[i]));
const split = ([a, b, c]: Vec3[]) => { const x = mid(a, b), y = mid(b, c), z = mid(c, a); return [[x, y, z], [a, x, z], [x, b, y], [z, y, c]]; }; // the middle one first

const WEDGES = ['#e6194b', '#f2622e', '#f5a623', '#f7dc30', '#a5cf3a', '#35b34a', '#12a89d', '#22b8ee', '#2f6fe0', '#5b46d1', '#9a3fc9', '#e0409c'];

// bold: how much thicker the lines are than on the real thing (for a thumbnail)
export function drawGlobe(ctx: CanvasRenderingContext2D, pattern: string, bold = 1) {
  const W = ctx.canvas.width, H = ctx.canvas.height, d = W / 360; // d = pixels per degree
  const X = (az: number) => (az + 180) * d, Y = (el: number) => (90 - el) * d;
  const wide = (el: number) => Math.min(400, 1 / Math.max(1e-6, Math.cos(el * RAD)));
  const parallel = (el: number, width: number, col: string) => { ctx.fillStyle = col; ctx.fillRect(0, Y(el) - width * bold * d / 2, W, width * bold * d); };
  // a line of one bearing from -to to +to, wider and wider towards the poles
  const meridian = (az: number, width: number, col: string, to = 90, from = -to) => {
    ctx.fillStyle = col;
    for (let y = Math.floor(Y(to)); y < Y(from); y++) { const w = width * bold * d * wide(90 - (y + 0.5) / d); for (const o of [-W, 0, W]) ctx.fillRect(X(az) + o - w / 2, y, w, 1); }
  };
  const text = (t: string, az: number, el: number, size: number, col: string, back: string) => {
    for (const o of [-W, 0, W]) {
      ctx.save(); ctx.translate(X(az) + o, Y(el)); ctx.scale(wide(el), 1);
      ctx.font = `700 ${size * d}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const w = ctx.measureText(t).width + size * d * 0.5;
      ctx.fillStyle = back; ctx.fillRect(-w / 2, -size * d * 0.62, w, size * d * 1.24);
      ctx.fillStyle = col; ctx.fillText(t, 0, size * d * 0.05); ctx.restore();
    }
  };
  if (pattern === 'globe-degrees') {
    ctx.fillStyle = '#0c2547'; ctx.fillRect(0, 0, W, H / 2); ctx.fillStyle = '#081a33'; ctx.fillRect(0, H / 2, W, H / 2);
    for (let a = -180; a < 180; a += 5) if (a % 15) meridian(a, 0.18, '#25588a', 75);
    for (let e = -85; e <= 85; e += 5) if (e % 15) parallel(e, 0.18, '#25588a');
    for (let a = -180; a < 180; a += 15) meridian(a, 0.32, '#9fd4ff', a % 45 ? 75 : 90);
    for (let e = -75; e <= 75; e += 15) parallel(e, 0.32, '#9fd4ff');
    for (const a of [-90, 90, 180]) meridian(a, 0.64, '#ffffff');
    parallel(0, 1, '#ffb020'); meridian(0, 1, '#ff4d4d');
    for (let a = 0; a < 360; a += 90) for (const e of [30, 45, 60, -30, -45, -60]) text(`${e > 0 ? '+' : '−'}${Math.abs(e)}°`, a + 5.25 * wide(e), e, 3, '#ffffff', e > 0 ? '#0c2547' : '#081a33');
    for (let a = 0; a < 360; a += 30) text(a ? `${a}°` : 'FRONT', a > 180 ? a - 360 : a, 3.2, a ? 4 : 4.4, a ? '#081a33' : '#ffffff', a ? '#ffb020' : '#ff4d4d');
  } else if (pattern === 'globe-compass') {
    for (let i = 0; i < 12; i++) for (let r = 0; r < 12; r++) for (const o of [0, -W]) {
      const x = X(i * 30 - 15) + o, y = r * 15 * d;
      ctx.fillStyle = WEDGES[i]; ctx.fillRect(x, y, 30 * d + 0.5, 15 * d + 0.5);
      if ((r + i) % 2 === 0) { ctx.fillStyle = 'rgba(0,0,0,0.42)'; ctx.fillRect(x, y, 30 * d + 0.5, 15 * d + 0.5); }
    }
    for (const y of [0, H - 15 * d]) { ctx.fillStyle = '#1c1e24'; ctx.fillRect(0, y, W, 15 * d); }
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, 5 * d); // straight up
    for (let i = 0; i < 12; i++) meridian(i * 30 - 15, 0.44, '#ffffff', 75);
    for (let e = -75; e <= 75; e += 15) parallel(e, e ? 0.36 : 1, '#ffffff');
    for (let i = 0; i < 12; i++) for (const [e, size] of [[22.5, 11], [52.5, 8], [-22.5, 11], [-52.5, 8]]) text(String(i + 1), i * 30, e, size, '#ffffff', 'rgba(0,0,0,0.55)');
  } else {
    // An outline of directions, filled; bearings run on past ±180 so it never jumps across the picture
    const shape = (pts: Vec3[], col: string) => {
      let last: number | null = null;
      const xy = pts.map((p) => { let az = Math.atan2(p[0], p[2]) / RAD; if (last !== null) az -= 360 * Math.round((az - last) / 360); last = az; return [X(az), Y(Math.asin(Math.max(-1, Math.min(1, p[1]))) / RAD)]; });
      ctx.fillStyle = col;
      for (const o of [-W, 0, W]) { ctx.beginPath(); for (const [x, y] of xy) ctx.lineTo(x + o, y); ctx.fill(); }
    };
    const along = (a: Vec3, b: Vec3, n = 48) => Array.from({ length: n + 1 }, (_, i) => unit(a.map((x, k) => x + (b[k] - x) * i / n)));
    const nearPole = (p: Vec3, q: Vec3) => (Math.abs(p[1]) > 0.99999 ? unit(p.map((x, k) => x + (q[k] - x) * 0.002)) : p); // the pole itself has no bearing: start just beside it
    const line = (a: Vec3, b: Vec3, width: number, col: string) => {
      const [top, end] = Math.abs(a[1]) > 0.99999 ? [a, b] : [b, a];
      if (Math.abs(top[1]) > 0.99999) { // to the apex it is a line of one bearing: drawn row by row, so all five tips meet in one point
        const el = Math.asin(end[1]) / RAD, up = top[1] > 0; meridian(Math.atan2(end[0], end[2]) / RAD, width, col, up ? 90 : el, up ? el : -90); return;
      }
      const p = along(a, b), n = unit([a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]), h = width * bold * RAD / 2;
      const side = (s: number) => p.map((v) => { const k = Math.min(h, Math.hypot(v[0], v[2]) * 0.9); return unit(v.map((x, i) => x + s * k * n[i])); });
      shape([...side(1), ...side(-1).reverse()], col);
    };
    ctx.fillStyle = '#1b2029'; ctx.fillRect(0, 0, W, H);
    const small = TRIANGLES.flatMap((t) => split(t).map(split));
    const triangle = ([a, b, c]: Vec3[], col: string) => shape([...along(nearPole(a, b), b), ...along(b, c), ...along(c, nearPole(a, c))].concat(Math.abs(a[1]) > 0.99999 ? [] : along(c, a)), col);
    for (const four of small) triangle(four[0], '#1b5a51');
    for (const four of small) for (const [a, b, c] of four) { line(a, b, 0.32, '#8ff5dc'); line(b, c, 0.32, '#8ff5dc'); line(c, a, 0.32, '#8ff5dc'); }
    for (const [a, b, c] of TRIANGLES) { line(a, b, 0.84, '#ff8a1f'); line(b, c, 0.84, '#ff8a1f'); line(c, a, 0.84, '#ff8a1f'); }
    for (const p of small.flat(2)) { // a dot on every corner
      const el = Math.asin(p[1]) / RAD, r = 0.75 * bold * d;
      if (Math.abs(el) > 89) { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, el > 0 ? 0 : H - r, W, r); continue; }
      for (const o of [-W, 0, W]) { ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(X(Math.atan2(p[0], p[2]) / RAD) + o, Y(el), r * wide(el), r, 0, 0, Math.PI * 2); ctx.fill(); }
    }
    TRIANGLES.forEach((t, i) => { const c = unit([0, 1, 2].map((k) => t[0][k] + t[1][k] + t[2][k])); text(String(i + 1), Math.atan2(c[0], c[2]) / RAD, Math.asin(c[1]) / RAD, 5, '#ffffff', 'rgba(10,12,16,0.85)'); });
  }
}

const picture = (pattern: string, width: number, bold?: number) => {
  const c = Object.assign(document.createElement('canvas'), { width, height: width / 2 });
  drawGlobe(c.getContext('2d', { willReadFrequently: true })!, pattern, bold);
  return c;
};

// The pictures the shader reads, each drawn the first time it is needed.
export function createGlobeTextures() {
  const blank = () => { const t = new THREE.DataTexture(new Uint8Array(4), 1, 1); t.needsUpdate = true; return t as THREE.Texture; };
  const list = PICTURES.map(blank), drawn = new Set<number>();
  return { list, need(patterns: (string | undefined)[]) {
    let fresh = false;
    for (const i of new Set(patterns.map((x) => { const k = globeIndex(x); return k < 0 ? k : k % PICTURES.length; }))) if (i >= 0 && !drawn.has(i)) {
      drawn.add(i); fresh = true;
      const t = list[i] = new THREE.CanvasTexture(picture(PICTURES[i], 4096));
      t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8;
    }
    return fresh;
  } };
}

// The panel's thumbnail: the pattern on a ball, seen a little from above.
const balls = new Map<string, HTMLCanvasElement>();
export function drawGlobeThumb(ctx: CanvasRenderingContext2D, pattern: string) {
  const { width: w, height: h } = ctx.canvas;
  const moving = (GLOBE_MOVING as readonly string[]).indexOf(pattern); if (moving >= 0) pattern = PICTURES[moving];
  let ball = balls.get(pattern);
  if (!ball) {
    const pw = 1024, src = picture(pattern, pw, 3).getContext('2d')!.getImageData(0, 0, pw, pw / 2).data, r = h * 0.46, up = 24 * RAD;
    ball = Object.assign(document.createElement('canvas'), { width: w, height: h });
    const g = ball.getContext('2d')!, out = g.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const a = (x + 0.5 - w / 2) / r, b = (h / 2 - y - 0.5) / r, q = 1 - a * a - b * b;
      if (q <= 0) continue;
      const c = Math.sqrt(q), Y = b * Math.cos(up) + c * Math.sin(up), Z = c * Math.cos(up) - b * Math.sin(up);
      const u = Math.min(pw - 1, Math.floor((Math.atan2(a, Z) / Math.PI / 2 + 0.5) * pw)), v = Math.min(pw / 2 - 1, Math.floor((0.5 - Math.asin(Math.min(1, Y)) / Math.PI) * pw / 2)), i = (v * pw + u) * 4, o = (y * w + x) * 4;
      for (let k = 0; k < 3; k++) out.data[o + k] = src[i + k] * (0.45 + 0.55 * c);
      out.data[o + 3] = 255 * Math.min(1, (1 - Math.sqrt(1 - q)) * r);
    }
    g.putImageData(out, 0, 0); balls.set(pattern, ball);
  }
  ctx.fillStyle = '#17181b'; ctx.fillRect(0, 0, w, h); ctx.drawImage(ball, 0, 0);
  if (moving >= 0) { // a play mark in the corner
    const s = h * 0.17, x = w - s * 1.5, y = h - s * 1.4;
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x, y, s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#17181b'; ctx.beginPath(); ctx.moveTo(x - s * 0.32, y - s * 0.5); ctx.lineTo(x + s * 0.55, y); ctx.lineTo(x - s * 0.32, y + s * 0.5); ctx.fill();
  }
}
