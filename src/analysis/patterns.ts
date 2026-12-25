// Test patterns, drawn with Canvas 2D in each projector's own pixels and handed to the analysis shader as layers of
// one texture array. Only projectors showing a pattern get a layer, and a layer is redrawn only when its inputs change.
import * as THREE from 'three';
import type { PatternOptions, Project, Projector } from '../model/types';
import { videoFor } from '../core/video';
import { GLOBE_MOVING, globeIndex } from './globe-patterns';

export const DEFAULT_PATTERN: PatternOptions = {
  cellsX: 16, cellsY: null, line: '#ffffff', lineWidth: 2, background: null, circle: true, cross: true,
  showId: false, idText: null, showLogo: false, border: false, borderColor: '#ff3b30', borderWidth: 8, color: null, imageAssetId: null, video: null,
};
export const patternOptions = (p: Projector): PatternOptions => ({ ...DEFAULT_PATTERN, ...p.patternOptions });

// Images (uploaded patterns, the logo) decoded once per asset.
const images = new Map<string, HTMLImageElement>();
function imageFor(project: Project, id: string | null | undefined, onLoad: () => void): HTMLImageElement | null {
  const a = id ? project.assets[id] : undefined;
  if (!id || !a) return null;
  let img = images.get(id);
  if (!img) {
    img = new Image();
    img.onload = onLoad;
    img.src = `data:${a.format};base64,${a.data}`;
    images.set(id, img);
  }
  return img.complete && img.naturalWidth ? img : null;
}

const dark = (hex: string) => { const c = new THREE.Color(hex).multiplyScalar(0.28); return `#${c.getHexString()}`; };

// Draws one projector's pattern on a canvas of the projector's aspect. k = canvas pixels per projector pixel.
// sub: the line under the name in Scan grid (default: the projector's resolution).
export function drawPattern(ctx: CanvasRenderingContext2D, w: number, h: number, p: Projector, project: Project, onImage: () => void, sub?: string) {
  const o = patternOptions(p), k = w / p.resX;
  const px = (n: number) => Math.max(1, n * k);
  if (o.color && COLOURED.has(p.pattern!)) p = { ...p, color: o.color };
  ctx.save();
  if (p.pattern === 'surface' || globeIndex(p.pattern) >= 0) { ctx.clearRect(0, 0, w, h); drawOverlays(ctx, w, h, p, project, onImage, o, px); ctx.restore(); return; } // only the marks, over each surface's own content or the dome and globe pictures (globe-patterns.ts)
  ctx.fillStyle = o.background ?? dark(p.color);
  ctx.fillRect(0, 0, w, h);
  const cellsY = o.cellsY ?? Math.max(1, Math.round(o.cellsX * h / w));
  if (p.pattern === 'white') { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h); }
  else if (p.pattern === 'bars') {
    const bars = ['#fff', '#ff0', '#0ff', '#0f0', '#f0f', '#f00', '#00f', '#000'];
    bars.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect((i * w) / 8, 0, w / 8 + 1, h * 0.88); });
    const g = ctx.createLinearGradient(0, 0, w, 0); g.addColorStop(0, '#000'); g.addColorStop(1, '#fff');
    ctx.fillStyle = g; ctx.fillRect(0, h * 0.88, w, h * 0.12);
  } else if (p.pattern === 'checker') {
    ctx.fillStyle = o.line;
    for (let i = 0; i < o.cellsX; i++) for (let j = 0; j < cellsY; j++) if ((i + j) % 2 === 0) ctx.fillRect((i * w) / o.cellsX, (j * h) / cellsY, w / o.cellsX + 0.5, h / cellsY + 0.5);
  } else if (p.pattern === 'scan') scan(ctx, w, h, p, performance.now() / 1000, sub);
  else if (p.pattern === 'diagonal') diagonal(ctx, w, h, p, performance.now() / 1000);
  else if (p.pattern === 'radar') radar(ctx, w, h, p, performance.now() / 1000);
  else if (UV_MAPS.has(p.pattern!)) uvMap(ctx, w, h, p.pattern!);
  else if (p.pattern === 'video') {
    const v = o.video && videoFor(o.video, onImage);
    if (v) ctx.drawImage(v, 0, 0, w, h);
  } else if (p.pattern === 'image') {
    const img = imageFor(project, o.imageAssetId, onImage);
    if (img) ctx.drawImage(img, 0, 0, w, h);
  } else { // grid
    ctx.strokeStyle = o.line; ctx.lineWidth = px(o.lineWidth);
    ctx.beginPath();
    for (let i = 0; i <= o.cellsX; i++) { const x = (i * w) / o.cellsX; ctx.moveTo(x, 0); ctx.lineTo(x, h); }
    for (let j = 0; j <= cellsY; j++) { const y = (j * h) / cellsY; ctx.moveTo(0, y); ctx.lineTo(w, y); }
    ctx.stroke();
    ctx.lineWidth = px(o.lineWidth * 1.5);
    if (o.circle) { ctx.beginPath(); ctx.arc(w / 2, h / 2, h * 0.42, 0, Math.PI * 2); ctx.stroke(); }
    if (o.cross) { ctx.beginPath(); ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h); ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2); ctx.stroke(); }
  }
  drawOverlays(ctx, w, h, p, project, onImage, o, px);
  ctx.restore();
}

export const MOVING = new Set<string>(['scan', 'diagonal', 'radar', ...GLOBE_MOVING]); // drawn from the clock: nothing else tells the view to redraw (sync.ts animating)
export const ANIMATED = new Set(['scan', 'diagonal', 'radar', 'video']); // the layer itself is drawn again; on the dome and globe ones the shader does the moving
export const COLOURED = new Set(['scan', 'diagonal', 'radar']); // drawn in one colour: the projector's, or one picked for the pattern
const rgba = (hex: string, a: number) => hex + Math.round(Math.max(0, Math.min(1, a)) * 255).toString(16).padStart(2, '0'); // hex is always #rrggbb
const timecode = (t: number) => { const f = Math.floor(t * 30), s = Math.floor(f / 30), two = (n: number) => String(n).padStart(2, '0'); return `${two(Math.floor(s / 3600))}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}:${two(f % 30)}`; };
function tag(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, align: CanvasTextAlign = 'left') {
  ctx.font = `600 ${size}px system-ui, sans-serif`; ctx.textAlign = align; ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + size * 0.8, left = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
  ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(left, y - size * 0.75, w, size * 1.5);
  ctx.fillStyle = '#ffffff'; ctx.fillText(text, left + w / 2, y); ctx.textAlign = 'center';
}

// Scan grid: grid, circle, diagonals and centre cross; a bright bar sweeps across (3 s) and another down (2.25 s).
function scan(ctx: CanvasRenderingContext2D, w: number, h: number, p: Projector, t: number, sub = `${p.resX} × ${p.resY}`) {
  const k = h / 540, n = 16, cw = w / n, ny = Math.max(1, Math.round(h / cw)), ch = h / ny;
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.5 * k; ctx.beginPath();
  for (let i = 0; i <= n; i++) { ctx.moveTo(i * cw, 0); ctx.lineTo(i * cw, h); }
  for (let j = 0; j <= ny; j++) { ctx.moveTo(0, j * ch); ctx.lineTo(w, j * ch); }
  ctx.stroke();
  // numbers on the cells the top-left to bottom-right diagonal runs through: 1 at the top left (Edgar)
  ctx.font = `600 ${Math.min(cw, ch) * 0.3}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = 'rgba(255,255,255,0.85)';
  const seen = new Set<number>();
  for (let q = 0; q < 4 * (n + ny); q++) {
    const f = (q + 0.5) / (4 * (n + ny)), i = Math.floor(f * n), j = Math.floor(f * ny);
    if (seen.has(j * n + i)) continue;
    seen.add(j * n + i); ctx.fillText(String(seen.size), (i + 0.5) * cw, (j + 0.5) * ch);
  }
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2 * k;
  ctx.beginPath(); ctx.arc(w / 2, h / 2, h * 0.45, 0, Math.PI * 2); ctx.stroke();
  ctx.globalAlpha = 0.35; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(w, h); ctx.moveTo(w, 0); ctx.lineTo(0, h); ctx.stroke(); ctx.globalAlpha = 1;
  ctx.beginPath(); ctx.moveTo(w / 2 - 30 * k, h / 2); ctx.lineTo(w / 2 + 30 * k, h / 2); ctx.moveTo(w / 2, h / 2 - 30 * k); ctx.lineTo(w / 2, h / 2 + 30 * k); ctx.stroke();
  // the moving + (where the two bars cross) runs corner to corner, top left to bottom right, not by the grid (Edgar)
  const f = (t / 3) % 1, x = f * w, y = f * h;
  for (let i = 0; i < 24; i++) { ctx.fillStyle = rgba(p.color, 0.5 * (1 - i / 24)); ctx.fillRect(x - (i + 1) * 6 * k, 0, 6 * k, h); ctx.fillRect(0, y - (i + 1) * 4 * k, w, 4 * k); }
  ctx.fillStyle = '#ffffff'; ctx.fillRect(x - 3 * k, 0, 6 * k, h); ctx.fillRect(0, y - 2 * k, w, 4 * k);
  ctx.strokeStyle = p.color; ctx.lineWidth = 6 * k; const m = 68 * k, e = 3 * k;
  for (const [cx, cy, sx, sy] of [[0, 0, 1, 1], [w, 0, -1, 1], [w, h, -1, -1], [0, h, 1, -1]]) { ctx.beginPath(); ctx.moveTo(cx + sx * m, cy + sy * e); ctx.lineTo(cx + sx * e, cy + sy * e); ctx.lineTo(cx + sx * e, cy + sy * m); ctx.stroke(); }
  tag(ctx, p.name, w / 2, h / 2 - 64 * k, 26 * k, 'center');
  tag(ctx, sub, w / 2, h / 2 + 64 * k, 16 * k, 'center');
  tag(ctx, timecode(t), 24 * k, h - 28 * k, 16 * k);
  tag(ctx, `frame ${Math.floor(t * 30)}`, w - 24 * k, h - 28 * k, 16 * k, 'right');
}

// Diagonal scan: a faint grid with one line sweeping from the top-left corner to the bottom-right (4 s), with a fading tail.
function diagonal(ctx: CanvasRenderingContext2D, w: number, h: number, p: Projector, t: number) {
  const k = h / 540, n = 16, cw = w / n, ny = Math.max(1, Math.round(h / cw)), ch = h / ny;
  ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = 1.5 * k; ctx.beginPath();
  for (let i = 0; i <= n; i++) { ctx.moveTo(i * cw, 0); ctx.lineTo(i * cw, h); }
  for (let j = 0; j <= ny; j++) { ctx.moveTo(0, j * ch); ctx.lineTo(w, j * ch); }
  ctx.stroke();
  // the line runs at the image's own diagonal angle (bottom-left to top-right corner) and slides from the top-left
  // corner (f = 0) to the bottom-right one (f = 1) (Edgar)
  const L = Math.hypot(w, h), ux = w / L, uy = -h / L, at = (t / 4) % 1, step = 6 * k / L;
  const line = (f: number) => { const x = f * w, y = f * h; ctx.beginPath(); ctx.moveTo(x - ux * L, y - uy * L); ctx.lineTo(x + ux * L, y + uy * L); ctx.stroke(); };
  for (let i = 1; i <= 16; i++) { ctx.strokeStyle = rgba(p.color, 0.45 * (1 - i / 16)); ctx.lineWidth = 6 * k; line(at - i * step); }
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 5 * k; line(at);
  tag(ctx, p.name, 24 * k, 30 * k, 18 * k);
  tag(ctx, timecode(t), w - 24 * k, h - 28 * k, 15 * k, 'right');
}

// The parts of an animated pattern that never move, drawn once per size and colour, then copied: a third of Radar's drawing time.
const backdrops = new Map<string, HTMLCanvasElement>();
function backdrop(ctx: CanvasRenderingContext2D, key: string, draw: (ctx: CanvasRenderingContext2D) => void) {
  const { width, height } = ctx.canvas, m = ctx.getTransform(), id = [key, width, height, m.a, m.d, m.f].join();
  let c = backdrops.get(id);
  if (!c) {
    c = Object.assign(document.createElement('canvas'), { width, height });
    const own = c.getContext('2d', { willReadFrequently: true })!;
    own.setTransform(m); draw(own);
    if (backdrops.size >= 32) backdrops.delete(backdrops.keys().next().value!); // the oldest: a colour or size no longer used
    backdrops.set(id, c);
  }
  ctx.save(); ctx.resetTransform(); ctx.drawImage(c, 0, 0); ctx.restore();
}

// Radar: a scope with rulers, range rings, a turning sweep (4 s) and small moving gauges, all in shades of one colour.
const mix = (hex: string, to: string, a: number) => { const c = (v: string) => new THREE.Color().setStyle(v, THREE.LinearSRGBColorSpace); return `#${c(hex).lerp(c(to), a).getHexString(THREE.LinearSRGBColorSpace)}`; }; // as seen, not in linear light
const BLIPS = [[0.62, 20], [0.78, 335], [0.45, 300], [0.55, 205], [0.7, 120], [0.33, 75]]; // [distance from the centre, bearing in degrees]
function radar(ctx: CanvasRenderingContext2D, w: number, h: number, p: Projector, t: number) {
  const s = Math.min(w, h), k = s / 800, cx = w / 2, cy = h / 2, R = s * 0.385, TAU = Math.PI * 2, sweep = (t / 4) * TAU % TAU;
  const c = p.color, hi = mix(c, '#ffffff', 0.25), glow = mix(c, '#ffffff', 0.7);
  const pen = (ctx: CanvasRenderingContext2D) => ({
    line: (width: number, style: string, path: () => void) => { ctx.lineWidth = Math.max(1, width * k); ctx.strokeStyle = style; ctx.beginPath(); path(); ctx.stroke(); },
    circle: (r: number, x = cx, y = cy) => { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, TAU); },
  });
  const { line, circle } = pen(ctx);
  backdrop(ctx, `${w} ${h} ${c}`, (ctx) => {
    const { line, circle } = pen(ctx);
    const bg = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.hypot(w, h) / 2);
    bg.addColorStop(0, mix(c, '#000000', 0.35)); bg.addColorStop(0.5, mix(c, '#000000', 0.62)); bg.addColorStop(1, mix(c, '#000000', 0.82));
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    line(1, rgba(c, 0.18), () => { for (let r = R * 1.12; r < Math.hypot(w, h) / 2; r += R * 0.12) circle(r); });
    // rulers along the four edges, every fifth and tenth tick longer
    const m = 14 * k, in0 = 76 * k;
    line(1.6, rgba(hi, 0.75), () => {
      for (const [len, across] of [[w, h], [h, w]]) {
        const n = Math.round((len - 2 * in0) / (9 * k)), put = (a: number, b0: number, b1: number) => { if (len === w && across === h) { ctx.moveTo(a, b0); ctx.lineTo(a, b1); } else { ctx.moveTo(b0, a); ctx.lineTo(b1, a); } };
        for (let i = 0; i <= n; i++) { const a = in0 + (i / n) * (len - 2 * in0), l = (i % 10 === 0 ? 40 : i % 5 === 0 ? 30 : 20) * k; put(a, m + 6 * k, m + 6 * k + l); put(a, across - m - 6 * k, across - m - 6 * k - l); }
      }
    });
    line(2, rgba(hi, 0.8), () => { ctx.rect(m, m, w - 2 * m, h - 2 * m); });
    ctx.fillStyle = rgba(c, 0.3); ctx.beginPath(); circle(R); ctx.fill();
  });
  // the scope: sweep tail first, the lines over it
  const trail = TAU / 3.2, g = ctx.createConicGradient(sweep - trail, cx, cy), e = trail / TAU;
  for (let i = 0; i <= 8; i++) g.addColorStop(e * i / 8, i < 8 ? rgba(mix(c, glow, (i / 8) ** 3), 0.95 * (i / 8) ** 1.2) : glow);
  g.addColorStop(Math.min(1, e + 0.001), rgba(c, 0));
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, R, sweep - trail, sweep); ctx.closePath(); ctx.fill();
  line(1.8, rgba(hi, 0.9), () => {
    for (let r = 1; r < 12; r++) circle(R * r / 12);
    for (let i = 0; i < 20; i++) { const a = i / 20 * TAU; ctx.moveTo(cx + Math.cos(a) * R / 12, cy + Math.sin(a) * R / 12); ctx.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); }
  });
  line(3, hi, () => circle(R));
  // broken rings round the centre, turning both ways
  for (const [r, wide, from, len, v] of [[0.3, 22, 0.1, 0.42, 0.05], [0.3, 22, 0.6, 0.16, 0.05], [0.22, 12, 0.3, 0.3, -0.09], [0.22, 12, 0.75, 0.12, -0.09], [0.14, 14, 0, 0.55, 0.14]])
    line(wide, rgba(hi, 0.65), () => ctx.arc(cx, cy, R * r, (from + t * v) * TAU, (from + len + t * v) * TAU));
  // echoes: lit as the arm passes, fading until it comes round again
  for (const [d, deg] of BLIPS) {
    const a = deg / 360 * TAU, age = ((sweep - a) % TAU + TAU) % TAU / TAU, x = cx + Math.cos(a) * d * R, y = cy + Math.sin(a) * d * R, r = 20 * k;
    const b = ctx.createRadialGradient(x, y, 0, x, y, r), on = (1 - age) ** 1.5;
    b.addColorStop(0, `rgba(255,255,255,${on})`); b.addColorStop(0.35, rgba(glow, 0.8 * on)); b.addColorStop(1, rgba(glow, 0));
    ctx.fillStyle = b; ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  line(4, '#ffffff', () => { ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(sweep) * R, cy + Math.sin(sweep) * R); });
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); circle(7 * k); ctx.fill();
  // gauges in the corners: trace, level bars, list, spectrum
  const L = 84 * k, T = 84 * k, rx = w - L, by = h - T, noise = (i: number, v: number) => Math.sin(i * 1.7 + t * v) * Math.sin(i * 0.63 - t * v * 0.7);
  line(2, hi, () => { for (let i = 0; i <= 44; i++) ctx.lineTo(L + i * 4 * k, T + 50 * k + noise(i * 2.1, 3) * 30 * k * Math.sin(i / 44 * Math.PI)); });
  const bar = (x: number, y: number, wide: number, tall: number, a: number) => { ctx.fillStyle = rgba(hi, a); ctx.fillRect(x, y, wide, tall); };
  [0.62, 0.38].forEach((f, i) => { const y = T + (18 + i * 22) * k, full = 180 * k, on = full * (f + 0.25 * noise(i * 3 + 1, 0.8)); bar(rx - full, y, full, 14 * k, 0.25); bar(rx - full, y, on, 14 * k, 0.85); });
  for (let i = 0; i < 4; i++) { const y = by - (76 - i * 15) * k, full = 180 * k; bar(L, y, full, 11 * k, 0.22); bar(L, y, 26 * k, 11 * k, 0.8); bar(L + 34 * k, y, (full - 34 * k) * (0.55 + 0.35 * noise(i * 2 + 2, 0.6)), 11 * k, 0.8); }
  for (let i = 0; i < 20; i++) { const tall = (16 + 40 * Math.abs(noise(i, 1.4))) * k; bar(rx - (20 - i) * 9 * k, by - 16 * k - tall, 7 * k, tall, 0.8); bar(rx - (20 - i) * 9 * k, by - 14 * k, 7 * k, tall * 0.4, 0.25); }
  tag(ctx, p.name, L, T + 2 * k, 18 * k);
  tag(ctx, timecode(t), rx, T + 2 * k, 15 * k, 'right');
}

// UV maps: 8 × 8 named cells over the whole picture (A1 top left), so any small piece of a surface tells where it is,
// which way is up, and if it is stretched, mirrored or turned. Positions run 0 to 1, U to the right and V up.
export const UV_MAPS = new Set(['uv-colour', 'uv-dark', 'uv-corners']);
function uvMap(ctx: CanvasRenderingContext2D, w: number, h: number, kind: string) {
  const n = 8, cw = w / n, ch = h / n, c = Math.min(cw, ch), u = c / 256; // sizes below are for a 256 px cell
  const text = (t: string, x: number, y: number, size: number, col: string, align: CanvasTextAlign = 'center', weight = 700) => { ctx.font = `${weight} ${size * u}px system-ui, sans-serif`; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillStyle = col; ctx.fillText(t, x, y); };
  const lines = (parts: number, width: number, col: string) => { ctx.strokeStyle = col; ctx.lineWidth = Math.max(1, width * u); ctx.beginPath(); for (let i = 0; i <= parts; i++) { ctx.moveTo(i * w / parts, 0); ctx.lineTo(i * w / parts, h); ctx.moveTo(0, i * h / parts); ctx.lineTo(w, i * h / parts); } ctx.stroke(); };
  const each = (fn: (i: number, j: number, x: number, y: number) => void) => { for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) fn(i, j, i * cw, j * ch); };
  const fill = (x: number, y: number, col: string) => { ctx.fillStyle = col; ctx.fillRect(x, y, cw + 0.5, ch + 0.5); };
  const name = (i: number, j: number) => String.fromCharCode(65 + i) + (j + 1);
  if (kind === 'uv-colour') {
    each((i, j, x, y) => fill(x, y, `hsl(${i * 42}, 72%, ${70 - j * 5.2 - ((i + j) % 2 ? 7 : 0)}%)`));
    lines(n * 4, 2, 'rgba(0,0,0,0.16)'); lines(n, 5, '#ffffff');
    each((i, j, x, y) => { text(name(i, j), x + cw / 2, y + ch / 2 - 6 * u, 104, '#ffffff'); text(`${(i / n).toFixed(2)}, ${(1 - (j + 1) / n).toFixed(2)}`, x + 14 * u, y + ch - 24 * u, 30, 'rgba(255,255,255,0.9)', 'left', 500); });
  } else if (kind === 'uv-dark') {
    each((i, j, x, y) => fill(x, y, (i + j) % 2 ? '#24262b' : '#17181b'));
    lines(n * 4, 1.5, '#3a3d45'); lines(n, 4, '#8a90a0');
    ctx.strokeStyle = '#8a90a0'; ctx.lineWidth = Math.max(1, 5 * u); ctx.beginPath(); ctx.arc(w / 2, h / 2, Math.min(w, h) * 0.375, 0, Math.PI * 2); ctx.stroke();
    each((i, j, x, y) => text(name(i, j), x + cw / 2, y + ch / 2, 92, '#e8eaee', 'center', 500));
    const arrow = (x: number, y: number, dx: number, dy: number, col: string) => { // from the bottom-left corner along an edge
      const e = 56 * u, tx = x + dx, ty = y + dy, l = Math.hypot(dx, dy), ux = dx / l, uy = dy / l;
      ctx.strokeStyle = ctx.fillStyle = col; ctx.lineWidth = Math.max(2, 18 * u);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(tx - ux * e, ty - uy * e); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(tx - ux * e - uy * e / 2, ty - uy * e + ux * e / 2); ctx.lineTo(tx - ux * e + uy * e / 2, ty - uy * e - ux * e / 2); ctx.fill();
    };
    arrow(9 * u, h - 9 * u, w - 18 * u, 0, '#ff4040'); arrow(9 * u, h - 9 * u, 0, 18 * u - h, '#3fa9ff');
    for (let i = 1; i < 4; i++) { text((i / 4).toFixed(2), i * w / 4 + 14 * u, h - 42 * u, 34, '#ff6b6b', 'left'); text((i / 4).toFixed(2), 30 * u, h - i * h / 4 + 30 * u, 34, '#5fb8ff', 'left'); }
    text('U 1.00', w - 76 * u, h - 42 * u, 34, '#ff6b6b', 'right'); text('V 1.00', 60 * u, 30 * u, 34, '#5fb8ff', 'left'); text('0', 34 * u, h - 42 * u, 34, '#e8eaee', 'left');
  } else {
    const Q = [['#e5484d', '#f0797d'], ['#e8a317', '#f3c04f'], ['#2f80ed', '#63a3f5'], ['#22a06b', '#55c08f']];
    each((i, j, x, y) => {
      fill(x, y, Q[(i >= n / 2 ? 1 : 0) + (j >= n / 2 ? 2 : 0)][(i + j) % 2]);
      const mx = x + cw / 2, my = y + ch / 2;
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(mx, my - 92 * u); ctx.lineTo(mx + 34 * u, my - 40 * u); ctx.lineTo(mx - 34 * u, my - 40 * u); ctx.fill();
      text(name(i, j), mx, my + 38 * u, 78, '#ffffff');
    });
    lines(2, 14, '#ffffff');
    [['TOP LEFT', 2, 2], ['TOP RIGHT', 6, 2], ['BOTTOM LEFT', 2, 6], ['BOTTOM RIGHT', 6, 6]].forEach(([t, i, j]) => {
      ctx.font = `700 ${74 * u}px system-ui, sans-serif`; const wide = ctx.measureText(t as string).width + 60 * u, x = (i as number) * cw, y = (j as number) * ch;
      ctx.fillStyle = '#111111'; ctx.fillRect(x - wide / 2, y - 55 * u, wide, 110 * u); text(t as string, x, y, 74, '#ffffff');
    });
  }
}

export const SURFACE_PATTERN_COLOUR = '#9aa4b2'; // until the person picks one
// A surface's own test pattern, drawn at its size (w × h metres) on a canvas of the same aspect.
export function drawSurfacePattern(canvas: HTMLCanvasElement, s: { name: string; pattern?: string; patternColor?: string }, wM: number, hM: number, project: Project) {
  const aspect = Math.min(8, Math.max(1 / 8, wM / (hM || 1)));
  canvas.width = aspect >= 1 ? 1024 : Math.round(1024 * aspect); canvas.height = aspect >= 1 ? Math.round(1024 / aspect) : 1024;
  const p = { name: s.name, color: s.patternColor ?? SURFACE_PATTERN_COLOUR, pattern: s.pattern, resX: canvas.width, resY: canvas.height } as Projector;
  drawPattern(canvas.getContext('2d')!, canvas.width, canvas.height, p, project, () => {}, `${wM.toFixed(2)} × ${hM.toFixed(2)} m`);
}

// Logo, ID and border: drawn over any pattern, and alone (on transparent) for Surface content.
function drawOverlays(ctx: CanvasRenderingContext2D, w: number, h: number, p: Projector, project: Project, onImage: () => void, o: ReturnType<typeof patternOptions>, px: (n: number) => number) {
  if (o.showLogo) {
    const logo = imageFor(project, project.logoAssetId, onImage);
    if (logo) { const s = Math.min(w * 0.22 / logo.naturalWidth, h * 0.22 / logo.naturalHeight); const lw = logo.naturalWidth * s, lh = logo.naturalHeight * s; ctx.drawImage(logo, (w - lw) / 2, h * 0.62, lw, lh); }
  }
  if (o.showId) {
    const text = o.idText || p.name, size = Math.round(h * 0.11);
    ctx.font = `700 ${size}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const tw = ctx.measureText(text).width;
    ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(w / 2 - tw / 2 - size * 0.4, h * 0.3 - size * 0.7, tw + size * 0.8, size * 1.4);
    ctx.fillStyle = '#ffffff'; ctx.fillText(text, w / 2, h * 0.3);
  }
  if (o.border) { const b = px(o.borderWidth); ctx.strokeStyle = o.borderColor; ctx.lineWidth = b; ctx.strokeRect(b / 2, b / 2, w - b, h - b); }
}

export function createPatternTextures(onChange: () => void) {
  let size = 1024, texture = new THREE.DataArrayTexture(new Uint8Array(4 * 4), 1, 1, 1);
  const keys: string[] = [];
  const square = document.createElement('canvas');
  const sq = square.getContext('2d', { willReadFrequently: true })!;
  let redraw = false; // an image finished loading: draw again next time
  const imageLoaded = () => { redraw = true; onChange(); };

  return {
    get texture() { return texture; },
    // Layer index for each projector id that shows a pattern.
    // frame: animated patterns are drawn again when it changes; null holds them still (they only show in Coverage, so nothing moves elsewhere)
    update(project: Project, projectors: Projector[], frame: number | null = null): Map<string, number> {
      const showing = projectors.filter((p) => p.pattern); // for Surface content the layer holds only the overlays (transparent elsewhere)
      const layers = new Map(showing.map((p, i) => [p.id, i]));
      // keep memory sane with many patterned projectors; an animated one is read back every frame, which is 4× quicker at 512
      const want = showing.length > 12 || (frame !== null && showing.some((p) => ANIMATED.has(p.pattern!))) ? 512 : 1024;
      if (want !== size || texture.image.depth < Math.max(1, showing.length) || texture.image.width === 1) {
        size = want;
        texture.dispose();
        const depth = Math.max(1, showing.length);
        texture = new THREE.DataArrayTexture(new Uint8Array(size * size * 4 * depth), size, size, depth);
        texture.colorSpace = THREE.SRGBColorSpace; // canvas colours: without this every pattern and image shows washed out
        texture.minFilter = THREE.LinearFilter; texture.magFilter = THREE.LinearFilter; texture.generateMipmaps = false;
        keys.length = 0;
      }
      const force = redraw; redraw = false;
      showing.forEach((p, i) => {
        const key = JSON.stringify([p.pattern, p.patternOptions, p.name, p.color, p.resX, p.resY, p.pattern === 'image' ? p.patternOptions?.imageAssetId : 0, project.logoAssetId,
          ANIMATED.has(p.pattern!) ? frame : 0]); // shortcut: a video layer is redrawn on every frame through Canvas 2D; a VideoTexture in the shader if this gets slow with many video projectors
        if (!force && keys[i] === key) return;
        keys[i] = key;
        // drawn at the projector's aspect, stretched straight into the square layer (the shader samples it by image uv);
        // no in-between canvas: the read back below is the slow part, every frame for animated patterns
        const ch = Math.max(1, Math.round(size * p.resY / p.resX));
        if (square.width !== size) square.width = square.height = size;
        sq.setTransform(1, 0, 0, -size / ch, 0, size); // texture rows run bottom-up
        drawPattern(sq, size, ch, p, project, imageLoaded);
        sq.setTransform(1, 0, 0, 1, 0, 0);
        (texture.image.data as Uint8Array).set(sq.getImageData(0, 0, size, size).data, i * size * size * 4);
        texture.addLayerUpdate(i);
        texture.needsUpdate = true;
      });
      return layers;
    },
  };
}
