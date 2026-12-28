// The pages of the Technical report for a dome or a globe: the inside and the outside each with its own pictures, maps and figures, a section with
// both rigs, and the points to measure on rings. Loaded with the report; the maths is in ball.ts.
import * as THREE from 'three';
import { app } from '../ui/app-parts';
import { esc } from './report';
import { compass, fitBall, fromMap, height, lightOn, marks, onMap, strike, survey, toOwn, toWorld, type Ball, type LightAt, type Side } from './ball';
import type { OnFace, Face } from './faces';
import type { Study } from './consultant';
import type { faceLight } from '../ui/StatsPanel';
import type { Sample } from '../analysis/stats';
import { fitRange } from '../analysis/stats';
import { bandCss } from '../analysis/shader';
import { coverageLook } from '../core/view-prefs';
import { gainOf } from '../library/data/screens';
import { contrastRatio, nitsFromLux, optics } from '../model/photometry';
import { tipOffset } from '../model/hardware';
import { rayDirection } from '../model/frustum';
import { beamStart, folded } from '../model/fold';
import { add, dot, scale, sub } from '../core/vec';
import type { Projector, Surface, Vec3 } from '../model/types';

const n = (v: number | null | undefined, d = 0) => (v == null || !Number.isFinite(v) ? '–' : v.toFixed(d));
const SIDE: Record<Side, string> = { in: 'inside', out: 'outside' };

// The domes and globes among the surfaces: our own shapes as they are, an imported model when it turns out to be one.
export function ballsOf(shown: Surface[], samples: Sample[]): Ball[] {
  return shown.flatMap((x): Ball[] => {
    if (x.kind === 'model') { const b = fitBall(samples.filter((s) => s.surface === x.id)); return b ? [{ id: x.id, up: [0, 1, 0], ...b }] : []; }
    const m = app.vp.sync.objectFor(x.id)?.matrixWorld;
    if (!m || (x.kind !== 'dome' && x.kind !== 'sphere')) return [];
    const [a, b, c] = [0, 1, 2].map((i) => new THREE.Vector3().setFromMatrixColumn(m, i).length());
    if (Math.max(a, b, c) > 1.01 * Math.min(a, b, c)) return []; // stretched: not a ball
    const R = x.params.radius, dome = x.kind === 'dome', up = new THREE.Vector3(0, 1, 0).transformDirection(m);
    return [{ id: x.id, c: new THREE.Vector3(0, dome ? 0 : R, 0).applyMatrix4(m).toArray() as Vec3, r: R * a, up: dome ? up.toArray() as Vec3 : [0, 1, 0], low: dome ? 0 : -90 }];
  });
}

// The figures of one side. Everything the pages print about it comes from here, so they agree with each other.
export function sideStudy(f: Face, { projectors, occluded }: Awaited<ReturnType<typeof faceLight>>, on: OnFace[], efficiency: number, blended: boolean) {
  // a skin with a thickness: each side at its own radius, that of the corners of its facets
  const far = f.hits.map((h) => Math.hypot(...sub(h.point, f.round!.ball.c))).sort((a, b) => a - b)[Math.floor(f.hits.length * 0.98)], thick = Math.abs(far - f.round!.ball.r) > 0.002 * f.round!.ball.r;
  const { side } = f.round!, ball = thick ? { ...f.round!.ball, r: far } : f.round!.ball, list = on.map((x) => x.p), there = skin(ball), at = lightOn(ball, side, list, projectors, projectors.map(optics), occluded, efficiency, blended);
  const s = survey(ball.low, at, there), spots = marks(ball.low).filter((m) => there(m.d)).map((m) => { const l = at(m.d); return { ...m, point: add(ball.c, scale(toWorld(ball, m.d), ball.r)), lux: l && !l.dark ? l.lux : null }; });
  return { ball, side, at, there, s, spots, projectors, aims: list.map((p) => ({ p, hit: strike(ball, side, projectors[p]) })) };
}
export type SideStudy = ReturnType<typeof sideStudy>;

// Is there a skin that way? A slice, a door or a cut-out has none. One ray per square degree, when it is asked for.
function skin({ id, c, r, up }: Ball) {
  app.vp.sync.objectFor(id)?.traverse((o) => { const g = (o as THREE.Mesh).geometry; if (g?.attributes.position && !g.boundsTree) g.computeBoundsTree(); }); // thousands of rays: small shapes have no tree yet
  const known = new Int8Array(361 * 181);
  return (d: Vec3) => {
    const az = Math.round((Math.atan2(d[0], d[2]) * 180) / Math.PI) + 180, el = Math.round(height(d)) + 90, k = el * 361 + az;
    if (!known[k]) { const w = toWorld({ up }, compass(az - 180, Math.min(89.5, Math.max(-89.5, el - 90)))), h = app.vp.probe(add(c, scale(w, 0.9 * r)), w); known[k] = h && h.distance < 0.2 * r ? 1 : -1; }
    return known[k] > 0;
  };
}

// The surface numbers of each side, for the tables that list surfaces; null for a ball lit on one side only.
export function sidesOf(st: Study, id: string) {
  const own = st.rows.filter((r) => r.round?.ball.id === id); if (own.length < 2) return null;
  const gain = gainOf(st.shown.find((x) => x.id === id)!);
  return own.map(({ name, round }) => { const { s } = round!, nits = (v: number) => nitsFromLux(v, gain); return { name, r: { ...s, nits: { min: nits(s.lux.min), avg: nits(s.lux.avg), max: nits(s.lux.max) } } }; });
}
const paired = (st: Study) => [...new Set(st.rows.flatMap((r) => (r.round ? [r.round.ball.id] : [])))].filter((id) => sidesOf(st, id));

// Page 1: a dome lit on both sides has no single average, so its sides stand next to each other instead.
export function sidesTable(st: Study): string {
  if (!paired(st).length) return '';
  const l = st.rows.slice(0, 4), line = (name: string, f: (r: Study['rows'][number]) => string) => `<tr><td>${name}</td>${l.map((r) => `<td class="n b">${f(r)}</td>`).join('')}</tr>`, pct = (v?: number) => (v == null ? '–' : `${n(v)}%`);
  return `<table class="sides"><tr><th></th>${l.map((r) => `<th class="n">${r.f.key} ${esc(r.name)}</th>`).join('')}</tr>${line('Lit', (r) => pct(r.share?.coveredPct))}${line('In blend', (r) => pct(r.share?.blendPct))}${line('In shadow', (r) => pct(r.share?.shadowPct))}${line('Average lux (estimate)', (r) => n(r.lux))}${st.ambient ? line(`Contrast in ${st.ambient} lx (estimate)`, (r) => `${n(contrastRatio(r.lux, st.ambient), 1)}:1`) : ''}${line('Average pixel mm', (r) => n(r.pix, 1))}</table>${st.rows.length > 4 ? '<p class="note">The other faces are on the Faces page.</p>' : ''}`;
}

// What is dark on each side, in words.
export const darkParts = (st: Study) => st.rows.flatMap(({ round, name }) => {
  if (!round) return [];
  const { darkLow, darkTop, coveredPct } = round.s, l = [...(darkLow ? [`the lowest ${darkLow}°`] : []), ...(darkTop ? [`the top ${darkTop}°`] : [])];
  return coveredPct && coveredPct < 99.5 && l.length ? [`${esc(name)}: ${l.join(' and ')} get${l.length === 1 ? 's' : ''} no light.`] : [];
});

// Content for one side: the inside as a domemaster, the outside as a map all the way round.
const px = (v: number) => (Math.round(v / 100) * 100).toLocaleString('en-US');
export function content({ ball: { r, low }, side, s }: SideStudy): string {
  const mm = s.pixelMm.avg / 1000, arc = ((90 - low) * Math.PI) / 180; if (!mm) return '–';
  return side === 'in' ? `Domemaster ${px((2 * arc * r) / mm)} × ${px((2 * arc * r) / mm)} px` : `${s.turn}° × ${90 - low}° map ${px(((s.turn * Math.PI) / 180) * r / mm)} × ${px((arc * r) / mm)} px`;
}

const rgb = (css: string) => (css[0] === '#' ? [1, 3, 5].map((i) => parseInt(css.slice(i, i + 2), 16)) : css.match(/\d+/g)!.map(Number));
const STEPS = 8, UNLIT = [58, 58, 58], SHADOW = [107, 26, 26];
type Kind = 'who' | 'lux';
// A picture of one side worked out point by point: who = by projector, with a white line where one image ends; lux = in steps.
function map({ at, there, s, projectors }: SideStudy, kind: Kind, w: number, h: number, dir: (x: number, y: number) => Vec3 | null) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d')!, im = g.createImageData(w, h), who: string[] = [], [lo, hi] = luxRange(s), col = projectors.map((p) => rgb(p.color)), step = Array.from({ length: STEPS }, (_, i) => rgb(bandCss(i, STEPS)));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const d = dir((x + 0.5) / w, (y + 0.5) / h), j = y * w + x; if (!d || !there(d)) continue;
    const l = at(d); who[j] = l && !l.dark ? l.by.join() : '-';
    const k = !l ? UNLIT : l.dark ? SHADOW : kind === 'lux' ? step[Math.min(STEPS - 1, Math.max(0, Math.floor((STEPS * (l.lux - lo)) / (hi - lo))))] : [0, 1, 2].map((i) => (0.85 * l.by.reduce((a, b) => a + col[b][i], 0)) / l.by.length);
    im.data.set([k[0], k[1], k[2], 255], j * 4);
  }
  if (kind === 'who') for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const j = y * w + x; if (who[j] && [1, w].some((o) => who[j + o] && who[j + o] !== who[j])) for (const z of [j, j + 1, j + w]) im.data.set([255, 255, 255, 255], z * 4); }
  g.putImageData(im, 0, 0);
  return c.toDataURL('image/png');
}
const luxRange = (s: SideStudy['s']) => fitRange(s.lit.map((x) => ({ v: x.lux, area: 1 }))) ?? [0, 1] as [number, number];
const legend = ({ s }: SideStudy) => { const [lo, hi] = luxRange(s), v = (i: number) => n(lo + ((hi - lo) * i) / STEPS, hi - lo < 20 ? 1 : 0); return `<table class="scale"><caption>Lux, estimate</caption>${Array.from({ length: STEPS }, (_, i) => STEPS - 1 - i).map((i) => `<tr><td><i class="sq" style="background:${bandCss(i, STEPS)}"></i></td><td class="n">${i === STEPS - 1 ? `≥ ${v(i)}` : i ? `${v(i)} – ${v(i + 1)}` : `< ${v(1)}`}</td></tr>`).join('')}<tr><td><i class="sq" style="background:rgb(${UNLIT})"></i></td><td class="n">no light</td></tr></table>`; };
const t = (x: number, y: number, s: string, cls = '', anchor = 'middle') => `<text x="${x.toFixed(0)}" y="${y.toFixed(0)}" text-anchor="${anchor}" class="${cls}">${s}</text>`;

// The round map: the rim outside, the top in the middle, the front at the bottom.
const R = 450;
function round(e: SideStudy, kind: Kind, over: string) {
  const { low } = e.ball, side = e.side, img = map(e, kind, 620, 620, (x, y) => fromMap(2 * x - 1, 2 * y - 1, low, side)), rings = [30, 60].map((a) => (low < -60 ? a * 2 - 90 : a)), at = (el: number) => (R * (90 - el)) / (90 - low);
  const tick = Array.from({ length: 12 }, (_, k) => { const a = (k * Math.PI) / 6, p = (r: number) => `${(500 + r * Math.sin(a)).toFixed(0)} ${(500 - r * Math.cos(a)).toFixed(0)}`; return `M${p(R + 2)}L${p(R + 16)}`; }).join(''), [a, b] = side === 'in' ? ['RIGHT', 'LEFT'] : ['LEFT', 'RIGHT'];
  return `<svg class="ball" viewBox="-6 -6 1012 1012"><image href="${img}" x="${500 - R}" y="${500 - R}" width="${2 * R}" height="${2 * R}"/><circle cx="500" cy="500" r="${R}" class="rim"/>${rings.map((el) => `<circle cx="500" cy="500" r="${at(el).toFixed(0)}" class="ring"/>${t(506, 500 - at(el) + 24, `${el}°`, 'deg', 'start')}`).join('')}${t(506, 500 - R + 24, `${low}°`, 'deg', 'start')}<path d="${tick}" class="tick"/>
${t(500, 24, 'BACK', 'side')}${t(500, 992, 'FRONT', 'side')}<text transform="translate(14 500) rotate(-90)" text-anchor="middle" class="side">${a}</text><text transform="translate(986 500) rotate(90)" text-anchor="middle" class="side">${b}</text>${over}</svg>`;
}
const plus = (x: number, y: number, name: string, size = 14) => `<path class="cross" d="M${(x - size).toFixed(0)} ${y.toFixed(0)}h${2 * size}M${x.toFixed(0)} ${(y - size).toFixed(0)}v${2 * size}"/>${t(x, y - size - 9, name, 'pj')}`;
// Names that would run into another are left out: the tables have every one.
const apart = (dx: number, dy: number) => { const put: [number, number][] = []; return (x: number, y: number) => { if (put.some(([a, b]) => Math.abs(a - x) < dx && Math.abs(b - y) < dy)) return false; put.push([x, y]); return true; }; };
const spot = (d: Vec3, e: SideStudy) => onMap(d, e.ball.low, e.side).map((v) => 500 + v * R) as [number, number];
const aims = (st: Study, e: SideStudy) => { const free = apart(120, 40); return e.aims.map(({ p, hit }) => { if (!hit || !e.there(hit.d)) return ''; const [x, y] = spot(hit.d, e); return Math.hypot(x - 500, y - 500) < R + 5 && free(x, y) ? plus(x, y, esc(st.prj[p].name)) : ''; }).join(''); };

// The outside from one side, as seen from far away: only as low as the skin goes.
const VIEWS = [['Front', 0], ['Right', 90], ['Back', 180], ['Left', -90]] as const;
function from(st: Study, e: SideStudy, kind: Kind, name: string, az: number) {
  const base = Math.sin((e.ball.low * Math.PI) / 180), H = 300 * (1 - base), a = (az * Math.PI) / 180, W = 600, turn = (x: number, y: number, z: number): Vec3 => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];
  const img = map(e, kind, 420, Math.round(420 * H / W), (x, y) => { const u = 2 * x - 1, v = 1 - (y * H) / 300; return u * u + v * v > 1 ? null : turn(u, v, Math.sqrt(1 - u * u - v * v)); });
  const free = apart(110, 34), marks_ = kind === 'who' ? e.aims.map(({ p, hit }) => { if (!hit || !e.there(hit.d)) return ''; const [x, y, z] = [hit.d[0] * Math.cos(a) - hit.d[2] * Math.sin(a), hit.d[1], hit.d[2] * Math.cos(a) + hit.d[0] * Math.sin(a)], X = 300 + 300 * x, Y = 300 - 300 * y; return z > 0.35 && y >= base && free(X, Y) ? plus(X, Y, esc(st.prj[p].name), 10) : ''; }).join('') : '';
  const lat = kind === 'who' ? [30, 60].map((el) => { const x = 300 * Math.cos((el * Math.PI) / 180), y = 300 - 300 * Math.sin((el * Math.PI) / 180); return `<path class="ring" d="M${300 - x} ${y}h${2 * x}"/>${t(304 + x, y - 4, `${el}°`, 'out', 'start')}`; }).join('') : '';
  return `<figure><svg class="ball" viewBox="-6 -8 660 ${(H + 14).toFixed(0)}"><image href="${img}" width="${W}" height="${H.toFixed(0)}"/>${lat}${marks_}</svg><figcaption><b>${name}</b></figcaption></figure>`;
}

// The app's own picture with only one side's projectors shining; for the inside, the half of the dome nearest the camera is left out.
function photo(e: SideStudy, prj: Projector[], w: number, h: number) {
  const { ball: b, side, aims: list } = e, { sync } = app.vp, mid = add(b.c, scale(b.up, b.r * (1 + Math.sin((b.low * Math.PI) / 180)) * 0.42)), dir = new THREE.Vector3(side === 'in' ? 0.3 : 0.55, side === 'in' ? 0.14 : 0.3, 1).normalize().toArray() as Vec3;
  const back: (() => void)[] = [];
  if (side === 'in') sync.objectFor(b.id)?.traverse((o) => {
    const m = o as THREE.Mesh; if (!m.isMesh) return;
    const pos = m.geometry.attributes.position, was = m.geometry.index, idx = Array.from({ length: was?.count ?? pos.count }, (_, i) => (was ? was.getX(i) : i)), v = new THREE.Vector3();
    for (let i = 0; i + 2 < idx.length; i += 3) { // the triangles stay in place with no size, so a mesh in several materials keeps its parts
      const d = [0, 1, 2].map((k) => sub(v.fromBufferAttribute(pos, idx[i + k]).applyMatrix4(m.matrixWorld).toArray() as Vec3, b.c)), flat = d.filter((x) => Math.hypot(x[0], x[2]) > 0.01 * b.r);
      if (d.some((x) => Math.hypot(...x) < 0.9 * b.r) || !flat.every((x) => (x[0] * dir[0] + x[2] * dir[2]) / Math.hypot(x[0], x[2]) / Math.hypot(dir[0], dir[2]) > 0.12)) continue;
      idx[i + 1] = idx[i + 2] = idx[i];
    }
    m.geometry.setIndex(idx); back.push(() => m.geometry.setIndex(was));
  });
  const look = coverageLook.value; coverageLook.value = 'projector';
  sync.setOnly(new Set(list.map(({ p }) => prj[p].id)));
  try { return app.vp.snapshot({ kind: 'persp', mode: 'coverage', up: [0, 1, 0], zoom: 1, target: mid, position: add(mid, scale(dir, b.r * (b.low < -60 ? 2.9 : side === 'in' ? 1.8 : 2.35))) }, w, h); } finally { back.forEach((f) => f()); sync.setOnly(null); coverageLook.value = look; }
}

// Both rigs in one upright cut through the middle. A projector that stands elsewhere is turned round the dome into the cut, onto its own half.
function section(st: Study, sides: SideStudy[]) {
  const { ball: b } = sides.reduce((a, e) => (e.ball.r > a.ball.r ? e : a)), prj = st.prj, flat = (p: Vec3) => { const [x, y, z] = toOwn({ c: b.c, up: [0, 1, 0] }, p); return { h: Math.hypot(x, z), y, x, z }; };
  const rigs = new Map<string, { p: number[]; e: SideStudy; s: 1 | -1 }>();
  for (const e of sides) for (const { p } of e.aims) { const q = flat(prj[p].position), s = (Math.abs(q.x) > 0.02 * b.r ? q.x : q.z) >= 0 ? 1 : -1, k = [e.side, s, Math.round(q.h * 2), Math.round(q.y * 2), Math.round(prj[p].tilt * 20)].join(); const r = rigs.get(k); if (r) r.p.push(p); else rigs.set(k, { p: [p], e, s }); }
  const list = [...rigs.values()].slice(0, 8), far = Math.max(b.r * 1.15, ...list.map((r) => flat(prj[r.p[0]].position).h)), ground = -b.c[1], base = b.r * Math.sin((b.low * Math.PI) / 180), low = Math.min(base, ground), k = Math.min(1380 / (2 * far), 420 / (b.r - low)), X = (x: number) => 750 + x * k, Y = (y: number) => 40 + (b.r - y) * k;
  const xy = (x: number, y: number) => `${X(x).toFixed(1)} ${Y(y).toFixed(1)}`, free = apart(110, 26);
  let light = '', names = '';
  for (const { p, e, s } of list) {
    const x = folded(prj[p[0]]), own = flat(prj[p[0]].position), e0 = own.h > 0.02 * b.r ? [own.x / own.h, own.z / own.h] : [-Math.sin(x.pan) * -1, -Math.cos(x.pan) * -1], on: string[] = [], edge: string[] = [], c = esc(x.color);
    for (let i = 0; i <= 24; i++) {
      const dir = rayDirection(x, 0.5, i / 24), hit = app.vp.probe(beamStart(x, dir).from, dir)?.point as Vec3 | undefined; if (!hit) continue;
      const q = flat(hit), a = s * (q.x * e0[0] + q.z * e0[1]), l = Math.hypot(q.h, q.y), skin_ = Math.abs(l - b.r) < 0.04 * b.r, r = Math.sqrt(Math.max(0, b.r * b.r - q.y * q.y));
      const X0 = skin_ ? Math.sign(a) * r : a; edge.push(xy(X0, q.y));
      if (skin_) { const o = e.side === 'in' ? 1 - 5 / (b.r * k) : 1 + 5 / (b.r * k); on.push(xy(X0 * o, q.y * o)); }
    }
    const lens = xy(s * own.h, own.y), lx = X(s * own.h), ly = Y(own.y);
    light += `${edge.length > 1 ? `<path d="M${lens}L${edge.join('L')}Z" fill="${c}" fill-opacity=".16" stroke="${c}"/>` : ''}${on.length > 1 ? `<path d="M${on.join('L')}" fill="none" stroke="${c}" stroke-width="7"/>` : ''}<circle cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="7" fill="${c}" stroke="#fff"/>`;
    if (free(lx, ly)) names += t(lx, ly + 26, esc(prj[p[0]].name) + (p.length > 1 ? ` + ${p.length - 1}` : ''), 'pj');
  }
  const rim = Math.sqrt(b.r * b.r - base * base), dimY = Y(low) + 58, dim = (a: number, c: number, y: number) => Math.abs(c - a) * k < 70 ? '' : `<path class="dim" d="M${X(a).toFixed(1)} ${y - 8}v16M${X(c).toFixed(1)} ${y - 8}v16M${X(a).toFixed(1)} ${y}H${X(c).toFixed(1)}"/>${t((X(a) + X(c)) / 2, y - 9, `${n(Math.abs(c - a), 2)} m`)}`;
  const out = ([-1, 1] as const).map((s) => Math.max(0, ...list.filter((r) => r.e.side === 'out' && r.s === s).map((r) => flat(prj[r.p[0]].position).h))), wide = b.low < 0 ? b.r : rim;
  const shell = b.low < -60 ? `<circle cx="${X(0)}" cy="${Y(0)}" r="${(b.r * k).toFixed(1)}" class="shell"/>` : `<path class="shell" d="M${xy(-rim, base)}A${(b.r * k).toFixed(1)} ${(b.r * k).toFixed(1)} 0 ${b.low < 0 ? 1 : 0} 1 ${xy(rim, base)}"/>`;
  return `<svg class="cut" viewBox="0 0 1500 ${(dimY + 18).toFixed(0)}"><path class="ground" d="M20 ${Y(ground).toFixed(1)}H1480"/>${light}${shell}${names}${dim(-wide, wide, dimY)}${out[0] > wide ? dim(-out[0], -wide, dimY) : ''}${out[1] > wide ? dim(wide, out[1], dimY) : ''}<path class="up" d="M${xy(0, base)}L${xy(0, b.r)}"/>${t(X(0) + 8, Y((b.r + base) / 2 - 0.1 * b.r), `${n(b.r - base, 2)} m`, '', 'start')}</svg>`;
}

// Every dome and globe: its sides next to each other, a page of maps for each, and the section.
export function domePages(st: Study): string[] {
  const all = st.rows.flatMap((r) => (r.round ? [{ ...r, round: r.round }] : [])), pages: string[] = [];
  for (const id of new Set(all.map((r) => r.round.ball.id))) {
    const own = all.filter((r) => r.round.ball.id === id), title = esc(st.shown.find((x) => x.id === id)?.name ?? 'Dome'), two = own.length > 1, amb = st.ambient;
    const line = (name: string, f: (r: (typeof own)[number]) => string) => `<tr><td>${name}</td>${own.map((r) => `<td class="b">${f(r)}</td>`).join('')}</tr>`, range = (v: { lo: number; hi: number }, d = 0) => `${n(v.lo, d)} to ${n(v.hi, d)}`;
    const kinds = (r: (typeof own)[number]) => { const m = new Map<string, number>(); for (const { p } of r.round.aims) { const x = st.prj[p], k = esc(`${x.model}, ${x.lensName}`); m.set(k, (m.get(k) ?? 0) + (x.stack?.units ?? 1)); } const l = [...m].map(([k, q]) => `${q} × ${k}`); return l.slice(0, 2).join('<br>') + (l.length > 2 ? `<br>and ${l.length - 2} more kinds` : ''); };
    pages.push(`<section class="page"><div class="drawings">${own.map((r) => `<figure><h2>${title}, ${r.round.side === 'in' ? 'inside, cut open' : 'outside'}</h2><img src="${photo(r.round, st.prj, 1300, 800)}" alt="">${two ? `<figcaption>Only the projectors that shine on the ${SIDE[r.round.side]}. Colour = projector.</figcaption>` : ''}</figure>`).join('')}${two ? '</div>' : '<div>'}<h2>${two ? 'Inside and outside' : SIDE[own[0].round.side].replace(/^./, (c) => c.toUpperCase())}</h2><table class="sides"><tr><th></th>${own.map((r) => `<th>${r.f.key} ${esc(r.name)}</th>`).join('')}</tr>${line('Projectors', kinds)}${line('Lumens', (r) => r.round.aims.reduce((a, { p }) => a + st.prj[p].lumens * (st.prj[p].stack?.units ?? 1), 0).toLocaleString('en-US'))}${line('Lit', (r) => `${n(r.round.s.coveredPct)}%`)}${line('In blend', (r) => `${n(r.round.s.blendPct)}%`)}${line('Average lux, estimate', (r) => n(r.lux))}${line('Darkest to brightest lux', (r) => range(r.round.s.lux))}${amb ? line(`Contrast in ${amb} lx, estimate`, (r) => `${n(contrastRatio(r.lux, amb), 1)}:1`) : ''}${line('Pixel, average (smallest to largest)', (r) => `${n(r.pix, 1)} mm (${range(r.round.s.pixelMm, 1)})`)}${line('Content size', (r) => content(r.round))}</table>${two ? '' : '</div></div>'}<p class="note">Darkest, brightest, smallest and largest leave out the last 2% at each end. Content size: at the average pixel size, for the content team.</p></section>`);
    for (const { round: e, f } of own) {
      const note = `The rim is the lowest part (${e.ball.low}°), the middle is the top. The rings show the height in degrees, seen from the middle of the ${e.ball.low < -60 ? 'globe' : 'dome'}.`;
      pages.push(e.side === 'in' ? `<section class="page"><h2>${f.key} ${title}, inside, looking straight up from the middle</h2><div class="domes">${round(e, 'who', aims(st, e))}${round(e, 'lux', '')}<div>${legend(e)}<p class="note">${note}</p><p class="note">Left and right change places, as in every domemaster, because you look up.</p></div></div><p class="note">Left: colour = projector, a white line = where an image ends, a cross = the middle of an image, dark red = shadow. Right: brightness from the projectors, an estimate.</p></section>`
        : `<section class="page"><h2>${f.key} ${title}, outside, from the four sides</h2><div class="four${e.ball.low < -60 ? ' tall' : ''}">${(['who', 'lux'] as const).flatMap((k) => VIEWS.map(([name, az]) => from(st, e, k, k === 'who' ? name : `${name}, brightness`, az))).join('')}</div><h2>From above</h2><div class="above${e.ball.low < -60 ? ' small' : ''}">${round(e, 'who', '')}${round(e, 'lux', '')}<div>${legend(e)}</div><div><p class="note">${note}</p><p class="note">Colour = projector, a white line = where an image ends, a cross = the middle of an image, dark red = shadow. Brightness from the projectors, an estimate.</p></div></div></section>`);
    }
    const sides = own.map((r) => r.round), rows = sides.flatMap((e) => e.aims.map(({ p, hit }) => { const x = st.prj[p], at = sub(x.position, e.ball.c), az = hit && Math.round((Math.atan2(hit.d[0], hit.d[2]) * 180) / Math.PI); return `<tr><td><i class="sw" style="background:${esc(x.color)}"></i>${esc(x.name)}</td><td>${SIDE[e.side]}</td><td class="n">${n(x.position[1], 2)}</td><td class="n">${n(Math.hypot(at[0], at[2]), 2)}</td><td class="n">${n(hit && hit.distance - tipOffset(x), 2)}</td><td class="n">${hit ? `${n(height(hit.d))}°` : '–'}</td><td class="n">${az == null ? '–' : az === 0 ? 'front' : Math.abs(az) === 180 ? 'back' : `${Math.abs(az)}° ${az > 0 ? 'right' : 'left'}`}</td><td class="n">${hit ? `${n(hit.off)}°` : '–'}</td></tr>`; }));
    const most = Math.floor(30 * st.tall); // rows on a page of their own
    for (let i = 0; i < rows.length; i += i ? most : 12) pages.push(`<section class="page">${i ? '' : `<h2>${title}, section${two ? ' through both rigs' : ''}</h2>${section(st, sides)}<p class="note">The thick line along the skin is where the light lands: drawn inside it for the inside, outside it for the outside. A projector that does not stand in this cut is turned round the middle into it; + means more at the same distance and height. Dimensions run to the lens.</p>`}<h2>Where each image lands${i ? ' (continued)' : ''}</h2><table><tr><th>Projector</th><th>Lights the</th><th class="n">Lens height m</th><th class="n">Lens from the middle m</th><th class="n">Lens to skin m</th><th class="n">Image centre, height</th><th class="n">Image centre, round from the front</th><th class="n">Off square</th></tr>${rows.slice(i, i + (i ? most : 12)).join('')}</table></section>`);
  }
  return pages;
}

// The points to measure on a dome: a map with their numbers and a line to write on, two sides to a page.
export function domePoints(st: Study): string[] {
  const own = st.rows.flatMap((r) => (r.round ? [r.round] : []).map((e) => ({ e, r })));
  return Array.from({ length: Math.ceil(own.length / 2) }, (_, i) => `<section class="page"><h2>Design against site</h2><div class="cols2">${own.slice(i * 2, i * 2 + 2).map(({ e, r }) => {
    const l = e.spots.flatMap((s) => (s.lux == null ? [] : [s.lux]));
    return `<div><h3>${r.f.key} ${esc(r.name)}</h3><div class="rings">${round(e, 'lux', e.spots.map((s, k) => { const [x, y] = spot(s.d, e); return `<circle class="spot" cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="8"/>${t(x, y - 16, `${r.f.key}${k + 1}`, 'pj')}`; }).join(''))}<div>${legend(e)}<p class="note">Average of the points ${n(l.reduce((a, b) => a + b, 0) / l.length)} lux, lowest ÷ highest ${l.length > 1 ? `${n((100 * Math.min(...l)) / Math.max(...l))}%` : '–'}.</p></div></div><table class="site"><tr><th>Point</th><th class="n">Height</th><th>Where</th><th class="n">Lux est.</th><th>Measured</th></tr>${e.spots.map((s, k) => `<tr><td>${r.f.key}${k + 1}</td><td class="n">${s.el}°</td><td>${s.where}</td><td class="n b">${n(s.lux)}</td><td></td></tr>`).join('')}</table></div>`;
  }).join('')}</div><p class="note">Lux from the projectors only, a planning estimate. –: no light there. Write down what you measure, with the light meter flat against the skin and the ambient light taken off. Inside, the map looks up: left and right change places.</p></section>`);
}

export const DOME_CSS = `.page:has(.sides) .drawings img { height: 62mm; object-fit: contain; } table.sides td:first-child { color: #5a5a5a; } .ball { display: block; width: 100%; } .ball text { font: 600 24px system-ui, sans-serif; fill: #1a1a1a; } .ball .pj, .ball .deg { fill: #fff; stroke: #1a1a1a; stroke-width: 5px; paint-order: stroke; } .ball .deg { font-size: 20px; } .ball .side { font-size: 22px; letter-spacing: 2px; } .ball .out { font-size: 18px; } .ball .ring { fill: none; stroke: #fff; stroke-opacity: .75; stroke-width: 2; stroke-dasharray: 8 7; } .ball .rim, .ball .tick { fill: none; stroke: #1a1a1a; stroke-width: 3; } .ball .cross { stroke: #fff; stroke-width: 3; } .ball .spot { fill: #fff; stroke: #1a1a1a; stroke-width: 2; }
.domes { display: grid; grid-template-columns: 112mm 112mm 1fr; gap: 4mm; align-items: start; } .four { display: grid; grid-template-columns: repeat(4, 1fr); gap: 1mm 5mm; margin-bottom: 2mm; } .four.tall .ball { width: 66%; } .above { display: grid; grid-template-columns: 62mm 62mm 36mm 1fr; gap: 6mm; align-items: start; } .above.small { grid-template-columns: 40mm 40mm 36mm 1fr; } .above.small .scale td { padding: 0 1.4mm; } .rings { display: grid; grid-template-columns: 70mm 1fr; gap: 4mm; } .rings .scale, .above .scale, .domes .scale { width: auto; } .site { margin: 0; } .site td { padding: .45mm 1.4mm; } .site td:last-child { width: 34mm; border-bottom: .6pt dotted #1a1a1a; }
.cut { display: block; width: 100%; max-height: 92mm; background: #1c1c1c; border-radius: 1.5mm; margin-bottom: 1mm; } .cut text { font: 600 20px system-ui, sans-serif; fill: #fff; stroke: #1c1c1c; stroke-width: 5px; paint-order: stroke; } .cut .shell { fill: none; stroke: #fff; stroke-width: 3; } .cut .ground, .cut .dim, .cut .up { fill: none; stroke: #fff; stroke-width: 1.5; } .cut .ground { stroke-dasharray: 10 7; opacity: .6; } .cut .up { stroke-dasharray: 5 5; }`;
