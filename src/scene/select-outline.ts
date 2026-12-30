// A blue line round the silhouette of what is selected, for the analysis maps, where the blue tint would change the colours.
// Each mesh first marks its own pixels (stencil), then is drawn 8 times, moved by the width of the line: only what lies outside the marks shows.
import * as THREE from 'three';

export const BLUE = 0x3fb7ff;
const WIDTH = 2.5, view = new THREE.Vector4(), px = { value: new THREE.Vector2() };
const all = { transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, stencilWrite: true, stencilRef: 1 };
const mark = new THREE.MeshBasicMaterial({ ...all, colorWrite: false, stencilZPass: THREE.ReplaceStencilOp });
const line = new THREE.MeshBasicMaterial({ ...all, color: BLUE, stencilFunc: THREE.NotEqualStencilFunc });
line.onBeforeCompile = (s) => { s.uniforms.uPx = px; s.vertexShader = `uniform vec2 uPx;\n${s.vertexShader}`.replace('#include <project_vertex>', `#include <project_vertex>
  float turn = float(gl_InstanceID) * 0.785398; gl_Position.xy += vec2(cos(turn), sin(turn)) * uPx * gl_Position.w;`); };

export function outlineOver(m: THREE.Mesh, matrix: THREE.Matrix4, layer: number) {
  const ring = new THREE.InstancedMesh(m.geometry, line, 8);
  ring.onBeforeRender = (r) => { r.getCurrentViewport(view); px.value.set(2 / view.z, 2 / view.w).multiplyScalar(WIDTH * r.getPixelRatio()); };
  return [new THREE.Mesh(m.geometry, mark), ring].map((o, i) => { o.matrixAutoUpdate = false; o.matrix.copy(matrix); o.layers.set(layer); o.renderOrder = 5 + i; return o; }); // under the beams' own lines and the handles
}
