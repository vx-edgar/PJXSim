// Helper objects drawn in the view: projector bodies with beam outlines, seats, measurement lines.
// All on HELPER_LAYER, so they never cast shadows or get analysed.
import { PICKED } from './outline';
import { throwDistance } from '../model/hardware';
import * as THREE from 'three';
import type { CalCamera, Measurement, Plate, Projector, Seat, Vec3 } from '../model/types';
import { beamOnPlate, onPlate } from '../model/fold';
import { basis } from '../model/projector';
import { stackOffsets } from '../model/stack';
import { add, scale } from '../core/vec';
import { cornersAt } from '../model/frustum';
import { HELPER_LAYER, BODY_LAYER, bodies } from '../analysis/shadowmaps';
import { closestOnLine, colorOf, measureText } from './measure-math';
import { arcPoint } from './auto-dimensions';
import { showBeams, beamInfo, measureSize, GUIDE_COLOR, proxyBodies, structureWire, splitView, type PaneLook } from '../core/view-prefs';
import { fmtDiag, fmtLen } from '../core/length';
import { luxAt, pixelSizeAt } from '../model/photometry';
import { meshesIn } from '../library/meshes';
import { cornerIds, hardwareGeometry, shadedMaterial } from './projector-mesh';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const onHelperLayer = (o: THREE.Object3D) => { o.traverse((c) => c.layers.set(HELPER_LAYER)); return o; };

export function createProjectorGizmo(p: Projector) {
  const group = new THREE.Group();
  const body = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.34), new THREE.MeshBasicMaterial({ color: p.bodyColor ?? p.color }));
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 20).rotateX(Math.PI / 2).translate(0, 0, -0.19), new THREE.MeshBasicMaterial({ color: 0x111111 }));
  body.add(box, lens);
  body.userData.pickId = p.id;
  const solid = new THREE.Mesh(box.geometry, new THREE.MeshBasicMaterial({ color: 0x33363b })); // the case as other lenses see it: it casts shadows, and shows dimly behind frosted glass (frost.ts)
  body.add(solid); bodies.set(p.id, solid);
  const lines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: p.color, transparent: true, opacity: 0.85 }));
  lines.geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(32 * 3), 3)); // 16 with a fold mirror
  // the throw: a line from the lens to the "+" where the image centre lands, with its length
  const centre = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineDashedMaterial({ color: 0xffd166, dashSize: 0.15, gapSize: 0.1, depthTest: false }));
  centre.renderOrder = 9;
  darkEdge(lines); darkEdge(centre);
  group.add(body, lines, centre);
  const edges = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.5 }));
  edges.raycast = () => {}; // outline only; an empty geometry's sphere (radius -1) passes the ray test and crashes Line.raycast near the lens
  body.add(edges);
  group.userData = { body, lines, box, centre, lens, solid, edges, plain: { box: box.geometry, lens: lens.geometry, material: box.material, lensMaterial: lens.material } };
  onHelperLayer(group); solid.layers.set(BODY_LAYER);
  return group;
}

// f: the folded projector when p has a fold mirror (model/fold.ts): the beam runs lens → plate → surfaces.
export function updateProjectorGizmo(g: THREE.Group, p: Projector, depth: number, selected: boolean, atLimit = false, hit: { point: Vec3; normal?: Vec3; distance: number } | null = null, efficiency = 1, f: Projector = p, sizeEnd = false) {
  const { body, lines, box, centre } = g.userData;
  setHardware(g, p);
  setStack(g, p);
  body.rotation.set(p.tilt, p.pan, p.roll, 'YXZ');
  body.position.fromArray(p.body ?? [0, 0, 0]).applyEuler(body.rotation).add(new THREE.Vector3(...p.position)); // the beam starts at position (the nodal point)
  box.material.color.set(p.bodyColor ?? p.color);
  box.material.wireframe = g.userData.lens.material.wireframe = structureWire.value; // X-ray in the view bar: bodies too
  // grey whatever the projector colour (Edgar), more prominent when selected, each with a dark edge (darkEdge); orange: a library lens at its zoom limit
  lines.material.color.set(atLimit && selected ? '#ff9f43' : selected ? '#ffffff' : '#d6d6d6');
  lines.material.opacity = selected ? 0.95 : 0.6;
  const c = cornersAt(f, depth), pts: number[] = [];
  const pl = f.fold, on = pl ? beamOnPlate(p, pl) : null;
  const at = (h: { s: number; t: number } | null) => (h ? add(pl!.c, add(scale(pl!.u, h.s), scale(pl!.v, h.t))) : pl!.c);
  if (pl && on) { // lens → plate, plate → image, the image's edge, the plate's edge
    const q = on.corners.map(at), e = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([a, b]) => add(pl.c, add(scale(pl.u, a), scale(pl.v, b))));
    for (let i = 0; i < 4; i++) pts.push(...p.position, ...q[i], ...q[i], ...c[i], ...c[i], ...c[(i + 1) % 4], ...e[i], ...e[(i + 1) % 4]);
  } else for (let i = 0; i < 4; i++) pts.push(...p.position, ...c[i], ...c[i], ...c[(i + 1) % 4]);
  lines.geometry.attributes.position.array.set(pts);
  lines.geometry.setDrawRange(0, pts.length / 3);
  lines.geometry.attributes.position.needsUpdate = true;
  lines.geometry.computeBoundingSphere();
  g.userData.beam = selected || undefined;
  lines.visible = selected || showBeams.value;
  plateMesh(g, pl, !!on?.ok);
  centre.visible = selected && !!hit;
  if (centre.visible) {
    // along the beam, ending in vertical line with the + (Edgar); shortcut: a folded beam still draws lens → mirror → +
    const mid = pl ? [at(onPlate(pl, p.position, add(p.position, basis(p).forward)))] : [];
    const end = pl ? hit!.point : throwDistance(p, hit!).foot;
    centre.geometry.setFromPoints([p.position, ...mid, end].map((v) => new THREE.Vector3(...v))); centre.computeLineDistances();
  }
  beamTags(g, f, c, selected, hit, efficiency, p.position, sizeEnd);
}

// The fold mirror's plate: glass blue, red where the beam runs past its edge.
function plateMesh(g: THREE.Group, pl: Plate | undefined, ok: boolean) {
  let m: THREE.Mesh | undefined = g.userData.plate;
  if (!pl) { if (m) m.visible = false; return; }
  if (!m) {
    m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false }));
    m.userData.pickId = g.userData.body.userData.pickId;
    g.add(onHelperLayer(m)); g.userData.plate = m;
  }
  const u = new THREE.Vector3(...pl.u), v = new THREE.Vector3(...pl.v);
  m.matrixAutoUpdate = false;
  m.matrix.makeBasis(u, v, new THREE.Vector3(...pl.n).normalize()).setPosition(...pl.c);
  (m.material as THREE.MeshBasicMaterial).color.set(ok ? 0x7fb7e6 : 0xff3030);
  m.visible = true;
}

// The other cases of a stack: copies hung on the first case's parts, so hiding, wireframe and shadows treat them as one.
function setStack(g: THREE.Group, p: Projector) {
  const off = stackOffsets(p).slice(1);
  for (const k of ['box', 'lens', 'solid', 'edges']) {
    const m: THREE.Mesh = g.userData[k];
    while (m.children.length > off.length) m.remove(m.children[m.children.length - 1]);
    while (m.children.length < off.length) {
      const c = k === 'edges' ? new THREE.LineSegments(m.geometry, m.material) : new THREE.Mesh(m.geometry, m.material);
      if (k === 'edges') c.raycast = () => {};
      c.layers.mask = m.layers.mask; m.add(c);
    }
    off.forEach((o, i) => { const c = m.children[i] as THREE.Mesh; c.geometry = m.geometry; c.material = m.material; c.position.fromArray(o); });
  }
}

// The real body and lens when the projector has them (library hardware), else the plain stand-in box.
function setHardware(g: THREE.Group, p: Projector) {
  const proxy = proxyBodies.value && !splitView.value && !!p.hardware; // split view swaps the shapes view by view (paintGizmo)
  const key = p.hardware ? (proxy ? 'proxy' : '') + meshesIn.peek() + JSON.stringify(p.hardware) : '';
  if (g.userData.hwKey === key) return;
  g.userData.hwKey = key;
  const { box, lens, solid, edges, plain } = g.userData;
  if (box.material !== plain.material) { box.material.dispose(); lens.material.dispose(); }
  if (!g.userData.hwShared) edges.geometry.dispose();
  g.userData.hwShared = !!p.hardware; // library shapes are shared by every projector that has them: never freed here
  g.userData.full = null; edges.visible = true;
  if (!p.hardware) {
    box.geometry = plain.box; lens.geometry = plain.lens; box.material = plain.material; lens.material = plain.lensMaterial; solid.geometry = plain.box;
    edges.geometry = new THREE.BufferGeometry();
    return;
  }
  const real = hardwareGeometry(p.hardware), hw = proxy ? proxyGeometry(real) : real;
  box.geometry = hw.body; box.material = shadedMaterial(p.bodyColor ?? p.color);
  lens.geometry = hw.lens ?? new THREE.BufferGeometry();
  let sh = shapeCache.get(hw);
  if (!sh) shapeCache.set(hw, sh = { solid: mergeGeometries(hw.lens ? (hw.body.index && hw.lens.index ? [hw.body, hw.lens] : [hw.body, hw.lens].map((q) => (q.index ? q.toNonIndexed() : q))) : [hw.body]), // the case and lens cast shadows
    edges: p.hardware.body.mesh && !proxy ? creaseLines(hw.body, 35) : new THREE.EdgesGeometry(hw.body, 25) });
  solid.geometry = sh.solid; edges.geometry = sh.edges;
  lens.material = shadedMaterial(0x3a3a3a);
  if (!proxy) g.userData.full = { body: hw.body, lens: lens.geometry, quick: proxyGeometry(real) };
}

// Beams, plain bodies and wireframe as one view wants them. beam: true = always drawn (selected), false = never (dark by Solo).
export function paintGizmo(g: THREE.Group, look: PaneLook) {
  const { lines, beam, box, lens } = g.userData;
  lines.visible = beam ?? look.beams;
  if (!lens) return; // a calibration camera
  quickBody(g, look.proxy);
  for (const m of [box, lens]) if (m.material.wireframe !== look.wire) { m.material.wireframe = look.wire; m.material.needsUpdate = true; }
}

// While moving (Settings → Graphics): the plain shapes stand in for the real ones. Shadows keep the real case.
export function quickBody(g: THREE.Group, on: boolean) {
  const { box, lens, edges, full } = g.userData;
  if (!full || edges.visible === !on) return;
  edges.visible = !on;
  box.geometry = on ? full.quick.body : full.body;
  lens.geometry = on && full.quick.lens ? full.quick.lens : full.lens;
  for (const m of [box, lens]) for (const c of m.children) c.geometry = m.geometry; // a stack's other cases
}
const shapeCache = new WeakMap<object, { solid: THREE.BufferGeometry; edges: THREE.BufferGeometry }>();

// Proxy: a box the size of the real case and a cylinder filling the lens's bounds, so a library projector keeps its
// footprint and shadow but costs a few triangles to draw, pick and shadow-map instead of the maker's CAD.
const proxyCache = new WeakMap<object, { body: THREE.BufferGeometry; lens: THREE.BufferGeometry | null }>();
export function proxyGeometry(hw: { body: THREE.BufferGeometry; lens: THREE.BufferGeometry | null }) {
  let g = proxyCache.get(hw);
  if (g) return g;
  const fit = (geo: THREE.BufferGeometry, shape: THREE.BufferGeometry) => {
    geo.computeBoundingBox();
    const b = geo.boundingBox!, size = b.getSize(new THREE.Vector3()).max(new THREE.Vector3(1e-3, 1e-3, 1e-3)), c = b.getCenter(new THREE.Vector3());
    return shape.scale(size.x, size.y, size.z).translate(c.x, c.y, c.z);
  };
  g = { body: fit(hw.body, new THREE.BoxGeometry(1, 1, 1)), lens: hw.lens && fit(hw.lens, new THREE.CylinderGeometry(0.5, 0.5, 1, 24).rotateX(Math.PI / 2)) };
  proxyCache.set(hw, g);
  return g;
}

// Lines where two faces meet at more than `deg` degrees. Unlike EdgesGeometry, an edge only one face uses draws no line:
// a maker's CAD has hairline seams (faces meeting a hair apart) that would otherwise show as stray dashes.
export function creaseLines(geo: THREE.BufferGeometry, deg: number) {
  const g = geo.index ? geo.toNonIndexed() : geo, p = g.getAttribute('position').array, corners = p.length / 3, id = cornerIds(p);
  const seen = new Map<number, number>(), N = new Float32Array(corners), out: number[] = [], cos = Math.cos((deg * Math.PI) / 180); // N: a direction a face
  for (let t = 0; t < corners; t += 3) {
    const i = t * 3, ux = p[i + 3] - p[i], uy = p[i + 4] - p[i + 1], uz = p[i + 5] - p[i + 2], vx = p[i + 6] - p[i], vy = p[i + 7] - p[i + 1], vz = p[i + 8] - p[i + 2], wx = vx - ux, wy = vy - uy, wz = vz - uz;
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.sqrt(x * x + y * y + z * z);
    // under 0.1 mm wide: too thin to face anywhere for sure, so it makes no crease (its direction stays 0)
    const thin = l < 1e-4 * Math.sqrt(Math.max(ux * ux + uy * uy + uz * uz, vx * vx + vy * vy + vz * vz, wx * wx + wy * wy + wz * wz));
    if (!thin && l) { N[t] = x / l; N[t + 1] = y / l; N[t + 2] = z / l; }
    for (let j = 0; j < 3; j++) {
      const a = t + j, b = t + (j + 1) % 3, e = Math.min(id[a], id[b]) * corners + Math.max(id[a], id[b]), o = seen.get(e);
      if (o === undefined) { seen.set(e, t); continue; }
      if ((!thin && l) && (N[o] || N[o + 1] || N[o + 2]) && Math.abs(N[o] * N[t] + N[o + 1] * N[t + 1] + N[o + 2] * N[t + 2]) < cos) // abs: a face wound the other way is no crease
        out.push(p[a * 3], p[a * 3 + 1], p[a * 3 + 2], p[b * 3], p[b * 3 + 1], p[b * 3 + 2]);
    }
  }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
}

// Selected projector: image width on the top edge, height on the left edge, throw ratio at the top-left corner, diagonal in inches at the top-right one,
// amber (sizeEnd) at the end of the zoom or at the maker's smallest or largest image (Edgar).
// And the distance from the lens to the "+" (image centre), halfway along the dashed line; under the "+", this projector's
// lux (an estimate) and pixel size there, on two lines (Edgar).
function beamTags(g: THREE.Group, p: Projector, c: number[][], selected: boolean, hit: { point: Vec3; normal?: Vec3; distance: number } | null, efficiency: number, lens: Vec3 = p.position, sizeEnd = false) {
  const V = (i: number) => new THREE.Vector3(...c[i]);
  const w = V(0).distanceTo(V(1)), h = V(1).distanceTo(V(2));
  const sq = hit ? throwDistance(p, hit) : null; // p is the folded projector: its position is the virtual lens
  const dist = sq ? fmtLen(sq.distance) : '';
  const pix = hit?.normal ? pixelSizeAt(p, hit.point, hit.normal) : null;
  const atCentre = hit?.normal && pix !== null ? `${luxAt(p, hit.point, hit.normal, efficiency).toFixed(0)} lx (estimate)\n${pix.toFixed(1)} mm pixel` : '';
  const text = selected && beamInfo.value ? `${fmtLen(w)}|${fmtLen(h)}|Throw ${p.throwRatio.toFixed(2)}:1|${dist}|${atCentre}|${fmtDiag(w, h)}|${sizeEnd ? 'limit' : ''}` : '';
  if (g.userData.tagText !== text) {
    g.userData.tagText = text;
    for (const t of g.userData.tags ?? []) { t.material.map.dispose(); t.material.dispose(); t.removeFromParent(); }
    g.userData.tags = [];
    if (text) {
      const plain = (s: string, color?: string, diagonal = false) => label(s, '', 1, color, false, undefined, diagonal); // in regular weight
      // labels are drawn paler than their colour (no sRGB on the canvas texture): this one lands on the #ff9f43 of a beam at its limit
      const tags = [plain(fmtLen(w)), plain(fmtLen(h)), plain(`Throw ${p.throwRatio.toFixed(2)}:1`), plain(fmtDiag(w, h), sizeEnd ? '#ff590e' : undefined, true)];
      if (hit) tags.push(plain(dist));
      if (atCentre) { const [lux, pixel] = atCentre.split('\n'), t = label(lux, pixel, 1, '#ffffff', false, 34); t.center.set(0.5, 1.6); tags.push(t); } // just under the "+"
      for (const t of tags) g.add(onHelperLayer(screenSized(t, onScreen(TEXT_SIZE), (t.material.map!.image as HTMLCanvasElement).height, true)));
      g.userData.tags = tags;
    }
  }
  if (!text) return;
  // placed every time: a projector moved along a wall keeps the same values, and its labels must still go with it
  const at = [V(2).add(V(3)).multiplyScalar(0.5), V(3).add(V(0)).multiplyScalar(0.5), V(3), V(2)];
  if (hit) at.push(new THREE.Vector3(...(p.fold ? p.fold.c : lens)).lerp(new THREE.Vector3(...(p.fold ? hit.point : sq!.foot)), 0.5), new THREE.Vector3(...hit.point));
  g.userData.tags.forEach((t: THREE.Sprite, i: number) => t.position.copy(at[i]));
}

export function createSeatGizmo(s: Seat) {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: 0xd9dde4 });
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.12, 1, 12).translate(0, 0.5, 0), mat);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), mat);
  g.add(stem, head);
  g.userData = { stem, head };
  g.userData.pickId = s.id;
  return onHelperLayer(g) as THREE.Group;
}

export function updateSeatGizmo(g: THREE.Group, s: Seat) {
  g.position.fromArray(s.position);
  g.userData.stem.scale.y = s.eyeHeight;
  g.userData.head.position.y = s.eyeHeight;
}

// A calibration camera: a plain symbol (VIOSO's pages give no body size) and the edges of what it sees.
export function createCameraGizmo(c: CalCamera) {
  const group = new THREE.Group(), body = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.22).translate(0, 0, 0.17), new THREE.MeshBasicMaterial({ color: c.color }));
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.08, 0.06, 20).rotateX(-Math.PI / 2).translate(0, 0, 0.03), new THREE.MeshBasicMaterial({ color: 0x111111 }));
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(box.geometry), new THREE.LineBasicMaterial({ color: 0x111111 }));
  edges.raycast = () => {};
  body.add(box, lens, edges);
  body.userData.pickId = c.id;
  const lines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ transparent: true }));
  lines.raycast = () => {};
  darkEdge(lines);
  group.add(body, lines);
  group.userData = { body, box, lines };
  return onHelperLayer(group) as THREE.Group;
}
export function updateCameraGizmo(g: THREE.Group, c: CalCamera, corners: Vec3[], selected: boolean) {
  const { body, box, lines } = g.userData;
  body.position.fromArray(c.position); body.rotation.set(...c.rotation);
  box.material.color.set(c.color); lines.material.color.set(c.color);
  lines.material.opacity = selected ? 0.95 : 0.6;
  g.userData.beam = selected || undefined;
  lines.visible = selected || showBeams.value;
  lines.geometry.setFromPoints(corners.flatMap((q, i) => [c.position, q, q, corners[(i + 1) % 4]]).map((v) => new THREE.Vector3(...v)));
  lines.geometry.computeBoundingSphere();
}

// A text tag that always faces the camera. size: letter height in metres; note: a smaller second line; diagonal: a slanted two-way arrow before the text (Edgar's sketch).
export function label(text: string, note = '', size = 0.12, color = '#ffd166', bold = true, noteSize = 24, diagonal = false) {
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d')!;
  const big = `${bold ? 'bold ' : ''}34px system-ui, sans-serif`, small = `${noteSize}px system-ui, sans-serif`;
  ctx.font = big; let w = ctx.measureText(text).width;
  if (note) { ctx.font = small; w = Math.max(w, ctx.measureText(note).width); }
  const icon = diagonal ? 38 : 0; // px of the canvas, with the gap after it
  c.width = Math.ceil(w + 32 + icon); c.height = note ? 96 : 64;
  ctx.fillStyle = 'rgba(20,20,20,0.85)'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = color; ctx.font = big; ctx.fillText(text, (c.width + icon) / 2, 33);
  if (diagonal) { ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.lineCap = ctx.lineJoin = 'round'; ctx.stroke(new Path2D('M17 45 43 19M17 35v10h10M33 19h10v10')); }
  if (note) { ctx.fillStyle = '#d8d8d8'; ctx.font = small; ctx.fillText(note, c.width / 2, 72); }
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false }));
  const h = size * (c.height / 34); // the main line's letters are `size` tall
  sprite.scale.set(h * c.width / c.height, h, 1);
  sprite.renderOrder = 10;
  return sprite;
}

// Letters of beam labels (measurements: Settings, 13 too): the same size on screen however big the image is or however far you zoom, on the iPad 75% of it (Edgar).
const TEXT_SIZE = 13;
const onScreen = (px: number) => px * (document.documentElement.classList.contains('touch') ? 0.75 : 1);

// A dark line one drawn pixel to the right of a beam's line and one below it: the light line shows on dark things, the dark ones on light things,
// so a beam is seen over any background and any colour of the maps. They share the line's shape and go on and off with it.
function darkEdge(line: THREE.Line) {
  line.renderOrder ||= 0.5; // over its own dark edge
  for (const [right, down] of [[1, 0], [0, 1]]) {
    const mat = (line.material as THREE.LineBasicMaterial).clone(); mat.color.set(0x000000); mat.opacity = 0.6; mat.transparent = true; mat.depthWrite = false;
    const o = new (line.constructor as typeof THREE.Line)(line.geometry, mat), move = new THREE.Matrix4();
    o.name = 'beam-edge'; o.renderOrder = line.renderOrder - 0.5; o.frustumCulled = false; o.raycast = () => {};
    o.onBeforeRender = (renderer: any, _s, camera) => { // a step sideways that grows with the distance is the same step on screen everywhere
      const P = camera.projectionMatrix.elements, px = 2 / ((camera.userData.height || renderer.domElement.clientHeight || 1) * renderer.getPixelRatio() * P[5]), e = move.identity().elements, at = P[11] ? 8 : 12;
      e[at] = px * right * (P[11] ? -1 : 1); e[at + 1] = px * down * (P[11] ? 1 : -1);
      o.matrixWorld.multiplyMatrices(camera.matrixWorld, move).multiply(camera.matrixWorldInverse).multiply(line.matrixWorld);
    };
    line.add(o);
  }
}

// Metres per screen pixel at a place in the scene (`at` is overwritten).
function perPixel(renderer: any, camera: THREE.Camera, at: THREE.Vector3) {
  const hpx = (camera.userData.height || renderer.domElement.clientHeight || 1) / (camera.userData.ui ?? 1); // the pane's height, in pixels as big as Settings › Interface size makes them
  const cam = camera as THREE.PerspectiveCamera & THREE.OrthographicCamera;
  return cam.isPerspectiveCamera
    ? 2 * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) * at.applyMatrix4(cam.matrixWorldInverse).z * -1 / hpx
    : (cam.top - cam.bottom) / cam.zoom / hpx;
}

// Rescale a label (made with size 1) before each draw so its letters stay `px` pixels tall on screen.
// inView: a label of a point near the edge of the view moves in, so it can be read whole; once the point is a label's width outside, the label slides out after it.
export function screenSized(sprite: THREE.Sprite, px: number, tall = 64, inView = false) {
  const aspect = sprite.scale.x / sprite.scale.y, at = new THREE.Vector3();
  if (inView) sprite.frustumCulled = false; // its point may be just outside
  sprite.onBeforeRender = (renderer: any, _s, camera) => {
    const h = px * (tall / 34) * perPixel(renderer, camera, at.setFromMatrixPosition(sprite.matrixWorld)); // the label's canvas is `tall` px for 34 px letters
    sprite.scale.set(h * aspect, h, 1);
    if (inView) {
      const P = camera.projectionMatrix.elements, w = P[11] ? -at.z : 1; // perPixel left `at` in the camera's space
      at.setFromMatrixPosition(sprite.matrixWorld).project(camera);
      const [l, r, t] = camera.userData.free ?? [0, 0, 0]; // what panels cover of the view (-1 to 1) on the left, right and top
      const c = (n: number, half: number, low: number, high: number) => 0.5 - THREE.MathUtils.clamp(THREE.MathUtils.clamp(n, half - 1 + low, 1 - high - half) - n, -3 * half, 3 * half) / (2 * half);
      sprite.center.set(c(at.x, (h * aspect * P[0]) / 2 / w, l, r), c(at.y, (h * P[5]) / 2 / w, 0, t));
    }
    sprite.updateMatrixWorld();
  };
  return sprite;
}

// What the tape leaves behind, drawn like a CAD guide: thin dashes that stay the same size on screen. A 'line' guide runs
// on past everything, a 'point' guide goes from a to a small + at b.
const FAR = 1000; // metres each way: longer than any stage, inside the camera's range
let plusMap: THREE.CanvasTexture | null = null;
function plusTexture() {
  if (plusMap) return plusMap;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  for (const [w, colour] of [[18, 'rgba(0,0,0,0.6)'], [9, '#fff']] as const) { ctx.strokeStyle = colour; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(32, 4); ctx.lineTo(32, 60); ctx.moveTo(4, 32); ctx.lineTo(60, 32); ctx.stroke(); }
  return (plusMap = new THREE.CanvasTexture(c));
}
// Easy to click however far away: within a few pixels of the line.
function easyToClick(line: THREE.Line, path: THREE.Vector3[]) {
  line.raycast = (rc, hits) => { for (let i = 1; i < path.length; i++) {
    const from = path[i - 1], to = path[i];
    const on = new THREE.Vector3(), onRay = new THREE.Vector3(), cam = rc.camera as THREE.OrthographicCamera | undefined;
    const d = Math.sqrt(rc.ray.distanceSqToSegment(from, to, onRay, on)), distance = rc.ray.origin.distanceTo(onRay);
    const reach = 0.008 * (cam?.isOrthographicCamera ? (cam.top - cam.bottom) / cam.zoom : distance);
    if (d < reach) { hits.push({ distance: Math.max(0, distance - reach), point: on, object: line }); return; } // ahead of the surface it lies on
  } };
}
export function createGuideGizmo(m: Measurement, mark = true) { // mark: a + where a dotted line ends
  const g = new THREE.Group(), a = new THREE.Vector3(...m.a), b = new THREE.Vector3(...m.b), endless = m.guide === 'line' && !!m.dir;
  const u = endless ? new THREE.Vector3(...m.dir!) : b.clone().sub(a).normalize();
  // in 1 m pieces: some graphics drop a long line whole when one end lies behind the camera
  const along = endless ? Array.from({ length: 2 * FAR + 1 }, (_, i) => i - FAR) : [0, a.distanceTo(b)], from = endless ? b : a;
  const pts = along.map((d) => from.clone().addScaledVector(u, d));
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  geo.setAttribute('lineDistance', new THREE.Float32BufferAttribute(along, 1)); // counted from b, so the dashes stand still there
  if (endless) geo.boundingBox = new THREE.Box3().setFromCenterAndSize(b, new THREE.Vector3(2, 2, 2)); // Frame looks at the marked place, not at 2 km of line
  const colour = m.color ?? GUIDE_COLOR;
  const under = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.55, depthTest: false })); // fills the gaps: the dashes show on a white surface too
  const mat = new THREE.LineDashedMaterial({ color: colour, transparent: true, depthTest: false }), dashes = new THREE.Line(geo, mat);
  const eye = new THREE.Vector3(), look = new THREE.Vector3(), at = new THREE.Vector3();
  dashes.onBeforeRender = (renderer, _s, camera) => { // dash size: right where the line passes nearest the middle of the picture
    eye.setFromMatrixPosition(camera.matrixWorld); camera.getWorldDirection(look);
    if (endless) at.fromArray(closestOnLine(eye.toArray() as Vec3, look.toArray() as Vec3, m.b, u.toArray() as Vec3)); else at.copy(a).add(b).multiplyScalar(0.5);
    const px = Math.max(1e-4, Math.abs(perPixel(renderer, camera, at)));
    mat.dashSize = 6 * px; mat.gapSize = 4 * px;
  };
  easyToClick(dashes, [pts[0], pts[pts.length - 1]]);
  under.raycast = () => {};
  const picked = new THREE.Line(geo, new THREE.LineBasicMaterial({ transparent: true, depthTest: false })); picked.material.color = PICKED; // solid while selected
  picked.name = 'measure-shaft'; picked.visible = false; picked.raycast = () => {};
  g.add(under, dashes, picked);
  for (const l of [under, dashes, picked]) { l.renderOrder = 9; l.frustumCulled = false; }
  picked.renderOrder = 10;
  if (!endless && mark) {
    const plus = new THREE.Sprite(new THREE.SpriteMaterial({ map: plusTexture(), color: colour, depthTest: false }));
    plus.position.copy(b); plus.renderOrder = 10;
    g.add(screenSized(plus, 7));
  }
  g.userData.pickId = m.id;
  return onHelperLayer(g) as THREE.Group;
}

// A measurement: line, arrowheads and text, the text and arrowheads the same size on screen at any zoom (Edgar).
export function createMeasureGizmo(m: Measurement) {
  if (m.guide) return createGuideGizmo(m);
  const g = new THREE.Group(), A = new THREE.Vector3(...m.a), B = new THREE.Vector3(...m.b), len = A.distanceTo(B), color = colorOf(m);
  const arc = m.arc, curve = arc ? Array.from({ length: 65 }, (_, i) => new THREE.Vector3(...arcPoint(arc, i / 64 - 0.5))) : [A, B], path = curve.slice();
  if (arc?.angle) { const c = new THREE.Vector3(...arc.c), leg = (p: THREE.Vector3) => p.clone().sub(c).multiplyScalar(1.2).add(c); path.unshift(c, leg(A)); path.push(leg(B), c.clone()); } // the two legs of the angle
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(path), new THREE.LineBasicMaterial({ color, depthTest: false }));
  line.renderOrder = 9;
  easyToClick(line, path);
  const px = onScreen(m.textSize ?? measureSize.value), tag = label(m.label || measureText(m), m.note ?? '', 1, color), tall = (tag.material.map!.image as HTMLCanvasElement).height;
  if (arc) tag.position.copy(curve[32]); else tag.position.copy(A).add(B).multiplyScalar(0.5);
  tag.center.y = 0.5 - (m.auto?.what === 'x' || m.auto?.what === 'z' ? -51 : 51) / tall; // clear of the line: its middle 1.5 letters above it; X and Z from the origin as far below, clear of each other and of the lens height
  g.add(line, screenSized(tag, px, tall));
  if (arc?.angle && !m.auto) { // a faint fill between the sides
    const fan = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints(curve.slice(1).flatMap((q, i) => [new THREE.Vector3(...arc.c), curve[i], q])), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthTest: false, depthWrite: false }));
    fan.renderOrder = 8; fan.raycast = () => {}; g.add(fan);
  }
  const sized: THREE.Object3D[] = [tag];
  if (len > 1e-6) {
    const dir = B.clone().sub(A).normalize(), up = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(), mat = new THREE.MeshBasicMaterial({ color, depthTest: false });
    const ends = [A.clone().sub(curve[1]).normalize(), B.clone().sub(curve.at(-2)!).normalize()]; // which way each arrow points
    for (const [tip, d] of [[A, ends[0]], [B, ends[1]]] as const) { // arrowheads, tips on the points
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1, 16).translate(0, -0.5, 0), mat);
      cone.quaternion.setFromUnitVectors(up, d);
      cone.position.copy(tip);
      cone.onBeforeRender = (renderer, _s, camera) => {
        cone.scale.setScalar(Math.min(Math.max(1e-6, px * perPixel(renderer, camera, at.copy(tip))), len / 3)); // never longer than a third of the line
        cone.updateMatrixWorld();
      };
      sized.push(cone);
    }
    // shown only while selected: a thicker line in place of a selection box. Its ends are two morph targets, so it is as thick at the far end as near you
    const bold = arc && new THREE.TubeGeometry(new THREE.CatmullRomCurve3(curve), 64, 1, 6);
    const rod = new THREE.CylinderGeometry(1, 1, len, 8, 1, true), pos = rod.getAttribute('position'), end = (top: boolean) =>
      new THREE.Float32BufferAttribute(Array.from({ length: pos.count }, (_, i) => (pos.getY(i) > 0 === top ? [pos.getX(i), 0, pos.getZ(i)] : [0, 0, 0])).flat(), 3);
    rod.morphAttributes.position = [end(false), end(true)]; rod.morphTargetsRelative = true;
    for (let i = 0; i < pos.count; i++) pos.setXYZ(i, 0, pos.getY(i), 0);
    const shaft: THREE.Mesh = new THREE.Mesh(rod, mat);
    shaft.name = 'measure-shaft';
    shaft.quaternion.setFromUnitVectors(up, dir);
    shaft.position.copy(A).add(B).multiplyScalar(0.5);
    shaft.visible = false;
    shaft.onBeforeRender = (renderer, _s, camera) => [A, B].forEach((p, i) => { shaft.morphTargetInfluences![i] = px * 0.11 * perPixel(renderer, camera, at.copy(p)); });
    if (bold) { // along the curve: one target, from its middle line out
      const at0 = bold.getAttribute('position'), n = bold.getAttribute('normal'); bold.morphAttributes.position = [n.clone()]; bold.morphTargetsRelative = true;
      for (let i = 0; i < at0.count; i++) at0.setXYZ(i, at0.getX(i) - n.getX(i), at0.getY(i) - n.getY(i), at0.getZ(i) - n.getZ(i));
      rod.dispose(); shaft.geometry = bold; shaft.updateMorphTargets(); shaft.position.set(0, 0, 0); shaft.quaternion.identity();
      shaft.onBeforeRender = (renderer, _s, camera) => { shaft.morphTargetInfluences![0] = px * 0.11 * perPixel(renderer, camera, at.copy(curve[32])); };
    }
    sized.push(shaft);
    for (const o of sized.slice(1)) { o.renderOrder = 9; o.raycast = () => {}; g.add(o); }
  }
  for (const o of sized) { o.frustumCulled = false; Object.assign(o, { boundingBox: new THREE.Box3() }); } // no size of their own: Frame looks at the line only
  g.userData.pickId = m.id;
  return onHelperLayer(g) as THREE.Group;
}

// The protractor of the Angle tool: always as big on screen, in the colour of the plane it lies on, with a mark every 5 degrees.
export const PROTRACTOR = 85; // px from its middle to its rim
export const worldPx = (renderer: any, camera: THREE.Camera, at: Vec3) => Math.abs(perPixel(renderer, camera, new THREE.Vector3(...at))); // how long a pixel is there
export function createProtractor() {
  const g = new THREE.Group(), p = (r: number, deg: number) => new THREE.Vector3(r * Math.cos(THREE.MathUtils.degToRad(deg)), r * Math.sin(THREE.MathUtils.degToRad(deg)), 0), marks: THREE.Vector3[] = [];
  for (let d = 0; d < 360; d += 5) marks.push(p(1, d), p(1, d + 5), p(0.62, d), p(0.62, d + 5), p(1, d), p(d % 90 ? (d % 15 ? 0.95 : 0.87) : 0.62, d));
  const flat = { transparent: true, side: THREE.DoubleSide, depthTest: false, depthWrite: false } as const;
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 72), new THREE.MeshBasicMaterial({ ...flat, opacity: 0.16 })), rim = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(marks), new THREE.LineBasicMaterial({ depthTest: false }));
  const fan = new THREE.Mesh(new THREE.CircleGeometry(0.62, 1), new THREE.MeshBasicMaterial({ ...flat, opacity: 0.35 })), at = new THREE.Vector3();
  g.add(disc, rim, fan); g.visible = false;
  for (const o of [disc, rim, fan]) {
    o.frustumCulled = false; o.renderOrder = 18; o.raycast = () => {};
    o.onBeforeRender = (renderer, _s, camera) => { o.scale.setScalar(Math.max(1e-6, PROTRACTOR * Math.abs(perPixel(renderer, camera, at.setFromMatrixPosition(g.matrixWorld))))); o.updateMatrixWorld(); o.modelViewMatrix.multiplyMatrices(camera.matrixWorldInverse, o.matrixWorld); };
  }
  // c: its middle; n: what it faces; x: where its 0 lies; turn: the degrees swept so far
  function set(c: Vec3, n: Vec3, x: Vec3, colour: string, turn: number, sweep: string) {
    const X = new THREE.Vector3(...x).normalize(), Z = new THREE.Vector3(...n);
    g.position.set(...c); g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Z.clone().cross(X), Z));
    disc.material.color.set(colour); rim.material.color.set(colour); fan.material.color.set(sweep);
    fan.visible = Math.abs(turn) > 0.05; fan.geometry.dispose(); fan.geometry = new THREE.CircleGeometry(0.62, 48, Math.min(0, turn) * Math.PI / 180, Math.abs(turn) * Math.PI / 180);
    g.visible = true;
  }
  return { group: onHelperLayer(g), set };
}
