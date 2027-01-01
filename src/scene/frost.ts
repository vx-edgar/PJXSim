// What stands behind frosted glass, and what a metal surface mirrors, drawn small on its own just before the view:
// the surface (behind() in analysis/shader.ts) then shows it blurred.
// shortcut: frosted glass behind frosted glass is left out of that picture, draw them one by one from the back if someone needs it.
import * as THREE from 'three';
import { BODY_LAYER, HELPER_LAYER, panes } from '../analysis/shadowmaps';
import { frostOn, type backUniforms, type mirrorUniforms } from '../analysis/shader';
import type { AnyRenderer } from '../analysis/gpu';

// light: its light copy, if it has one (sync.ts). blank: what its shader holds while there is no picture for it
export interface Metal { root: THREE.Object3D; light: () => THREE.Object3D | undefined; u: ReturnType<typeof mirrorUniforms>; blank?: [any, any]; plane?: THREE.Plane | null; box?: THREE.Box3 }
const MOST = 6; // shortcut: only the six biggest metal surfaces in the view mirror what is around them, as each one draws the scene again; the others keep their hot spot

// The plane a surface lies in, seen from its root; null when it is round or has more than one side.
function planeOf(root: THREE.Object3D): THREE.Plane | null {
  const inv = root.matrixWorld.clone().invert(), t = new THREE.Triangle(), n = new THREE.Vector3(), size = boxOf(root).getSize(new THREE.Vector3()).length();
  let plane: THREE.Plane | null = null, flat = true;
  root.traverse((o) => {
    const g = (o as THREE.Mesh).geometry, pos = g?.getAttribute('position');
    if (!flat || !(o as THREE.Mesh).isMesh || !pos || o.userData.structure) return;
    const m = inv.clone().multiply(o.matrixWorld), count = g.index?.count ?? pos.count, at = (i: number) => g.index?.getX(i) ?? i;
    for (let i = 0; i < count && flat; i += 3) {
      t.setFromAttributeAndIndices(pos, at(i), at(i + 1), at(i + 2)); for (const p of [t.a, t.b, t.c]) p.applyMatrix4(m);
      if (t.getArea() < 1e-9) continue;
      if (!plane) plane = new THREE.Plane().setFromNormalAndCoplanarPoint(t.getNormal(n), t.a);
      flat = Math.abs(plane.normal.dot(t.getNormal(n))) > 0.9999 && Math.abs(plane.distanceToPoint(t.a)) < 1e-3 * size;
    }
  });
  return flat ? plane : null;
}
const boxOf = (root: THREE.Object3D) => { const b = new THREE.Box3(); root.traverse((o) => { if ((o as THREE.Mesh).isMesh) b.expandByObject(o); }); return b; };

// Depth alone, a hair further back, drawn before everything else: a metal's costly mirror is then worked out only for the faces you see.
const depthOnly = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 });

export function createFrost(renderer: AnyRenderer, u: Record<keyof typeof backUniforms, { value: any }>, metals: Map<string, Metal>, scene: THREE.Scene) {
  const first = new THREE.Group(); first.visible = false; scene.add(first); // depthOnly, a mesh for each one of the mirroring metals
  let target: THREE.WebGLRenderTarget | null = null, busy = false;
  const flat: THREE.WebGLRenderTarget[] = [], round: THREE.WebGLRenderTarget[] = []; // the pictures of the metals, at most MOST of each shape: every drawing uses them again
  const size = new THREE.Vector4(), frustum = new THREE.Frustum(), m = new THREE.Matrix4();
  const r = renderer as THREE.WebGLRenderer;
  // The scene without `hidden` into a target (made, or fitted to w x h).
  function draw(into: THREE.WebGLRenderTarget | null, w: number, h: number, scene: THREE.Scene, camera: THREE.Camera, hidden: THREE.Object3D[]) {
    if (!into) {
      into = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
      into.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    } else if (into.width !== w || into.height !== h) into.setSize(w, h);
    const was = r.getRenderTarget(), helpers = camera.layers.isEnabled(HELPER_LAYER), clear = r.autoClear;
    busy = true; r.autoClear = true;
    for (const o of hidden) o.visible = false;
    camera.layers.disable(HELPER_LAYER); if (helpers) camera.layers.enable(BODY_LAYER); // the projectors in it: their plain cases
    r.setRenderTarget(into);
    try { r.render(scene, camera); } finally {
      r.setRenderTarget(was); r.autoClear = clear; busy = false;
      camera.layers.disable(BODY_LAYER); if (helpers) camera.layers.enable(HELPER_LAYER);
      for (const o of hidden) o.visible = true;
    }
    return into;
  }

  // A flat metal: the view from behind it, mirrored in its plane, with all that is behind the plane cut off (the near plane laid onto it).
  function mirrored(camera: THREE.Camera, plane: THREE.Plane) {
    const c = camera.clone() as THREE.PerspectiveCamera, fwd = camera.getWorldDirection(new THREE.Vector3()), up = new THREE.Vector3(0, 1, 0).transformDirection(camera.matrixWorld);
    plane = plane.clone(); if (plane.distanceToPoint(c.position.setFromMatrixPosition(camera.matrixWorld)) < 0) plane.negate();
    c.position.addScaledVector(plane.normal, -2 * plane.distanceToPoint(c.position));
    c.up.copy(up.reflect(plane.normal)); c.lookAt(c.position.clone().add(fwd.reflect(plane.normal))); c.updateMatrixWorld(true);
    const p = c.projectionMatrix.copy(camera.projectionMatrix), e = p.elements; e[8] *= -1; e[12] *= -1; // left and right change places
    // Lengyel, Oblique View Frustum Depth Projection and Clipping (terathon.com/lengyel/Lengyel-Oblique.pdf)
    const cut = plane.clone().applyMatrix4(c.matrixWorldInverse), k = new THREE.Vector4(cut.normal.x, cut.normal.y, cut.normal.z, cut.constant), gpu = c.coordinateSystem === THREE.WebGPUCoordinateSystem;
    const far = new THREE.Vector4(Math.sign(k.x), Math.sign(k.y), 1, 1).applyMatrix4(p.clone().invert());
    k.multiplyScalar((gpu ? 1 : 2) / k.dot(far));
    e[2] = k.x - (gpu ? 0 : e[3]); e[6] = k.y - (gpu ? 0 : e[7]); e[10] = k.z - (gpu ? 0 : e[11]); e[14] = k.w - (gpu ? 0 : e[15]);
    c.projectionMatrixInverse.copy(p).invert();
    return c;
  }
  // A round one, or one with several sides: a wide view from its middle towards the viewer.
  function outward(camera: THREE.Camera, box: THREE.Box3) {
    const c = new THREE.PerspectiveCamera(130, 1, 0.05, 5000), at = box.getCenter(c.position);
    c.coordinateSystem = camera.coordinateSystem; c.updateProjectionMatrix(); c.layers.mask = camera.layers.mask;
    if ((camera as THREE.OrthographicCamera).isOrthographicCamera) c.lookAt(at.clone().sub(camera.getWorldDirection(new THREE.Vector3()))); else c.lookAt(new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld));
    c.updateMatrixWorld(true);
    return c;
  }

  const lay = (roots: THREE.Object3D[]) => {
    let i = 0;
    for (const root of roots) root.traverse((o) => {
      const of = o as THREE.Mesh; if (!of.isMesh || o.userData.structure) return;
      let d = first.children[i++] as THREE.Mesh | undefined;
      if (!d) { first.add(d = new THREE.Mesh(of.geometry, depthOnly)); d.matrixAutoUpdate = d.matrixWorldAutoUpdate = false; d.renderOrder = -1; d.layers.set(HELPER_LAYER); d.raycast = () => {}; }
      d.geometry = of.geometry; d.matrixWorld.copy(of.matrixWorld);
    });
    for (const d of first.children.slice(i)) d.removeFromParent();
    first.visible = i > 0;
  };
  scene.onAfterRender = () => { if (!busy) first.visible = false; }; // for the view alone: never in shadows, figures or the mirror pictures

  // mirrors: does this view show what the metals mirror at all?
  return (camera: THREE.Camera, mirrors: boolean) => {
    if (busy) return;
    const frosted = [...panes].filter((o) => o.visible && frostOn(o) > 0);
    if (!frosted.length && !metals.size) return;
    frustum.setFromProjectionMatrix(m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem);
    const was = r.getRenderTarget();
    if (was) size.set(0, 0, was.width, was.height); else r.getViewport(size).multiplyScalar(r.getPixelRatio());
    const k = Math.min(0.5, 1024 / Math.max(size.z, size.w)), w = Math.max(1, Math.round(size.z * k)), h = Math.max(1, Math.round(size.w * k));

    const seen: { metal: Metal; big: number }[] = [], eye = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld);
    for (const metal of metals.values()) {
      const x = metal.u; x.uMirror.value = 0; // also while the others' pictures are drawn, one of which may go where its own last one was
      metal.blank ??= [x.uBack.value, x.uBackDepth.value]; [x.uBack.value, x.uBackDepth.value] = metal.blank;
      if (!mirrors || !metal.root.visible || !metal.root.children.length) continue;
      const box = boxOf(metal.root);
      if (!box.isEmpty() && frustum.intersectsBox(box)) { metal.box = box; seen.push({ metal, big: box.getSize(new THREE.Vector3()).length() / Math.max(0.1, box.distanceToPoint(eye)) }); }
    }
    const used = [0, 0], drawn = seen.sort((a, b) => b.big - a.big).slice(0, MOST).map(({ metal }) => {
      if (metal.plane === undefined) metal.plane = planeOf(metal.root);
      const plane = metal.plane?.clone().applyMatrix4(metal.root.matrixWorld), c = plane ? mirrored(camera, plane) : outward(camera, metal.box!);
      const light = metal.light(), hidden = [metal.root, ...(light?.visible ? [light] : []), ...frosted], side = Math.min(1024, Math.max(w, h));
      const pool = plane ? flat : round, i = used[+!plane]++, t = pool[i] = draw(pool[i] ?? null, plane ? w : side, plane ? h : side, scene, c, hidden), x = metal.u;
      x.uBackInv.value.copy(c.projectionMatrixInverse); x.uBackView.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
      x.uBackScale.value = c.projectionMatrix.elements[5] * t.height / 2; x.uBackAt.value.copy(c.position); c.getWorldDirection(x.uBackFwd.value);
      return { x, t, of: metal.root.userData, shown: light?.visible ? light : metal.root };
    });
    for (const { x, t, of } of drawn) { x.uBack.value = t.texture; x.uBackDepth.value = t.depthTexture; x.uMirror.value = of.metal; x.uFrost.value = of.spread; }
    const early = () => lay(drawn.map((d) => d.shown));

    if (!frosted.some((o) => frustum.intersectsObject(o))) return early();
    target = draw(target, w, h, scene, camera, frosted);
    u.uBack.value = target.texture; u.uBackDepth.value = target.depthTexture;
    u.uBackView.value.copy(m); u.uBackInv.value.copy(camera.projectionMatrixInverse); u.uBackScale.value = camera.projectionMatrix.elements[5] * h / 2;
    early();
  };
}
