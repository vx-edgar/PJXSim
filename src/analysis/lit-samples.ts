// Lit surface as each projector sees it: every texel of a projector's view is the first surface its light lands on,
// so faces hidden behind (a wall's inner skin, the top of a ledge lit from below) are never counted.
// Feeds the legend's per-step shares, Fit / Auto range and the lux / pixel-size numbers. Brightness is an ESTIMATE.
import * as THREE from 'three';
import type { Projector, Vec3 } from '../model/types';
import { luxAt, pixelSizeAt } from '../model/photometry';
import { placeCamera, SURFACE_LAYER } from './shadowmaps';

const vertexShader = `varying vec3 vWorld; varying vec3 vNormal;
void main(){ vec4 w = modelMatrix * vec4(position,1.0); vWorld = w.xyz; vNormal = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`;
// pass 0: world position, w = 1 on a counted surface, 0.5 on one that only blocks light; pass 1: normal turned to the lens
const make = (pass: 0 | 1, counted: boolean) => new THREE.ShaderMaterial({
  side: THREE.DoubleSide, vertexShader,
  uniforms: { uLens: { value: new THREE.Vector3() } },
  fragmentShader: pass === 0
    ? `varying vec3 vWorld; void main(){ gl_FragColor = vec4(vWorld, ${counted ? '1.0' : '0.5'}); }`
    : `uniform vec3 uLens; varying vec3 vWorld; varying vec3 vNormal; void main(){ vec3 n = normalize(vNormal); if (dot(n, uLens - vWorld) < 0.0) n = -n; gl_FragColor = vec4(n, 1.0); }`,
});
const mats = { pos: make(0, true), posOther: make(0, false), nrm: make(1, true) };

export interface LitSample { lux: number; pix: number; area: number; }

// `counted`: the meshes whose lit area is wanted (all others still cast shadows).
export function litSamples(renderer: THREE.WebGLRenderer, scene: THREE.Scene, projectors: Projector[], counted: Set<THREE.Object3D>, efficiency: number, size = 256): LitSample[] {
  if (!projectors.length) return [];
  const full = renderer.extensions.has('EXT_color_buffer_float');
  const rt = new THREE.WebGLRenderTarget(size, size, { type: full ? THREE.FloatType : THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: true });
  const camera = new THREE.PerspectiveCamera();
  camera.layers.set(SURFACE_LAYER);
  const meshes: { m: THREE.Mesh; mat: THREE.Material | THREE.Material[] }[] = [];
  scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && o.layers.isEnabled(SURFACE_LAYER)) meshes.push({ m, mat: m.material }); });
  const prevTarget = renderer.getRenderTarget(), prevBackground = scene.background, prevOverride = scene.overrideMaterial;
  const clear = new THREE.Color(); renderer.getClearColor(clear); const prevAlpha = renderer.getClearAlpha();
  scene.background = null; scene.overrideMaterial = null;
  renderer.setClearColor(0x000000, 0);
  const read = () => {
    if (full) { const d = new Float32Array(size * size * 4); renderer.readRenderTargetPixels(rt, 0, 0, size, size, d); return d; }
    const h = new Uint16Array(size * size * 4); renderer.readRenderTargetPixels(rt, 0, 0, size, size, h); return Float32Array.from(h, THREE.DataUtils.fromHalfFloat);
  };
  const views = projectors.map((p) => {
    placeCamera(camera, p);
    const out = { m: new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), pos: new Float32Array(), nrm: new Float32Array() };
    for (const pass of ['pos', 'nrm'] as const) {
      mats.nrm.uniforms.uLens.value.fromArray(p.position);
      for (const { m } of meshes) m.material = pass === 'nrm' ? mats.nrm : isCounted(m, counted) ? mats.pos : mats.posOther;
      renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, camera);
      out[pass] = read();
    }
    return out;
  });
  for (const { m, mat } of meshes) m.material = mat;
  scene.background = prevBackground; scene.overrideMaterial = prevOverride;
  renderer.setRenderTarget(prevTarget); renderer.setClearColor(clear, prevAlpha);
  rt.dispose();

  // is `point` the first thing projector q's light meets? (looks it up in q's own view)
  const v = new THREE.Vector3();
  const reaches = (q: number, point: Vec3) => {
    const e = views[q], lens = projectors[q].position;
    v.fromArray(point).applyMatrix4(e.m);
    if (Math.abs(v.x) > 1 || Math.abs(v.y) > 1) return false;
    const i = (Math.min(size - 1, Math.floor(((v.y + 1) / 2) * size)) * size + Math.min(size - 1, Math.floor(((v.x + 1) / 2) * size))) * 4;
    if (e.pos[i + 3] === 0) return true;
    const first = Math.hypot(e.pos[i] - lens[0], e.pos[i + 1] - lens[1], e.pos[i + 2] - lens[2]);
    const dist = Math.hypot(point[0] - lens[0], point[1] - lens[1], point[2] - lens[2]);
    return dist <= first + 0.02 + dist * 0.01; // one texel's depth spread, as in the shader
  };

  const out: LitSample[] = [];
  views.forEach((e, a) => {
    const pa = projectors[a], texels = pa.resX * pa.resY / (size * size);
    for (let i = 0; i < size * size * 4; i += 4) {
      if (e.pos[i + 3] !== 1) continue;
      const point: Vec3 = [e.pos[i], e.pos[i + 1], e.pos[i + 2]], normal: Vec3 = [e.nrm[i], e.nrm[i + 1], e.nrm[i + 2]];
      const own = pixelSizeAt(pa, point, normal);
      if (own === null) continue; // edge-on to this lens
      let k = 0, lux = 0, pix = Infinity;
      projectors.forEach((q, b) => {
        const l = luxAt(q, point, normal, efficiency);
        if (l <= 0 || (b !== a && !reaches(b, point))) return;
        k++; lux += l; pix = Math.min(pix, pixelSizeAt(q, point, normal)!);
      });
      if (!k) continue;
      // texel footprint on the surface, capped at 20x for faces almost edge-on; shared by the k projectors lighting it
      const d = [pa.position[0] - point[0], pa.position[1] - point[1], pa.position[2] - point[2]];
      const cosT = (normal[0] * d[0] + normal[1] * d[1] + normal[2] * d[2]) / Math.hypot(d[0], d[1], d[2]);
      out.push({ lux, pix, area: ((own / 1000) ** 2 * texels * Math.min(1, (cosT * cosT) / 0.0025)) / k });
    }
  });
  return out;
}

function isCounted(m: THREE.Object3D, counted: Set<THREE.Object3D>) {
  for (let o: THREE.Object3D | null = m; o; o = o.parent) if (counted.has(o)) return true;
  return false;
}
