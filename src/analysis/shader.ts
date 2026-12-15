// One shader colours every surface for the active analysis mode.
// Per-point maths mirrors src/model/photometry.ts (luxAt, pixelSizeAt, acuityAt): keep them in step.
// Projector data lives in a float texture (one row per projector), so there's no fixed projector count.
import * as THREE from 'three';
import type { AnalysisMode, Project, Projector, Vec3 } from '../model/types';
import { basis } from '../model/projector';
import { frustumAtUnit } from '../model/frustum';

export const MODE_INDEX: Record<AnalysisMode, number> = { coverage: 0, overlap: 1, pixels: 2, brightness: 3, acuity: 4 };
export const RAMP_CSS = 'linear-gradient(90deg, #2c3cb4, #1fa6e0, #3ccf6e, #f2d43a, #e8452c)';
// Same ramp as the shader's ramp(), for legend swatches.
const STOPS = [[0.17, 0.24, 0.71], [0.12, 0.65, 0.88], [0.24, 0.81, 0.43], [0.95, 0.83, 0.23], [0.91, 0.27, 0.17]];
export function rampCss(t: number) {
  const x = Math.min(Math.max(t, 0), 1) * 4, i = Math.min(3, Math.floor(x)), f = x - i;
  const c = STOPS[i].map((a, k) => a + (STOPS[i + 1][k] - a) * f);
  return `rgb(${c.map((v) => Math.round(Math.pow(v, 1 / 2.2) * 255)).join(',')})`; // shader colours are linear; screen is sRGB
}
const ROW = 7; // texels per projector
export const PATTERN_INDEX: Record<string, number> = { grid: 1, checker: 2, bars: 3, white: 4 };

const vertexShader = /* glsl */ `
out vec3 vWorld;
out vec3 vNormal;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const fragmentShader = /* glsl */ `
precision highp float;
precision highp sampler2DArray;
layout(location = 0) out vec4 fragColor;
uniform int uCount;
uniform int uMode;
uniform int uPixelUnit;      // 0 mm, 1 px/m
uniform int uBrightUnit;     // 0 lux, 1 nits
uniform vec2 uRange;
uniform float uEfficiency;
uniform sampler2D uData;
uniform sampler2DArray uShadow;
uniform vec3 uEye;
uniform int uHasEye;
uniform float uDim;
uniform int uSteps;          // 0 smooth, else number of colour bands          // 1 = normal; < 1 dims (hidden-in-analysis look)
in vec3 vWorld;
in vec3 vNormal;

vec4 px(int k, int i) { return texelFetch(uData, ivec2(k, i), 0); }

// Test patterns in the projector's own image space (uv 0..1, aspect = image width / height).
float gridLine(vec2 g) { vec2 w = fwidth(g) * 1.2; vec2 d = abs(fract(g - 0.5) - 0.5) / max(w, vec2(1e-5)); return 1.0 - clamp(min(d.x, d.y), 0.0, 1.0); }
vec3 testPattern(int kind, vec2 uv, float aspect, vec3 tint) {
  if (kind == 4) return vec3(1.0);
  if (kind == 3) {
    int b = int(clamp(uv.x * 8.0, 0.0, 7.99));
    vec3 bars[8] = vec3[8](vec3(1.0), vec3(1.0, 1.0, 0.0), vec3(0.0, 1.0, 1.0), vec3(0.0, 1.0, 0.0), vec3(1.0, 0.0, 1.0), vec3(1.0, 0.0, 0.0), vec3(0.0, 0.0, 1.0), vec3(0.0));
    return uv.y < 0.12 ? vec3(uv.x) : bars[b];
  }
  vec2 cells = vec2(16.0, max(1.0, floor(16.0 / aspect + 0.5)));
  if (kind == 2) {
    vec2 c = floor(uv * cells);
    return mod(c.x + c.y, 2.0) < 1.0 ? vec3(1.0) : tint * 0.35;
  }
  vec3 col = tint * 0.28;
  float line = gridLine(uv * cells);
  vec2 q = (uv - 0.5) * vec2(aspect, 1.0);
  float ring = 1.0 - clamp(abs(length(q) - 0.42) / (fwidth(length(q)) * 1.5), 0.0, 1.0);
  float cross = 1.0 - clamp(min(abs(q.x), abs(q.y)) / (fwidth(q.x) * 2.0), 0.0, 1.0);
  float edge = step(min(min(uv.x, 1.0 - uv.x) * aspect, min(uv.y, 1.0 - uv.y)), 0.01);
  return mix(col, vec3(1.0), max(max(line * 0.8, ring), max(cross, edge)));
}

vec3 ramp(float t) {
  t = clamp(t, 0.0, 1.0) * 4.0;
  vec3 c0 = vec3(0.17, 0.24, 0.71), c1 = vec3(0.12, 0.65, 0.88), c2 = vec3(0.24, 0.81, 0.43), c3 = vec3(0.95, 0.83, 0.23), c4 = vec3(0.91, 0.27, 0.17);
  if (t < 1.0) return mix(c0, c1, t);
  if (t < 2.0) return mix(c1, c2, t - 1.0);
  if (t < 3.0) return mix(c2, c3, t - 2.0);
  return mix(c3, c4, t - 3.0);
}

void main() {
  vec3 n = normalize(vNormal);
  if (!gl_FrontFacing) n = -n;
  float shade = 0.55 + 0.45 * abs(dot(n, normalize(vec3(0.3, 0.8, 0.5))));
  vec3 base = vec3(0.34) * shade;

  int count = 0;
  bool shadowed = false;
  vec3 colorSum = vec3(0.0);
  float lux = 0.0;
  float pix = 1e9;
  int patterns = 0;
  vec3 patternSum = vec3(0.0);

  for (int i = 0; i < uCount; i++) {
    // fetch per-projector data only as far as this pixel gets: most pixels miss most projectors
    vec4 a = px(0, i), f = px(3, i);
    vec3 d = vWorld - a.xyz;
    float z = dot(d, f.xyz);
    if (z <= 0.0) continue;
    vec4 r = px(1, i), u = px(2, i), fr = px(4, i);
    float x = dot(d, r.xyz) / z, y = dot(d, u.xyz) / z;
    if (x < fr.x || x > fr.y || y < fr.z || y > fr.w) continue;
    float dist = length(d);
    float cosT = dot(n, -d / dist);
    if (cosT <= 0.0) continue;
    vec2 uv = vec2((x - fr.x) / (fr.y - fr.x), (y - fr.z) / (fr.w - fr.z));
    float s = texture(uShadow, vec3(uv, float(i))).r;
    float occluder = s > 0.0 ? 1.0 / s - 1.0 : 1e9;
    float bias = 0.02 + dist * 0.004 / max(cosT, 0.15);
    if (occluder < dist - bias) { shadowed = true; continue; }
    vec4 c = px(5, i), t = px(6, i);
    count++;
    colorSum += c.rgb;
    if (t.x > 0.5) { patterns++; patternSum += testPattern(int(t.x + 0.5), uv, (fr.y - fr.x) / (fr.w - fr.z) * t.y, c.rgb); }
    float area = z * z * (fr.y - fr.x) * (fr.w - fr.z);
    float cosA = z / dist;
    lux += a.w * uEfficiency / area * cosT / cosA;
    pix = min(pix, 1000.0 * sqrt(area / r.w * cosA / cosT));
  }

  vec3 col = base;
  float stripe = step(0.5, fract((vWorld.x + vWorld.y + vWorld.z) * 6.0));
  if (uMode == 0) {
    if (count == 1) col = mix(base, colorSum, 0.7);
    else if (count > 1) col = mix(colorSum / float(count), vec3(1.0), 0.25 + 0.25 * stripe);
    else if (shadowed) col = mix(base * 0.5, vec3(0.5, 0.05, 0.08), 0.35 * stripe + 0.25);
  } else if (uMode == 1) {
    if (count == 1) col = mix(base, vec3(0.24, 0.81, 0.43), 0.75);
    else if (count == 2) col = vec3(0.95, 0.83, 0.23);
    else if (count > 2) col = vec3(0.91, 0.27, 0.17);
    else if (shadowed) col = base * 0.5;
  } else if (uMode == 4) {
    if (count > 0 && uHasEye == 1) {
      float arcmin = pix / 1000.0 / length(uEye - vWorld) * 3437.7468;
      col = (arcmin < 1.0 ? vec3(0.24, 0.81, 0.43) : arcmin < 2.0 ? vec3(0.95, 0.75, 0.2) : vec3(0.91, 0.27, 0.17)) * (0.75 + 0.25 * shade);
    } else if (shadowed) col = base * 0.5;
  } else if (count > 0) {
    float v = uMode == 2 ? (uPixelUnit == 1 ? 1000.0 / pix : pix) : (uBrightUnit == 1 ? lux / 3.14159265 : lux);
    float t = clamp((v - uRange.x) / max(uRange.y - uRange.x, 1e-6), 0.0, 1.0);
    if (uSteps > 0) t = (min(floor(t * float(uSteps)), float(uSteps) - 1.0) + 0.5) / float(uSteps);
    col = ramp(t) * (0.75 + 0.25 * shade);
  } else if (shadowed) {
    col = base * 0.5;
  }
  if (patterns > 0) col = min(patternSum, vec3(1.0)) * (0.85 + 0.15 * shade); // overlapping patterns add up, like light
  fragColor = vec4(col * uDim, 1.0);
  fragColor = linearToOutputTexel(fragColor);
}`;

export function createAnalysisMaterial(shadow: THREE.Texture) {
  const data = new THREE.DataTexture(new Float32Array(ROW * 4 * 4), ROW, 4, THREE.RGBAFormat, THREE.FloatType);
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, side: THREE.DoubleSide, vertexShader, fragmentShader,
    uniforms: {
      uCount: { value: 0 }, uMode: { value: 0 }, uPixelUnit: { value: 0 }, uBrightUnit: { value: 0 },
      uRange: { value: new THREE.Vector2(0, 1) }, uEfficiency: { value: 1 },
      uData: { value: data }, uShadow: { value: shadow },
      uEye: { value: new THREE.Vector3() }, uHasEye: { value: 0 }, uDim: { value: 1 }, uSteps: { value: 8 },
    },
  });
}

const tmp = new THREE.Color();

export function updateAnalysisUniforms(mat: THREE.ShaderMaterial, project: Project, projectors: Projector[], shadow: THREE.Texture, eye: Vec3 | null) {
  const u = mat.uniforms, s = project.settings;
  u.uCount.value = projectors.length;
  u.uMode.value = MODE_INDEX[s.mode];
  u.uPixelUnit.value = s.pixelUnit === 'px/m' ? 1 : 0;
  u.uBrightUnit.value = s.brightnessUnit === 'nits' ? 1 : 0;
  const range = s.mode === 'pixels' ? s.ranges.pixels : s.ranges.brightness;
  u.uRange.value.set(range[0], range[1]);
  u.uEfficiency.value = s.efficiency;
  u.uSteps.value = s.steps ?? 8;
  u.uShadow.value = shadow;
  u.uHasEye.value = eye ? 1 : 0;
  if (eye) u.uEye.value.fromArray(eye);

  let tex = u.uData.value as THREE.DataTexture;
  if (tex.image.height < projectors.length) {
    tex.dispose();
    const h = Math.max(projectors.length, tex.image.height * 2);
    tex = u.uData.value = new THREE.DataTexture(new Float32Array(ROW * 4 * h), ROW, h, THREE.RGBAFormat, THREE.FloatType);
  }
  const a = tex.image.data as Float32Array;
  projectors.forEach((p, i) => {
    const b = basis(p), f = frustumAtUnit(p), o = i * ROW * 4;
    tmp.set(p.color);
    a.set([...p.position, p.lumens, ...b.right, p.resX * p.resY, ...b.up, 0, ...b.forward, 0, f.left, f.right, f.bottom, f.top, tmp.r, tmp.g, tmp.b, 1,
      p.pattern ? PATTERN_INDEX[p.pattern] : 0, 1, 0, 0], o);
  });
  tex.needsUpdate = true;
}
