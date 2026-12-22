// Real projector bodies and lenses: sizes from data-sheet drawings (metres), and where the beam starts.
// Plain maths, no three.js. The mesh is built from this in scene/projector-mesh.ts.
//
// Body frame: origin at the centre of the case (feet not included), x right and y up seen from behind,
// the lens points along -Z. Beam frame: origin at the beam start (the lens nodal point), beam along -Z,
// which is the projector's own frame in the scene (position, pan, tilt, roll).
import type { Vec3, Hardware, BodyShape, LensShape, LensFit, Outline } from './types';
import { toRad, add, dot, length, normalize, scale, sub } from '../core/vec';
import { basis, type Pose } from './projector';

// A rectangle w × h centred on 0 with its corners cut: cuts = [top-left, top-right, bottom-right, bottom-left].
// The outline runs counter-clockwise. Corners are chamfered, or rounded when `round` is set.
export function cutRect(w: number, h: number, cuts: number[] = [], round = false): Outline {
  const x0 = -w / 2, x1 = w / 2, y0 = -h / 2, y1 = h / 2;
  const c = (i: number) => Math.max(0, Math.min(cuts[i] ?? 0, w / 2, h / 2));
  const out: Outline = [];
  // corner at (cx, cy), coming from direction a and leaving towards b (unit steps along the edges)
  const corner = (cx: number, cy: number, r: number, inX: number, inY: number, outX: number, outY: number) => {
    if (!(r > 0)) { out.push([cx, cy]); return; }
    if (!round) { out.push([cx - inX * r, cy - inY * r], [cx + outX * r, cy + outY * r]); return; }
    const ox = cx - inX * r + outX * r, oy = cy - inY * r + outY * r; // arc centre
    const a0 = Math.atan2(cy - inY * r - oy, cx - inX * r - ox), a1 = Math.atan2(cy + outY * r - oy, cx + outX * r - ox);
    let d = a1 - a0; if (d < 0) d += 2 * Math.PI;
    for (let i = 0; i <= 6; i++) out.push([ox + r * Math.cos(a0 + (d * i) / 6), oy + r * Math.sin(a0 + (d * i) / 6)]);
  };
  corner(x0, y0, c(3), 0, -1, 1, 0); // bottom-left: arrive going down, leave going right
  corner(x1, y0, c(2), 1, 0, 0, 1);
  corner(x1, y1, c(1), 0, 1, -1, 0);
  corner(x0, y1, c(0), -1, 0, 0, -1);
  return out;
}

// The three outlines of the case. front: x right, y up. side: seen from the right, x = towards the back (z), y up.
// top: x right, y = towards the back (z). Drawn outlines (from the PDF) win over the box with cuts.
export function bodyOutlines(b: BodyShape) {
  return {
    front: b.front ?? cutRect(b.width, b.height, b.frontCuts, b.round),
    side: b.side ?? cutRect(b.depth, b.height, b.sideCuts, b.round),
    top: b.top ?? cutRect(b.width, b.depth, b.topCuts, b.round),
  };
}

// The lens axis where it leaves the case front, in the body frame.
export const mountPoint = (b: BodyShape): Vec3 => [b.mountX, b.mountY - b.height / 2, -b.depth / 2];

// Front of the lens (its apex), in the body frame, before any turn: protrusion ahead of the case front.
export const lensFront = (b: BodyShape, f: LensFit): Vec3 => { const m = mountPoint(b); return [m[0], m[1], m[2] - f.protrusion]; };

// Which way the beam leaves, in the body frame. Turn: yaw positive to the left (like pan), pitch positive up.
export function beamDirection(f: LensFit): Vec3 {
  const yaw = toRad(f.turnYaw ?? 0), pitch = toRad(f.turnPitch ?? 0);
  return [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
}

// Beam start (nodal point) in the body frame. Straight lenses: on the axis, `nodal` behind the lens front
// (negative = ahead of it). Turned lenses: at `exit` when given, else at the lens front; then `nodal` back along the beam.
export function beamStart(b: BodyShape, f: LensFit): Vec3 {
  const p = f.exit ?? lensFront(b, f), d = beamDirection(f);
  return [p[0] - d[0] * f.nodal, p[1] - d[1] * f.nodal, p[2] - d[2] * f.nodal];
}

// Body frame -> beam frame as a 3×3 rotation (rows) and the beam start; apply with toBeam().
export function bodyToBeam(b: BodyShape, f: LensFit) {
  const d = beamDirection(f), s = beamStart(b, f);
  // beam frame axes, written in the body frame: forward = d, right keeps level (horizontal) unless the beam is vertical
  const fwd: Vec3 = [-d[0], -d[1], -d[2]]; // beam frame +Z points back along the beam
  let right: Vec3 = [fwd[2], 0, -fwd[0]];
  const rl = Math.hypot(right[0], right[2]);
  right = rl > 1e-6 ? [right[0] / rl, 0, right[2] / rl] : [1, 0, 0];
  const up: Vec3 = [fwd[1] * right[2] - fwd[2] * right[1], fwd[2] * right[0] - fwd[0] * right[2], fwd[0] * right[1] - fwd[1] * right[0]];
  return { rows: [right, up, fwd] as [Vec3, Vec3, Vec3], start: s };
}
export function toBeam(t: ReturnType<typeof bodyToBeam>, p: Vec3): Vec3 {
  const q: Vec3 = [p[0] - t.start[0], p[1] - t.start[1], p[2] - t.start[2]];
  return t.rows.map((r) => r[0] * q[0] + r[1] * q[1] + r[2] * q[2]) as Vec3;
}

// Where the case centre sits relative to the beam start, in the projector's frame: the projector's `body` offset.
export const caseOffset = (h: Hardware): Vec3 => toBeam(bodyToBeam(h.body, h.fit ?? NO_FIT), [0, 0, 0]);

export const NO_FIT: LensFit = { protrusion: 0, nodal: 0 };

// Throw distances are shown from the lens front (mirror surface on mirror lenses), as the makers' sheets measure L;
// the beam itself starts at the nodal point, this far behind it.
export const tipOffset = (p: { hardware?: Hardware }) => p.hardware?.fit?.nodal ?? 0;

// Throw distance along the beam (Edgar): from the lens front in the lens's own direction (its pan and tilt), to the
// screen in vertical line with the +. Vertical lens shift moves the + up or down that line, not the distance.
// p: the folded projector when there is a fold mirror. foot: where the line ends on the screen.
export function throwDistance(p: Pose & { position: Vec3; hardware?: Hardware }, hit: { point: Vec3; normal?: Vec3; distance: number }) {
  const at = (foot: Vec3) => ({ distance: length(sub(foot, p.position)) - tipOffset(p), foot });
  const to = sub(hit.point, p.position), f = basis(p).forward, run = Math.hypot(to[0], to[2]);
  if (!hit.normal) return at(hit.point);
  // as steep as the lens axis, turned towards the + (sideways lens shift)
  const k = run > 1e-6 ? Math.hypot(f[0], f[2]) * (f[0] * to[0] + f[2] * to[2] < 0 ? -1 : 1) / run : 0;
  const dir: Vec3 = run > 1e-6 ? [to[0] * k, f[1], to[2] * k] : f;
  const t = dot(to, hit.normal) / dot(dir, hit.normal);
  return at(t > 0 && Number.isFinite(t) ? add(p.position, scale(dir, t)) : hit.point); // the lens axis misses the screen: to the + itself
}

// Overall length of a lens from its rear block to its front.
export const lensLength = (l: LensShape) => (l.block?.[2] ?? 0) + l.barrel.reduce((s, [, len]) => s + len, 0);

// Nodal point from a throw formula L = a × diagonal + b (b in metres): the beam starts -b behind the point L is measured from.
export const nodalFromFormula = (b: number) => -b;
