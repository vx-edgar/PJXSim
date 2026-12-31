// While a group or component is open, everything outside it steps back behind a thin veil of the background colour, like SketchUp.
// Each mesh of the open group first marks its own visible pixels (stencil); the veil then covers the rest.
// shortcut: only the classic WebGL renderer, the beta one shows the blue box alone.
import * as THREE from 'three';
import { HELPER_LAYER } from '../analysis/shadowmaps';

const VEIL = 0.5, OPEN = 2; // OPEN: a bit of its own, beside the selection outline's 1
const all = { transparent: true, depthWrite: false, stencilWrite: true, stencilRef: OPEN, stencilFuncMask: OPEN, stencilWriteMask: OPEN };
const mark = new THREE.MeshBasicMaterial({ ...all, colorWrite: false, side: THREE.DoubleSide, forceSinglePass: true, stencilZPass: THREE.ReplaceStencilOp, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }); // a hair nearer: it lies on the mesh itself

export function createFade(scene: THREE.Scene) {
  const group = new THREE.Group(), marks = new THREE.Group();
  const veil = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ ...all, opacity: VEIL, depthTest: false, toneMapped: false, stencilFunc: THREE.NotEqualStencilFunc }));
  veil.material.color = scene.background as THREE.Color; // the same object: it follows the Scene background slider
  veil.material.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <project_vertex>', 'gl_Position = vec4(position.xy, 0.0, 1.0);'); };
  veil.frustumCulled = false; veil.renderOrder = 4; veil.layers.set(HELPER_LAYER); // over the scene, under the outlines, the beams' own lines and the handles
  group.visible = false; group.add(marks, veil); scene.add(group);
  const shown = (o: THREE.Object3D | null) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
  return {
    // What stays clear; nothing: no fade.
    set(roots: THREE.Object3D[]) {
      marks.clear();
      for (const root of roots) root.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        const m = new THREE.Mesh(o.geometry, mark);
        m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; m.matrixWorld = o.matrixWorld; // the same matrix: it moves along
        m.userData.of = o; m.renderOrder = 3; m.layers.set(HELPER_LAYER);
        marks.add(m);
      });
    },
    // Only for the view on screen: pictures for the report and for Home show the whole scene as it is.
    show(on: boolean) {
      group.visible = on && marks.children.length > 0;
      if (group.visible) for (const m of marks.children as THREE.Mesh[]) { const o = m.userData.of as THREE.Mesh; m.visible = shown(o); m.geometry = o.geometry; }
    },
  };
}
