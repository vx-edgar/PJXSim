// PJxSim's icons: small isometric line drawings that move a little when pointed at.
// The style and the few lines of maths marked below come from Hairline (https://github.com/lucasmarkes/hairline, MIT, Lucas Marques).
// Each icon is a function of t (0 at rest, 1 answering the pointer) that returns its parts, back to front.
// Coordinates are [d, u, v]: d comes down-right towards you, u goes up-right, v is up.
type P2 = [number, number];
type P3 = [number, number, number];
interface Piece { pts: P2[]; r: number }
interface Look { /** the one bright part, in the icon's own colour */ hi?: boolean; /** barely there */ low?: boolean }
interface Part extends Look { pieces?: Piece[]; a?: number; b?: number; at?: (p: P2, z: number) => P3; body?: P3[]; ln?: P3[]; cls?: string }
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const TAU = Math.PI * 2;

// Flat shapes: each is a list of convex pieces { pts, r }, joined into one outline when drawn.
const cx = (pts: P2[], r = 0.7) => [{ pts, r }];
const rect = (x0: number, y0: number, x1: number, y1: number, r = 0.9) => cx([[x0 + r, y0 + r], [x1 - r, y0 + r], [x1 - r, y1 - r], [x0 + r, y1 - r]], r);
const disc = (x: number, y: number, r: number) => cx([[x, y]], r);
const line = (pts: P2[], r = 0.75, closed = false): Piece[] => pts.slice(closed ? 0 : 1).map((p, i) => ({ pts: closed ? [p, pts[(i + 1) % pts.length]] : [pts[i], p], r }));
const arc = (x: number, y: number, R: number, a0: number, a1: number, n = 16): P2[] => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * TAU / 360; return [x + R * Math.cos(a), y + R * Math.sin(a)]; });
const ring = (x: number, y: number, R: number, r: number) => line(arc(x, y, R, 0, 360, 24), r);
const head = (x: number, y: number, deg: number, len = 3.2, r = 0.75) => line([140, -140].reduce<P2[]>((o, a, i) => { const q: P2 = [x + len * Math.cos((deg + a) * TAU / 360), y + len * Math.sin((deg + a) * TAU / 360)]; return i ? [...o, [x, y], q] : [q]; }, []), r);
const spin = (pieces: Piece[], x: number, y: number, deg: number): Piece[] => { const a = deg * TAU / 360, c = Math.cos(a), s = Math.sin(a); return pieces.map((p) => ({ r: p.r, pts: p.pts.map(([u, v]) => [x + (u - x) * c - (v - y) * s, y + (u - x) * s + (v - y) * c]) })); };

// Parts. G lies on the ground [d, u] from height a to b; W stands facing you [u, v] from depth a to b; S stands sideways [d, v] from u = a to b (b nearest).
const G = (pieces: Piece[], a: number, b: number, o?: Look): Part => ({ pieces, a, b, at: ([x, y], z) => [x, y, z], ...o });
const W = (pieces: Piece[], a: number, b: number, o?: Look): Part => ({ pieces, a, b, at: ([x, y], z) => [z, x, y], ...o });
const S = (pieces: Piece[], a: number, b: number, o?: Look): Part => ({ pieces, a, b, at: ([x, y], z) => [x, z, y], ...o });
const box = (d0: number, u0: number, v0: number, d1: number, u1: number, v1: number, o?: Look & { r?: number }) => G(rect(d0, u0, d1, u1, o?.r ?? 0.9), v0, v1, o);
// H is the outline round loose points: a ball, a body that tapers.
const H = (at3: P3[], o?: Look): Part => ({ body: at3, ...o });
const loop = (d: number, u: number, v: number, r: number) => arc(d, u, r, 0, 360, 24).map(([x, y]) => [x, y, v] as P3);
const ball = (d: number, u: number, v: number, r: number) => [-60, -30, 0, 30, 60].flatMap((a) => loop(d, u, v + r * Math.sin(a * TAU / 360), r * Math.cos(a * TAU / 360)));
const L = (pts: number[][], cls = 'lo'): Part => ({ ln: pts as P3[], cls });
const HI: Look = { hi: true };

const corners = (t: number, o?: Look) => [[-2, 18, 1, -1], [-2, -2, 1, 1], [18, 18, -1, -1], [18, -2, -1, 1]].map(([x, y, a, b]) => { const k = 2 * t; return G(line([[x + a * (k + 5), y + b * k], [x + a * k, y + b * k], [x + a * k, y + b * (k + 5)]], 0.6), 0, 1.2, o); });
const page = () => W(cx([[1, 1], [10, 1], [10, 11], [7, 14], [1, 14]], 0.8), 0, 1.4);
const pencil = (u: number, v: number, d: number, k = 1, o?: Look): Part[] => { const a = 42 * TAU / 360, c = Math.cos(a), s = Math.sin(a), at = (l: number, w: number): P2 => [u + (l * c - w * s) * k, v + (l * s + w * c) * k];
  return [W(cx([at(0, 0), at(3.6, 1.25), at(13, 1.25), at(13, -1.25), at(3.6, -1.25)], 0.4), d, d + 2 * k, o), L([at(3.6, 1.6), at(3.6, -1.6)].map(([x, y]) => [d + 2 * k, x, y])), L([at(11, 1.6), at(11, -1.6)].map(([x, y]) => [d + 2 * k, x, y]))]; };
const folder = (t: number) => [W(cx([[1, 1], [13, 1], [13, 10], [1, 10]]), 0, 1.2), W(cx([[1, 9], [5.5, 9], [4.8, 11.6], [1.4, 11.6]]), 0, 1.2), W(cx([[2.2, 1], [11.8, 1], [11.8, 10 + 2.5 * t], [2.2, 10 + 2.5 * t]], 0.4), 1.8, 2.4, HI), W(cx([[1, 1], [13, 1], [13, 8.4], [1, 8.4]]), 3 + 2.6 * t, 4.4 + 2.6 * t)];
const floppy = () => [box(0, 0, 0, 14, 14, 2.4), box(1.4, 3.4, 2.4, 6, 10.6, 3.2, { r: 0.6 })];
const lock = (t: number, open = false) => { const up = open ? 2.4 + 1.6 * t : -0.9 * Math.sin(t * Math.PI);
  return [W([...line([[2.6, 6 + up], [2.6, 10.4 + up], ...arc(5.5, 10.4 + up, 2.9, 180, 0, 10), [8.4, (open ? 9.4 : 6) + up]], 0.8)], 1.6, 3.2, HI), box(0, 0, 0, 4.8, 11, 7.4), L([[4.8, 5.5, 4.4], [4.8, 5.5, 2.8]], 'md')]; };
const eye = (t: number, off = false) => { const w = off ? 0.62 + 0.38 * t : 1, k = lerp(1, 0.55, off ? 0 : Math.sin(t * Math.PI));
  const lens = [...arc(8, 8 - 4.6, 8.4, 146, 34, 10), ...arc(8, 8 + 4.6, 8.4, -34, -146, 10)].map(([x, y]): P2 => [x, 8 + (y - 8) * w * k]);
  const o = [W(line(lens, 0.75, true), 0, 1.6)]; if (!off || t > 0.4) o.push(W(disc(8, 8, 2 * (off ? t : 1) * k), 0, 2.6, off ? {} : HI));
  if (off) o.push(W(line([[1.6, 14 + t], [14.4, 2 - t]], 0.75), 2.6, 4, HI)); return o; };
const caret = (k: number) => G(line([[2 + k, 5 - k], [11 + k, 5 - k], [11 + k, 14 - k]], 1.1), 0, 2, HI);
const pane = (gaps: number[][], t: number) => { const g = 0.5 + 0.9 * t; return gaps.map(([d0, u0, d1, u1], i) => box(d0 + (d0 ? g : 0), u0 + (u0 ? g : 0), 0, d1 - (d1 < 12 ? g : 0), u1 - (u1 < 16 ? g : 0), i ? 1.4 : 1.4 + 1.6 * t, i ? {} : HI)); };
const back = (R: number, a0: number, a1: number, tip: number, on = G) => (t: number) => { const p = spin([...line(arc(8, 8, R, a0, a1, 22), 0.8)], 8, 8, tip * t * 360), e = arc(8, 8, R, a1, a1, 1)[0]; return [on([...p, ...spin(head(e[0], e[1], a1 + (a1 > a0 ? 78 : -78), 4.8, 0.8), 8, 8, tip * t * 360)], 0, 1.6, HI)]; };
const hook = (m: boolean) => (t: number) => { const f = (p: Piece[]): Piece[] => p.map((q) => ({ r: q.r, pts: q.pts.map(([x, y]) => [m ? 16 - x : x, y]) })), dx = -1.8 * t;
  return [W(f([...line([[2 + dx, 10], [10, 10], ...arc(10, 6.2, 3.8, 90, -90, 12), [6.5, 2.4]], 0.8), ...head(1.6 + dx, 10, 180, 4.2, 0.8)]), 0, 1.8, HI)]; };

export const ICONS: Record<string, (t: number) => Part[]> = {
  // Title bar and File
  IconHome: (t) => [box(0, 0.8, 0, 10, 12.2, 7), W(rect(5, 0.3, 8, 5, 0.4), 10, 10.4, HI), W(cx([[0.4, 7.2 + 3 * t], [6.5, 12.4 + 3 * t], [12.6, 7.2 + 3 * t]], 0.8), -1, 11)],
  IconOpen: (t) => folder(t),
  IconSave: (t) => [...floppy(), box(7.6, 2, 2.4 , 14 - 0.8, 12, 3 + 2 * t, { r: 0.6, hi: true })],
  IconSaveAs: (t) => [...floppy(), ...pencil(4.4 + 0, 3.4 + 2 * t, 10, 0.95, HI)],
  IconHistory: (t) => [W(disc(7, 7, 6.8), 0, 2.4), W(spin(line([[7, 7], [7, 11.4]], 0.6), 7, 7, 360 * t), 2.4, 3, HI), W(spin(line([[7, 7], [10, 7]], 0.6), 7, 7, 30 * t), 2.4, 3, HI)],
  IconReport: (t) => [W(cx([[1, 1], [10, 1], [10, 14], [1, 14]], 0.8), -2.2 - 1.6 * t, -1.2 - 1.6 * t), page(), L([[1.4, 3, 10], [1.4, 6.4, 10]], 'md'), ...[[2.4, 3.6], [4.9, 6], [7.4, 4.6]].map(([u, h], i) => W(rect(u, 2.4, u + 1.7, 2.4 + h * (0.7 + 0.3 * t) , 0.4), 1.4, 2, i === 1 ? HI : {}))],
  IconClientFile: (t) => [W(rect(0, 0, 14, 11), 0, 1.6), L([[1.6, 0.8, 8.6], [1.6, 13.2, 8.6]], 'md'), W(cx([[5, 2.4], [5, 6.6], [9.4, 4.5]], 0.6), 1.6 + 2 * t, 2.6 + 2 * t, HI)],
  IconExport: (t) => [box(0, 0, 0, 11, 11, 1.4), W(rect(0, 0, 11, 6), 0, 1.4), S(rect(0, 0, 11, 6), 11, 9.6), W([...line([[5.5, 4 + 3 * t], [5.5, 13 + 3 * t]], 0.9), ...head(5.5, 14 + 3 * t, 90, 4.4, 0.9)], 4.6, 6.4, HI), S(rect(0, 0, 11, 6), 1.4, 0), W(rect(0, 0, 11, 6), 9.6, 11)],
  IconGear: (t) => [G(spin([...Array.from({ length: 8 }, (_, i) => spin(cx([[8, 12.4], [8, 14.4]], 1.25), 8, 8, i * 45)[0]), ...disc(8, 8, 5.4)], 8, 8, 45 * t), 0, 2.6), G(disc(8, 8, 2.3), 2.6, 3.4 + 1.2 * t, HI)],
  IconBook: (t) => { const k = 2.4 * t; return [box(0, 0, 0, 11, 14, 1), box(0.7, 0.8, 1, 10.4, 13.6, 4, { r: 0.6 }), L([[10.4, 1.6, 2], [10.4, 12.8, 2]]), L([[10.4, 1.6, 3], [10.4, 12.8, 3]]), W(cx([[9.6, 4], [11, 4], [11, 0.6], [9.6, 0.6]], 0.3), 10.6, 11.2, HI), box(0, 0, 4 + k, 11, 14, 5 + k), L([[1.4, 2.4, 5 + k], [9.6, 2.4, 5 + k]], 'md')]; },
  IconSidePanel: (t) => [box(0, 0, 0, 11, 15, 1.4), box(1, 1, 1.4, 10, 9.4, 2.2, { r: 0.6 }), box(1, 10.4, 1.4, 10, 14, 2.6 + 2.6 * t, { r: 0.6, hi: true })],
  IconUndo: hook(false),
  IconRedo: hook(true),

  // Add to the stage
  IconCube: (t) => [box(0, 0, 0, 9, 9, 9), box(1.6, 1.6, 9 + 2.6 * t, 7.4, 7.4, 11 + 2.6 * t, HI)],
  SurfaceGlyph: (t) => [box(-0.6, 3, 0, 3.6, 11, 1), W(rect(0, 1, 14, 11), 0.6, 2), W(rect(1.6, 2.6, 12.4, 9.4, 0.5), 2 + 1.6 * t, 2.4 + 1.6 * t, HI)],
  Beam: (t) => { const n = 3 + 4 * t, ray = (u: number, v: number, a: number, b: number) => L([[9, u, v], [9 + n, u + a * n, v + b * n]], 'da'); return [ray(4.6, 4.6, 0.5, 0.32), box(0, 0, 0, 8, 12, 5.6), L([[1.6, 2, 5.6], [1.6, 10, 5.6]]), L([[3, 2, 5.6], [3, 10, 5.6]]), W(disc(3.4, 2.8, 2.2), 8, 9.8 + 0.6 * t, HI), ray(2.2, 4.8, -0.35, 0.3), ray(4.4, 1.2, 0.5, -0.2), ray(2.4, 1, -0.35, -0.2)]; },
  IconSeat: (t) => [box(0, 0, 4, 1.6, 8, 12), ...[[0.8, 7.2], [7.2, 7.2], [0.8, 0.8], [7.2, 0.8]].map(([d, u]) => G(disc(d, u, 0.7), 0, 4)), box(0, 0, 3.8 + 1.4 * t, 8, 8, 5.4 + 1.4 * t, HI)],
  IconCamera: (t) => { const p = [[-4, -4.4], [4, -4.4], [0, 4]]; return [...p.map(([d, u]) => L([[3.5, 4, 6], [3.5 + d, 4 + u, 0]], 'ed')), box(0, 0, 6, 7, 8, 12, {}), W(disc(4, 9, 2.4), 7, 9 + 1.6 * t, HI)]; },
  IconPerson: (t) => [G(disc(4, 4, 4), 0, 0.8), H([...loop(4, 4, 0.8, 1.7), ...loop(4, 4, 7.4, 2.8), ...loop(4, 4, 8.6, 2)]), H(ball(4, 4, 11.4 + 1.4 * t, 2.1), HI)],
  IconAnchor: (t) => { const k = -1.4 * t; return [W([...line([[7, 1 + k], [7, 10.6 + k]], 0.85), ...line([[3.8, 9 + k], [10.2, 9 + k]], 0.85), ...line(arc(7, 6.4 + k, 5.6, 200, 340, 14), 0.85)], 0, 1.8), W(ring(7, 12.4 + k, 1.7, 0.75), 0, 1.8, HI)]; },
  IconGroup: (t) => { const g = 1.6 * t; return [L([[-1, -1, 0], [11, -1, 0], [11, 11, 0], [-1, 11, 0], [-1, -1, 0]], 'da'), box(0 + g, 5.6 - g, 0, 4.4 + g, 10 - g, 4.4), box(0 + g, 0 + g, 0, 4.4 + g, 4.4 + g, 7, HI), box(5.6 - g, 5.6 - g, 0, 10 - g, 10 - g, 2.6), box(5.6 - g, 0 + g, 0, 10 - g, 4.4 + g, 4.4)]; },
  IconComponent: (t) => [box(0, 0, 0, 9, 9, 3.4), box(0, 0, 4.4 + 1.2 * t, 9, 9, 7.8 + 1.2 * t), G(cx([[4.5, 1.8], [7.2, 4.5], [4.5, 7.2], [1.8, 4.5]], 0.5), 7.8 + 1.2 * t, 8.8 + 1.2 * t, HI)],
  IconRepeat: (t) => [2, 1, 0].map((i) => box(0, i * (4.6 + 1 * t), 0, 6, i * (4.6 + 1 * t) + 3, 7 - i * 1.4, i ? {} : HI)),
  IconCircleArray: (t) => [G(ring(8, 8, 6, 0.3), 0, 0.3, { low: true }), ...[0, 1, 2, 3, 4, 5].map((i) => { const a = (i * 60 + 15 + 60 * t) * TAU / 360; return [8 + 6 * Math.cos(a), 8 + 6 * Math.sin(a), i]; }).sort((a, b) => (a[0] - a[1]) - (b[0] - b[1])).map(([x, y, i]) => G(disc(x, y, 1.6), 0, 3.2, i === 5 ? HI : {}))],
  IconMirror: (t) => { const g = 1.3 * t; return [W(cx([[8.8 + g, 1], [14 + g, 1], [8.8 + g, 11]], 0.7), 0, 3), L([[-3, 7, 0], [6, 7, 0], [6, 7, 13], [-3, 7, 13], [-3, 7, 0]], 'da'), W(cx([[5.2 - g, 1], [0 - g, 1], [5.2 - g, 11]], 0.7), 0, 3, HI)]; },

  // Tools
  IconPointer: (t) => [W([{ pts: [[2, 14.6], [2, 2.6], [5, 5.6]], r: 0.6 }, { pts: [[2, 14.6], [5, 5.6], [10.4, 6.2]], r: 0.6 }, { pts: [[5, 6.6], [7.6, 1]], r: 1.05 }], 2 * t, 2 + 2 * t, HI)],
  IconMove: (t) => { const k = 1.4 * t, a = (x: number, y: number, d: number) => head(x, y, d, 4, 0.75); return [G([...line([[-3 - k, 8], [19 + k, 8]], 0.75), ...line([[8, -3 - k], [8, 19 + k]], 0.75), ...a(-3.4 - k, 8, 180), ...a(19.4 + k, 8, 0), ...a(8, -3.4 - k, 270), ...a(8, 19.4 + k, 90)], 0, 1.6), G(disc(8, 8, 1.9), 1.6, 2.4 + t, HI)]; },
  IconRotate: (t) => [...back(7, 100, -185, -0.25)(t).map((s) => ({ ...s, hi: false })), box(5.8, 5.8, 0, 10.2, 10.2, 4.4, HI)],
  IconScale: (t) => { const k = 7.6 + 3.4 * t; return [L([[0, 0, 0], [0, 14, 0], [14, 14, 0], [14, 0, 0], [0, 0, 0]], 'da'), box(0, 14 - k, 0, k, 14, k * 0.7), box(k + 0.4, 14 - k - 2.8, 0, k + 2.8, 14 - k - 0.4, 2.4, { r: 0.6, hi: true })]; },
  IconRuler: (t) => [box(0, 0, 0, 5, 16, 1.8), ...[2, 4, 6, 8, 10, 12, 14].map((u, i) => L([[5 - 0.6, u, 1.8], [5 - (i % 2 ? 2.8 : 1.8), u, 1.8]], 'md')), G(line([[-0.4, 8 + 6 * t], [5.4, 8 + 6 * t]], 0.7), 1.8, 2.8, HI)],
  IconTape: (t) => [G(rect(3, 5, 4.6, 6, 0.5), 0, 0.01, { low: true }), W(cx([[1, 1], [10, 1], [10, 6.4], [5.5, 10.4], [1, 6.4]], 1), 0, 4), W(disc(5.5, 5.6, 2.4), 4, 4.6), S(cx([[4, 0.4], [9 + 6 * t, 0.4]], 0.4), 3, 0.6, HI), S(cx([[9.4 + 6 * t, 0.2], [9.4 + 6 * t, 2]], 0.35), 3, 0.6, HI)],
  IconMagnet: (t) => [G(line([[13, 3], [6.8, 3], ...arc(6.8, 8, 5, 270, 90, 14), [13, 13]], 1.7), 0, 3), G(line([[13.4, 13], [14.4, 13]], 1.7), 0, 3, HI), G(line([[13.4, 3], [14.4, 3]], 1.7), 0, 3, HI), G(disc(19.5 - 2.4 * t, 8, 1.2), 0, 2.4)],
  IconSpark: (t) => [W([0, 90].flatMap((a) => spin(cx([[8, 15], [9.7, 8], [8, 1], [6.3, 8]], 0.5), 8, 8, a + 90 * t)), 0, 1.8, HI)],
  IconClearance: (t) => [L([[0, 0, 0], [13, 0, 0], [13, 13, 0], [0, 13, 0], [0, 0, 0]], 'da'), box(4, 4, 0, 9, 9, 5, HI), ...[[0, 0], [0, 13], [13, 13], [13, 0]].map(([d, u]) => L([[d, u, 0], [d, u, 2 + 5 * t]], 'da')), L([[0, 0, 7], [13, 0, 7], [13, 13, 7], [0, 13, 7], [0, 0, 7]].map(([d, u, v]) => [d, u, 2 + 5 * t]), 'da')],
  IconBlend: (t) => { const g = 0.9 * t; return [box(0, 6 - g, 0, 9, 15 - g, 1.4), box(2, 0 + g, 2.2, 11, 9 + g, 3.6), box(2.4, 6.2 - g, 3.6, 8.8, 8.6 + g, 4.2, { r: 0.5, hi: true })]; },

  // View
  IconPlus: (t) => [W([...line([[2, 8], [14, 8]], 1.1), ...line([[8, 2], [8, 14]], 1.1)], 0, 2 + 1.4 * t, HI)],
  IconMinus: (t) => [W(line([[2, 8], [14, 8]], 1.1), 0, 2 + 1.4 * t, HI)],
  IconExtents: (t) => { const k = 1.6 * t; return [G([[-1, -1], [-1, 1], [1, 1], [1, -1]].flatMap(([a, b]) => { const p: P2 = [8 + a * (9 + k), 8 + b * (9 + k)]; return [...line([p, [p[0] - a * 5, p[1] - b * 5]], 0.65), ...line([[p[0] - a * 4.6, p[1]], p, [p[0], p[1] - b * 4.6]], 0.65)]; }), 0, 1.2, HI), box(6, 6, 0, 10, 10, 3)]; },
  IconFrame: (t) => [...corners(t), box(4.6, 4.6, 0, 11.4, 11.4, 6.4, HI)],
  IconFitAll: (t) => [...corners(t), box(4, 9, 0, 7, 12, 2.6), box(4, 4, 0, 7, 7, 4.4, HI), box(9, 9, 0, 12, 12, 3.6), box(9, 4, 0, 12, 7, 2)],
  IconCrosshair: (t) => [G(ring(8, 8, 6, 0.6), 0, 1.2), ...[[-1, 0], [0, 1], [0, -1], [1, 0]].map(([a, b]) => { const k = 1.6 * t; return G(line([[8 + a * (4.4 - k), 8 + b * (4.4 - k)], [8 + a * (9.4 - k), 8 + b * (9.4 - k)]], 0.55), 1.2, 1.9); }), G(disc(8, 8, 1.1), 0, 2, HI)],
  IconLayoutOne: (t) => pane([[0, 0, 12, 16]], t),
  IconLayoutTwo: (t) => pane([[0, 8, 12, 16], [0, 0, 12, 8]], t),
  IconLayoutStack: (t) => pane([[0, 0, 6, 16], [6, 0, 12, 16]], t),
  IconLayoutFour: (t) => pane([[0, 8, 6, 16], [6, 8, 12, 16], [0, 0, 6, 8], [6, 0, 12, 8]], t),
  IconPlay: (t) => [W(cx([[3, 2.4], [3, 13.6], [12.6, 8]], 1.1), 0 + 2 * t, 2.4 + 2 * t, HI)],
  IconPause: (t) => [W(rect(9, 2, 12.4, 14, 1.1), 0, 2.4 + 2 * t, HI), W(rect(3, 2, 6.4, 14, 1.1), 0, 2.4 + 2 * t, HI)],

  // Lists and panels
  IconEye: (t) => eye(t),
  IconEyeOff: (t) => eye(t, true),
  IconLock: (t) => lock(t),
  IconUnlock: (t) => lock(t, true),
  IconLayers: (t) => [0, 1, 2].map((i) => box(0, 0, i * (3 + 1.2 * t), 11, 11, i * (3 + 1.2 * t) + 1.2, i === 2 ? HI : {})),
  IconTrash: (t) => [G(cx([[4.5, 4.5]], 3.6), 0, 9.4), ...[-1.6, 0.4, 2.4].map((a) => L([[7.2, 4.4 + a - 1.2, 2.4], [7.2, 4.4 + a - 1.2, 7.4]])), G(disc(4.5, 4.5, 4.5), 9.6 + 2.6 * t, 10.8 + 2.6 * t, HI), G(cx([[4.5, 3.6], [4.5, 5.4]], 0.7), 10.8 + 2.6 * t, 12 + 2.6 * t)],
  IconPencil: (t) => pencil(3, 1 + 1.6 * t, 0, 1.15, HI),
  IconPicture: (t) => [W(rect(0, 0, 15, 12), 0, 1.4), W([{ pts: [[1.8, 1.8], [5, 6.4], [8.4, 1.8]], r: 0.5 }, { pts: [[6, 1.8], [10.4, 5], [13.2, 1.8]], r: 0.5 }], 1.4, 2), W(disc(11, 8.6 + 0.8 * t, 1.4), 1.4, 2.2 + t, HI)],
  IconCopy: (t) => [box(0, 4.6 + 1.6 * t, 0, 9, 13.6 + 1.6 * t, 1.6), box(4.6, 0 - 1.6 * t, 2.6, 13.6, 9 - 1.6 * t, 4.2, HI)],
  IconSearch: (t) => { const k = 1.4 * t; return [W(line([[9.8 + k, 5.4 + k], [14 + k, 1.2 + k]], 1.1), 0, 2), W(ring(6.4 + k, 8.8 + k, 4.5, 0.85), 0, 2, HI)]; },
  IconRefresh: back(6, 335, 45, -1, W),
  IconReset: back(6, 205, 495, 1, W),
  IconMore: (t) => [2, 1, 0].map((i) => G(disc(i * 3.6, i * 3.6, 1.6), 0, 1.8 + (i === 1 ? 2.2 : 0.8) * t, i === 1 ? HI : {})),
  IconGrip: (t) => [2, 1, 0].flatMap((v) => [1, 0].map((u) => W(disc(3 + u * 5, 2 + v * 5, 1.35), 0, 1.4 + 1.6 * t, v === 1 ? HI : {}))),
  IconChevron: (t) => [caret(1.6 * t)],
  IconClose: (t) => [G(spin([...line([[1, 8], [15, 8]], 1.1), ...line([[8, 1], [8, 15]], 1.1)], 8, 8, 90 * t), 0, 2, HI)],
  IconGrid: (t) => [[0, 1], [1, 1], [0, 0], [1, 0]].map(([d, u], i) => box(d * 7, u * 7, 0, d * 7 + 5.6, u * 7 + 5.6, i === 0 ? 1.4 + 1.8 * t : 1.4, i ? {} : HI)),
  IconList: (t) => [0, 1, 2].flatMap((i) => [box(i * 5, 4.6, 0, i * 5 + 3, 15, 1.2 + (i ? 0 : 1.6 * t), { r: 0.7, hi: !i }), box(i * 5, 0, 0, i * 5 + 3, 3, 1.2 + (i ? 0 : 1.6 * t), { r: 0.7, hi: !i })]),
  IconPreset: (t) => [box(0, 0, 0, 12, 13, 1.2), ...[[3, 3 + 6 * t], [6.5, 8 - 5 * t], [10, 5 + 3 * t]].reverse().map(([u, k], i) => [L([[2, u, 1.2], [10, u, 1.2]], 'md'), G(rect(9 - k * 0.75, u - 1.1, 11 - k * 0.75, u + 1.1, 0.5), 1.2, 3, i === 1 ? HI : {})]).flat()],
};

// ---- drawing ----
const BOX = 48, COS = Math.SQRT1_2, CIRC = Array.from({ length: 28 }, (_, i) => [Math.cos(i / 28 * TAU), Math.sin(i / 28 * TAU)]);
const to = ([d, u, v]: P3): P2 => [(d + u) * COS, (d - u) * COS * 0.5 - v * Math.sqrt(0.75)];
const cap = (s: Part, p: Piece, z: number, inset = 0) => { const r = Math.max(0.02, p.r - inset); return p.pts.flatMap(([x, y]) => CIRC.map(([c, q]) => to(s.at!([x + r * c, y + r * q], z)))); };
const both = (s: Part, p: Piece) => [...cap(s, p, s.a!), ...cap(s, p, s.b!)];

/** The convex outline round points (from Hairline). */
function hull(input: P2[]): P2[] {
  const pts = input.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: P2[]) => {
    const o: P2[] = [], x = (a: P2, b: P2, c: P2) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    for (const p of list) { while (o.length > 1 && x(o[o.length - 2], o[o.length - 1], p) <= 0) o.pop(); o.push(p); }
    return o.slice(0, -1);
  };
  return [...half(pts), ...half(pts.reverse())];
}
const path = (pts: P2[]) => 'M' + pts.map(([x, y]) => `${+x.toFixed(2)} ${+y.toFixed(2)}`).join('L');

/** The scale and place that keep the whole movement inside the box. */
const fits = new Map<string, (p: P2) => P2>();
function fitOf(id: string) {
  let fit = fits.get(id);
  if (!fit) {
    const q = [0, 0.25, 0.5, 0.75, 1].flatMap((t) => ICONS[id](t)).flatMap((s) => (s.ln ?? s.body)?.map(to) ?? s.pieces!.flatMap((p) => both(s, p)));
    const xs = q.map((p) => p[0]), ys = q.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const k = Math.min(43 / (x1 - x0), 43 / (y1 - y0), 3.1);
    fits.set(id, fit = ([x, y]) => [BOX / 2 + (x - (x0 + x1) / 2) * k, BOX / 2 + (y - (y0 + y1) / 2) * k]);
  }
  return fit;
}

/** Icon `id` at `t`, as the inside of a 48 x 48 svg. Outlines only: inner lines are too fine at the size of a button. */
export function drawIcon(id: string, t: number) {
  const fit = fitOf(id); let out = '';
  for (const s of ICONS[id](t)) {
    if (s.ln) { if (s.cls !== 'lo') out += `<path class="l ${s.cls}" d="${path(s.ln.map((p) => fit(to(p))))}"/>`; continue; }
    const d = (s.body ? [s.body.map(to)] : s.pieces!.map((p) => both(s, p))).map((q) => path(hull(q.map(fit))) + 'Z').join('');
    out += `<path class="e${s.hi ? ' hi' : s.low ? ' lo' : ''}" d="${d}"/><path class="f" d="${d}"/>`;
  }
  return out;
}

// ---- movement: one spring for each icon that is moving (constants from Hairline) ----
const moving = new Map<SVGElement, { x: number; v: number; to: number }>();
let last = 0, hot: Element | null = null;
function step(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000), n = Math.max(1, Math.ceil(dt * 240)), h = dt / n; last = now;
  for (const [svg, s] of moving) {
    for (let i = 0; i < n; i++) { s.v += (100 * (s.to - s.x) - 18 * s.v) * h; s.x += s.v * h; }
    const done = Math.abs(s.to - s.x) < 0.002 && Math.abs(s.v) < 0.02;
    if (done) s.x = s.to;
    svg.innerHTML = drawIcon(svg.dataset.icon!, Math.max(0, s.x));
    if (!svg.isConnected || (done && !s.to)) moving.delete(svg); else if (done) s.v = 0;
  }
  if ([...moving.values()].some((s) => s.x !== s.to)) requestAnimationFrame(step); else last = 0;
}
function aim(at: Element | null, to: number) {
  for (const svg of at?.matches('svg') ? [at as SVGElement] : at?.querySelectorAll<SVGElement>('svg.hl') ?? []) {
    const s = moving.get(svg) ?? { x: 0, v: 0, to }; s.to = to; moving.set(svg, s);
  }
  if (moving.size && !last) { last = performance.now(); requestAnimationFrame(step); }
}
/** Icons answer the pointer over their button. One listener for the whole page, however many icons there are. */
export function wakeIcons() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const over = (e: Event) => {
    const at = e.type === 'pointerover' ? (e.target as Element).closest?.('button:enabled, summary, svg.hl') ?? null : null;
    if (at !== hot) { aim(hot, 0); hot = at; aim(at, 1); }
  };
  document.addEventListener('pointerover', over); document.documentElement.addEventListener('pointerleave', over);
}
