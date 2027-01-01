// The analysis shader for the WebGPU renderer, in three.js TSL (runs on WebGPU, or on its WebGL 2 fallback).
// Same maths, data layout and colours as the GLSL one in shader.ts: keep the two (and model/photometry.ts) in step.
import * as THREE from 'three/webgpu';
import {
  Fn, Loop, If, Continue, Break, cameraViewMatrix, screenCoordinate, sin, cos, Discard, uniform, texture, textureLoad, positionWorld, normalWorldGeometry, faceDirection, cameraPosition, cross, dFdx, dFdy,
  int, float, vec2, vec3, vec4, ivec2, select, mix, clamp, smoothstep, exp, exp2, log2, ceil, length, dot, normalize, abs, step, floor, fract, pow, min, max, sqrt, atan, asin, acos, round, normalGeometry, varying, uv as meshUv,
} from 'three/tsl';
import { overDots, rampStops, SHARP_STOPS, PIXEL_UNIT, MODE_INDEX, ROW, REAR_BACK, PAPER, INK, FILM_BACK, gainFor, throughOn, frostOn, mirrorUniforms, seeThrough, writeProjectorRows } from './shader';
import type { Project, Projector, Vec3 } from '../model/types';
import { rangeFor, coverageLook } from '../core/view-prefs';
import { lookUniforms, STRIPE } from './looks';
import { GLOBE_PATTERNS, globeClock } from './globe-patterns';
import { DIMMEST, UNLIT } from '../model/photometry';
import { FROSTED } from '../library/data/materials';

const blankArray = () => { const t = new THREE.DataArrayTexture(new Uint8Array(4), 1, 1, 1); t.needsUpdate = true; return t; };

export function createNodeAnalysisMaterial(shadow: THREE.Texture, webgpu: boolean) {
  const data = new THREE.DataTexture(new Float32Array(ROW * 4 * 4), ROW, 4, THREE.RGBAFormat, THREE.FloatType);
  data.needsUpdate = true;
  const u = {
    count: uniform(0, 'int'), mode: uniform(0, 'int'), pixelUnit: uniform(0, 'int'), brightUnit: uniform(0, 'int'),
    range: uniform(new THREE.Vector2(0, 1)), dots: uniform(new THREE.Vector4()), efficiency: uniform(1), ambient: uniform(0), brightest: uniform(0), eye: uniform(new THREE.Vector3()), hasEye: uniform(0, 'int'),
    dim: uniform(1), steps: uniform(8, 'int'), blend: uniform(0, 'int'), rearOn: uniform(1, 'int'), stripes: uniform(1, 'int'), xray: uniform(0, 'int'), out: uniform(-1, 'int'), grid: uniform(0), hasPanes: uniform(0, 'int'),
    time: uniform(0), look: uniform(0, 'int'), lookK: uniform(new THREE.Vector3()),
  };
  const gain = uniform(new THREE.Vector3(1, 0, 0)).onObjectUpdate(({ object, camera }: any, self: any) => self.value.copy(gainFor(object, camera, u.mode.value === 0))); // of the surface being drawn (uShine in shader.ts)
  const see = uniform(0).onObjectUpdate(({ object }: any) => throughOn(object)); // uThrough in shader.ts
  // frosted glass (behind() in shader.ts), filled in by scene/frost.ts
  const frost = uniform(0).onObjectUpdate(({ object }: any) => frostOn(object));
  const back = { uBack: texture(new THREE.Texture()), uBackDepth: texture(new THREE.DepthTexture(1, 1)), uBackView: uniform(new THREE.Matrix4()), uBackInv: uniform(new THREE.Matrix4()), uBackScale: uniform(1) }, flat = uniform(0, 'int').onRenderUpdate(({ camera }: any) => Number(!!camera.isOrthographicCamera)) as any;
  // metal: what a metal surface mirrors instead (METAL in shader.ts), with its own picture
  const makeBehind = (back: any, frost: any, metal = false) => Fn(([n]: any[]) => {
    const top = (at: any) => vec2(at.x, at.y.oneMinus()), view: any = cameraViewMatrix; // three.js reads a drawn texture from its top row
    const inv = back.uBackInv, row = (k: 'z' | 'w'): any => vec4(inv[0][k], inv[1][k], inv[2][k], inv[3][k]), hit = (at: any, far: any) => { const d: any = back.uBackDepth.sample(top(at)).level(float(0)).r.toVar(), v: any = vec4(at.mul(2).sub(1), webgpu ? d : d.mul(2).sub(1), 1).toVar(); return d.lessThan(1).and((dot as any)(row('z'), v).negate().lessThanEqual((dot as any)(row('w'), v).mul(far))); }; // backHit in shader.ts
    const ahead0 = vec3(view[0].z, view[1].z, view[2].z).negate().toVar(), fwd = metal ? back.uBackFwd : ahead0, eye = select(flat.equal(1), ahead0, normalize(positionWorld.sub(cameraPosition))).toVar();
    if (metal) eye.assign(eye.sub(n.mul(dot(eye, n).mul(2))));
    const side = normalize(cross(eye, select(abs(eye.y).greaterThan(0.9), vec3(1, 0, 0), vec3(0, 1, 0)))).toVar(), up = cross(side, eye).toVar();
    const here = (metal ? dot(positionWorld.sub(back.uBackAt), fwd) : view.mul(vec4(positionWorld, 1)).z.negate()).toVar(), turn = fract(fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715))).mul(52.9829189)).mul(6.2831853).toVar();
    const sum = vec3(0).toVar(), start = back.uBackView.mul(vec4(positionWorld, 1)).toVar();
    Loop({ start: int(0), end: int(16), type: 'int', condition: '<' }, ({ i: k }: any) => {
      const part = float(k).add(0.5).div(16).toVar(), straight = k.lessThan(metal ? 0 : 2), r = select(straight, min(frost, 0.02), frost.mul(sqrt(part.div(part.mul(0.85).oneMinus())))).toVar(), b = float(k).mul(2.3999632).add(turn).toVar();
      const ray = eye.add(side.mul(cos(b)).add(up.mul(sin(b))).mul(r)).toVar(), t = float(0.04).toVar(), ahead = dot(ray, fwd).toVar(), way = back.uBackView.mul(vec4(ray, 0)).toVar(), q: any = vec4(0).toVar(), at: any = vec2(0).toVar();
      Loop({ start: int(0), end: int(9), type: 'int', condition: '<' }, () => {
        q.assign(start.add(way.mul(t))); at.assign(q.xy.div(q.w).mul(0.5).add(0.5));
        If(hit(at, here.add(ahead.mul(t))), () => { Break(); });
        t.mulAssign(2.1);
      });
      if (metal) { // close in on it, as shader.ts
        const from = t.div(2.1).toVar();
        Loop({ start: int(0), end: int(4), type: 'int', condition: '<' }, () => {
          const m = from.add(t).mul(0.5).toVar(), c = start.add(way.mul(m)).toVar(), p = c.xy.div(c.w).mul(0.5).add(0.5).toVar();
          If(hit(p, here.add(ahead.mul(m))), () => { t.assign(m); q.assign(c); at.assign(p); }).Else(() => { from.assign(m); });
        });
        If(q.w.lessThanEqual(0), () => { Continue(); });
      }
      sum.addAssign(back.uBack.sample(top(at)).level(log2(max(1, select(straight, r, frost).mul(0.7).mul(t).mul(back.uBackScale).div(q.w)))).rgb);
    });
    return sum.div(16).mul(metal ? back.uMirror : see.add(FROSTED.rear!));
  });
  const behind = makeBehind(back, frost);
  const mirror = (): any => { // mirrorUniforms in shader.ts, as nodes
    const o: any = mirrorUniforms();
    for (const k in o) o[k] = k === 'uBack' ? texture(new THREE.Texture()) : k === 'uBackDepth' ? texture(new THREE.DepthTexture(1, 1)) : uniform(o[k].value);
    return o as ReturnType<typeof mirrorUniforms>;
  };
  const xrayed = uniform(0, 'int'); // 1 = surfaces are see-through (uOpacity in shader.ts)
  const lookC = lookUniforms('aurora').colours.map((c) => uniform(c));
  const dataTex = texture(data), shadowTex = texture(shadow), paneTex = texture(blankArray()), patternTex = texture(blankArray());
  const globeTex = GLOBE_PATTERNS.slice(0, 3).map(() => { const t = new THREE.DataTexture(new Uint8Array(4), 1, 1); t.needsUpdate = true; return texture(t); });
  const px = (k: number, i: any) => textureLoad(dataTex, ivec2(int(k), i));
  const rampC = rampStops().map((c) => uniform(c)), K = SHARP_STOPS.map((c) => vec3(...c));
  const ramp = (t: any, stops: any[] = rampC) => {
    const x = clamp(t, 0, 1).mul(stops.length - 1);
    let c: any = mix(stops[0], stops[1], clamp(x, 0, 1));
    for (let i = 1; i < stops.length - 1; i++) c = select(x.greaterThanEqual(i), mix(stops[i], stops[i + 1], clamp(x.sub(i), 0, 1)), c);
    return pow(c, vec3(2.2)); // stops are sRGB; the shader works in linear light
  };

  const dimmed = (sent: any) => select(u.brightest.greaterThan(0), clamp(sent.div(max(u.brightest, 1e-6)), select(see.greaterThan(0), 0, DIMMEST), 1), float(1)); // as shader.ts

  // Coverage in the chosen look (as shader.ts: rule and paintLook)
  const rule = (x: any, period: any, width: any, px1: any) => smoothstep(width, px1.mul(1.3).add(width), abs(fract(x.div(period).sub(0.5)).sub(0.5)).mul(period)).oneMinus().mul(clamp(float(period).div(px1.mul(4)), 0, 1));
  const plane = (n: any) => { const an: any = abs(n), p = positionWorld; return select(an.z.greaterThanEqual(an.x).and(an.z.greaterThanEqual(an.y)), p.xy, select(an.x.greaterThanEqual(an.y), p.zy, p.xz)); };
  const warpGrid = (n: any, px1: any) => { // as shader.ts
    const p = plane(n).toVar(), w = u.grid.mul(0.02), h = u.grid.mul(0.5), line = (x: any, every: any, wide: any) => smoothstep(wide, px1.mul(1.3).add(wide), abs(fract(x.div(every).sub(0.5)).sub(0.5)).mul(every)).oneMinus().mul(clamp(every.div(px1.mul(4)), 0, 1));
    return vec3(max(max(line(p.x, u.grid, w), line(p.y, u.grid, w)), max(line(p.x, h, w.mul(0.6)), line(p.y, h, w.mul(0.6))).mul(0.15)).mul(0.97).add(0.03));
  };
  const relief = (n: any) => clamp(dot(n, normalize(vec3(0.35, 0.55, 0.75))), 0, 1).mul(0.58).add(0.42);
  const hatch = (n: any, px1: any) => { const p = plane(n), period = exp2(ceil(log2(max(1, px1.mul(14 / 0.3))))).mul(0.3).toVar(); return rule(p.x.add(p.y), period, period.mul(0.2), px1); }; // as shader.ts
  const lookShadow = (n: any, px1: any) => mix(lookC[5], lookC[4], hatch(n, px1).mul(STRIPE)).mul(relief(n).mul(0.4).add(0.6));
  const lookLight = (n: any, over: any, edge: any, frame: any, uv: any, px1: any) => {
    const p = plane(n).toVar(), t = dot(uv, u.lookK.xy).toVar(), mark = float(0).toVar();
    If(u.look.equal(4), () => { t.assign(exp(edge.div(-0.7)).mul(0.88).add(0.12)); });
    If(u.look.equal(5), () => { t.assign(abs(fract(t.add(abs(dot(n, normalize(cameraPosition.sub(positionWorld)))).oneMinus().mul(0.8)).mul(0.7)).mul(2).oneMinus()).oneMinus()); });
    const c = select(t.lessThan(0.5), mix(lookC[0], lookC[1], smoothstep(0, 0.5, t)), mix(lookC[1], lookC[2], smoothstep(0.5, 1, t))).toVar();
    If(over, () => { c.assign(mix(c, lookC[3], u.lookK.z)); });
    If(u.look.equal(1), () => { mark.assign(max(rule(p.x, 1, 0.008, px1), rule(p.y, 1, 0.008, px1)).mul(0.45)); });
    If(u.look.equal(2), () => { mark.assign(rule(positionWorld.y, 0.16, 0.012, px1).mul(select(over, float(0.9), float(0.6)))); });
    If(u.look.equal(3), () => {
      const r = select(over, float(0.085), float(0.05)).toVar();
      mark.assign(mix(r.mul(r).mul(3.14159 / 0.04), smoothstep(r.sub(px1.mul(0.7)), r.add(px1.mul(0.7)), length(fract(p.div(0.2)).sub(0.5).mul(0.2))).oneMinus(), clamp(float(0.05).div(px1), 0, 1)));
    });
    return mix(mix(c, lookC[4], mark).mul(relief(n)), lookC[4], frame.mul(0.8));
  };

  // content: this surface's own image / video texture node, for projectors on the 'surface' pattern (null: none, the lens shows black)
  // skin: a person's own colours; back: a rear-projection screen (as uRear in shader.ts)
  // plan: a floor plan's picture; lit false: it takes no light
  // globe: a dome or globe (as shader.ts): what its normal is multiplied by, and the pattern it has as its own content (-1: none)
  const colour = (content: any, skin: any = null, globe: { axes: Vec3; own: number } | null = null, back = false, plan: any = null, lit = true, pane = false, metal: any = null) => Fn(() => {
    const rear = back ? u.rearOn.equal(1) : null;
    const picture = globe && (() => {
      const g = normalize(varying(normalGeometry)).mul(vec3(...globe.axes)).toVar();
      const guv = vec2(atan(g.x, g.z).div(6.28318531).add(0.5), asin(clamp(g.y, -1, 1)).div(3.14159265).add(0.5)).toVar();
      const slope = (v: any) => { const s = v.toVar(); s.x.assign(s.x.sub(round(s.x)).mul(min(1, length(g.xz).mul(8)))); return s; }; // no seam where the bearing wraps round, sharp at the apex (as shader.ts)
      const gx = slope(dFdx(guv)), gy = slope(dFdy(guv));
      const b = guv.x.sub(0.5), h = guv.y.mul(180).sub(90), soft = (x: any) => smoothstep(0.5, 0.7, x).oneMinus();
      const move = [ // light over the picture (globeMove in shader.ts)
        (c: any) => {
          const turn = fract(u.time.div(8).sub(b)), climb = fract(u.time.div(6)).mul(90).sub(abs(h));
          const tail = max(pow(max(0, turn.mul(5).oneMinus()), 2), select(climb.greaterThan(0), pow(max(0, climb.div(14).oneMinus()), 2), float(0)));
          return mix(c.add(vec3(0.02, 0.28, 0.6).mul(tail)), vec3(1), max(soft(min(turn, turn.oneMinus()).mul(360).mul(length(g.xz))), soft(abs(climb))));
        },
        (c: any) => {
          const since = fract(u.time.sub(fract(b.add(1 / 24)).mul(12).floor()).div(12)).mul(12);
          return select(abs(h).greaterThan(75), c, c.mul(mix(0.06, 1, select(since.lessThan(1), float(1), max(0, since.sub(1).div(2.5).oneMinus())))));
        },
        (c: any) => { const glow = pow(fract(u.time.div(4).sub(float(90).sub(h).div(90))).oneMinus(), 3); return c.mul(glow.mul(1.6).add(0.25)).add(vec3(0.02, 0.16, 0.12).mul(glow)); },
      ];
      return (k: number) => { const c = (globeTex[k % 3].sample(guv) as any).grad(gx, gy).rgb; return k < 3 ? c : move[k - 3](c); };
    })();
    const n = normalize(normalWorldGeometry).mul(faceDirection).toVar();
    const shade = float(0.55).add(abs(dot(n, normalize(vec3(0.3, 0.8, 0.5)))).mul(0.45)).toVar();
    const base = vec3(0.34).mul(shade).toVar();
    if (skin) { const s = skin.sample(meshUv()).toVar(); If(s.a.lessThan(0.35), () => { Discard(); }); base.assign(s.rgb.mul(shade.add(0.3))); }
    const ink = float(1).toVar();
    if (plan) { const s = plan.sample(meshUv()), c = mix(vec3(1), s.rgb, s.a).toVar(); base.assign(c.mul(shade).mul(PAPER)); ink.assign(mix(INK, 1, dot(c, vec3(0.2126, 0.7152, 0.0722)))); }
    // light and shadow only on the side of a face that you see and the lens sees, from the true geometry (as shader.ts)
    const faceN = cross(dFdx(positionWorld), dFdy(positionWorld)).toVar();
    const viewSide = dot(faceN, cameraPosition.sub(positionWorld)).toVar();
    const film = float(1).toVar(), behindIt = float(see).toVar();
    if (pane) If(frost.greaterThan(0), () => { base.mulAssign(see.oneMinus().mul(0.35)); }).ElseIf(frost.lessThan(skin || plan ? -9 : 0), () => { // a sticker: white film, black behind (as shader.ts)
      const front = u.count.equal(0).toVar();
      Loop({ start: int(0), end: u.count, type: 'int', condition: '<' }, ({ i }: { i: any }) => { If(dot(faceN, px(0, i).xyz.sub(positionWorld)).mul(viewSide).greaterThan(0), () => { front.assign(true); Break(); }); });
      If(front.and(u.mode.equal(0)), () => { film.assign(float(1).div(max(0.05, see.oneMinus()))); behindIt.assign(min(1, gain.x.mul(film)).oneMinus()); });
      base.assign(vec3(select(front, min(PAPER, gain.x.mul(film)), FILM_BACK)).mul(shade));
    }).Else(() => { base.mulAssign(see.oneMinus()); });
    if (metal) If(u.mode.equal(0), () => { base.mulAssign(0.35); });
    const wall = base.toVar(); // under the room's light (as shader.ts)
    if (!skin && !plan) If(u.brightest.greaterThan(0), () => { base.mulAssign(mix(UNLIT, 1, u.ambient.div(u.ambient.add(u.brightest)))); });
    const outC = vec3(0).toVar(), outW = float(1).toVar(); // warp preview (uOut in shader.ts)
    const count = int(0).toVar(), shadowed = int(0).toVar(), patterns = int(0).toVar();
    const colorSum = vec3(0).toVar(), patternSum = vec3(0).toVar(), lux = float(0).toVar(), sent = float(0).toVar(), sentW = float(0).toVar(), pix = float(1e9).toVar(), stretch = float(1).toVar(), sharp = float(0).toVar(), sharpBy = float(0).toVar(), known = int(1).toVar(), cover = float(0).toVar();
    const wSum = float(0).toVar(), luxW = float(0).toVar(), wLit = float(0).toVar(), colorW = vec3(0).toVar(), patternW = vec3(0).toVar(), rims = vec4(0).toVar(), outRim = int(0).toVar(); // blend weights, borders (as shader.ts)
    const edge = float(1e9).toVar(), frame = float(0).toVar(), frameW = float(0).toVar(), uvW = vec2(0).toVar(), px1 = max(length(dFdx(positionWorld)), length(dFdy(positionWorld))).toVar(); // for the coverage look

    Loop({ start: int(0), end: lit ? u.count : int(0), type: 'int', condition: '<' }, ({ i }: { i: any }) => {
      const a = px(0, i), f = px(3, i);
      const d = positionWorld.sub(a.xyz).toVar();
      const z = dot(d, f.xyz).toVar();
      If(z.lessThanEqual(0), () => { Continue(); });
      const r = px(1, i), up = px(2, i), fr = px(4, i);
      const x = dot(d, r.xyz).div(z).toVar(), y = dot(d, up.xyz).div(z).toVar();
      If(x.lessThan(fr.x).or(x.greaterThan(fr.y)).or(y.lessThan(fr.z)).or(y.greaterThan(fr.w)), () => { Continue(); });
      const mc = px(7, i);
      If(mc.w.greaterThan(0.5), () => { // fold mirror (model/fold.ts): light only past the plate and through it
        const mu = px(8, i).xyz.toVar(), mv = px(9, i).xyz.toVar(), mn = normalize(cross(mu, mv)).toVar();
        const k = dot(a.xyz.sub(mc.xyz), mn).negate().div(dot(d, mn)).toVar();
        If(k.lessThanEqual(0).or(k.greaterThanEqual(1)), () => { Continue(); });
        const h = a.xyz.add(d.mul(k)).sub(mc.xyz).toVar();
        If(abs(dot(h, mu)).greaterThan(dot(mu, mu)).or(abs(dot(h, mv)).greaterThan(dot(mv, mv))), () => { Continue(); });
      });
      const dist = length(d).toVar();
      const cosT = abs(dot(n, d.negate().div(dist))).toVar(); // either side of a face takes light, as model/photometry
      const through = u.xray.equal(2), away = dot(faceN, d.negate()).mul(viewSide).lessThanEqual(0); // through: as shader.ts
      const far = rear ? away : select(through, away.not(), away);
      If(cosT.lessThanEqual(0).or(rear ? far.and(rear.not()) : far), () => { Continue(); }); // you see the side the lens doesn't
      const facing = smoothstep(0.06, 0.3, select(through, cosT, dot(n, d.negate().div(dist)))); // smooth fade where a curved surface turns away (as shader.ts)
      const fade = rear ? select(rear, smoothstep(0.06, 0.3, cosT).mul(select(far, float(1), float(REAR_BACK))), facing) : facing;
      const uv = vec2(x.sub(fr.x).div(fr.y.sub(fr.x)), y.sub(fr.z).div(fr.w.sub(fr.z))).toVar();
      const w = max(1e-6, min(uv.x, uv.x.oneMinus()).mul(min(uv.y, uv.y.oneMinus())));
      wSum.addAssign(w);
      const s = shadowTex.sample(vec2(uv.x, uv.y.oneMinus())).depth(i).r.toVar(); // three.js reads a drawn texture from its top row
      const occluder = select(s.greaterThan(0), float(1).div(s).sub(1), float(1e9));
      const bias = float(0.02).add(dist.mul(0.004).div(max(cosT, 0.15)));
      If(occluder.lessThan(dist.sub(bias)), () => { shadowed.assign(1); Continue(); });
      const passed = float(1).toVar(); // the light left after a pane of glass on the way (as shader.ts)
      If(u.hasPanes.equal(1), () => { const g = paneTex.sample(vec2(uv.x, uv.y.oneMinus())).depth(i).toVar(); If(g.r.greaterThan(0).and(float(1).div(g.r).sub(1).lessThan(dist.sub(bias))), () => { passed.assign(g.g); }); });
      const c = px(5, i), t = px(6, i);
      count.addAssign(1);
      cover.assign(max(cover, fade));
      colorSum.addAssign(c.rgb); colorW.addAssign(c.rgb.mul(w)); wLit.addAssign(w);
      const rim = min(uv, uv.oneMinus()).mul(z).mul(vec2(fr.y.sub(fr.x), fr.w.sub(fr.z))).toVar(), e = min(rim.x, rim.y).toVar();
      const rimW = max(0.035, px1), onRim = smoothstep(rimW, rimW.add(px1.mul(1.3)), e).oneMinus().toVar();
      edge.assign(min(edge, e)); frame.assign(max(frame, onRim)); frameW.addAssign(w.mul(onRim)); uvW.addAssign(uv.mul(w));
      const pv = vec3(0).toVar();
      const at = rear ? vec2(select(rear, uv.x.oneMinus(), uv.x), uv.y) : uv; // reads right from the far side (as shader.ts)
      const there = rear ? vec2(select(rear.and(dot(normalWorldGeometry, d).lessThan(0)), meshUv().x.oneMinus(), meshUv().x), meshUv().y) : meshUv();
      If(t.x.greaterThan(1.5), () => { // the surface's own content (black if none), under this projector's border / ID / logo
        patterns.addAssign(1);
        const ov = patternTex.sample(at).depth(int(t.z)).toVar();
        const own = (picture && globe!.own >= 0 ? picture(globe!.own) : content ? content.sample(there).rgb : vec3(0)).toVar();
        If(t.x.greaterThan(2.5), () => { // a dome and globe pattern: black on any other surface
          own.assign(vec3(0));
          if (picture) GLOBE_PATTERNS.forEach((_, k) => If(abs(t.x.sub(3 + k)).lessThan(0.5), () => { own.assign(picture(k)); }));
        });
        If(u.grid.greaterThan(0), () => { own.assign(warpGrid(n, px1)); });
        pv.assign(mix(own, ov.rgb, ov.a));
      })
        .ElseIf(t.x.greaterThan(0.5), () => { patterns.addAssign(1); pv.assign(patternTex.sample(at).depth(int(t.z)).rgb); });
      const onBorder = min(min(uv.x, uv.x.oneMinus()).mul(up.w), min(uv.y, uv.y.oneMinus()).mul(r.w).div(up.w)).lessThan(t.y).toVar(); // the blend leaves it alone (as shader.ts)
      If(i.equal(u.out), () => { outC.assign(pv); outW.assign(w); outRim.assign(select(onBorder, int(1), int(0))); });
      const area = z.mul(z).mul(fr.y.sub(fr.x)).mul(fr.w.sub(fr.z));
      const cosA = z.div(dist);
      const l = passed.mul(a.w).mul(u.efficiency).div(area).mul(cosT).div(cosA).toVar();
      const g = gain.x.toVar();
      If(gain.y.greaterThan(0), () => { // shine, from a seat (as shader.ts)
        const to = d.div(dist).toVar(), mirrored = to.sub(n.mul(dot(to, n).mul(2)));
        const off = acos(clamp(dot(rear ? select(rear.and(far), to, mirrored) : mirrored, normalize(cameraPosition.sub(positionWorld))), -1, 1)).mul(gain.z).toVar();
        g.addAssign(gain.y.div(off.mul(off).add(1)));
      });
      lux.addAssign(l); luxW.addAssign(w.mul(l)); sent.addAssign(l.mul(g)); sentW.addAssign(w.mul(l).mul(g));
      If(u.mode.equal(2).and(u.pixelUnit.equal(3)), () => { // sharpness of every image here, each by its share of the light (as shader.ts)
        If(f.w.greaterThan(0), () => {
          const by = select(u.blend.equal(1), w.mul(l), l).toVar(), blur = f.w.mul(abs(t.w.sub(float(1).div(z)))).toVar(), q = blur.mul(blur).mul(0.61685).toVar();
          const left = [30, 20, 12, 6, 2].reduce((k: any, d) => q.div(d).mul(k).oneMinus(), q.div(42).oneMinus());
          sharp.addAssign(by.mul(select(blur.greaterThanEqual(2.44), float(0), max(left, 0)))); sharpBy.addAssign(by);
        }).Else(() => { known.assign(0); });
      });
      pv.mulAssign(dimmed(l.mul(g).mul(film))); patternSum.addAssign(pv); patternW.addAssign(pv.mul(w));
      If(onBorder, () => { rims.addAssign(vec4(pv, 1)); });
      const own = sqrt(area.div(r.w).mul(cosA).div(cosT)).mul(1000).toVar();
      If(own.lessThan(pix), () => {
        pix.assign(own);
        If(u.mode.equal(2).and(u.pixelUnit.equal(2)), () => { // the finest image counts (as shader.ts, pixelStretch)
          const flat = (v: any) => v.sub(n.mul(dot(v, n))).toVar();
          const s = flat(r.xyz.sub(f.xyz.mul(x)).mul(up.w).div(fr.y.sub(fr.x))), t2 = flat(up.xyz.sub(f.xyz.mul(y)).mul(r.w).div(up.w).div(fr.w.sub(fr.z)));
          const sum = dot(s, s).add(dot(t2, t2)).toVar(), det = max(dot(s, s).mul(dot(t2, t2)).sub(dot(s, t2).mul(dot(s, t2))), 1e-12).toVar();
          stretch.assign(sum.add(sqrt(max(sum.mul(sum).sub(det.mul(4)), 0))).div(sqrt(det).mul(2)));
        });
      });
    });
    const blended = u.blend.equal(1).and(wSum.greaterThan(0));
    If(blended, () => { lux.assign(luxW.div(wSum)); sent.assign(sentW.div(wSum)); patternSum.assign(select(rims.a.greaterThan(0), rims.rgb.div(max(rims.a, 1)), patternW.div(wSum))); }); // images cross-fade (as shader.ts)

    If(u.stripes.equal(0), () => { shadowed.assign(0); });
    const col = base.toVar();
    const stripe = step(0.5, fract(positionWorld.x.add(positionWorld.y).add(positionWorld.z).mul(6)));
    If(u.mode.equal(0).and(u.look.greaterThanEqual(0)), () => {
      If(count.greaterThan(0), () => { col.assign(lookLight(n, count.greaterThan(1).and(blended.not()), edge, select(blended, frameW.div(wLit), frame), uvW.div(wLit), px1)); })
        .ElseIf(shadowed.equal(1), () => { col.assign(lookShadow(n, px1)); });
    }).ElseIf(u.mode.equal(0), () => {
      If(count.equal(1), () => { col.assign(mix(base, colorSum, 0.7)); })
        .ElseIf(count.greaterThan(1).and(blended), () => { col.assign(mix(base, colorW.div(wLit), 0.7)); })
        .ElseIf(count.greaterThan(1), () => { col.assign(mix(colorSum.div(float(count)), vec3(1), stripe.mul(0.25).add(0.25))); })
        .ElseIf(shadowed.equal(1), () => { col.assign(mix(base.mul(0.3), vec3(0.7, 0.06, 0.08), hatch(n, px1).mul(0.85))); }); // dark grey with red stripes
    }).ElseIf(u.mode.equal(1), () => {
      If(count.equal(1), () => { col.assign(mix(base, vec3(0.24, 0.81, 0.43), 0.75)); })
        .ElseIf(count.equal(2), () => { col.assign(vec3(0.95, 0.83, 0.23)); })
        .ElseIf(count.greaterThan(2), () => { col.assign(vec3(0.91, 0.27, 0.17)); })
        .ElseIf(shadowed.equal(1), () => { col.assign(base.mul(0.5)); });
    }).ElseIf(u.mode.equal(4), () => {
      If(count.greaterThan(0).and(u.hasEye.equal(1)), () => {
        const arcmin = pix.div(1000).div(length(u.eye.sub(positionWorld))).mul(3437.7468);
        col.assign(ramp(float(1).sub(arcmin.div(2)), K).mul(shade.mul(0.25).add(0.75)));
      }).ElseIf(shadowed.equal(1), () => { col.assign(base.mul(0.5)); });
    }).ElseIf(count.greaterThan(0).and(u.mode.equal(2)).and(u.pixelUnit.equal(2)), () => {
      col.assign(ramp(float(2).sub(stretch), K).mul(shade.mul(0.25).add(0.75)));
    }).ElseIf(count.greaterThan(0).and(u.mode.equal(2)).and(u.pixelUnit.equal(3)), () => {
      col.assign(select(known.equal(1), ramp(sharp.div(max(sharpBy, 1e-9)), K).mul(shade.mul(0.25).add(0.75)), vec3(stripe.mul(0.2).add(0.3)).mul(shade)));
    }).ElseIf(count.greaterThan(0), () => {
      const v = select(u.mode.equal(2), select(u.pixelUnit.equal(1), float(1000).div(pix), pix), select(u.brightUnit.equal(2), lux.div(max(u.ambient, 1e-3)).add(1), select(u.brightUnit.equal(1), sent.div(3.14159265), lux)));
      const t = clamp(v.sub(u.range.x).div(max(u.range.y.sub(u.range.x), 1e-6)), 0, 1).toVar();
      If(u.steps.greaterThan(1), () => { t.assign(clamp(t.mul(float(u.steps)).sub(0.5).div(float(u.steps.sub(1))), 0, 1)); });
      col.assign(ramp(t).mul(shade.mul(0.25).add(0.75)));
      if (!skin) If(u.dots.w.greaterThan(0).and(v.greaterThan(u.range.y)), () => { const apart = max(u.dots.w, 1), r = apart.mul(0.1); col.assign(mix(col, u.dots.xyz, smoothstep(r.sub(0.5), r.add(0.5), length(fract(screenCoordinate.xy.div(apart)).mul(apart).sub(floor(apart.div(2))).sub(0.5))).oneMinus().mul(0.9))); }); // above the maximum (as shader.ts)
    }).ElseIf(shadowed.equal(1), () => { col.assign(base.mul(0.5)); });
    If(u.mode.equal(0).and(count.greaterThan(0)), () => { col.mulAssign(dimmed(sent.mul(film))); });
    const glare = pane || metal ? select((metal ? metal.uFrost : frost).greaterThan(0).and(u.mode.equal(0)).and(u.brightest.greaterThan(0)), exp(max(0, sent.div(max(u.brightest, 1e-6)).sub(1)).mul(-0.08)).oneMinus(), float(0)).toVar() : null; // the hot spot (as shader.ts)
    If(u.mode.equal(0).and(patterns.greaterThan(0)), () => { col.assign(mix(min(patternSum, vec3(1)).mul(shade.mul(0.15).add(0.85)), wall, u.ambient.div(max(u.ambient.add(lux), 1e-6)))); }); // a bright room washes the picture out (as shader.ts)
    if (plan) If(count.greaterThan(0).or(shadowed.equal(1).and(u.mode.equal(0))), () => { col.mulAssign(ink); }); // its lines show through the light (as shader.ts)
    If(count.greaterThan(0), () => { col.assign(mix(base, glare ? mix(col, vec3(1), glare) : col, cover)); });
    if (pane) If(frost.greaterThan(0).and(count.equal(0).or(u.mode.equal(0))), () => { col.addAssign(behind(n)); });
    if (metal) If(metal.uMirror.greaterThan(0).and(u.mode.equal(0)).and(xrayed.equal(0)), () => { col.addAssign(makeBehind(metal, metal.uFrost, true)(n)); }); // not in the maps (as shader.ts)
    if (skin) col.assign(mix(base, col, 0.4)); // light tints a person (as shader.ts)
    // X-ray: what takes no light is left out (alphaTest, on only then); people stay, and a floor plan under the light
    const seen = vec4(col.mul(u.dim), skin ? 1 : select((plan ? u.xray.equal(1) : u.xray.greaterThan(0)).and(count.equal(0)), float(0), float(1))).toVar();
    if (pane) seen.a.mulAssign(select(count.greaterThan(0).and(u.mode.greaterThan(0)).or(frost.greaterThan(0)), float(1), behindIt.oneMinus())); // glass (as shader.ts)
    return select(u.out.greaterThanEqual(0), vec4(skin ? vec3(0) : outC.mul(select(blended.and(outRim.equal(0)), outW.div(max(wSum, 1e-6)), float(1))), 1), seen);
  });

  type Make = Parameters<typeof colour>;
  const make = (...args: Make) => { const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }); m.colorNode = colour(...args)(); m.userData.made = args; return m; };
  const material = make(null);
  // the same material for a surface with its own content; all uniforms and textures above are shared
  const withContent = (t: THREE.Texture | null, rear = false) => make(t && texture(t), null, null, rear);
  const withSkin = (t: THREE.Texture) => make(null, texture(t));
  const withPlan = (content: THREE.Texture | null, plan: THREE.Texture, lit: boolean) => make(content && texture(content), null, null, false, texture(plan), lit);
  const withGlobe = (content: THREE.Texture | null, axes: Vec3, own: number) => make(content && texture(content), null, { axes, own });
  const asPane = (base: THREE.Material) => { const [a, b = null, c = null, d = false, e = null, f = true] = base.userData.made as Make; return seeThrough(make(a, b, c, d, e, f, true)); }; // as shader.ts
  const asMetal = (base: THREE.Material, own: any) => { const [a, b = null, c = null, d = false, e = null, f = true] = base.userData.made as Make; return make(a, b, c, d, e, f, false, own); };
  return { material, u, back, mirror, asMetal, xrayed, globeTex, withGlobe, withPlan, asPane, dataTex, shadowTex, paneTex, patternTex, withContent, withSkin, lookC, rampC };
}
export type NodeAnalysis = ReturnType<typeof createNodeAnalysisMaterial>;

export function updateNodeAnalysis(a: NodeAnalysis, project: Project, projectors: Projector[], shadow: THREE.Texture, eye: Vec3 | null,
  patterns?: { texture: THREE.Texture; layers: Map<string, number> }, brightest = 0, globes: THREE.Texture[] = [], dotsApart = 6) {
  const { u } = a, s = project.settings;
  u.count.value = projectors.length;
  u.mode.value = MODE_INDEX[s.mode];
  u.pixelUnit.value = PIXEL_UNIT[s.pixelUnit];
  u.brightUnit.value = s.brightnessUnit === 'contrast' ? 2 : s.brightnessUnit === 'nits' ? 1 : 0;
  const range = rangeFor(s, s.mode === 'pixels' ? 'pixels' : 'brightness');
  u.range.value.set(range[0], range[1]);
  overDots(dotsApart, u.dots.value);
  u.efficiency.value = s.efficiency;
  u.ambient.value = s.ambient ?? 0;
  u.brightest.value = brightest;
  u.steps.value = s.mode === 'pixels' ? 0 : s.steps ?? 8;
  u.blend.value = s.blend ? 1 : 0;
  u.rearOn.value = s.mode === 'cameras' ? 0 : 1;
  const look = lookUniforms(s.mode === 'cameras' ? 'projector' : coverageLook.value);
  rampStops().forEach((c, i) => { a.rampC[i].value = c; });
  u.look.value = look.pattern; u.lookK.value.set(...look.dir, look.overMix); look.colours.forEach((c, i) => { a.lookC[i].value = c; });
  a.shadowTex.value = shadow;
  if (patterns) a.patternTex.value = patterns.texture;
  u.time.value = globeClock();
  globes.forEach((t, i) => { a.globeTex[i].value = t; });
  u.hasEye.value = eye ? 1 : 0;
  if (eye) u.eye.value.fromArray(eye);
  let tex = a.dataTex.value as THREE.DataTexture;
  if (tex.image.height < projectors.length) {
    tex.dispose();
    const h = Math.max(projectors.length, tex.image.height * 2);
    tex = new THREE.DataTexture(new Float32Array(ROW * 4 * h), ROW, h, THREE.RGBAFormat, THREE.FloatType);
    a.dataTex.value = tex;
  }
  writeProjectorRows(tex.image.data as Float32Array, projectors, patterns?.layers);
  tex.needsUpdate = true;
}
