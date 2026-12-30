// Shadows: each projector renders distance-to-lens into one layer of a float array texture.
// The array grows as projectors are added, so there is no fixed projector limit.
import * as THREE from 'three';
import type { Projector } from '../model/types';
import { frustumAtUnit } from '../model/frustum';
import { basis } from '../model/projector';
import { add, dot, scale, sub } from '../core/vec';
import { distanceMaterial, paneMaterial, readFloats, renderTarget, isNodeRenderer, type AnyRenderer } from './gpu';

export const SURFACE_LAYER = 0;
export const HELPER_LAYER = 1; // projector gizmos, grid, handles: never cast shadows
export const BODY_LAYER = 2; // a solid stand-in for each projector's case, seen only from the lenses: it blocks the others' light
export const LIGHT_LAYER = 3; // light copies of big models, drawn while something moves (scene/light-model.ts)
export const PANE_LAYER = 4; // glass is on this one too: drawn by itself, to know how much light it lets through
export const panes = new Set<THREE.Object3D>(); // every mesh of see-through surfaces (scene/sync.ts)
// Runs draw() without the glass: light goes on through it.
export function withoutPanes(draw: () => void) {
  const shown = [...panes].filter((o) => o.visible);
  for (const o of shown) o.visible = false;
  try { draw(); } finally { for (const o of shown) o.visible = true; }
}
export const bodies = new Map<string, THREE.Object3D>(); // projector id → its stand-in (gizmos.ts)
// A lens never sees its own case; undefined shows them all again.
export const bodiesExcept = (id?: string) => bodies.forEach((o, k) => { o.visible = k !== id; });
const SIZE = 1024;
export const MOVING_SIZE = 512; // of the maps for the light copies, only seen while something moves: a quarter of the memory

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

// Room for n lenses, a few to spare: a map of 1024 x 1024 takes 2 MB, so the array must not double when one lens is added.
export const layersFor = (n: number) => Math.max(4, Math.ceil(n / 8) * 8);

export function createShadowMaps(renderer: AnyRenderer, size = SIZE) {
  let target = makeTarget(4), glass: ReturnType<typeof makeTarget> | null = null; // glass: distance and transparency of the first pane, only while there is any
  const camera = new THREE.PerspectiveCamera();
  camera.coordinateSystem = renderer.coordinateSystem;
  camera.layers.set(SURFACE_LAYER); camera.layers.enable(BODY_LAYER); camera.layers.enable(LIGHT_LAYER);
  const clear = new THREE.Color();
  const dist = distanceMaterial(renderer);

  const paneCamera = new THREE.PerspectiveCamera(), pane = paneMaterial(renderer);
  paneCamera.coordinateSystem = renderer.coordinateSystem; paneCamera.layers.set(PANE_LAYER);

  function makeTarget(depth: number, format: THREE.PixelFormat = THREE.RedFormat) {
    // half floats: half the memory, and every GPU can draw into them (2 cm at 50 m, well inside the shadow bias)
    const t = renderTarget(renderer, size, { depth, type: THREE.HalfFloatType, format });
    t.texture.minFilter = t.texture.magFilter = THREE.NearestFilter;
    return t;
  }

  let triangles = 0;
  return {
    get texture() { return target.texture; },
    get panes() { return glass?.texture ?? null; }, // null: no glass on stage
    get triangles() { return triangles; }, // that the last map drew
    // Redraw all layers, or only the projectors named in `only` (used while dragging).
    render(scene: THREE.Scene, projectors: Projector[], only?: Set<string>) {
      const room = layersFor(projectors.length);
      if (projectors.length > target.depth || room < target.depth / 2) { // too few, or another project's many
        target.dispose();
        target = makeTarget(room);
        only = undefined;
      }
      if (glass && (!panes.size || glass.depth !== target.depth)) { glass.dispose(); glass = null; }
      if (!glass && panes.size) { glass = makeTarget(target.depth, THREE.RGFormat); only = undefined; }
      const prevTarget = renderer.getRenderTarget(), prevAlpha = renderer.getClearAlpha();
      renderer.getClearColor(clear);
      const prevOverride = scene.overrideMaterial, prevBackground = scene.background;
      scene.overrideMaterial = dist.material;
      scene.background = null;
      renderer.setClearColor(0x000000, 0);
      const auto = scene.matrixWorldAutoUpdate; // nothing moves between the maps: one walk through the scene, not one for each
      scene.updateMatrixWorld(); scene.matrixWorldAutoUpdate = false;
      projectors.forEach((p, i) => {
        if (only && !only.has(p.id)) return;
        (renderer as THREE.WebGLRenderer).setRenderTarget(target as THREE.WebGLRenderTarget, i);
        renderer.clear();
        placeCamera(camera, p);
        dist.lens.fromArray(p.position);
        bodiesExcept(p.id);
        const seen = renderer.info.render, had = isNodeRenderer(renderer) ? seen.triangles : 0; // WebGPU adds up over a frame
        if (!glass) renderer.render(scene, camera); else withoutPanes(() => renderer.render(scene, camera));
        triangles = seen.triangles - had;
        if (!glass) return;
        (renderer as THREE.WebGLRenderer).setRenderTarget(glass as THREE.WebGLRenderTarget, i);
        renderer.clear();
        placeCamera(paneCamera, p); pane.lens.fromArray(p.position);
        scene.overrideMaterial = pane.material;
        renderer.render(scene, paneCamera);
        scene.overrideMaterial = dist.material;
      });
      bodiesExcept();
      scene.matrixWorldAutoUpdate = auto;
      scene.overrideMaterial = prevOverride;
      scene.background = prevBackground;
      (renderer as THREE.WebGLRenderer).setRenderTarget(prevTarget as THREE.WebGLRenderTarget);
      renderer.setClearColor(clear, prevAlpha);
    },
  };
}

// Draws something from every projector with the scene set up for it, all in one go; with `pause`, one at a time and the page free in between.
// `read` takes what was drawn off the graphics card, with the scene put back (it may wait): one at a time, only one projector's targets are held.
export async function drawEach<T, R>(projectors: Projector[], setUp: () => () => void, draw: (p: Projector) => T, read: (drawn: T) => Promise<R>, pause?: () => Promise<void>): Promise<R[]> {
  const out: R[] = [];
  for (const some of pause ? projectors.map((p) => [p]) : [projectors]) {
    if (out.length) await pause!();
    const putBack = setUp(), drawn: T[] = [];
    try { for (const p of some) drawn.push(draw(p)); } finally { putBack(); }
    for (const d of drawn) out.push(await read(d));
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
  const maps = new Map(await drawEach(projectors, () => {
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
    (renderer as THREE.WebGLRenderer).setRenderTarget(rt as THREE.WebGLRenderTarget); renderer.clear(); withoutPanes(() => renderer.render(scene, camera));
    return { p, rt, m: new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse) };
  }, async (d) => {
    const all = await readFloats(renderer, d.rt, size), data = new Float32Array(size * size); // the distance is in red: keeping the other three took 4 times the memory
    for (let i = 0; i < data.length; i++) data[i] = all[i * 4];
    d.rt.dispose();
    return [d.p.id, { m: d.m, data }] as const;
  }, pause));
  const v = new THREE.Vector3();
  return (p: Projector, point: [number, number, number], normal?: [number, number, number]) => { // with the wall's normal: exactly where the shader draws shadow
    const e = maps.get(p.id), lens = p.position;
    if (!e) return false;
    v.fromArray(point).applyMatrix4(e.m);
    if (Math.abs(v.x) > 1 || Math.abs(v.y) > 1) return false;
    const x = Math.min(size - 1, Math.floor(((v.x + 1) / 2) * size)), y = Math.min(size - 1, Math.floor(((v.y + 1) / 2) * size));
    const stored = e.data[y * size + x];
    if (stored <= 0) return false;
    const blocker = 1 / stored - 1, dist = Math.hypot(point[0] - lens[0], point[1] - lens[1], point[2] - lens[2]);
    if (normal) return blocker < dist - (0.02 + dist * 0.004 / Math.max(0.15, Math.abs(normal.reduce((a, n, i) => a + n * (point[i] - lens[i]), 0)) / dist)); // as analysis/shader.ts
    return blocker < dist - (0.05 + dist * 0.01); // bias grows with distance: one texel covers more there
  };
}
