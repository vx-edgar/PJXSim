// Lit surface as each projector sees it: every texel of a projector's view is the first surface its light lands on,
// so faces hidden behind (a wall's inner skin, the top of a ledge lit from below) are never counted.
// Feeds the legend's per-step shares, Fit / Auto range and the lux / pixel-size numbers. Brightness is an ESTIMATE.
import * as THREE from 'three';
import type { Projector, Vec3 } from '../model/types';
import { sharpnessAt } from '../model/focus';
import { blendWeight, luxAt, optics, pixelShapeAt, pixelSizeAt } from '../model/photometry';
import { placeCamera, SURFACE_LAYER, BODY_LAYER, PANE_LAYER, panes, withoutPanes, bodiesExcept, drawEach } from './shadowmaps';
import { numbered } from './shader';
import { createSlicer } from '../core/slice';
import { isNodeRenderer, readFloats, renderTarget, kit, type AnyRenderer } from './gpu';

const vertexShader = `varying vec3 vWorld; varying vec3 vNormal;
void main(){ vec4 w = modelMatrix * vec4(position,1.0); vWorld = w.xyz; vNormal = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`;
// pass 0: world position, w = 1 + its gain on a counted surface, 0.5 on one that only blocks light; pass 1: normal turned to the lens, w = the share of light it lets through (glass)
function make(renderer: AnyRenderer, pass: 0 | 1, counted: boolean, lens: THREE.Vector3): THREE.Material {
  if (isNodeRenderer(renderer)) return kit.node!.nodeLitMaterial(pass, counted, lens);
  const m = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, vertexShader,
    uniforms: { uLens: { value: lens }, uGain: { value: 1 }, uThrough: { value: 0 } },
    fragmentShader: pass === 0
      ? `uniform float uGain; varying vec3 vWorld; void main(){ gl_FragColor = vec4(vWorld, ${counted ? '1.0 + uGain' : '0.5'}); }`
      : `uniform vec3 uLens; uniform float uThrough; varying vec3 vWorld; varying vec3 vNormal; void main(){ vec3 n = normalize(vNormal); if (dot(n, uLens - vWorld) < 0.0) n = -n; gl_FragColor = vec4(n, uThrough); }`,
  });
  m.userData.pane = pass === 1;
  return m;
}

// Kept per renderer (see distanceMaterial in gpu.ts): compiling these on every stats run cost seconds on some GPUs.
const cache = new WeakMap<object, { lens: THREE.Vector3; mats: Record<'pos' | 'posOther' | 'nrm', THREE.Material> }>();
function materials(renderer: AnyRenderer) {
  let c = cache.get(renderer);
  if (!c) {
    const lens = new THREE.Vector3();
    cache.set(renderer, c = { lens, mats: { pos: make(renderer, 0, true, lens), posOther: make(renderer, 0, false, lens), nrm: make(renderer, 1, true, lens) } });
  }
  return c;
}

export interface LitSample { lux: number; gain?: number; /* of its surface; none = 1 */ pix: number; stretch?: number; /* of that pixel */ sharp?: number; /* 0–1; none = no lens figures */ area: number; point?: Vec3; normal?: Vec3; by?: number[]; of?: number; /* which of `counted` it is on, with `each` */ } // point, normal (turned to the lens) and by (the projectors that light it) only when asked: they are heavy to keep

// `counted`: the meshes whose lit area is wanted (all others still cast shadows). `stale`: checked now and then; true ends the run early.
export async function litSamples(renderer: AnyRenderer, scene: THREE.Scene, projectors: Projector[], counted: Set<THREE.Object3D>, efficiency: number, size = 256, blend = false, stale: () => boolean = () => false, where = false, pause?: () => Promise<void>, each = false): Promise<LitSample[]> {
  if (!projectors.length) return [];
  const { lens, mats } = materials(renderer);
  const camera = new THREE.PerspectiveCamera();
  camera.coordinateSystem = renderer.coordinateSystem;
  camera.layers.set(SURFACE_LAYER); camera.layers.enable(BODY_LAYER); // projector cases block light too
  const paneCamera = new THREE.PerspectiveCamera(), glass = panes.size > 0; // glass is drawn by itself: what is behind it is lit too
  paneCamera.coordinateSystem = renderer.coordinateSystem; paneCamera.layers.set(PANE_LAYER);
  const roots = [...counted], whose = (o: THREE.Object3D) => { for (let x: THREE.Object3D | null = o; x; x = x.parent) if (counted.has(x)) return roots.indexOf(x); return 0; };
  let meshes: { m: THREE.Mesh; mat: THREE.Material | THREE.Material[] }[] = [];
  const views = await drawEach(projectors, () => {
    meshes = [];
    scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && (o.layers.isEnabled(SURFACE_LAYER) || o.layers.isEnabled(BODY_LAYER))) meshes.push({ m, mat: m.material }); });
    const prevTarget = renderer.getRenderTarget(), prevBackground = scene.background, prevOverride = scene.overrideMaterial;
    const clear = new THREE.Color(); renderer.getClearColor(clear); const prevAlpha = renderer.getClearAlpha();
    scene.background = null; scene.overrideMaterial = null;
    renderer.setClearColor(0x000000, 0);
    return () => {
      bodiesExcept(); numbered.of = null;
      for (const { m, mat } of meshes) m.material = mat;
      scene.background = prevBackground; scene.overrideMaterial = prevOverride;
      (renderer as THREE.WebGLRenderer).setRenderTarget(prevTarget as THREE.WebGLRenderTarget); renderer.setClearColor(clear, prevAlpha);
    };
  }, (p) => {
    placeCamera(camera, p);
    lens.fromArray(p.position);
    bodiesExcept(p.id);
    if (glass) placeCamera(paneCamera, p);
    const targets = (glass ? [false, true] : [false]).flatMap((pane) => (each ? ['pos', 'nrm', 'of'] as const : ['pos', 'nrm'] as const).map((pass) => {
      for (const { m } of meshes) m.material = pass === 'nrm' ? mats.nrm : isCounted(m, counted) ? mats.pos : mats.posOther;
      numbered.of = pass === 'of' ? whose : null;
      const rt = renderTarget(renderer, size, {});
      (renderer as THREE.WebGLRenderer).setRenderTarget(rt as THREE.WebGLRenderTarget); renderer.clear();
      if (pane) renderer.render(scene, paneCamera); else withoutPanes(() => renderer.render(scene, camera));
      return rt;
    }));
    return { m: new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), targets };
  }, async (d) => {
    const [pos, nrm, panePos, paneNrm, of, paneOf] = [] as Float32Array[], view = { m: d.m, pos, nrm, panePos, paneNrm, of, paneOf }, pane = each ? 3 : 2;
    view.pos = await readFloats(renderer, d.targets[0], size); view.nrm = await readFloats(renderer, d.targets[1], size);
    if (glass) { view.panePos = await readFloats(renderer, d.targets[pane], size); view.paneNrm = await readFloats(renderer, d.targets[pane + 1], size); }
    if (each) { view.of = await readFloats(renderer, d.targets[2], size); if (glass) view.paneOf = await readFloats(renderer, d.targets[5], size); }
    d.targets.forEach((t) => t.dispose());
    return view;
  }, pause);

  // how much of projector q's light gets to `point`: 0 when something is in the way, less than 1 through glass (looks it up in q's own view)
  const v = new THREE.Vector3();
  const reaches = (q: number, point: Vec3) => {
    const e = views[q], lens = projectors[q].position;
    v.fromArray(point).applyMatrix4(e.m);
    if (Math.abs(v.x) > 1 || Math.abs(v.y) > 1) return 0;
    const i = (Math.min(size - 1, Math.floor(((v.y + 1) / 2) * size)) * size + Math.min(size - 1, Math.floor(((v.x + 1) / 2) * size))) * 4;
    const dist = Math.hypot(point[0] - lens[0], point[1] - lens[1], point[2] - lens[2]);
    // one texel's depth spread, as in the shader
    const behind = (pos: Float32Array) => pos[i + 3] !== 0 && dist > Math.hypot(pos[i] - lens[0], pos[i + 1] - lens[1], pos[i + 2] - lens[2]) + 0.02 + dist * 0.01;
    return behind(e.pos) ? 0 : e.panePos && behind(e.panePos) ? e.paneNrm[i + 3] : 1;
  };

  const out: LitSample[] = [];
  const opt = projectors.map(optics);
  const slice = createSlicer();
  for (let a = 0; a < views.length; a++) for (const pane of glass ? [false, true] : [false]) {
    const e = pane ? { pos: views[a].panePos, nrm: views[a].paneNrm, of: views[a].paneOf } : views[a], pa = projectors[a], texels = pa.resX * pa.resY / (size * size);
    for (let i = 0; i < size * size * 4; i += 4) {
      if (i % 128 === 0 && slice.due()) { await slice.rest(); if (stale()) return out; }
      if (e.pos[i + 3] <= 1) continue;
      const point: Vec3 = [e.pos[i], e.pos[i + 1], e.pos[i + 2]], normal: Vec3 = [e.nrm[i], e.nrm[i + 1], e.nrm[i + 2]];
      const first = glass ? reaches(a, point) : 1; // of the lens's own light
      if (!first) continue; // glass behind something
      const own = pixelSizeAt(pa, point, normal, opt[a]);
      if (own === null) continue; // edge-on to this lens
      const by: number[] = [];
      let k = 0, lux = 0, pix = Infinity, best = a, wSum = 0, luxW = 0, shp: number | null = 0;
      projectors.forEach((q, b) => {
        let l = luxAt(q, point, normal, efficiency, opt[b]);
        if (l <= 0) return;
        const w = blend ? blendWeight(q, point, opt[b]) : 0;
        wSum += w;
        const part = b === a ? first : reaches(b, point);
        if (!part) return;
        l *= part;
        k++; if (where) by.push(b); lux += l; luxW += w * l;
        const s = sharpnessAt(q, point, opt[b].b.forward);
        shp = s === null || shp === null ? null : shp + s * (blend ? w * l : l); // each image by its share of the light, as the shader
        const mm = pixelSizeAt(q, point, normal, opt[b])!;
        if (mm < pix) { pix = mm; best = b; }
      });
      if (!k) continue;
      const sharp = shp === null ? undefined : shp / ((blend ? luxW : lux) || 1);
      if (blend && wSum > 0) lux = luxW / wSum;
      // texel footprint on the surface, capped at 20x for faces almost edge-on; shared by the k projectors lighting it
      const d = [pa.position[0] - point[0], pa.position[1] - point[1], pa.position[2] - point[2]];
      const cosT = (normal[0] * d[0] + normal[1] * d[1] + normal[2] * d[2]) / Math.hypot(d[0], d[1], d[2]);
      out.push({ lux, gain: e.pos[i + 3] - 1, pix, stretch: pixelShapeAt(projectors[best], point, normal, opt[best])!.stretch, ...(sharp !== undefined && { sharp }), area: ((own / 1000) ** 2 * texels * Math.min(1, (cosT * cosT) / 0.0025)) / k, ...(where ? { point, normal, by } : {}), ...(each && { of: Math.round(e.of[i + 3]) - 1 }) });
    }
  }
  return out;
}

function isCounted(m: THREE.Object3D, counted: Set<THREE.Object3D>) {
  if (m.userData.structure) return false; // a screen's case and black border, a door's frame
  for (let o: THREE.Object3D | null = m; o; o = o.parent) if (counted.has(o)) return true;
  return false;
}
