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
  let target = makeTarget(4);
  const camera = new THREE.PerspectiveCamera();
  camera.layers.set(SURFACE_LAYER);
  const clear = new THREE.Color();

  function makeTarget(depth: number) {
    const t = new THREE.WebGLArrayRenderTarget(SIZE, SIZE, depth, { type: THREE.FloatType, format: THREE.RedFormat, depthBuffer: true });
    t.texture.minFilter = t.texture.magFilter = THREE.NearestFilter;
    return t;
  }

  return {
    get texture() { return target.texture; },
    // Redraw all layers, or only the projector named in `only` (used while dragging).
    render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, projectors: Projector[], only?: string) {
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
