// Everything the WebGPU renderer needs from three/webgpu, in one module that loads only when that renderer is chosen
// (Settings → Graphics): a classic WebGL session never downloads it.
import * as THREE from 'three';
import * as GPU from 'three/webgpu';
import { gainOn, throughOn } from './shader';
import { Fn, uniform, positionWorld, normalWorldGeometry, normalize, dot, select, length, float, vec4 } from 'three/tsl';
export { WebGPURenderer } from 'three/webgpu';
export { createNodeAnalysisMaterial, updateNodeAnalysis } from './node-shader';

export const nodeTarget = (size: number, o: { type: THREE.TextureDataType; format: THREE.PixelFormat; depthBuffer: boolean; depth: number }) => new GPU.RenderTarget(size, size, o);

const through = () => uniform(0).onObjectUpdate(({ object }: any) => throughOn(object));
const flat = (m: GPU.NodeMaterial) => {
  m.side = THREE.DoubleSide;
  m.blending = THREE.NoBlending; // targets have no alpha to blend with
  return m;
};
// 1 / (1 + distance to the lens) in red (see distanceMaterial in gpu.ts)
export function nodeDistanceMaterial(lens: THREE.Vector3, pane = false): THREE.Material {
  const m = flat(new GPU.NodeMaterial());
  m.fragmentNode = Fn(() => vec4(float(1).div(length(positionWorld.sub(uniform(lens))).add(1)), pane ? through() : 0, 0, 1))();
  return m;
}
// pass 0: world position, w = 1 on a counted surface, 0.5 on one that only blocks light; pass 1: normal turned to the lens, and what glass lets through (see lit-samples.ts)
export function nodeLitMaterial(pass: 0 | 1, counted: boolean, lens: THREE.Vector3): THREE.Material {
  const m = flat(new GPU.NodeMaterial());
  m.fragmentNode = pass === 0 ? vec4(positionWorld, counted ? uniform(1).onObjectUpdate(({ object }: any) => 1 + gainOn(object)) : 0.5) : Fn(() => {
    const glass = through();
    const n = normalize(normalWorldGeometry).toVar();
    return vec4(select(dot(n, uniform(lens).sub(positionWorld)).lessThan(0), n.negate(), n), glass);
  })();
  return m;
}
