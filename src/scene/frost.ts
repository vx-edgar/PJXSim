// What stands behind frosted glass, drawn small on its own just before the view: the glass (behind() in analysis/shader.ts) then shows it blurred.
// shortcut: frosted glass behind frosted glass is left out of that picture, draw them one by one from the back if someone needs it.
import * as THREE from 'three';
import { BODY_LAYER, HELPER_LAYER, panes } from '../analysis/shadowmaps';
import { frostOn, type backUniforms } from '../analysis/shader';
import type { AnyRenderer } from '../analysis/gpu';

export function createFrost(renderer: AnyRenderer, u: Record<keyof typeof backUniforms, { value: any }>) {
  let target: THREE.WebGLRenderTarget | null = null, busy = false;
  const size = new THREE.Vector4(), frustum = new THREE.Frustum(), m = new THREE.Matrix4();
  return (scene: THREE.Scene, camera: THREE.Camera) => {
    if (busy) return;
    const frosted = [...panes].filter((o) => o.visible && frostOn(o));
    if (!frosted.length) return;
    frustum.setFromProjectionMatrix(m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    if (!frosted.some((o) => frustum.intersectsObject(o))) return;
    const r = renderer as THREE.WebGLRenderer, was = r.getRenderTarget();
    if (was) size.set(0, 0, was.width, was.height); else r.getViewport(size).multiplyScalar(r.getPixelRatio());
    const k = Math.min(0.5, 1024 / Math.max(size.z, size.w)), w = Math.max(1, Math.round(size.z * k)), h = Math.max(1, Math.round(size.w * k));
    if (!target) {
      target = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
      target.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    } else if (target.width !== w || target.height !== h) target.setSize(w, h);
    const helpers = camera.layers.isEnabled(HELPER_LAYER), clear = r.autoClear;
    busy = true; r.autoClear = true;
    for (const o of frosted) o.visible = false;
    camera.layers.disable(HELPER_LAYER); if (helpers) camera.layers.enable(BODY_LAYER); // the projectors behind it: their plain cases
    r.setRenderTarget(target);
    try { r.render(scene, camera); } finally {
      r.setRenderTarget(was); r.autoClear = clear; busy = false;
      camera.layers.disable(BODY_LAYER); if (helpers) camera.layers.enable(HELPER_LAYER);
      for (const o of frosted) o.visible = true;
    }
    u.uBack.value = target.texture; u.uBackDepth.value = target.depthTexture;
    u.uBackView.value.copy(m); u.uBackInv.value.copy(camera.projectionMatrixInverse); u.uBackScale.value = camera.projectionMatrix.elements[5] * h / 2;
  };
}
