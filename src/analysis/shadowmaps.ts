// Shadows: each projector renders distance-to-lens into one layer of a float array texture.
// The array grows as projectors are added, so there is no fixed projector limit.
import * as THREE from 'three';
import type { Projector } from '../model/types';
import { frustumAtUnit } from '../model/frustum';

export const SURFACE_LAYER = 0;
export const HELPER_LAYER = 1; // projector bodies, grid, handles: never cast shadows
const SIZE = 1024;

const distanceMaterial = new THREE.ShaderMaterial({
  side: THREE.DoubleSide,
  uniforms: { uLens: { value: new THREE.Vector3() } },
  vertexShader: `varying vec3 vWorld; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  // 1 / (1 + distance), so the cleared value 0 means "nothing in the way"
  fragmentShader: `uniform vec3 uLens; varying vec3 vWorld; void main(){ gl_FragColor = vec4(1.0 / (1.0 + length(vWorld - uLens)), 0.0, 0.0, 1.0); }`,
});

// A three.js camera exactly at the projector, with its off-axis (lens-shifted) frustum.
export function placeCamera(camera: THREE.PerspectiveCamera, p: Projector, near = 0.05, far = 1000) {
  const f = frustumAtUnit(p);
  camera.position.fromArray(p.position);
  camera.rotation.set(p.tilt, p.pan, p.roll, 'YXZ');
  camera.updateMatrixWorld(true);
  camera.projectionMatrix.makePerspective(f.left * near, f.right * near, f.top * near, f.bottom * near, near, far);
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}

export function createShadowMaps() {
  let type: THREE.TextureDataType = THREE.FloatType;
  let target = makeTarget(4);
  const camera = new THREE.PerspectiveCamera();
  camera.layers.set(SURFACE_LAYER);
  const clear = new THREE.Color();

  function makeTarget(depth: number) {
    const t = new THREE.WebGLArrayRenderTarget(SIZE, SIZE, depth, { type, format: THREE.RedFormat, depthBuffer: true });
    t.texture.minFilter = t.texture.magFilter = THREE.NearestFilter;
    return t;
  }

  return {
    get texture() { return target.texture; },
    // Redraw all layers, or only the projector named in `only` (used while dragging).
    render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, projectors: Projector[], only?: string) {
      if (type === THREE.FloatType && !renderer.extensions.has('EXT_color_buffer_float')) {
        type = THREE.HalfFloatType; // some GPUs can't draw into 32-bit float textures; 16-bit is enough for distances
        target.dispose(); target = makeTarget(target.depth); only = undefined;
      }
      if (projectors.length > target.depth) {
        target.dispose();
        target = makeTarget(Math.max(projectors.length, target.depth * 2));
        only = undefined;
      }
      const prevTarget = renderer.getRenderTarget(), prevAlpha = renderer.getClearAlpha();
      renderer.getClearColor(clear);
      const prevOverride = scene.overrideMaterial, prevBackground = scene.background;
      scene.overrideMaterial = distanceMaterial;
      scene.background = null;
      renderer.setClearColor(0x000000, 0);
      projectors.forEach((p, i) => {
        if (only && p.id !== only) return;
        renderer.setRenderTarget(target, i);
        renderer.clear();
        placeCamera(camera, p);
        distanceMaterial.uniforms.uLens.value.fromArray(p.position);
        renderer.render(scene, camera);
      });
      scene.overrideMaterial = prevOverride;
      scene.background = prevBackground;
      renderer.setRenderTarget(prevTarget);
      renderer.setClearColor(clear, prevAlpha);
    },
  };
}

// CPU-side shadow test for the stats panel and report: each projector's distance map rendered small and read back,
// so a check costs one lookup instead of a ray through every triangle (which takes minutes on a 200k-triangle model).
export function createOcclusionTester(renderer: THREE.WebGLRenderer, scene: THREE.Scene, projectors: Projector[], size = 256) {
  const full = renderer.extensions.has('EXT_color_buffer_float');
  const rt = new THREE.WebGLRenderTarget(size, size, { type: full ? THREE.FloatType : THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: true });
  const camera = new THREE.PerspectiveCamera();
  camera.layers.set(SURFACE_LAYER);
  const maps = new Map<string, { m: THREE.Matrix4; data: Float32Array }>();
  const prevTarget = renderer.getRenderTarget(), prevOverride = scene.overrideMaterial, prevBackground = scene.background;
  const clear = new THREE.Color(); renderer.getClearColor(clear); const prevAlpha = renderer.getClearAlpha();
  scene.overrideMaterial = distanceMaterial; scene.background = null;
  renderer.setClearColor(0x000000, 0);
  for (const p of projectors) {
    placeCamera(camera, p);
    distanceMaterial.uniforms.uLens.value.fromArray(p.position);
    renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, camera);
    let data = new Float32Array(size * size * 4);
    if (full) renderer.readRenderTargetPixels(rt, 0, 0, size, size, data);
    else { const half = new Uint16Array(size * size * 4); renderer.readRenderTargetPixels(rt, 0, 0, size, size, half); data = Float32Array.from(half, THREE.DataUtils.fromHalfFloat); }
    maps.set(p.id, { m: new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), data });
  }
  scene.overrideMaterial = prevOverride; scene.background = prevBackground;
  renderer.setRenderTarget(prevTarget); renderer.setClearColor(clear, prevAlpha);
  rt.dispose();
  const v = new THREE.Vector3();
  return (p: Projector, point: [number, number, number]) => {
    const e = maps.get(p.id), lens = p.position;
    if (!e) return false;
    v.fromArray(point).applyMatrix4(e.m);
    if (Math.abs(v.x) > 1 || Math.abs(v.y) > 1) return false;
    const x = Math.min(size - 1, Math.floor(((v.x + 1) / 2) * size)), y = Math.min(size - 1, Math.floor(((v.y + 1) / 2) * size));
    const stored = e.data[(y * size + x) * 4];
    if (stored <= 0) return false;
    const blocker = 1 / stored - 1, dist = Math.hypot(point[0] - lens[0], point[1] - lens[1], point[2] - lens[2]);
    return blocker < dist - (0.05 + dist * 0.01); // bias grows with distance: one texel covers more there
  };
}
