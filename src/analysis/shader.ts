// One shader colours every surface for the active analysis mode.
// Per-point maths mirrors src/model/photometry.ts (luxAt, pixelSizeAt, pixelShapeAt, acuityAt): keep them in step.
// Projector data lives in a float texture (one row per projector), so there's no fixed projector count.
import * as THREE from 'three';
import { rangeFor, coverageLook, mapRamp } from '../core/view-prefs';
import { lookUniforms, rampBar, rampDots, rampHex, STRIPE } from './looks';
import { globeClock, globeIndex } from './globe-patterns';
import { patternOptions } from './patterns';
import type { AnalysisMode, Project, Projector, Vec3 } from '../model/types';
import { basis } from '../model/projector';
import { frustumAtUnit } from '../model/frustum';
import { DIMMEST, UNLIT, type Shine } from '../model/photometry';
import { SHARP_HEX } from '../model/focus';
import { FROSTED } from '../library/data/materials';

// Cameras is Coverage with the cameras as the lenses (scene/sync.ts passes them instead of the projectors).
export const MODE_INDEX: Record<AnalysisMode, number> = { coverage: 0, overlap: 1, pixels: 2, brightness: 3, acuity: 4, cameras: 0 };
// The colours of Pixels and Brightness (RAMPS in looks.ts) as picked in Settings. The shader gets the same stops in linear light, so view, legend and report agree.
const rgbs = (l: string[]) => l.map((h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16) / 255));
export const SHARP_STOPS = rgbs(SHARP_HEX); // sRGB 0–1, blended in sRGB
export const rampStops = () => rgbs(rampHex(mapRamp.value)).map((c) => new THREE.Vector3(...c));
export const rampBand = () => rampBar(mapRamp.value);
export function rampCss(t: number) {
  const stops = rgbs(rampHex(mapRamp.value)), n = stops.length - 1, x = Math.min(Math.max(t, 0), 1) * n, i = Math.min(n - 1, Math.floor(x)), f = x - i;
  return `rgb(${stops[i].map((a, k) => Math.round((a + (stops[i + 1][k] - a) * f) * 255)).join(',')})`;
}
// Colour of band i of n: the bands spread over the whole ramp (first = low end, last = high end), so neighbours stay apart.
// The view blends smoothly through these same colours, each reached at its band's middle (see the shader).
export const bandCss = (i: number, n: number) => rampCss(n > 1 ? i / (n - 1) : 0.5);
// Above the scale's maximum: the top colour with dots, as CSS for the legend and the reports.
export const overCss = () => `radial-gradient(circle, ${rampDots(mapRamp.value)}e6 0.4px, #0000 0.9px) 0 0 / 5px 5px, linear-gradient(${rampCss(1)}, ${rampCss(1)})`;
// The same for the shaders: the dots' colour in linear light, and how many pixels apart they are. 0 = none.
export function overDots(apart: number, to: THREE.Vector4) {
  tmp.set(rampDots(mapRamp.value));
  return to.set(tmp.r, tmp.g, tmp.b, apart);
}
const glslStops = (name: string, l: number[][]) => `const vec3 ${name}[${l.length}] = vec3[](${l.map((c) => `vec3(${c.map((v) => v.toFixed(5)).join(', ')})`).join(', ')});`;
export const PIXEL_UNIT: Record<Project['settings']['pixelUnit'], number> = { mm: 0, 'px/m': 1, stretch: 2, sharp: 3 };
export const ROW = 10; // texels per projector
export const REAR_BACK = 0.15; // how strongly a rear-projection screen shows its image on the projector's own side (for the eye only, the figures don't use it)

export const FILM_BACK = 0.05; // a sticker is black on the side no projector stands on
export const PAPER = 0.5, INK = 0.2; // a floor plan: how bright its white paper is without light (a white sticker too), and how much light its black lines send back

const vertexShader = /* glsl */ `
invariant gl_Position; // tintOver() lies on the same points
out vec3 vWorld;
out vec3 vNormal;
out vec2 vUv;
#ifdef GLOBE
out vec3 vLocalN;
#endif
void main() {
  vUv = uv;
#ifdef GLOBE
  vLocalN = normal;
#endif
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const fragmentShader = /* glsl */ `
precision highp float;
precision highp sampler2DArray;
uniform float uOpacity; // below 1 in X-ray: see-through
uniform int uXray;       // report picture with the light inside: 1 = only lit faces are drawn, 2 = the same through their back; 0 = off
layout(location = 0) out vec4 fragColor;
uniform int uCount;
uniform int uMode;
uniform int uPixelUnit;      // PIXEL_UNIT
uniform int uBrightUnit;     // 0 lux, 1 nits, 2 contrast
uniform vec2 uRange;
uniform vec4 uDots;          // over what is above uRange (overDots): colour, pixels apart (0 = none)
uniform float uEfficiency;
uniform float uAmbient;      // lux already on the surfaces (Settings.ambient), only for the contrast and the washed-out picture
uniform vec3 uShine;         // of the surface being drawn (useGain): scales nits and how bright Coverage looks, never lux or contrast. y > 0, from a seat only: x + y / (1 + (angle off the mirror direction × z)²), as seenGain in photometry.ts
uniform float uThrough;      // see-through glass (asPane): the share of what is behind it that shows; 0 on every other surface
#ifdef METAL
uniform float uMirror;       // the share of light it sends on as a blurred mirror; 0 = there is no picture for it
uniform vec3 uBackAt, uBackFwd; // the camera of that picture
#endif
#if defined(PANE) || defined(METAL) // frosted glass: what stands behind it; metal: what stands in front of it. Drawn first on its own (scene/frost.ts)
uniform float uFrost;        // how far it spreads the light sideways per metre: the tangent of its half-gain angle; 0 = clear, below 0 = a perforated sticker
uniform sampler2D uBack, uBackDepth;
uniform mat4 uBackView, uBackInv; // world to picture; picture to view
uniform float uBackScale;    // picture points per metre, one metre away
#endif
uniform float uBrightest;    // Coverage: light of the brightest projector (photometry.ts brightestLux), the others are dimmer; 0 = all the same
uniform sampler2D uData;
uniform sampler2DArray uShadow;
uniform int uHasPanes;       // 1 = there is glass on stage: uPanes holds the first one each ray meets (shadowmaps.ts)
uniform sampler2DArray uPanes;
uniform sampler2DArray uPatterns; // one layer per projector showing a test pattern (see patterns.ts)
uniform vec3 uEye;
uniform int uHasEye;
uniform float uDim;
uniform sampler2D uContent;  // this surface's own content (image or video), for projectors on the 'surface' pattern
uniform int uHasContent;     // 1 = image, 2 = video: three.js decodes a video's colours only in its own materials
uniform sampler2D uSkin;     // a person's own colours, or a floor plan's picture, shown where a surface is plain grey
uniform int uHasSkin;        // 1 = person, 2 = floor plan
#ifdef GLOBE // a dome or globe only, so any other surface stays as quick to draw
uniform vec3 uGlobe;         // its normal times this = direction (globe-patterns.ts)
uniform int uGlobeOwn;       // the dome and globe pattern it has as its own content, -1 = none
uniform float uTime;         // seconds, for the moving ones (globeClock)
uniform sampler2D uGlobe0, uGlobe1, uGlobe2;
in vec3 vLocalN;
#endif
uniform int uBlend;          // 1 = simulate edge blending (model/photometry.ts blendWeight)
uniform int uSteps;          // 0 smooth, else number of colour bands          // 1 = normal; < 1 dims (hidden-in-analysis look)
uniform int uOut;            // warp preview: draw what this projector sends out, in its own picture (-1 = off)
uniform float uGrid;         // warp preview: a grid of this many metres in place of the surfaces' own content (0 = off)
uniform int uStripes;        // 1 = stripes where something blocks the light; 0 = left plain (the Shadows button)
uniform int uRear;           // 1 = rear projection: the image shows on the side away from the lens (0 in Cameras: a camera looks at the image side)
uniform int uLook;           // Coverage look (looks.ts): -1 projector colours, 0 plain, 1 grid, 2 lines, 3 dots, 4 edge glow, 5 pearl
uniform vec3 uLookC[6];      // gradient start / middle / end, overlap, line, shadow
uniform vec3 uLookK;         // gradient direction (right, up), overlap mix
in vec3 vWorld;
in vec3 vNormal;
in vec2 vUv;

vec4 px(int k, int i) { return texelFetch(uData, ivec2(k, i), 0); }

uniform vec3 uRamp[7];       // the colours of Pixels and Brightness, sRGB
${glslStops('SHARP', SHARP_STOPS)}
vec3 ramp(float t) {
  float x = clamp(t, 0.0, 1.0) * float(uRamp.length() - 1);
  int i = min(uRamp.length() - 2, int(floor(x)));
  return pow(mix(uRamp[i], uRamp[i + 1], x - float(i)), vec3(2.2)); // stops are sRGB; the shader works in linear light
}

vec3 sharpColour(float t) { // good (1) to bad (0): sharpness, stretch and acuity
  float x = clamp(t, 0.0, 1.0) * float(SHARP.length() - 1);
  int i = min(SHARP.length() - 2, int(floor(x)));
  return pow(mix(SHARP[i], SHARP[i + 1], x - float(i)), vec3(2.2));
}
// Contrast left in one-pixel lines by a disc of blur pixels (model/focus.ts, sharpOf).
float sharpOf(float blur) {
  if (blur >= 2.44) return 0.0;
  float q = 0.61685 * blur * blur;
  return max(0.0, 1.0 - q / 2.0 * (1.0 - q / 6.0 * (1.0 - q / 12.0 * (1.0 - q / 20.0 * (1.0 - q / 30.0 * (1.0 - q / 42.0))))));
}

float film = 1.0; // a perforated sticker in Coverage: how much brighter its white is than its average with the holes
float dimmed(float sent) { return uBrightest > 0.0 ? clamp(sent * film / uBrightest, uThrough > 0.0 ? 0.0 : ${DIMMEST}, 1.0) : 1.0; } // in linear light, as the eye would get it; sent = lux × gain; on glass a ghost image stays a ghost

// Long side ÷ short side of a pixel on the surface (model/photometry.ts, pixelShapeAt), from how fast its two coordinates change.
float pixelStretch(vec3 a, vec3 b, vec3 n) {
  a -= n * dot(a, n); b -= n * dot(b, n);
  float aa = dot(a, a), bb = dot(b, b), ab = dot(a, b), s = aa + bb, det = max(aa * bb - ab * ab, 1e-12);
  return (s + sqrt(max(s * s - 4.0 * det, 0.0))) / (2.0 * sqrt(det));
}
// A line every period metres; px = metres per screen pixel, so it stays smooth and fades out when too fine to draw.
float rule(float x, float period, float width, float px) {
  float d = abs(fract(x / period - 0.5) - 0.5) * period;
  return (1.0 - smoothstep(width, width + 1.3 * px, d)) * clamp(period / (4.0 * px), 0.0, 1.0);
}
// Straight lines on the surface, every uGrid metres, with faint ones half way.
vec3 warpGrid(vec3 n, float px) {
  vec3 an = abs(n);
  vec2 p = an.z >= an.x && an.z >= an.y ? vWorld.xy : an.x >= an.y ? vWorld.zy : vWorld.xz;
  float w = uGrid * 0.02, h = uGrid * 0.5;
  return vec3(0.03 + 0.97 * max(max(rule(p.x, uGrid, w, px), rule(p.y, uGrid, w, px)), 0.15 * max(rule(p.x, h, w * 0.6, px), rule(p.y, h, w * 0.6, px))));
}
// The stripes of a shadow, 0 to 1: at least 14 screen pixels apart, so they stay clear from far away.
float hatch(vec3 n, float px) {
  vec3 an = abs(n);
  vec2 p = an.z >= an.x && an.z >= an.y ? vWorld.xy : an.x >= an.y ? vWorld.zy : vWorld.xz;
  float period = 0.3 * exp2(ceil(log2(max(1.0, px * 14.0 / 0.3))));
  return rule(p.x + p.y, period, 0.2 * period, px);
}
// Coverage in the chosen look. edge = metres to the nearest image edge, frame = how much of an image's edge line is here, uv = place in the image.
vec3 paintLook(vec3 n, int count, bool over, float edge, float frame, vec2 uv, float px) {
  vec3 an = abs(n);
  vec2 p = an.z >= an.x && an.z >= an.y ? vWorld.xy : an.x >= an.y ? vWorld.zy : vWorld.xz;
  float relief = 0.42 + 0.58 * clamp(dot(n, normalize(vec3(0.35, 0.55, 0.75))), 0.0, 1.0);
  if (count == 0) return mix(uLookC[5], uLookC[4], ${STRIPE} * hatch(n, px)) * (0.6 + 0.4 * relief); // shadow
  float t = dot(uv, uLookK.xy);
  if (uLook == 4) t = 0.12 + 0.88 * exp(-edge / 0.7);
  if (uLook == 5) t = 1.0 - abs(1.0 - 2.0 * fract(0.7 * (t + 0.8 * (1.0 - abs(dot(n, normalize(cameraPosition - vWorld)))))));
  vec3 c = t < 0.5 ? mix(uLookC[0], uLookC[1], smoothstep(0.0, 0.5, t)) : mix(uLookC[1], uLookC[2], smoothstep(0.5, 1.0, t));
  if (over) c = mix(c, uLookC[3], uLookK.z);
  float mark = 0.0;
  if (uLook == 1) mark = 0.45 * max(rule(p.x, 1.0, 0.008, px), rule(p.y, 1.0, 0.008, px));
  if (uLook == 2) mark = (over ? 0.9 : 0.6) * rule(vWorld.y, 0.16, 0.012, px);
  if (uLook == 3) {
    float r = over ? 0.085 : 0.05, dot_ = 1.0 - smoothstep(r - 0.7 * px, r + 0.7 * px, length((fract(p / 0.2) - 0.5) * 0.2));
    mark = mix(3.14159 * r * r / 0.04, dot_, clamp(0.05 / px, 0.0, 1.0)); // too fine to draw: its average grey
  }
  return mix(mix(c, uLookC[4], mark) * relief, uLookC[4], 0.8 * frame);
}

#if defined(PANE) || defined(METAL)
// Does the picture show something at this place, no further away than far? Written out (no whole matrix, no division), as each point of a surface asks some 200 times.
bool backHit(vec2 at, float far) {
  float d = textureLod(uBackDepth, at, 0.0).r; vec4 p = vec4(at * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); // 1: nothing there
  return d < 1.0 && -dot(vec4(uBackInv[0].z, uBackInv[1].z, uBackInv[2].z, uBackInv[3].z), p) <= far * dot(vec4(uBackInv[0].w, uBackInv[1].w, uBackInv[2].w, uBackInv[3].w), p);
}
// Each point of the glass (metal: the same in a mirror) gathers light from a cone: what touches it stays clear, what is further back melts away. On glass two of the sixteen stand for the light that goes (nearly) straight on.
#ifdef METAL
#define STRAIGHT 0
#else
#define STRAIGHT 2
#endif
vec3 behind(vec3 n) {
  vec3 fwd = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]), eye = isOrthographic ? fwd : normalize(vWorld - cameraPosition);
#ifdef METAL
  eye = reflect(eye, n); fwd = uBackFwd;
#endif
  vec3 side = normalize(cross(eye, abs(eye.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0))), up = cross(side, eye);
  float here = -(viewMatrix * vec4(vWorld, 1.0)).z;
#ifdef METAL
  here = dot(vWorld - uBackAt, fwd);
#endif
  float turn = 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec3 sum = vec3(0.0); vec4 start = uBackView * vec4(vWorld, 1.0); // a ray is a straight line in the picture too
  for (int k = 0; k < 16; k++) {
    float u = (float(k) + 0.5) / 16.0, r = k < STRAIGHT ? min(uFrost, 0.02) : uFrost * sqrt(u / (1.0 - 0.85 * u)), b = float(k) * 2.3999632 + turn;
    vec3 ray = eye + r * (cos(b) * side + sin(b) * up);
    float t = 0.04, ahead = dot(ray, fwd); vec4 way = uBackView * vec4(ray, 0.0), q; vec2 at;
    for (int j = 0; j < 9; j++) { // steps that grow, until something is there
      q = start + way * t; at = q.xy / q.w * 0.5 + 0.5;
      if (backHit(at, here + ahead * t)) break;
      t *= 2.1;
    }
#ifdef METAL // on a round one the place in the picture depends on the distance: close in on it
    float from = t / 2.1;
    for (int j = 0; j < 4; j++) {
      float m = 0.5 * (from + t); vec4 c = start + way * m; vec2 p = c.xy / c.w * 0.5 + 0.5;
      if (backHit(p, here + ahead * m)) { t = m; q = c; at = p; } else from = m;
    }
    if (q.w <= 0.0) continue; // behind that camera
#endif
    sum += textureLod(uBack, at, log2(max(1.0, 0.7 * (k < STRAIGHT ? r : uFrost) * t * uBackScale / q.w))).rgb;
  }
#ifdef METAL
  return sum / 16.0 * uMirror;
#else
  return sum / 16.0 * (${FROSTED.rear} + uThrough);
#endif
}
#endif

#ifdef GLOBE
vec2 globeUv, globeDx, globeDy;
int globeRead = -1; vec3 globeRgb = vec3(0.0); // read once for all the projectors that show the same one
// The moving ones: light over the picture. b = bearing in turns from the front, h = height in degrees.
vec3 globeMove(int m, vec3 c) {
  float b = globeUv.x - 0.5, h = globeUv.y * 180.0 - 90.0;
  if (m == 0) { // Degree sweep: a line turning once in 8 s and a ring climbing to the apex in 6 s, each with a tail
    float turn = fract(uTime / 8.0 - b), climb = fract(uTime / 6.0) * 90.0 - abs(h);
    float tail = max(pow(max(0.0, 1.0 - turn * 5.0), 2.0), climb > 0.0 ? pow(max(0.0, 1.0 - climb / 14.0), 2.0) : 0.0);
    float bar = max(1.0 - smoothstep(0.5, 0.7, min(turn, 1.0 - turn) * 360.0 * cos(radians(h))), 1.0 - smoothstep(0.5, 0.7, abs(climb)));
    return mix(c + tail * vec3(0.02, 0.28, 0.6), vec3(1.0), bar);
  }
  if (m == 1) { // Compass chase: the wedges light up in turn, one a second
    if (abs(h) > 75.0) return c;
    float since = mod(uTime - floor(fract(b + 1.0 / 24.0) * 12.0), 12.0);
    return c * mix(0.06, 1.0, since < 1.0 ? 1.0 : max(0.0, 1.0 - (since - 1.0) / 2.5));
  }
  float glow = pow(1.0 - fract(uTime / 4.0 - (90.0 - h) / 90.0), 3.0); // Triangle wave: rings of light from the apex down, one every 4 s
  return c * (0.25 + 1.6 * glow) + glow * vec3(0.02, 0.16, 0.12);
}
vec3 globePicture(int id) {
  int k = id % 3;
  if (id != globeRead) {
    globeRead = id;
    if (k == 0) globeRgb = textureGrad(uGlobe0, globeUv, globeDx, globeDy).rgb;
    else if (k == 1) globeRgb = textureGrad(uGlobe1, globeUv, globeDx, globeDy).rgb;
    else globeRgb = textureGrad(uGlobe2, globeUv, globeDx, globeDy).rgb;
    if (id >= 3) globeRgb = globeMove(id - 3, globeRgb);
  }
  return globeRgb;
}
#endif

void main() {
#ifdef GLOBE
  vec3 gd = normalize(vLocalN) * uGlobe;
  globeUv = vec2(atan(gd.x, gd.z) / 6.28318531 + 0.5, asin(clamp(gd.y, -1.0, 1.0)) / 3.14159265 + 0.5);
  globeDx = dFdx(globeUv); globeDy = dFdy(globeUv);
  globeDx.x -= round(globeDx.x); globeDy.x -= round(globeDy.x); // no seam where the bearing wraps round
  float apex = min(1.0, 8.0 * length(gd.xz)); // near the apex bearings race by, but the picture is widened to match: keep it sharp
  globeDx.x *= apex; globeDy.x *= apex;
#endif
  vec3 n = normalize(vNormal);
  if (!gl_FrontFacing) n = -n;
  float shade = 0.55 + 0.45 * abs(dot(n, normalize(vec3(0.3, 0.8, 0.5)))), behindIt = uThrough; // behindIt: how much shows through glass
  vec3 base = vec3(0.34) * shade;
  if (uHasSkin == 1) { vec4 skin = texture(uSkin, vUv); if (skin.a < 0.35) discard; base = skin.rgb * (0.3 + shade); }
  float ink = 1.0;
  if (uHasSkin == 2) { vec4 plan = texture(uSkin, vUv); plan.rgb = mix(vec3(1.0), plan.rgb, plan.a); base = plan.rgb * shade * ${PAPER.toFixed(2)}; ink = mix(${INK.toFixed(2)}, 1.0, dot(plan.rgb, vec3(0.2126, 0.7152, 0.0722))); }
  // Light and shadow show only on the side of a face that you see AND the lens sees (from the face's true geometry,
  // whatever way the model's normals point): the far side of a wall or the back of a model stays plain.
  vec3 faceN = cross(dFdx(vWorld), dFdy(vWorld));
  float viewSide = dot(faceN, cameraPosition - vWorld);
#ifdef PANE
  if (uFrost > 0.0) base *= 0.35 * (1.0 - uThrough); // little comes back from it: what you see is mostly the light from behind
  else if (uFrost < 0.0 && uHasSkin == 0) { // a sticker: white film, black behind
    bool front = uCount == 0;
    for (int i = 0; i < uCount && !front; i++) front = dot(faceN, px(0, i).xyz - vWorld) * viewSide > 0.0;
    // Coverage is a picture: the eye goes by the white between the holes, so that is how bright the film is drawn, and the less shows through it. The maps and figures keep the average.
    if (front && uMode == 0) { film = 1.0 / max(0.05, 1.0 - uThrough); behindIt = 1.0 - min(1.0, uShine.x * film); }
    base = vec3(front ? min(${PAPER.toFixed(2)}, uShine.x * film) : ${FILM_BACK}) * shade;
  } else base *= 1.0 - uThrough;
#endif
#ifdef METAL
  if (uMode == 0) base *= 0.35; // the same: mostly what it mirrors
#endif
  vec3 wall = base; // under the room's light
  if (uBrightest > 0.0 && uHasSkin == 0) base *= mix(${UNLIT}, 1.0, uAmbient / (uAmbient + uBrightest));

  int count = 0;
  vec3 outC = vec3(0.0); float outW = 1.0;
  float edge = 1e9, frame = 0.0, frameW = 0.0; vec2 uvW = vec2(0.0); // for the coverage look
  float px1 = max(length(dFdx(vWorld)), length(dFdy(vWorld)));
  bool shadowed = false;
  vec3 colorSum = vec3(0.0);
  float lux = 0.0, sent = 0.0, sentW = 0.0; // sent: lux × gain, each projector with its own when a shiny surface is seen from a seat
  float pix = 1e9, stretch = 1.0, sharp = 0.0, sharpBy = 0.0; bool known = true; // sharp: of every image here, each by its share of the light
  int patterns = 0;
  vec3 patternSum = vec3(0.0);
  float cover = 0.0;
  float wSum = 0.0, luxW = 0.0, wLit = 0.0; vec3 colorW = vec3(0.0), patternW = vec3(0.0); vec4 rims = vec4(0.0); bool outRim = false; // rims: the borders round the images (a = how many), which the blend leaves alone. blend: each image fades out towards its edges, weights shared where images overlap

  for (int i = 0; i < uCount; i++) {
    // fetch per-projector data only as far as this pixel gets: most pixels miss most projectors
    vec4 a = px(0, i), f = px(3, i);
    vec3 d = vWorld - a.xyz;
    float z = dot(d, f.xyz);
    if (z <= 0.0) continue;
    vec4 r = px(1, i), u = px(2, i), fr = px(4, i);
    float x = dot(d, r.xyz) / z, y = dot(d, u.xyz) / z;
    if (x < fr.x || x > fr.y || y < fr.z || y > fr.w) continue;
    vec4 mc = px(7, i);
    if (mc.w > 0.5) { // fold mirror (model/fold.ts): light only past the plate and through it
      vec3 mu = px(8, i).xyz, mv = px(9, i).xyz, mn = normalize(cross(mu, mv));
      float k = -dot(a.xyz - mc.xyz, mn) / dot(d, mn); // where the ray from the lens image crosses the plate
      if (k <= 0.0 || k >= 1.0) continue;
      vec3 h = a.xyz + d * k - mc.xyz;
      if (abs(dot(h, mu)) > dot(mu, mu) || abs(dot(h, mv)) > dot(mv, mv)) continue;
    }
    float dist = length(d);
    float cosT = abs(dot(n, -d / dist)); // either side of a face takes light, whichever side the viewer sees (as model/photometry)
    bool through = uXray == 2 && uRear == 0, lensSide = dot(faceN, -d) * viewSide > 0.0 != through;
    if (cosT <= 0.0 || (!lensSide && uRear == 0)) continue; // you see the side the lens doesn't: no light, no shadow
    // light fades out smoothly where a curved surface turns away from the lens (the smooth normal, not the facets: Edgar)
    float fade = smoothstep(0.06, 0.3, uRear == 1 || through ? cosT : dot(n, -d / dist)); // starts past the facets' own tilt, so no step shows
    if (uRear == 1 && lensSide) fade *= ${REAR_BACK}; // the projector's side of a rear screen: a faint copy
    vec2 uv = vec2((x - fr.x) / (fr.y - fr.x), (y - fr.z) / (fr.w - fr.z));
    float w = max(1e-6, min(uv.x, 1.0 - uv.x) * min(uv.y, 1.0 - uv.y)); // product: side-by-side images ramp straight across
    wSum += w; // a shadowed image still has its blend ramp: the shadow shows as a dip
    float s = texture(uShadow, vec3(uv, float(i))).r;
    float occluder = s > 0.0 ? 1.0 / s - 1.0 : 1e9;
    float bias = 0.02 + dist * 0.004 / max(cosT, 0.15);
    if (occluder < dist - bias) { shadowed = true; continue; }
    float passed = 1.0; // the light left after a pane of glass on the way
    if (uHasPanes == 1) { vec2 pane = texture(uPanes, vec3(uv, float(i))).rg; if (pane.r > 0.0 && 1.0 / pane.r - 1.0 < dist - bias) passed = pane.g; }
    vec4 c = px(5, i), t = px(6, i);
    count++;
    cover = max(cover, fade);
    colorSum += c.rgb; colorW += w * c.rgb; wLit += w;
    vec2 rim = min(uv, 1.0 - uv) * z * vec2(fr.y - fr.x, fr.w - fr.z);
    float e = min(rim.x, rim.y), onRim = 1.0 - smoothstep(max(0.035, px1), max(0.035, px1) + 1.3 * px1, e);
    edge = min(edge, e); frame = max(frame, onRim); frameW += w * onRim; uvW += w * uv;
    vec3 pv = vec3(0.0);
    vec2 at = uRear == 1 ? vec2(1.0 - uv.x, uv.y) : uv; // the projector is in its rear mode, so the picture reads right from the far side
    if (t.x > 1.5) { // the surface's own content (black if none), under this projector's border / ID / logo
      patterns++;
      vec4 ov = texture(uPatterns, vec3(at, t.z));
      vec4 own = uHasContent == 0 ? vec4(0.0) : texture(uContent, uRear == 1 && dot(vNormal, -d) > 0.0 ? vec2(1.0 - vUv.x, vUv.y) : vUv);
      if (uHasContent == 2) own = sRGBTransferEOTF(own);
#ifdef GLOBE
      if (t.x > 2.5) own.rgb = globePicture(int(t.x + 0.5) - 3);
      else if (uGlobeOwn >= 0) own.rgb = globePicture(uGlobeOwn);
#else
      if (t.x > 2.5) own.rgb = vec3(0.0); // the dome and globe patterns light nothing else
#endif
      if (uGrid > 0.0) own.rgb = warpGrid(n, px1);
      pv = mix(own.rgb, ov.rgb, ov.a);
    }
    else if (t.x > 0.5) { patterns++; pv = texture(uPatterns, vec3(at, t.z)).rgb; }
    bool onBorder = min(min(uv.x, 1.0 - uv.x) * u.w, min(uv.y, 1.0 - uv.y) * r.w / u.w) < t.y;
    if (i == uOut) { outC = pv; outW = w; outRim = onBorder; }
    float area = z * z * (fr.y - fr.x) * (fr.w - fr.z);
    float cosA = z / dist;
    float l = passed * a.w * uEfficiency / area * cosT / cosA;
    float g = uShine.x;
    if (uShine.y > 0.0) {
      vec3 to = d / dist, back = uRear == 1 && !lensSide ? to : reflect(to, n);
      float off = acos(clamp(dot(back, normalize(cameraPosition - vWorld)), -1.0, 1.0)) * uShine.z;
      g += uShine.y / (1.0 + off * off);
    }
    lux += l; luxW += w * l; sent += l * g; sentW += w * l * g;
    if (uMode == 2 && uPixelUnit == 3) {
      float by = uBlend == 1 ? w * l : l;
      if (f.w > 0.0) { sharp += by * sharpOf(f.w * abs(t.w - 1.0 / z)); sharpBy += by; } else known = false;
    }
    pv *= dimmed(l * g); patternSum += pv; patternW += w * pv;
    if (onBorder) rims += vec4(pv, 1.0);
    float own = 1000.0 * sqrt(area / r.w * cosA / cosT);
    if (own < pix) { // the finest image counts
      pix = own;
      if (uMode == 2 && uPixelUnit == 2) stretch = pixelStretch((r.xyz - x * f.xyz) * u.w / (fr.y - fr.x), (u.xyz - y * f.xyz) * r.w / u.w / (fr.w - fr.z), n);
    }
  }

  if (uStripes == 0) shadowed = false;
  if (uOut >= 0) { // black where its light meets nothing
    fragColor = linearToOutputTexel(vec4(uHasSkin == 1 ? vec3(0.0) : outC * (uBlend == 1 && wSum > 0.0 && !outRim ? outW / wSum : 1.0), 1.0));
    return;
  }
  if (uXray > 0 && count == 0 && (uHasSkin == 0 || (uHasSkin == 2 && uXray == 1))) discard; // people stay, and a floor plan under the light
  bool blended = uBlend == 1 && wSum > 0.0;
  if (blended) { lux = luxW / wSum; sent = sentW / wSum; patternSum = rims.a > 0.0 ? rims.rgb / rims.a : patternW / wSum; } // images cross-fade: no double-bright overlap
  vec3 col = base;
  float stripe = step(0.5, fract((vWorld.x + vWorld.y + vWorld.z) * 6.0));
  if (uMode == 0 && uLook >= 0) {
    if (count > 0) col = paintLook(n, count, count > 1 && !blended, edge, blended ? frameW / wLit : frame, uvW / wLit, px1);
    else if (shadowed) col = paintLook(n, 0, false, 0.0, 0.0, vec2(0.0), px1);
  } else if (uMode == 0) {
    if (count == 1) col = mix(base, colorSum, 0.7);
    else if (count > 1 && blended) col = mix(base, colorW / wLit, 0.7); // blended: one colour fades into the next
    else if (count > 1) col = mix(colorSum / float(count), vec3(1.0), 0.25 + 0.25 * stripe);
    else if (shadowed) col = mix(base * 0.3, vec3(0.7, 0.06, 0.08), 0.85 * hatch(n, px1)); // dark grey with red stripes
  } else if (uMode == 1) {
    if (count == 1) col = mix(base, vec3(0.24, 0.81, 0.43), 0.75);
    else if (count == 2) col = vec3(0.95, 0.83, 0.23);
    else if (count > 2) col = vec3(0.91, 0.27, 0.17);
    else if (shadowed) col = base * 0.5;
  } else if (uMode == 4) {
    if (count > 0 && uHasEye == 1) {
      float arcmin = pix / 1000.0 / length(uEye - vWorld) * 3437.7468;
      col = sharpColour(1.0 - arcmin / 2.0) * (0.75 + 0.25 * shade);
    } else if (shadowed) col = base * 0.5;
  } else if (count > 0 && uMode == 2 && uPixelUnit == 2) {
    col = sharpColour(2.0 - stretch) * (0.75 + 0.25 * shade);
  } else if (count > 0 && uMode == 2 && uPixelUnit == 3) {
    col = known ? sharpColour(sharp / max(sharpBy, 1e-9)) * (0.75 + 0.25 * shade) : vec3(0.3 + 0.2 * stripe) * shade; // grey stripes: the maker's lens figures are not in the library
  } else if (count > 0) {
    float v = uMode == 2 ? (uPixelUnit == 1 ? 1000.0 / pix : pix) : uBrightUnit == 2 ? 1.0 + lux / max(uAmbient, 1e-3) : uBrightUnit == 1 ? sent / 3.14159265 : lux;
    float t = clamp((v - uRange.x) / max(uRange.y - uRange.x, 1e-6), 0.0, 1.0);
    if (uSteps > 1) t = clamp((t * float(uSteps) - 0.5) / float(uSteps - 1), 0.0, 1.0); // smooth, passing each band's colour at its middle
    col = ramp(t) * (0.75 + 0.25 * shade);
    if (uDots.w > 0.0 && uHasSkin != 1 && v > uRange.y) /* not on people: they stand nearer the lens, and the figures leave them out */ col = mix(col, uDots.rgb, 0.9 * (1.0 - smoothstep(0.1 * uDots.w - 0.5, 0.1 * uDots.w + 0.5, length(mod(gl_FragCoord.xy, uDots.w) - floor(uDots.w / 2.0) - 0.5)))); // small, round the middle of a pixel
  } else if (shadowed) {
    col = base * 0.5;
  }
  if (uMode == 0 && count > 0) col *= dimmed(sent);
  float glare = 0.0;
#if defined(PANE) || defined(METAL)
  if (uFrost > 0.0 && uMode == 0 && uBrightest > 0.0) glare = 1.0 - exp(-0.08 * max(0.0, sent / uBrightest - 1.0)); // the hot spot: brighter than the picture can show, so it runs to white
#endif
  if (uMode == 0 && patterns > 0) col = min(patternSum, vec3(1.0)) * (0.85 + 0.15 * shade); // Coverage only; overlapping patterns add up, like light
  if (uMode == 0 && patterns > 0) col = mix(col, wall, uAmbient / max(uAmbient + lux, 1e-6)); // a bright room washes the picture out, towards the bare surface
  if (count > 0 || (shadowed && uMode == 0)) col *= ink; // the plan's lines show through the light
  if (count > 0) col = mix(base, mix(col, vec3(1.0), glare), cover);
#ifdef PANE
  if (uFrost > 0.0 && !(count > 0 && uMode > 0)) col += behind(n);
#endif
#ifdef METAL
  if (uMirror > 0.0 && uMode == 0 && uOpacity == 1.0) col += behind(n); // not in the maps: a mirrored colour would read as a figure
#endif
  if (uHasSkin == 1) col = mix(base, col, 0.4); // light tints a person, who stays recognisable
  fragColor = vec4(col * uDim, uOpacity);
  fragColor = linearToOutputTexel(fragColor);
  if (uThrough > 0.0) { // the light on glass adds to what is seen through it; a map covers it, so its colours match the legend
    fragColor.a = count > 0 && uMode > 0 ? 1.0 : 1.0 - behindIt;
#ifdef PANE
    if (uFrost > 0.0) fragColor.a = 1.0; // it has what is behind it already
#endif
    fragColor *= uOpacity;
  }
}`;

export function createAnalysisMaterial(shadow: THREE.Texture) {
  const data = new THREE.DataTexture(new Float32Array(ROW * 4 * 4), ROW, 4, THREE.RGBAFormat, THREE.FloatType);
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, side: THREE.DoubleSide, vertexShader, fragmentShader,
    uniforms: {
      uCount: { value: 0 }, uMode: { value: 0 }, uPixelUnit: { value: 0 }, uBrightUnit: { value: 0 },
      uRange: { value: new THREE.Vector2(0, 1) }, uDots: { value: new THREE.Vector4() }, uEfficiency: { value: 1 }, uAmbient: { value: 0 }, uShine: { value: new THREE.Vector3(1, 0, 0) }, uThrough: { value: 0 }, uHasPanes: { value: 0 }, uPanes: { value: null }, uBrightest: { value: 0 },
      uData: { value: data }, uShadow: { value: shadow }, uPatterns: { value: null },
      uEye: { value: new THREE.Vector3() }, uHasEye: { value: 0 }, uDim: { value: 1 }, uSteps: { value: 8 }, uBlend: { value: 0 },
      uRamp: { value: rampStops() }, uLook: { value: 0 }, uLookC: { value: lookUniforms('aurora').colours }, uLookK: { value: new THREE.Vector3() },
      uContent: { value: null }, uHasContent: { value: 0 }, uSkin: { value: null }, uHasSkin: { value: 0 }, uOpacity: { value: 1 }, uXray: { value: 0 }, uRear: { value: 0 }, uRearOn: { value: 1 }, uStripes: { value: 1 }, uOut: { value: -1 }, uGrid: { value: 0 },
      uTime: { value: 0 }, uGlobe0: { value: null }, uGlobe1: { value: null }, uGlobe2: { value: null },
    },
  });
}

// The gain of the surface a mesh belongs to: kept on the surface's root (scene/sync.ts), as many surfaces share one material.
export const numbered: { of: ((o: THREE.Object3D) => number) | null } = { of: null }; // for the length of one pass, the number of each surface is drawn in place of its gain (lit-samples.ts)
export function gainOn(o: THREE.Object3D | null): number {
  if (numbered.of && o) return numbered.of(o);
  for (; o; o = o.parent) if (o.userData.gain) return o.userData.gain;
  return 1;
}
// The share of light that goes through it: kept there too.
export function throughOn(o: THREE.Object3D | null): number {
  for (; o; o = o.parent) if (o.userData.through) return o.userData.through;
  return 0;
}
// How far frosted glass spreads the light (uFrost), kept there too.
export function frostOn(o: THREE.Object3D | null): number {
  for (; o; o = o.parent) if (o.userData.frost !== undefined) return o.userData.frost;
  return 0;
}
export function metalOn(o: THREE.Object3D | null): boolean {
  for (; o; o = o.parent) if (o.userData.metal !== undefined) return o.userData.metal > 0;
  return false;
}
// Shared by every pane: the picture of what is behind the frosted ones (scene/frost.ts fills them in).
export const backUniforms = { uBack: { value: null as THREE.Texture | null }, uBackDepth: { value: null as THREE.Texture | null }, uBackView: { value: new THREE.Matrix4() }, uBackInv: { value: new THREE.Matrix4() }, uBackScale: { value: 1 } };
// uShine for a mesh and the camera that draws it: a seat's or a person's eyes (userData.eyesOf) see the shine, every other view the gain from straight in front. Coverage shows the hot spot of frosted glass and metal from anywhere: it is a picture, not a figure.
const seenBy = new THREE.Vector3();
export function gainFor(o: THREE.Object3D, camera: THREE.Camera, coverage = false): THREE.Vector3 {
  if (camera.userData.eyesOf || (coverage && (frostOn(o) > 0 || metalOn(o)) && !(camera as THREE.OrthographicCamera).isOrthographicCamera)) for (let x: THREE.Object3D | null = o; x; x = x.parent) {
    const s = x.userData.shine as Shine | null | undefined;
    if (s) return seenBy.set(s.rest, s.extra, 1 / s.half);
  }
  return seenBy.set(gainOn(o), 0, 0);
}
// A mesh's onBeforeRender on WebGL (the node shader reads gainFor and throughOn itself).
export function useGain(this: THREE.Object3D, _r: unknown, _s: unknown, camera: THREE.Camera, _g: unknown, material: THREE.Material) {
  const m = material as THREE.ShaderMaterial, u = m.uniforms?.uShine, one = m.uniforms?.uGain; // uGain: lit-samples.ts, which measures the surface, not a view of it
  if (one) { one.value = gainOn(this); m.uniformsNeedUpdate = true; }
  if (m.userData.pane) { m.uniforms.uThrough.value = throughOn(this); if (m.uniforms.uFrost) { const f = m.uniforms.uFrost.value = frostOn(this); m.depthWrite = f > 0; } m.uniformsNeedUpdate = true; }
  if (m.uniforms?.uMirror) m.uniformsNeedUpdate = true; // its picture changes from one drawing to the next
  if (!u) return;
  const g = gainFor(this, camera, m.uniforms.uMode?.value === 0);
  if (!g.equals(u.value)) { u.value.copy(g); m.uniformsNeedUpdate = true; }
}

// Any of these materials on a see-through surface (glass). The picture is added over what is behind: see the end of the shader.
export const seeThrough = <T extends THREE.Material>(m: T) => Object.assign(m, { transparent: true, depthWrite: false, forceSinglePass: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
export const asPane = (base: THREE.ShaderMaterial) => { const m = seeThrough(new THREE.ShaderMaterial({ defines: { ...base.defines, PANE: 1 }, glslVersion: THREE.GLSL3, side: THREE.DoubleSide, vertexShader: base.vertexShader, fragmentShader: base.fragmentShader,
  uniforms: { ...base.uniforms, uThrough: { value: 0 }, uFrost: { value: 0 }, ...backUniforms } })); m.userData.pane = true; return m; };

// Any of these materials on a metal surface, which has a picture of its own of what it mirrors (scene/frost.ts).
export const mirrorUniforms = () => ({ uMirror: { value: 0 }, uFrost: { value: 0 }, uBack: { value: null as THREE.Texture | null }, uBackDepth: { value: null as THREE.Texture | null }, uBackView: { value: new THREE.Matrix4() }, uBackInv: { value: new THREE.Matrix4() }, uBackScale: { value: 1 }, uBackAt: { value: new THREE.Vector3() }, uBackFwd: { value: new THREE.Vector3() } });
export const asMetal = (base: THREE.ShaderMaterial, own: ReturnType<typeof mirrorUniforms>) => new THREE.ShaderMaterial({ defines: { ...base.defines, METAL: 1 }, glslVersion: THREE.GLSL3, side: THREE.DoubleSide, vertexShader: base.vertexShader, fragmentShader: base.fragmentShader, uniforms: { ...base.uniforms, ...own } });

// The same material for a surface with its own content, for rear projection, or both: every other uniform is shared by reference, so it updates with the base.
export function withContent(base: THREE.ShaderMaterial, content: THREE.Texture | null, rear = false) {
  const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, vertexShader: base.vertexShader, fragmentShader: base.fragmentShader,
    uniforms: { ...base.uniforms, uContent: { value: content }, uHasContent: { value: !content ? 0 : (content as THREE.VideoTexture).isVideoTexture ? 2 : 1 }, ...(rear ? { uRear: base.uniforms.uRearOn } : {}) } });
  return m;
}

// The same for a dome or a globe, with or without its own content (base): the dome and globe patterns show on these only.
export const withGlobe = (base: THREE.ShaderMaterial, axes: Vec3, own: number) => new THREE.ShaderMaterial({ defines: { GLOBE: 1 }, glslVersion: THREE.GLSL3, side: THREE.DoubleSide, vertexShader: base.vertexShader, fragmentShader: base.fragmentShader,
  uniforms: { ...base.uniforms, uGlobe: { value: new THREE.Vector3(...axes) }, uGlobeOwn: { value: own } } });

// The same for a person with their own colours; solid in X-ray too. Its own uShine, or the shine of the surface drawn before would stay on them.
export const withSkin = (base: THREE.ShaderMaterial, skin: THREE.Texture) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, vertexShader: base.vertexShader, fragmentShader: base.fragmentShader,
  uniforms: { ...base.uniforms, uSkin: { value: skin }, uHasSkin: { value: 1 }, uOpacity: { value: 1 }, uShine: { value: new THREE.Vector3(1, 0, 0) } } });

// The same for a floor with a floor plan on it, with or without its own content (base). lit false: it takes no light.
export const withPlan = (base: THREE.ShaderMaterial, plan: THREE.Texture, lit: boolean) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, vertexShader: base.vertexShader, fragmentShader: base.fragmentShader,
  uniforms: { ...base.uniforms, uSkin: { value: plan }, uHasSkin: { value: 2 }, ...(lit ? {} : { uCount: { value: 0 } }) } });

// A see-through colour over surfaces with the materials above, placed by their own vertex shader: worked out any other way, its depth
// rounds differently, and on a big floor seen from far the two flicker through each other in blocks (Apple GPUs).
export const tintOver = (look: THREE.MeshBasicMaterial) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader,
  fragmentShader: 'uniform vec3 uTint; uniform float uAlpha; out vec4 o; void main() { o = linearToOutputTexel(vec4(uTint, uAlpha)); }',
  uniforms: { uTint: { value: look.color }, uAlpha: { value: look.opacity } }, transparent: true, depthWrite: false, side: look.side, forceSinglePass: true,
  polygonOffset: true, polygonOffsetFactor: look.polygonOffsetFactor, polygonOffsetUnits: look.polygonOffsetUnits });

const tmp = new THREE.Color();

export function updateAnalysisUniforms(mat: THREE.ShaderMaterial, project: Project, projectors: Projector[], shadow: THREE.Texture, eye: Vec3 | null,
  patterns?: { texture: THREE.Texture; layers: Map<string, number> }, brightest = 0, globes: THREE.Texture[] = [], dotsApart = 6) {
  const u = mat.uniforms, s = project.settings;
  u.uCount.value = projectors.length;
  u.uMode.value = MODE_INDEX[s.mode];
  u.uPixelUnit.value = PIXEL_UNIT[s.pixelUnit];
  u.uBrightUnit.value = s.brightnessUnit === 'contrast' ? 2 : s.brightnessUnit === 'nits' ? 1 : 0;
  const range = rangeFor(s, s.mode === 'pixels' ? 'pixels' : 'brightness');
  u.uRange.value.set(range[0], range[1]);
  overDots(dotsApart, u.uDots.value);
  u.uEfficiency.value = s.efficiency;
  u.uAmbient.value = s.ambient ?? 0;
  u.uBrightest.value = brightest;
  u.uSteps.value = s.mode === 'pixels' ? 0 : s.steps ?? 8; // the pixel maps have no steps
  u.uBlend.value = s.blend ? 1 : 0;
  u.uRearOn.value = s.mode === 'cameras' ? 0 : 1;
  const look = lookUniforms(s.mode === 'cameras' ? 'projector' : coverageLook.value); // Cameras tells the cameras apart by colour
  u.uRamp.value = rampStops();
  u.uLook.value = look.pattern; u.uLookC.value = look.colours; u.uLookK.value.set(...look.dir, look.overMix);
  u.uShadow.value = shadow;
  if (patterns) u.uPatterns.value = patterns.texture;
  u.uTime.value = globeClock();
  globes.forEach((t, i) => { u[`uGlobe${i}`].value = t; });
  u.uHasEye.value = eye ? 1 : 0;
  if (eye) u.uEye.value.fromArray(eye);

  let tex = u.uData.value as THREE.DataTexture;
  if (tex.image.height < projectors.length) {
    tex.dispose();
    const h = Math.max(projectors.length, tex.image.height * 2);
    tex = u.uData.value = new THREE.DataTexture(new Float32Array(ROW * 4 * h), ROW, h, THREE.RGBAFormat, THREE.FloatType);
  }
  writeProjectorRows(tex.image.data as Float32Array, projectors, patterns?.layers);
  tex.needsUpdate = true;
}

// One row of 10 RGBA texels per projector: position + lumens, right + pixel count, up + pixels across, forward + the lens's reach (0 = not known), frustum, colour, pattern + its border in pixels + layer + 1 ÷ its focus,
// then a fold mirror's plate: centre + on flag, half-width vector, half-height vector.
export function writeProjectorRows(a: Float32Array, projectors: Projector[], layers?: Map<string, number>) {
  projectors.forEach((p, i) => {
    const b = basis(p), f = frustumAtUnit(p), o = i * ROW * 4;
    tmp.set(p.color);
    a.set([...p.position, p.lumens, ...b.right, p.resX * p.resY, ...b.up, p.resX, ...b.forward, p.lens?.reach ?? 0, f.left, f.right, f.bottom, f.top, tmp.r, tmp.g, tmp.b, 1,
      globeIndex(p.pattern) >= 0 ? 3 + globeIndex(p.pattern) : p.pattern === 'surface' ? 2 : layers?.has(p.id) ? 1 : 0, p.pattern && patternOptions(p).border ? patternOptions(p).borderWidth : 0, layers?.get(p.id) ?? 0, p.lens ? 1 / p.lens.at : 0, // 3 and up: a dome and globe pattern; 2: the lit surface's own content, with the layer's overlays on top
      ...(p.fold ? [...p.fold.c, 1, ...p.fold.u, 0, ...p.fold.v, 0] : new Array(12).fill(0))], o);
  });
}
