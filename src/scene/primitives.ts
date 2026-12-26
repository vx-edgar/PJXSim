// Geometry for the simple surface kinds, in metres, in the surface's local frame.
// Origin: walls / curved / column / box / dome / sphere sit on their base centre (y = 0 at the bottom); floor at y = 0.
import * as THREE from 'three';
import type { Surface } from '../model/types';
import { isStructure } from '../model/structures';
import { buildStructure } from './structures';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export function buildSurfaceGeometry(s: Surface): THREE.BufferGeometry {
  const g = shape(s);
  if (s.kind !== 'dome' && s.kind !== 'sphere' && s.kind !== 'column') return g;
  // three.js leaves a crack of 1e-16 where a round shape closes: light aimed exactly at it went through
  const a = g.attributes.position.array; for (let i = 0; i < a.length; i++) if (Math.abs(a[i]) < 1e-6) a[i] = 0;
  return g;
}
function shape(s: Surface): THREE.BufferGeometry {
  const p = s.params;
  switch (s.kind) {
    case 'wall': return s.holes ? wallWithHoles(p.width, p.height, s.holes) : new THREE.PlaneGeometry(p.width, p.height).translate(0, p.height / 2, 0);
    case 'door': return doorLeaf(p); // doorFrame() is the rest
    case 'screen': return new THREE.PlaneGeometry(p.width, p.height).translate(0, p.bottom + p.height / 2, 0); // the white area; screenFrame() is the rest
    case 'floor': return new THREE.PlaneGeometry(p.width, p.depth).rotateX(-Math.PI / 2);
    case 'box': return new THREE.BoxGeometry(p.width, p.height, p.depth).translate(0, p.height / 2, 0);
    case 'column': return new THREE.CylinderGeometry(p.radius, p.radius, p.height, 48).translate(0, p.height / 2, 0);
    case 'curved': {
      // Arc centred on the -Z axis seen from the origin, so it faces a viewer at the origin. Inside face only.
      const a = THREE.MathUtils.degToRad(p.angleDeg);
      const g = new THREE.CylinderGeometry(p.radius, p.radius, p.height, Math.max(8, Math.round(p.angleDeg / 2)), 1, true, Math.PI - a / 2, a);
      return flipInward(g).translate(0, p.height / 2, 0);
    }
    case 'dome': {
      // A slice is centred on -Z like the curved screen, so it opens towards +Z. A full dome keeps its seam (and content) where it always was.
      const deg = p.angleDeg ?? 360, a = THREE.MathUtils.degToRad(deg); // projects from before slicing have no angle
      return flipInward(new THREE.SphereGeometry(p.radius, Math.max(8, Math.round(deg / 360 * 64)), 32, deg >= 360 ? 0 : Math.PI * 1.5 - a / 2, a, 0, Math.PI / 2));
    }
    case 'sphere': return new THREE.SphereGeometry(p.radius, 64, 32).translate(0, p.radius, 0); // a ball seen from outside, resting on its base
    default: return isStructure(s.kind) ? buildStructure(s) : new THREE.BufferGeometry();
  }
}

// A wall as a grid of rectangles split at the edges of its openings, leaving the openings out. Same UVs as the whole wall.
function wallWithHoles(W: number, H: number, holes: number[][]) {
  const cuts = (list: number[]) => [...new Set(list)].sort((a, b) => a - b);
  const xs = cuts([-W / 2, W / 2, ...holes.flatMap((h) => [h[0], h[1]])]), ys = cuts([0, H, ...holes.flatMap((h) => [h[2], h[3]])]);
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (const y of ys) for (const x of xs) { pos.push(x, y, 0); uv.push(x / W + 0.5, y / H); }
  for (let j = 0; j + 1 < ys.length; j++) for (let i = 0; i + 1 < xs.length; i++) {
    const x = (xs[i] + xs[i + 1]) / 2, y = (ys[j] + ys[j + 1]) / 2, a = j * xs.length + i, b = a + xs.length;
    if (!holes.some((h) => x > h[0] && x < h[1] && y > h[2] && y < h[3])) idx.push(a, a + 1, b + 1, a, b + 1, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 2 ? 1 : 0)), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g.setIndex(idx);
}

// A door standing on its middle; width x height is the opening, frame included. The leaf turns about its hinge towards +Z.
const FRAME = 0.05, FRAME_DEPTH = 0.12, LEAF = 0.04;
const box = (x: number, y: number, z: number, cx: number, cy: number, cz = 0) => new THREE.BoxGeometry(x, y, z).translate(cx, cy, cz);
export function doorFrame({ width: W, height: H }: Record<string, number>): THREE.BufferGeometry {
  return mergeGeometries([box(FRAME, H, FRAME_DEPTH, -W / 2 + FRAME / 2, H / 2), box(FRAME, H, FRAME_DEPTH, W / 2 - FRAME / 2, H / 2), box(Math.max(0.05, W - 2 * FRAME), FRAME, FRAME_DEPTH, 0, H - FRAME / 2)]);
}
function doorLeaf(p: Record<string, number>) {
  const { width: W, height: H } = p;
  const lw = Math.max(0.05, W - 2 * FRAME), lh = Math.max(0.05, H - FRAME);
  const leaf = [box(lw, lh, LEAF, lw / 2, lh / 2), ...[1, -1].map((s) => box(0.12, 0.02, 0.02, lw - 0.11, Math.min(1.05, lh / 2), s * (LEAF / 2 + 0.03)))]; // the leaf and a handle on each side
  const g = mergeGeometries(leaf.map((x) => x.rotateY(-THREE.MathUtils.degToRad(p.angleDeg)).translate(-W / 2 + FRAME, 0, 0)));
  // the other hinge side, or opening the other way: half a turn, or a mirror (with the winding put back)
  if (p.hinge && p.swing) return g.rotateY(Math.PI);
  if (!p.hinge && !p.swing) return g;
  const k = p.hinge ? 0 : 2;
  for (const name of ['position', 'normal']) { const a = g.getAttribute(name); for (let i = 0; i < a.count; i++) a.setComponent(i, k, -a.getComponent(i, k)); }
  const ix = g.getIndex()!;
  for (let i = 0; i < ix.count; i += 3) { const t = ix.getX(i); ix.setX(i, ix.getX(i + 2)); ix.setX(i + 2, t); }
  return g;
}

// A motorized screen's black border and bottom bar, and its case on top.
export function screenFrame(p: Record<string, number>): THREE.BufferGeometry {
  const W = p.width + 2 * p.side, H = p.height + p.top + p.bottom, bar = 0.03;
  const flat = (w: number, h: number, x: number, y: number) => new THREE.BoxGeometry(w, h, 0.002).translate(x, y, 0);
  return mergeGeometries([
    ...(p.side ? [-1, 1].map((s) => flat(p.side, H, s * (W - p.side) / 2, H / 2)) : []),
    ...(p.bottom ? [flat(p.width, p.bottom, 0, p.bottom / 2)] : []), ...(p.top ? [flat(p.width, p.top, 0, H - p.top / 2)] : []),
    new THREE.BoxGeometry(W, bar, bar).translate(0, -bar / 2, 0),
    new THREE.BoxGeometry(p.caseLength, p.caseHeight, p.caseDepth).translate(0, H + p.caseHeight / 2, 0),
  ]);
}

// Turn an outward-facing shape inside out: reverse winding and normals.
function flipInward(g: THREE.BufferGeometry) {
  const idx = g.getIndex()!;
  for (let i = 0; i < idx.count; i += 3) { const t = idx.getX(i); idx.setX(i, idx.getX(i + 2)); idx.setX(i + 2, t); }
  const n = g.getAttribute('normal');
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  return g;
}
