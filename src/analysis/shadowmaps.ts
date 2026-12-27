// Shadows: each projector renders distance-to-lens into one layer of a float array texture.
// The array grows as projectors are added, so there is no fixed projector limit.
import * as THREE from 'three';
import type { Projector } from '../model/types';
import { frustumAtUnit } from '../model/frustum';
import { basis } from '../model/projector';
import { add, dot, scale, sub } from '../core/vec';
import { distanceMaterial, readFloats, renderTarget, isNodeRenderer, type AnyRenderer } from './gpu';

export const SURFACE_LAYER = 0;
export const HELPER_LAYER = 1; // projector gizmos, grid, handles: never cast shadows
export const BODY_LAYER = 2; // a solid stand-in for each projector's case, seen only from the lenses: it blocks the others' light
export const LIGHT_LAYER = 3; // light copies of big models, drawn while something moves (scene/light-model.ts)
export const bodies = new Map<string, THREE.Object3D>(); // projector id → its stand-in (gizmos.ts)
// A lens never sees its own case; undefined shows them all again.
export const bodiesExcept = (id?: string) => bodies.forEach((o, k) => { o.visible = k !== id; });
const SIZE = 1024;

// A three.js camera exactly at the projector, with its off-axis (lens-shifted) frustum.
export function placeCamera(camera: THREE.PerspectiveCamera, p: Projector, near = 0.05, far = 1000) {
  const f = frustumAtUnit(p);
  // a folded beam starts at its mirror: nothing between the lens image and the plate may cast a shadow
  // shortcut: the near plane stops at the plate's nearest corner, so a sliver beside a steeply tilted plate can still shade; clip per pixel if it shows
  if (p.fold) { const fw = basis(p).forward, { c, u, v } = p.fold; near = Math.max(near, 0.999 * Math.min(...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => dot(sub(add(c, add(scale(u, a), scale(v, b))), p.position), fw)))); }
  camera.position.fromArray(p.position);
  camera.rotation.set(p.tilt, p.pan, p.roll, 'YXZ');
  camera.updateMatrixWorld(true);
  camera.projectionMatrix.makePerspective(f.left * near, f.right * near, f.top * near, f.bottom * near, near, far, camera.coordinateSystem); // the renderer's clip space (WebGPU: z 0..1)
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}

export function createShadowMaps(renderer: AnyRenderer) {
  let type: THREE.TextureDataType = THREE.FloatType;
  // WebGPU: half floats, which every GPU can filter and draw into (2 cm at 50 m, well inside the shadow bias)
  if (isNodeRenderer(renderer)) type = THREE.HalfFloatType;
  let target = makeTarget(4);
  const camera = new THREE.PerspectiveCamera();
  camera.coordinateSystem = renderer.coordinateSystem;
  camera.layers.set(SURFACE_LAYER); camera.layers.enable(BODY_LAYER); camera.layers.enable(LIGHT_LAYER);
  const clear = new THREE.Color();
  const dist = distanceMaterial(renderer);

  function makeTarget(depth: number, size = SIZE) {
    const t = renderTarget(renderer, size, { depth, type, format: THREE.RedFormat });
    t.texture.minFilter = t.texture.magFilter = THREE.NearestFilter;
    return t;
  }

  return {
    get texture() { return target.texture; },
    // Shadows off: gives the maps' memory back and leaves an empty point, which reads as nothing in the way. render() makes them again.
    free() {
      if (target.width === 1) return;
      target.dispose(); target = makeTarget(2, 1); // two layers: three.js's WebGPU renderer takes a single one for a plain picture, not an array
      const prevTarget = renderer.getRenderTarget(), prevAlpha = renderer.getClearAlpha();
      renderer.getClearColor(clear); renderer.setClearColor(0x000000, 0);
      for (const i of [0, 1]) { (renderer as THREE.WebGLRenderer).setRenderTarget(target as THREE.WebGLRenderTarget, i); renderer.clear(); }
      (renderer as THREE.WebGLRenderer).setRenderTarget(prevTarget as THREE.WebGLRenderTarget); renderer.setClearColor(clear, prevAlpha);
    },
    // Redraw all layers, or only the projectors named in `only` (used while dragging).
    render(scene: THREE.Scene, projectors: Projector[], only?: Set<string>) {
      if (type === THREE.FloatType && !isNodeRenderer(renderer) && !renderer.extensions.has('EXT_color_buffer_float')) {
        type = THREE.HalfFloatType; // some GPUs can't draw into 32-bit float textures; 16-bit is enough for distances
        target.dispose(); target = makeTarget(target.depth); only = undefined;
      }
      if (projectors.length > target.depth || target.width === 1) {
        target.dispose();
        target = makeTarget(Math.max(projectors.length, target.width === 1 ? 4 : target.depth * 2));
        only = undefined;
      }
      const prevTarget = renderer.getRenderTarget(), prevAlpha = renderer.getClearAlpha();
      renderer.getClearColor(clear);
      const prevOverride = scene.overrideMaterial, prevBackground = scene.background;
      scene.overrideMaterial = dist.material;
      scene.background = null;
      renderer.setClearColor(0x000000, 0);
      projectors.forEach((p, i) => {
        if (only && !only.has(p.id)) return;
        (renderer as THREE.WebGLRenderer).setRenderTarget(target as THREE.WebGLRenderTarget, i);
        renderer.clear();
        placeCamera(camera, p);
        dist.lens.fromArray(p.position);
        bodiesExcept(p.id);
        renderer.render(scene, camera);
      });
      bodiesExcept();
      scene.overrideMaterial = prevOverride;
      scene.background = prevBackground;
      (renderer as THREE.WebGLRenderer).setRenderTarget(prevTarget as THREE.WebGLRenderTarget);
      renderer.setClearColor(clear, prevAlpha);
    },
  };
}

// Draws something from every projector with the scene set up for it, all in one go; with `pause`, one at a time and the page free in between.
export async function drawEach<T>(projectors: Projector[], setUp: () => () => void, draw: (p: Projector) => T, pause?: () => Promise<void>): Promise<T[]> {
  const out: T[] = [];
  for (const some of pause ? projectors.map((p) => [p]) : [projectors]) {
    if (out.length) await pause!();
    const putBack = setUp();
    try { for (const p of some) out.push(draw(p)); } finally { putBack(); }
  }
  return out;
}

// CPU-side shadow test for the stats panel and report: each projector's distance map rendered small and read back,
// so a check costs one lookup instead of a ray through every triangle (which takes minutes on a 200k-triangle model).
export async function createOcclusionTester(renderer: AnyRenderer, scene: THREE.Scene, projectors: Projector[], size = 256, pause?: () => Promise<void>) {
  const camera = new THREE.PerspectiveCamera();
  camera.coordinateSystem = renderer.coordinateSystem;
  camera.layers.set(SURFACE_LAYER); camera.layers.enable(BODY_LAYER);
  const dist = distanceMaterial(renderer);
  // draw every map first (one target each) and put the scene back before any read, which may wait on WebGPU
  const drawn = await drawEach(projectors, () => {
    const prevTarget = renderer.getRenderTarget(), prevOverride = scene.overrideMaterial, prevBackground = scene.background;
    const clear = new THREE.Color(); renderer.getClearColor(clear); const prevAlpha = renderer.getClearAlpha();
    scene.overrideMaterial = dist.material; scene.background = null;
    renderer.setClearColor(0x000000, 0);
    return () => {
      bodiesExcept();
      scene.overrideMaterial = prevOverride; scene.background = prevBackground;
      (renderer as THREE.WebGLRenderer).setRenderTarget(prevTarget as THREE.WebGLRenderTarget); renderer.setClearColor(clear, prevAlpha);
    };
  }, (p) => {
    const rt = renderTarget(renderer, size, {});
    placeCamera(camera, p);
    dist.lens.fromArray(p.position);
    bodiesExcept(p.id);
    (renderer as THREE.WebGLRenderer).setRenderTarget(rt as THREE.WebGLRenderTarget); renderer.clear(); renderer.render(scene, camera);
    return { p, rt, m: new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse) };
  }, pause);
  const maps = new Map<string, { m: THREE.Matrix4; data: Float32Array }>();
  for (const d of drawn) { maps.set(d.p.id, { m: d.m, data: await readFloats(renderer, d.rt, size) }); d.rt.dispose(); }
  const v = new THREE.Vector3();
  return (p: Projector, point: [number, number, number], normal?: [number, number, number]) => { // with the wall's normal: exactly where the shader draws shadow
    const e = maps.get(p.id), lens = p.position;
    if (!e) return false;
    v.fromArray(point).applyMatrix4(e.m);
    if (Math.abs(v.x) > 1 || Math.abs(v.y) > 1) return false;
    const x = Math.min(size - 1, Math.floor(((v.x + 1) / 2) * size)), y = Math.min(size - 1, Math.floor(((v.y + 1) / 2) * size));
    const stored = e.data[(y * size + x) * 4];
    if (stored <= 0) return false;
    const blocker = 1 / stored - 1, dist = Math.hypot(point[0] - lens[0], point[1] - lens[1], point[2] - lens[2]);
    if (normal) return blocker < dist - (0.02 + dist * 0.004 / Math.max(0.15, Math.abs(normal.reduce((a, n, i) => a + n * (point[i] - lens[i]), 0)) / dist)); // as analysis/shader.ts
    return blocker < dist - (0.05 + dist * 0.01); // bias grows with distance: one texel covers more there
  };
}
