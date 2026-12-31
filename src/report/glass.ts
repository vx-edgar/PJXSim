// The Projection on glass and Projection on metal pages of both reports: always one page each. It finds the surfaces on the stage by itself, shows where they are, takes the largest of each type as the example (a border round it), each picture from the angle that shows its point, and says what they mean. Loaded with the report.
import * as THREE from 'three';
import { closeIn } from './design';
import { esc, legendRow } from './report';
import { halfOf, shineOf } from '../library/data/shine';
import { EXPECT, FROST_NOTE, FROST_TOO, GLASS_LIMITS, GLASS_NOTE, glassTypes, glassWords, percent, type GlassType, type GlassWords } from './glass-text';
import { METAL_EXPECT, METAL_LIMITS, METAL_NOTE, metalTypes, metalWords, onWhite } from './metal-text';
import { app } from '../ui/app-parts';
import { sharpSpan } from '../analysis/stats';
import { computeStats, faceLight } from '../ui/StatsPanel';
import { gainOf } from '../library/data/screens';
import { seenGain, type Shine } from '../model/photometry';
import { add, dot, normalize, scale, sub } from '../core/vec';
import type { AnalysisMode, Project, SavedView, Surface, Vec3 } from '../model/types';

type View = Omit<SavedView, 'id'>;
type Light = Awaited<ReturnType<typeof faceLight>>;
type Hit = Light['hits'][number];
export type Of = 'glass' | 'metal';
const PICTURES = 4, BORDER = '#ffb020';
const corners = (b: THREE.Box3): Vec3[] => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z]);
const boxOf = (l: Vec3[]) => new THREE.Box3().setFromPoints(l.map((p) => new THREE.Vector3(...p)));
const centre = (l: Vec3[]) => boxOf(l).getCenter(new THREE.Vector3()).toArray() as Vec3;
const turned = (v: Vec3, deg: number) => new THREE.Vector3(...v).applyAxisAngle(new THREE.Vector3(0, 1, 0), (deg * Math.PI) / 180).toArray() as Vec3;
const power = (l: Hit[]) => l.reduce((a, h) => a + h.lux * h.area, 0);

const reflect = (d: Vec3, n: Vec3): Vec3 => sub(d, scale(n, 2 * dot(d, n)));
// Some glass or metal to look at: where most of its light lands (n: the side the lens is on), from which lens, and where that light goes on to behind it.
function subject(surfaces: Surface[], hits: Hit[], lenses: Vec3[]) {
  const ways = new Map<string, { a: number; n: Vec3 }>(), from = new Map<number, number>();
  for (const h of hits) { const k = h.normal!.map((v) => Math.round(v * 3)).join(), d = ways.get(k) ?? { a: 0, n: [0, 0, 0] as Vec3 }, l = h.lux * h.area; d.a += l; d.n = add(d.n, scale(h.normal!, l)); ways.set(k, d); }
  const top = [...ways.values()].reduce<{ a: number; n: Vec3 } | null>((a, b) => (a && a.a >= b.a ? a : b), null), n = top && normalize(top.n);
  const lit = n ? hits.filter((h) => dot(h.normal!, n) > 0.9) : [], box = new THREE.Box3();
  for (const x of surfaces) { const o = app.vp.sync.objectFor(x.id); if (o) box.expandByObject(o); }
  for (const h of lit) for (const b of h.by!) from.set(b, (from.get(b) ?? 0) + h.lux * h.area);
  const pts = corners(lit.length ? boxOf(lit.map((h) => h.point!)) : box), main = [...from].reduce((a, b) => (a[1] >= b[1] ? a : b), [-1, 0])[0], lens = lenses[main];
  const some = lit.filter((h) => h.by!.includes(main)).map((h) => h.point!).filter((_, i, l) => i % Math.ceil(l.length / 12) === 0);
  const past = lens ? some.flatMap((p) => { const d = normalize(sub(p, lens)), h = app.vp.probe(add(p, scale(d, 0.05)), d); return h && h.distance < 40 ? [h.point] : []; }) : [];
  return { n, pts, some, lens, past, mid: centre(pts), mirror: lens && n && reflect(normalize(sub(centre(pts), lens)), n), rear: !!surfaces[0].rear };
}
type Subject = ReturnType<typeof subject>;
type Kind = 'where' | 'image' | 'past' | 'inline' | 'side' | 'far' | 'other'; // inline: in line with the lens, or on metal with its mirrored beam

// The angle that shows it best: of the ways to look that make the point, the one with the least standing in the way. deg: how far to the side.
function viewOf(o: Subject, kind: Kind, aspect: number, metal: boolean): { view: View; deg: number } {
  const here = app.vp.currentView(), beam = o.lens && normalize(sub(o.mid, o.lens)), pts = kind === 'past' ? [...o.pts, ...o.past] : o.pts, mid = centre(pts);
  const face = o.n ? scale(o.n, o.rear ? -1 : 1) : here && here.kind !== 'seat' ? normalize(sub(here.position, here.target)) : ([0, 0, 1] as Vec3); // no light on it: as the 3D view looks now
  const flat = ['inline', 'side', 'far'].includes(kind), out = flat ? (metal ? o.mirror! : beam!) : kind === 'past' ? scale(beam!, -1) : kind === 'other' ? scale(face, -1) : face;
  const lift = flat || Math.abs(out[1]) > 0.8 ? 0 : kind === 'past' ? 0.5 : 0.18, seen = kind === 'past' ? [...o.some, ...o.past] : o.some;
  const at = (deg: number): View => { const t = turned(out, deg), w: Vec3 = metal && flat && deg ? [t[0], Math.max(0.05, t[1]), t[2]] : t; return closeIn({ name: '', kind: 'persp', mode: 'coverage', up: [0, 1, 0], zoom: 1, target: mid, position: add(mid, scale(normalize([w[0] + (Math.abs(w[1]) > 0.99 ? 0.01 : 0), w[1] + lift, w[2]]), 5000)) }, pts, app.vp.halfTan(), aspect, kind === 'where' ? 1.6 : kind === 'past' ? 1.15 : 1.35); };
  if (kind === 'inline') { const v = at(0), far = Math.hypot(...sub(v.position, mid)), h = app.vp.probe(add(mid, scale(out, 0.05)), out); return { view: h && h.distance < far ? { ...v, position: add(mid, scale(out, 0.9 * h.distance)) } : v, deg: 0 }; } // this side of the floor or wall the line meets
  const free = (v: View) => seen.filter((p) => { const to = sub(v.position, p), hit = app.vp.probe(add(p, scale(normalize(to), 0.05)), to, true); return !hit || hit.distance > Math.hypot(...to); }).length;
  const ways = { where: [25, -25, 0, 50, -50], image: o.n ? [25, -25, 0, 50, -50] : [0], past: [50, -50, 130, -130, 90, -90], side: [20, -20], far: [50, -50, 60, -60, 40, -40], other: [20, -20, 0], inline: [] }[kind];
  let best = at(ways[0]), most = free(best), deg = ways[0];
  for (const w of ways.slice(1)) if (most < seen.length) { const v = at(w), k = free(v); if (k > most) { best = v; most = k; deg = w; } }
  return { view: best, deg: metal && flat ? Math.round((Math.acos(Math.min(1, dot(out, normalize(sub(best.position, mid))))) * 180) / Math.PI) : Math.abs(deg) };
}

export interface GlassKind extends GlassWords { name: string; figures: [string, string][]; spread?: Shine; pixels?: string } // spread: how frosted glass or metal sends the light on
interface Shot { of: Subject; kind: Kind; type: GlassType; example: Surface }
// How bright the image on frosted glass or metal is from each side, against straight in line with the lens or its mirrored beam.
function spreadCurve({ rest, extra, half: rad }: Shine, metal: boolean) {
  const half = Math.round((rad * 180) / Math.PI);
  const X = (deg: number) => 200 + deg * 3, Y = (v: number) => 76 - 58 * v, at = (deg: number) => (rest + extra / (1 + (deg / half) ** 2)) / (rest + extra), pts = Array.from({ length: 121 }, (_, i) => i - 60), n = (v: number) => v.toFixed(1);
  return `<svg class="spread" viewBox="0 0 400 96"><path d="M${X(-60)} ${Y(0)}${pts.map((d) => `L${n(X(d))} ${n(Y(at(d)))}`).join('')}L${X(60)} ${Y(0)}Z" fill="var(--acc)" fill-opacity="0.25" stroke="var(--acc)" stroke-width="1.5"/><path d="M${X(-half)} ${n(Y(at(half)))}H${X(half)}" stroke="var(--ink)" stroke-width="1.5"/><g font-size="13" fill="var(--ink)"><text x="${X(half) + 8}" y="${n(Y(at(half)) - (metal ? 5 : -4))}">${metal ? `half shine at ${half}°` : `half as bright ${half}° beside it`}</text><text x="200" y="12" text-anchor="middle">in line with the ${metal ? 'mirrored beam' : 'lens'}</text></g><g font-size="12" fill="var(--soft)" text-anchor="middle">${[-60, -30, 0, 30, 60].map((d) => `<text x="${X(d)}" y="92">${Math.abs(d)}°</text>`).join('')}</g></svg>`;
}
// What a picture shows, in a line.
function caption(x: Shot, deg: number, view: View, metal: boolean): [string, string] {
  if (metal) {
    const hot = shineOf(x.example), g = hot && x.of.lens && x.of.n ? seenGain(hot, x.of.lens, x.of.mid, x.of.n, view.position) : 0;
    if (!g) return ['The metal', 'No projector reaches it.'];
    if (x.kind === 'inline') return ['In the mirrored beam', `The hot spot, brightest from here: about ${onWhite(g)}.`];
    return [`${deg}° beside the mirrored beam`, `The same image, about ${times((hot!.rest + hot!.extra) / g)} dimmer: ${onWhite(g)}.`];
  }
  const seen = percent(x.type.gain), on = percent(x.type.through), half = halfOf(x.example), less = half ? 1 + (deg / half) ** 2 : 1, lit = x.of.some.length > 0;
  if (x.kind === 'past') return ['Where the rest lands', `${on} of the light goes ${x.type.name === 'Frosted glass' ? 'straight ' : ''}on. In colour: where it lands behind the glass.`];
  if (x.kind === 'inline') return ['In line with the lens', half ? 'The hot spot: the image is brightest from here.' : 'The lens itself can show through the glass.'];
  if (x.kind === 'side' || x.kind === 'far') return [`${deg}° to the side`, less < 1.15 ? 'The same image, just as bright.' : `The same image, about ${times(less)} dimmer.`];
  if (x.kind === 'other') return ['From the other side', x.type.name === 'Perforated sticker' ? 'The back is black: no image inside.' : 'What people behind the glass see.'];
  return [(x.type.name === 'Perforated sticker' ? 'The image on the film' : 'The image on the glass'), !lit ? 'No projector reaches it.' : x.type.name === 'Clear glass' ? `Only a ghost stays: ${seen} of a white screen.` : `About ${seen} as bright as on a white screen.`];
}
const times = (v: number) => `${v < 2 ? count(v) : Math.round(v)} times`;
const count = (v: number) => v.toLocaleString('en-US', { maximumFractionDigits: v < 10 ? 1 : 0 });

// all: every surface of that type; the figures and the words are those of its example.
async function kindOf(all: GlassType, example: Surface, metal: boolean): Promise<GlassKind> {
  const t: GlassType = { ...all, surfaces: [example], gain: [gainOf(example)], through: metal ? [] : [example.through!], rear: !!example.rear }, words = metal ? metalWords : glassWords;
  const s = (await computeStats([example.id]))?.stats, lit = s && s.lit.length > 0, lens = lit && sharpSpan(s.lit), more = all.surfaces.length, frosted = t.name === 'Frosted glass', shine = metal || frosted ? shineOf(example) : null, hot = shine ? (shine.rest + shine.extra) / t.gain[0] : 0, nits = (k: number) => `${count(+(s!.nits.avg * k).toPrecision(2))} nits`;
  return { name: t.name, ...words(t), warn: words(all).warn, ...(shine && { spread: shine }), ...(lit && { pixels: `Pixels on it: ${s.pixelMm.avg.toFixed(1)} mm on average.${lens ? ` Focus of the lens: ${Math.round(100 * lens.avg)}% sharp, estimate.` : ''}` }), figures: [
    [`${t.rear ? 'Rear' : 'Front'} projection on`, `${example.name}${more > 1 ? `, 1 of ${more}` : ''}`],
    ['Image, against matte white', percent(t.gain)], ...(metal ? [] : [[frosted ? 'Light that goes straight on' : 'Light that goes through', percent(t.through)]] as [string, string][]),
    ...(lit ? [['Light on it, estimate', `${count(s.lux.avg)} lux`], [hot ? 'Brightness on average, estimate' : 'Image brightness, estimate', `${count(s.nits.avg)} nits`], ...(hot ? [[metal ? 'In the hot spot, estimate' : 'In line with the lens, estimate', nits(hot)]] : []), metal ? ['Away from the hot spot, estimate', nits(shine!.rest / t.gain[0])] : ['Light just past it, estimate', `${count(s.lux.avg * t.through[0])} lux`]] as [string, string][]
      : [['Light on it', 'None: no projector reaches it']] as [string, string][])] };
}

// The example of a type: the largest of its surfaces that get a fair share of the light; the largest of all when none does.
export function exampleOf<T extends { area: number; light: number }>(l: T[]): T {
  const most = Math.max(...l.map((x) => x.light)), lit = most > 0 ? l.filter((x) => x.light > most / 10) : l;
  return lit.reduce((a, b) => (b.area > a.area ? b : a));
}

// Which pictures: where it all is, every type by its example, then what is special about each.
function choose(types: GlassType[], light: Light, all: Surface[], metal: boolean): Shot[] {
  const lenses = light.projectors.map((x) => x.position), on = new Map(all.map((x, i) => [x.id, light.hits.filter((h) => h.of === i)])), area = new Map<string, number>();
  for (const x of light.samples) area.set(x.surface!, (area.get(x.surface!) ?? 0) + x.area);
  const main = types.map((type) => { const { x } = exampleOf(type.surfaces.map((x) => ({ x, area: area.get(x.id) ?? 0, light: power(on.get(x.id)!) }))); return { type, example: x, of: subject([x], on.get(x.id)!, lenses) }; });
  const first = main.map((x): Shot => ({ ...x, kind: metal ? (x.of.mirror ? 'inline' : 'image') : x.type.name === 'Frosted glass' && x.of.rear && x.of.lens ? 'inline' : 'image' }));
  const second = first.flatMap((x): Shot[] => (x.kind === 'inline' ? [{ ...x, kind: 'side' }] : metal ? [] : [{ ...x, kind: x.of.past.length ? 'past' : 'other' }]));
  const third = types.length > 1 ? [] : second.flatMap((x): Shot[] => (x.kind === 'side' ? [{ ...x, kind: 'far' }] : x.kind === 'past' && x.type.name === 'Perforated sticker' ? [{ ...x, kind: 'other' }] : []));
  const box = new THREE.Box3(); for (const x of all) box.expandByObject(app.vp.sync.objectFor(x.id)!);
  return [{ ...first[0], kind: 'where' as Kind, of: { ...first[0].of, pts: corners(box), mid: centre(corners(box)), some: all.flatMap((x) => some(light, x)) } }, ...first, ...second, ...third].slice(0, PICTURES);
}
// A few points spread over a surface, and those of them the eye at `from` sees.
const some = (light: Light, x: Surface) => { const l = light.samples.filter((p) => p.surface === x.id); return l.filter((_, i) => i % Math.ceil(l.length / 12) === 0).map((p) => p.point); };
const sees = (from: Vec3, p: Vec3) => { const to = sub(from, p), hit = app.vp.probe(add(p, scale(normalize(to), 0.05)), to, true); return !hit || hit.distance > Math.hypot(...to); };

// The picture just taken, with a line round these surfaces. Drawn on the picture itself, so it is the same with every renderer and in PowerPoint.
async function bordered(src: string, surfaces: Surface[], camera: THREE.Camera): Promise<string> {
  const img = new Image(); await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = src; });
  const w = img.naturalWidth, h = img.naturalHeight, [c, ring] = [0, 1].map(() => Object.assign(document.createElement('canvas'), { width: w, height: h })), g = c.getContext('2d')!, r = ring.getContext('2d')!, line = Math.max(2, w / 170);
  g.drawImage(img, 0, 0); r.lineJoin = 'round';
  camera.updateMatrixWorld(); const m = new THREE.Matrix4(), look = new THREE.Matrix4().multiplyMatrices((camera as THREE.PerspectiveCamera).projectionMatrix, camera.matrixWorldInverse), v = new THREE.Vector4();
  for (const s of surfaces) {
    const root = app.vp.sync.objectFor(s.id), path = new Path2D(); let meshes: THREE.Mesh[] = [], many = 0;
    root?.traverse((o) => { const x = o as THREE.Mesh; if (x.isMesh && x.visible && x.geometry.getAttribute('position')) { meshes.push(x); many += (x.geometry.index ?? x.geometry.getAttribute('position')).count / 3; } });
    if (many > 200_000) { const b = new THREE.Box3().setFromObject(root!), box = new THREE.Mesh(new THREE.BoxGeometry(...b.getSize(new THREE.Vector3()).toArray())); box.position.copy(b.getCenter(new THREE.Vector3())); box.updateMatrixWorld(); meshes = [box]; } // shortcut: a very detailed one gets the outline of its box, draw its shape on the graphics card if that is too coarse
    for (const x of meshes) {
      const pos = x.geometry.getAttribute('position'), index = x.geometry.index; m.multiplyMatrices(look, x.matrixWorld);
      const at = (i: number) => { v.set(pos.getX(i), pos.getY(i), pos.getZ(i), 1).applyMatrix4(m); return v.w > 0 ? [(v.x / v.w + 1) * w / 2, (1 - v.y / v.w) * h / 2] : null; };
      for (let i = 0, n = index?.count ?? pos.count; i < n; i += 3) {
        const [p, q, t] = [0, 1, 2].map((k) => at(index ? index.getX(i + k) : i + k)); if (!p || !q || !t) continue;
        const turn = (q[0] - p[0]) * (t[1] - p[1]) - (q[1] - p[1]) * (t[0] - p[0]), [a, b] = turn < 0 ? [t, q] : [q, t]; // all the same way round, else a front and a back would make a hole
        path.moveTo(p[0], p[1]); path.lineTo(a[0], a[1]); path.lineTo(b[0], b[1]); path.closePath();
      }
    }
    r.globalCompositeOperation = 'source-over'; r.clearRect(0, 0, w, h);
    r.strokeStyle = '#000a'; r.lineWidth = 3 * line; r.stroke(path); r.strokeStyle = BORDER; r.lineWidth = 2 * line; r.stroke(path);
    r.globalCompositeOperation = 'destination-out'; r.fill(path); g.drawImage(ring, 0, 0);
  }
  return c.toDataURL('image/jpeg', 0.9);
}

function whereIs(what: Of, all: Surface[], seen: Surface[], examples: Surface[]): [string, string] {
  const hidden = all.length - seen.length, names = examples.map((x) => x.name).join(', ');
  return [`Where the ${what} is`, all.length === 1 ? `In the border: ${names}.` : `${seen.length} ${seen.length === 1 ? 'surface' : 'surfaces'} in a border${hidden ? `, ${hidden} more out of sight` : ''}. Example on this page, the largest${examples.length > 1 ? ' of each type' : ''}: ${names}.`];
}

// w, h: room on the page in mm. shoot: a picture of a view, `wide` pixels across. full: the Technical report, with the figures.
export async function glassPage(what: Of, p: Project, w: number, h: number, full: boolean, shoot: (v: View, mode: AnalysisMode, wide: number, high: number) => string, next: () => Promise<void> = async () => {}): Promise<string> {
  const metal = what === 'metal', types = (metal ? metalTypes : glassTypes)(p), all = types.flatMap((t) => t.surfaces).filter((x) => app.vp.sync.objectFor(x.id)), light = await faceLight(all.map((x) => x.id), true);
  const shots = choose(types, light, all, metal), few = types.length, up = h > w; await next();
  const cols = up && shots.length === 4 ? 2 : Math.max(2, shots.length), cw = (w - 5 * (cols - 1)) / cols, room = (h * (up ? 0.42 : cols < 3 ? 0.54 : 0.46)) / (shots.length / cols) - 9, aspect = Math.min(16 / 9, Math.max(3 / 2, cw / room)), wide = Math.min(cw, room * aspect), kinds: GlassKind[] = []; // aspect: always the shape of a photo, 3:2 to 16:9, never what is left of the page
  for (const t of types) kinds.push(await kindOf(t, shots.find((x) => x.type === t)!.example, metal));
  await next();
  const figures: string[] = [], examples = shots.slice(1, 1 + few).map((x) => x.example);
  for (const x of shots) {
    const { view, deg } = viewOf(x.of, x.kind, aspect, metal), src = shoot(view, x.kind === 'past' ? 'brightness' : 'coverage', 1000, Math.round(1000 / aspect)), camera = app.vp.shotCamera, where = x.kind === 'where';
    const seen = where ? all.filter((s) => some(light, s).some((q) => sees(view.position, q))) : [x.example], [title, text] = where ? whereIs(what, all, seen, examples) : caption(x, deg, view, metal);
    figures.push(`<figure><img src="${await bordered(src, seen, camera)}" alt="${esc(where ? title : `${x.type.name}: ${title}`)}" style="aspect-ratio:${aspect.toFixed(3)}"><figcaption><b>${esc(few > 1 && !where ? `${x.type.name}: ${title.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())}` : title)}</b><br>${esc(text)}</figcaption></figure>`);
  }
  await next();
  const ul = (l: string[]) => `<ul class="glass">${l.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`, H = full ? 'h2' : 'h4', shown = few > 2 ? 1 : full && few < 2 ? 4 : 3;
  const sharp = (g: GlassKind) => `<${H}>Sharpness</${H}><p>${esc(g.sharp)}</p>${g.pixels ? `<p><b>${g.pixels}</b></p>` : ''}`;
  const parts = kinds.map((g) => [
    `<${H}>${g.name}${few > 1 && full ? `: ${esc(g.figures[0][1])}` : ''}</${H}><p>${esc(g.how)}</p>${g.warn ? `<p class="warn">${esc(g.warn)}</p>` : ''}${full ? `<table class="glass">${g.figures.slice(few > 1 ? (metal ? 2 : 3) : 0).map(([a, b]) => `<tr><th>${a}</th><td class="n">${esc(b.replace(/ (lux|nits)$/, '\u00a0$1'))}</td></tr>`).join('')}</table>` : ''}${few > 1 ? sharp(g) : ''}`,
    `${few === 1 && g.spread ? `<${H}>How it spreads the light</${H}>${spreadCurve(g.spread, metal)}` : ''}<${H}>Downsides</${H}>${ul(g.down.slice(0, shown))}`, `${few === 1 ? sharp(g) : ''}<${H}>What helps</${H}>${ul(g.help.slice(0, few > 2 ? 1 : full && few < 2 ? 3 : 2))}`]);
  const cells = few === 1 ? parts[0] : parts.map((x) => x.join(''));
  return `<div class="expect">${metal ? METAL_EXPECT : EXPECT}</div><div class="shots" style="grid-template-columns:repeat(${cols},${cols < 3 ? `${wide.toFixed(1)}mm` : 'minmax(0,1fr)'})">${figures.join('')}</div><div class="glasskey"><span class="key"><span><i style="height:2mm;background:none;box-shadow:0 0 0 .5mm ${BORDER}"></i>Border: the ${what}</span></span>${legendRow(p, 'coverage')}${shots.some((x) => x.kind === 'past') ? legendRow(p, 'brightness') : ''}</div><div class="kinds${few === 2 && !up ? ' pair' : ''}" data-keep style="grid-template-columns:repeat(${cells.length},minmax(0,1fr))">${cells.map((x) => `<div>${x}</div>`).join('')}<p class="note">${metal ? (full ? METAL_NOTE : METAL_LIMITS) : full ? (kinds.some((g) => g.spread) ? (few > 1 ? `${GLASS_NOTE} ${FROST_TOO}` : FROST_NOTE) : GLASS_NOTE) : `${GLASS_LIMITS}${kinds.some((g) => g.spread) ? ' The hot spot is an estimate.' : ''}`}</p></div>`;
}
