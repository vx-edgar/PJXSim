// The look of the move / rotate / scale handles (Edgar, 2026-12-29): Fine line with a mouse, Solid on a tablet. three.js's TransformControls keeps doing the work:
// its drawn parts are swapped for ours, the invisible ones that feel the mouse are fitted to them.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';

type Axis = 'X' | 'Y' | 'Z';
type Mode = 'translate' | 'rotate' | 'scale';
export const AXIS_COLOUR: Record<Axis, string> = { X: '#ff5148', Y: '#4f8dff', Z: '#3ecf62' }; // data axes in the colours the person sees (Z up)
const HELD: Record<Axis, string> = { X: '#ff8a80', Y: '#93bcff', Z: '#86f0a0' }, INK = '#f2f2f3', EDGE = '#08080a', AMBER = '#d8b23a';
const AXES: Axis[] = ['X', 'Y', 'Z'];
// where each arrow points: the way that axis counts up for the person, and their Y is -Z in the data
const DIR: Record<Axis, THREE.Vector3> = { X: new THREE.Vector3(1, 0, 0), Y: new THREE.Vector3(0, 1, 0), Z: new THREE.Vector3(0, 0, -1) };
const PLANES = { XY: ['Z', 'X', 'Y'], YZ: ['X', 'Y', 'Z'], XZ: ['Y', 'X', 'Z'] } as const; // the axis it faces, and the two it moves along
const L = 0.0055, RING = 0.56, OUTER = 0.7, UP = new THREE.Vector3(0, 1, 0), FULL = 2 * Math.PI;
export const RINGS_BOTTOM = 0.187; // just under the outer ring, in heights of the view (three.js keeps the handles the same size on screen)

const at = (axis: Axis, d: number) => DIR[axis].clone().multiplyScalar(d);
const turnedTo = (geo: THREE.BufferGeometry, dir: THREE.Vector3) => geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir));
const seg = (a: THREE.Vector3, b: THREE.Vector3, r: number) => turnedTo(new THREE.CylinderGeometry(r, r, a.distanceTo(b), 10), b.clone().sub(a).normalize()).translate(...a.clone().add(b).multiplyScalar(0.5).toArray());
const ball = (p: THREE.Vector3, r: number) => new THREE.SphereGeometry(r, 12, 8).translate(p.x, p.y, p.z);
// three.js turns each ring so that its +Z side (the Z ring: +X) faces the camera: that half is drawn bright, the far one faint
function arc(axis: Axis, r: number, from: number, length: number) {
  const g = new THREE.TorusGeometry(RING, r, 10, 64, length).rotateZ(from);
  return axis === 'X' ? g.rotateY(-Math.PI / 2) : axis === 'Y' ? g.rotateX(Math.PI / 2).rotateY(-Math.PI / 2) : g;
}
// a cube with its sides in shades, so it reads as a cube without a light
function cube(size: number) {
  const g = new THREE.BoxGeometry(size, size, size), shade = [0.62, 0.62, 1, 0.5, 0.8, 0.8]; // +X -X +Y -Y +Z -Z
  return g.setAttribute('color', new THREE.Float32BufferAttribute(shade.flatMap((s) => new Array(12).fill(s)), 3));
}

// a diamond along +Y in one flat colour, reaching down and up from its waist
const gem = (r: number, down: number, up = down) => mergeGeometries([new THREE.ConeGeometry(r, up, 12).translate(0, up / 2, 0), new THREE.ConeGeometry(r, down, 12).rotateX(Math.PI).translate(0, -down / 2, 0)]);
const outline = (q: THREE.Vector3[], r: number) => mergeGeometries(q.flatMap((v, i) => [seg(v, q[(i + 1) % q.length], r), ball(v, r)]));
// the twelve edges of a cube
function frame(size: number, r: number) {
  const h = size / 2, end = (y: number) => outline([[-h, -h], [h, -h], [h, h], [-h, h]].map(([x, z]) => new THREE.Vector3(x, y, z)), r);
  return mergeGeometries([end(-h), end(h), ...[[-h, -h], [h, -h], [h, h], [-h, h]].map(([x, z]) => seg(new THREE.Vector3(x, -h, z), new THREE.Vector3(x, h, z), r))]);
}
// the middle of the half ring that faces the camera
function onRing(axis: Axis, g: THREE.BufferGeometry) {
  g.translate(RING, 0, 0);
  return axis === 'X' ? g.rotateY(-Math.PI / 2) : axis === 'Y' ? g.rotateX(Math.PI / 2).rotateY(-Math.PI / 2) : g;
}

type Paint = THREE.MeshBasicMaterial | THREE.MeshMatcapMaterial;
const paint = (color: string, opacity = 1, more: THREE.MeshBasicMaterialParameters = {}) =>
  new THREE.MeshBasicMaterial({ color, opacity, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false, ...more });

// ---- Solid: shaded pieces without a light of their own, from the picture of a lit ball ----
function litBall() {
  const N = 64, px = new Uint8Array(N * N * 4);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { // brightest up and left, darker towards the lower right edge
    const d = Math.hypot((i / N) * 2 - 0.75, (j / N) * 2 - 1.42) / 1.05, v = 255 * (1 - 0.55 * Math.min(1, Math.max(0, d - 0.3)) ** 1.2), k = (j * N + i) * 4;
    px[k] = px[k + 1] = px[k + 2] = v; px[k + 3] = 255;
  }
  const map = new THREE.DataTexture(px, N, N);
  map.colorSpace = THREE.SRGBColorSpace; map.magFilter = map.minFilter = THREE.LinearFilter; map.needsUpdate = true;
  return map;
}
function rounded(x: number, y: number, z: number, r: number) {
  const s = new THREE.Shape(), a = x / 2 - r, b = y / 2 - r;
  s.absarc(a, b, r / 2, 0, Math.PI / 2); s.absarc(-a, b, r / 2, Math.PI / 2, Math.PI); s.absarc(-a, -b, r / 2, Math.PI, 1.5 * Math.PI); s.absarc(a, -b, r / 2, 1.5 * Math.PI, FULL); s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: z - 2 * r, bevelEnabled: true, bevelSize: r / 2, bevelThickness: r, bevelSegments: 4, curveSegments: 6 }).translate(0, 0, r - z / 2);
}
const lathe = (points: number[][]) => new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), 32);

export function dressHandles(handles: TransformControls, solid: boolean) {
  const look = (handles as any)._gizmo as THREE.Object3D & Record<'gizmo' | 'picker' | 'helper', Record<Mode, THREE.Object3D>>;
  handles.setSize(1);
  for (const mode of ['translate', 'rotate', 'scale'] as const) look.gizmo[mode].clear();
  for (const o of [...look.helper.translate.children]) if (/START|END|DELTA/.test(o.name)) o.removeFromParent(); // the trail below takes their place

  let order = 1000;
  function put(mode: Mode, name: string, geo: THREE.BufferGeometry, mat: Paint, o: { middle?: THREE.Vector3; held?: string; heldOpacity?: number; faces?: boolean; under?: boolean } = {}) {
    const m = new THREE.Mesh(geo, mat);
    m.name = name; m.renderOrder = o.under ? 900 : order++; m.frustumCulled = false;
    m.userData = { color: new THREE.Color(mat.color), held: new THREE.Color(o.held ?? HELD[name as Axis] ?? mat.color), opacity: mat.opacity, heldOpacity: o.heldOpacity ?? mat.opacity, faces: o.faces, middle: o.middle };
    look.gizmo[mode].add(m);
  }
  // a line with a dark edge under it, so it reads on a bright picture too
  function line(mode: Mode, name: string, make: (extra: number) => THREE.BufferGeometry, color: string, o: { held?: string; opacity?: number; faces?: boolean; shaded?: boolean } = {}) {
    put(mode, name, make(0.007), paint(EDGE, 0.5 * (o.opacity ?? 1)), { ...o, held: EDGE, under: true });
    put(mode, name, make(0), paint(color, o.opacity, { vertexColors: !!o.shaded }), { ...o, heldOpacity: 1 });
  }

  function fineLine() {
    const B = (globalThis as any).__moveLook === 'b', T = 0.0028, thin = (e: number) => T + e * 0.4, small = (e: number) => e * 0.5;
    for (const n of AXES) {
      const c = AXIS_COLOUR[n], side = DIR[n === 'Y' ? 'X' : 'Y'], out = (g: THREE.BufferGeometry, d: number) => turnedTo(g, DIR[n]).translate(...at(n, d).toArray());
      const mark = (d: number, w: number, e: number) => seg(at(n, d).addScaledVector(side, -w), at(n, d).addScaledVector(side, w), thin(e));
      // marks along the line, like a rule
      line('translate', n, (e) => mergeGeometries([seg(at(n, 0.045), at(n, B ? 0.7 : 0.6), thin(e)), ...[0.15, 0.25, 0.35, 0.45, 0.55].filter((d) => !B || d !== 0.45).map((d) => mark(d, 0.011, e))]), c);
      if (B) line('translate', n, (e) => out(gem(0.02 + small(e), 0.042 + e), 0.45), c);
      line('translate', n, (e) => out(B ? new THREE.ConeGeometry(0.013 + small(e), 0.065 + e, 12) : gem(0.021 + small(e), 0.03 + small(e), 0.075 + e), B ? 0.72 : 0.64), c);
      line('scale', n, (e) => seg(at(n, 0.05), at(n, 0.635), thin(e)), c);
      line('scale', n, (e) => frame(0.055, thin(e)).translate(...at(n, 0.6625).toArray()), c);
      line('rotate', n, (e) => arc(n, thin(e), -Math.PI / 2, Math.PI), c);
      line('rotate', n, (e) => onRing(n, gem(0.02 + small(e), 0.048 + e)), c);
    }
    // two axes at once: an open corner square lying in its plane
    for (const [name, [n, a, b]] of Object.entries(PLANES)) {
      const p = (x: number, y: number) => at(a, x).add(at(b, y)), q = [p(0.2, 0.2), p(0.3, 0.2), p(0.3, 0.3), p(0.2, 0.3)];
      put('translate', name, new THREE.BufferGeometry().setFromPoints([q[0], q[1], q[2], q[0], q[2], q[3]]), paint(AXIS_COLOUR[n], 0.12, { side: THREE.DoubleSide }), { held: HELD[n], heldOpacity: 0.4 });
      line('translate', name, (e) => outline(q, thin(e)), AXIS_COLOUR[n], { held: HELD[n] });
    }
    // the middle: a crosshair in a circle or a square
    const cross = (r: number) => [0, 1, 2, 3].map((k) => seg(new THREE.Vector3(0.022, 0, 0), new THREE.Vector3(0.05, 0, 0), r).rotateZ(k * Math.PI / 2));
    line('translate', 'XYZ', (e) => mergeGeometries([new THREE.TorusGeometry(0.036, thin(e), 10, 48), ...cross(thin(e))]), INK, { faces: true });
    const s = 0.032, square = [[-s, -s], [s, -s], [s, s], [-s, s]].map(([x, y]) => new THREE.Vector3(x, y, 0));
    line('scale', 'XYZ', (e) => mergeGeometries([outline(square, thin(e)), ...cross(thin(e))]), INK, { faces: true });
    put('rotate', 'rim', new THREE.TorusGeometry(RING, T * 0.9, 10, 128), paint('#a9abb2', 0.6), { faces: true, under: true });
    // the ring that turns in the view: a mark each 5 degrees, longer each 15, a triangle each 90
    line('rotate', 'E', (e) => mergeGeometries([new THREE.TorusGeometry(OUTER, thin(e), 10, 128),
      ...Array.from({ length: 72 }, (_, k) => seg(new THREE.Vector3(OUTER, 0, 0), new THREE.Vector3(OUTER - (k % 3 ? 0.012 : 0.024), 0, 0), T * 0.7 + e * 0.2).rotateZ(k * Math.PI / 36)),
      ...[0, 1, 2, 3].map((k) => new THREE.ConeGeometry(0.012 + small(e), 0.045 + small(e), 12).rotateX(Math.PI).translate(0, OUTER - 0.024, 0).rotateZ(k * Math.PI / 2))]), AMBER, { held: '#ffe08a', opacity: 0.65, faces: true });
    put('rotate', 'XYZE', new THREE.CircleGeometry(0.25, 48), paint(INK, 0), { heldOpacity: 0.14, faces: true }); // turning freely: shows only under the mouse
  }
  // Every piece bulges outwards, so drawing the far ones first is enough and the scene's depth can stay as it is.
  function solidLook() {
    const matcap = litBall(), piece = (mode: Mode, name: string, geo: THREE.BufferGeometry, color: string, held?: string) => {
      geo.computeBoundingBox();
      put(mode, name, geo, new THREE.MeshMatcapMaterial({ matcap, color, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false }), { held, middle: geo.boundingBox!.getCenter(new THREE.Vector3()) });
    };
    for (const n of AXES) {
      const c = AXIS_COLOUR[n], out = (g: THREE.BufferGeometry) => turnedTo(g, DIR[n]);
      piece('translate', n, out(lathe([[0, 0.13], [0.02, 0.13], [0.02, 0.5], [0, 0.5]])), c);
      piece('translate', n, out(lathe([[0, 0.5], [0.072, 0.5], [0.08, 0.507], [0.08, 0.518], [0.012, 0.705], [0.006, 0.712], [0, 0.714]])), c);
      piece('scale', n, out(lathe([[0, 0.13], [0.02, 0.13], [0.02, 0.54], [0, 0.54]])), c);
      piece('scale', n, rounded(0.135, 0.135, 0.135, 0.022).translate(...at(n, 0.6).toArray()), c);
      piece('rotate', n, arc(n, 0.024, -Math.PI / 2, Math.PI), c);
    }
    for (const [name, [n, a, b]] of Object.entries(PLANES))
      piece('translate', name, rounded(0.13, 0.13, 0.024, 0.011).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), DIR[n])).translate(...at(a, 0.26).add(at(b, 0.26)).toArray()), AXIS_COLOUR[n], HELD[n]);
    piece('translate', 'XYZ', new THREE.SphereGeometry(0.075, 32, 20), '#e4e4e7', '#ffffff');
    piece('scale', 'XYZ', rounded(0.13, 0.13, 0.13, 0.022), '#e4e4e7', '#ffffff');
    piece('rotate', 'XYZE', new THREE.SphereGeometry(0.09, 32, 20), '#9a9ca3', '#ffffff');
    put('rotate', 'E', new THREE.TorusGeometry(OUTER, 0.011, 12, 128), paint('#d7d8dc'), { held: '#ffffff', faces: true });
  }
  if (solid) solidLook(); else fineLine();

  // what feels the mouse: only where something is drawn (three.js also has arms on the other side)
  for (const mode of ['translate', 'scale'] as const) for (const o of [...look.picker[mode].children] as THREE.Mesh[]) {
    const n = o.name as Axis, g = o.geometry;
    if (AXES.includes(n)) { g.computeBoundingBox(); if (g.boundingBox!.getCenter(new THREE.Vector3()).dot(DIR[n]) < 0) o.removeFromParent(); else g.scale(1.27, 1.27, 1.27); }
    else if (o.name === 'XYZ') g.scale(0.85, 0.85, 0.85);
    else if (mode === 'scale') o.removeFromParent(); // scaling: one axis, or all from the middle
    else { const [, a, b] = PLANES[o.name as keyof typeof PLANES]; if (o.name.includes('Z')) g.translate(0, 0, -0.3); g.translate(...at(a, 0.11).add(at(b, 0.11)).toArray()); }
  }
  for (const o of look.picker.rotate.children as THREE.Mesh[]) { const k = o.name === 'E' ? OUTER / 0.75 : o.name === 'XYZE' ? 1 : RING / 0.5; o.geometry.scale(k, k, k); }

  // ---- while dragging: a dotted trail from where it was, and a dial with a mark each 15 degrees ----
  const D = solid ? 0.009 : 0.0028, halo = solid ? 0.007 : 0.0028, W = solid ? 0.006 : 0.0035, extra = (geo: THREE.BufferGeometry, mat: THREE.MeshBasicMaterial, i: number) => { const m = new THREE.Mesh(geo, mat); m.renderOrder = 910 + i; m.frustumCulled = false; return m; };
  const dash = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255, 255, 255, 255, 0]), 1, 2);
  dash.wrapT = THREE.RepeatWrapping; dash.needsUpdate = true;
  const trail = new THREE.Group(), dots = extra(new THREE.CylinderGeometry(W, W, 1, 10, 1, true).translate(0, 0.5, 0), paint(INK, 0.95, { map: dash }), 1), from = extra(new THREE.TorusGeometry(0.036, solid ? 0.007 : W, 10, 40), paint(INK), 2);
  trail.add(dots, from);

  const dial = new THREE.Group(), hand = new THREE.Group(), lit = paint(INK), edge = paint(EDGE, 0.5), fill = paint(INK, solid ? 0.34 : 0.28, { side: THREE.DoubleSide }), O = new THREE.Vector3();
  const on = (r: number, a = 0) => new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0);
  const STEPS = 48, wedge = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(STEPS * 9), 3));
  dial.add(extra(wedge, fill, 0));
  for (const [e, mat, i] of [[halo, edge, 1], [0, lit, 2]] as const) {
    const marks = Array.from({ length: 24 }, (_, k) => seg(on(RING + 0.02, k * Math.PI / 12), on(RING + (k % 6 ? 0.05 : 0.085), k * Math.PI / 12), D * 0.8 + e));
    dial.add(extra(mergeGeometries([new THREE.TorusGeometry(RING, D + e, 10, 128), seg(O, on(RING), D + e), ...marks]), mat, i));
    hand.add(extra(mergeGeometries([seg(O, on(RING + 0.1), D + e), solid ? ball(on(RING + 0.1), 0.03 + e) : gem(0.02 + e, 0.042 + e).rotateZ(-Math.PI / 2).translate(RING + 0.1, 0, 0)]), mat, i + 2));
  }
  dial.add(hand); look.add(trail, dial);

  const n = new THREE.Vector3(), x = new THREE.Vector3(), y = new THREE.Vector3(), basis = new THREE.Matrix4();
  function drawTrail(c: any, size: number) {
    n.copy(c.worldPosition).sub(c.worldPositionStart);
    const long = n.length() / size;
    if (!(trail.visible = c.dragging && c.mode === 'translate' && long > 0.05)) return;
    trail.position.copy(c.worldPositionStart); trail.scale.setScalar(size);
    dots.quaternion.setFromUnitVectors(UP, n.normalize()); dots.scale.y = long; dash.repeat.y = long / 0.05;
    from.quaternion.copy(c.camera.quaternion);
  }
  function drawDial(c: any, size: number) {
    if (!(dial.visible = c.dragging && c.mode === 'rotate' && AXES.includes(c.axis))) return;
    const axis = c.axis as Axis;
    n.set(+(axis === 'X'), +(axis === 'Y'), +(axis === 'Z'));
    const still = c.object.quaternion.angleTo(c._quaternionStart) < 1e-6 && Math.abs(c.rotationAngle) < FULL - 0.01; // just pressed: rotationAngle is still the last drag's
    const turn = still ? 0 : (c.rotationAngle * (Math.sign(c.rotationAxis.dot(n)) || 1)) % FULL;
    if (c.space === 'local') n.applyQuaternion(c._quaternionStart);
    x.copy(c.pointStart).addScaledVector(n, -c.pointStart.dot(n)); // from where it was taken
    if (x.lengthSq() < 1e-12) x.copy(c.camera.up).cross(n);
    x.normalize(); y.crossVectors(n, x);
    dial.quaternion.setFromRotationMatrix(basis.makeBasis(x, y, n)); dial.position.copy(c.worldPosition); dial.scale.setScalar(size);
    hand.rotation.z = turn;
    const p = wedge.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < STEPS; i++) { const a = on(RING, turn * i / STEPS), b = on(RING, turn * (i + 1) / STEPS); p.setXYZ(i * 3 + 1, a.x, a.y, 0); p.setXYZ(i * 3 + 2, b.x, b.y, 0); }
    p.needsUpdate = true;
    lit.color.set(HELD[axis]); fill.color.set(AXIS_COLOUR[axis]);
  }

  // after three.js has placed the parts: ours are coloured here (the held one lighter, the others faint while dragging)
  const place = look.updateMatrixWorld.bind(look);
  look.updateMatrixWorld = (force) => {
    place(force);
    const c = handles as any, axis: string | null = c.axis, parts = look.gizmo[c.mode as Mode].children as THREE.Mesh<THREE.BufferGeometry, Paint>[];
    const size = parts.find((m) => m.name === 'XYZ' || m.name === 'E')?.scale.x ?? 1; // an arrow that points at the camera is shrunk to nothing, these never are
    drawTrail(c, size); drawDial(c, size);
    for (const m of parts) {
      const u = m.userData, held = !!axis && (m.name === axis || (axis.length === 2 && axis.includes(m.name)));
      m.material.color.copy(held ? u.held : u.color);
      m.material.opacity = held ? u.heldOpacity : u.opacity * (c.dragging ? 0.32 : 1);
      if (held && dial.visible) m.visible = false; // the dial has its ring
      if (u.faces) m.quaternion.copy(c.camera.quaternion);
      if (u.middle) m.renderOrder = 1000 + n.copy(u.middle).applyQuaternion(m.quaternion).dot(c.eye); // near ones last
    }
    look.children.forEach((o) => o.updateMatrixWorld(true));
  };
}
