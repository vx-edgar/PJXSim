// What differs between the two renderers (classic WebGLRenderer, or three.js WebGPURenderer chosen in Settings):
// render targets, float support, small helper materials and reading pixels back (only async on WebGPU).
import * as THREE from 'three';
import * as GPU from 'three/webgpu';
import { Fn, uniform, positionWorld, length, float, vec4 } from 'three/tsl';

export type AnyRenderer = THREE.WebGLRenderer | GPU.WebGPURenderer;
export const isNodeRenderer = (r: AnyRenderer): r is GPU.WebGPURenderer => (r as GPU.WebGPURenderer).isWebGPURenderer === true;

export const floatType = (r: AnyRenderer) => (isNodeRenderer(r) || r.extensions.has('EXT_color_buffer_float') ? THREE.FloatType : THREE.HalfFloatType);

export function renderTarget(r: AnyRenderer, size: number, opts: { depth?: number; format?: THREE.PixelFormat; type?: THREE.TextureDataType }) {
  const o = { type: opts.type ?? floatType(r), format: opts.format ?? THREE.RGBAFormat, depthBuffer: true };
  if (isNodeRenderer(r)) return new GPU.RenderTarget(size, size, { ...o, depth: opts.depth ?? 1 });
  return opts.depth ? new THREE.WebGLArrayRenderTarget(size, size, opts.depth, o) : new THREE.WebGLRenderTarget(size, size, o);
}

// RGBA floats of a size x size target, bottom row first on both renderers (WebGPU reads top row first: flipped here).
export async function readFloats(r: AnyRenderer, rt: THREE.RenderTarget, size: number): Promise<Float32Array> {
  const fromHalf = (h: Uint16Array) => Float32Array.from(h, THREE.DataUtils.fromHalfFloat);
  if (!isNodeRenderer(r)) {
    // async: the page keeps responding while the GPU finishes (a plain read stalls it, for seconds on big scenes)
    if (rt.texture.type === THREE.FloatType) return r.readRenderTargetPixelsAsync(rt as THREE.WebGLRenderTarget, 0, 0, size, size, new Float32Array(size * size * 4)) as Promise<Float32Array>;
    return fromHalf(await r.readRenderTargetPixelsAsync(rt as THREE.WebGLRenderTarget, 0, 0, size, size, new Uint16Array(size * size * 4)) as Uint16Array);
  }
  const raw = await r.readRenderTargetPixelsAsync(rt, 0, 0, size, size);
  const d = raw instanceof Float32Array ? raw : fromHalf(raw as Uint16Array);
  if (r.coordinateSystem !== THREE.WebGPUCoordinateSystem) return d; // the WebGL 2 fallback reads bottom row first already
  const out = new Float32Array(d.length), row = size * 4;
  for (let y = 0; y < size; y++) out.set(d.subarray(y * row, (y + 1) * row), (size - 1 - y) * row);
  return out;
}

// A material that writes 1 / (1 + distance to the lens) in red: 0 (the clear colour) means "nothing in the way".
// One per renderer, kept: a disposed material's shader is thrown away and compiled again next time (slow on Windows / Mac GPUs).
const distanceCache = new WeakMap<object, { material: THREE.Material; lens: THREE.Vector3 }>();
export function distanceMaterial(r: AnyRenderer) {
  let d = distanceCache.get(r);
  if (!d) distanceCache.set(r, d = makeDistanceMaterial(r));
  return d;
}
function makeDistanceMaterial(r: AnyRenderer) {
  const lens = new THREE.Vector3();
  if (isNodeRenderer(r)) {
    const m = new GPU.NodeMaterial();
    m.side = THREE.DoubleSide;
    m.blending = THREE.NoBlending; // targets have no alpha to blend with
    m.fragmentNode = Fn(() => vec4(float(1).div(length(positionWorld.sub(uniform(lens))).add(1)), 0, 0, 1))();
    return { material: m as THREE.Material, lens };
  }
  const m = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uLens: { value: lens } },
    vertexShader: 'varying vec3 vWorld; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: 'uniform vec3 uLens; varying vec3 vWorld; void main(){ gl_FragColor = vec4(1.0 / (1.0 + length(vWorld - uLens)), 0.0, 0.0, 1.0); }',
  });
  return { material: m as THREE.Material, lens };
}
