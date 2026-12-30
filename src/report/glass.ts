// The Projection on glass page of both reports: always one page. It finds the glass on the stage by itself, picks up to four pictures, each from the angle that shows its point, and says what they mean. Loaded with the report.
import * as THREE from 'three';
import { closeIn, GLASS } from './design';
import { esc, legendRow } from './report';
import { halfOf, shineOf } from '../library/data/shine';
import { EXPECT, FROST_NOTE, FROST_TOO, GLASS_LIMITS, GLASS_NOTE, glassTypes, glassWords, percent, type GlassType, type GlassWords } from './glass-text';
import { app } from '../ui/app-parts';
import { sharpSpan } from '../analysis/stats';
import { computeStats, faceLight } from '../ui/StatsPanel';
import { gainOf } from '../library/data/screens';
import { add, dot, normalize, scale, sub } from '../core/vec';
import type { AnalysisMode, Project, SavedView, Surface, Vec3 } from '../model/types';

type View = Omit<SavedView, 'id'>;
type Light = Awaited<ReturnType<typeof faceLight>>;
type Hit = Light['hits'][number];
const PICTURES = 4;
const corners = (b: THREE.Box3): Vec3[] => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z]);
const boxOf = (l: Vec3[]) => new THREE.Box3().setFromPoints(l.map((p) => new THREE.Vector3(...p)));
const centre = (l: Vec3[]) => boxOf(l).getCenter(new THREE.Vector3()).toArray() as Vec3;
const turned = (v: Vec3, deg: number) => new THREE.Vector3(...v).applyAxisAngle(new THREE.Vector3(0, 1, 0), (deg * Math.PI) / 180).toArray() as Vec3;
const power = (l: Hit[]) => l.reduce((a, h) => a + h.lux * h.area, 0);

// Some glass to look at: where most of its light lands (n: the side the lens is on), from which lens, and where that light goes on to behind it.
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
  return { n, pts, some, lens, past, mid: centre(pts), rear: surfaces.filter((x) => x.rear).length > surfaces.length / 2 };
}
type Subject = ReturnType<typeof subject>;
type Kind = 'image' | 'past' | 'inline' | 'side' | 'far' | 'other';

// The angle that shows it best: of the ways to look that make the point, the one with the least standing in the way. deg: how far to the side.
function viewOf(o: Subject, kind: Kind, aspect: number): { view: View; deg: number } {
  const here = app.vp.currentView(), beam = o.lens && normalize(sub(o.mid, o.lens)), pts = kind === 'past' ? [...o.pts, ...o.past] : o.pts, mid = centre(pts);
  const face = o.n ? scale(o.n, o.rear ? -1 : 1) : here && here.kind !== 'seat' ? normalize(sub(here.position, here.target)) : ([0, 0, 1] as Vec3); // no light on it: as the 3D view looks now
  const flat = ['inline', 'side', 'far'].includes(kind), out = flat ? beam! : kind === 'past' ? scale(beam!, -1) : kind === 'other' ? scale(face, -1) : face;
  const lift = flat || Math.abs(out[1]) > 0.8 ? 0 : kind === 'past' ? 0.5 : 0.18, seen = kind === 'past' ? [...o.some, ...o.past] : o.some;
  const at = (deg: number): View => { const w = turned(out, deg); return closeIn({ name: '', kind: 'persp', mode: 'coverage', up: [0, 1, 0], zoom: 1, target: mid, position: add(mid, scale(normalize([w[0] + (Math.abs(w[1]) > 0.99 ? 0.01 : 0), w[1] + lift, w[2]]), 5000)) }, pts, app.vp.halfTan(), aspect, kind === 'past' ? 1.15 : 1.35); };
  if (kind === 'inline') { const v = at(0), far = Math.hypot(...sub(v.position, mid)), h = app.vp.probe(add(mid, scale(out, 0.05)), out); return { view: h && h.distance < far ? { ...v, position: add(mid, scale(out, 0.9 * h.distance)) } : v, deg: 0 }; } // this side of the floor or wall the line meets
  const free = (v: View) => seen.filter((p) => { const to = sub(v.position, p), hit = app.vp.probe(add(p, scale(normalize(to), 0.05)), to, true); return !hit || hit.distance > Math.hypot(...to); }).length;
  const ways = { image: o.n ? [25, -25, 0, 50, -50] : [0], past: [50, -50, 130, -130, 90, -90], side: [20, -20], far: [50, -50, 60, -60, 40, -40], other: [20, -20, 0], inline: [] }[kind];
  let best = at(ways[0]), most = free(best), deg = ways[0];
  for (const w of ways.slice(1)) if (most < seen.length) { const v = at(w), k = free(v); if (k > most) { best = v; most = k; deg = w; } }
  return { view: best, deg: Math.abs(deg) };
}

export interface GlassKind extends GlassWords { name: string; figures: [string, string][]; spread?: number; pixels?: string } // spread: the half-gain angle of frosted glass, degrees
interface Shot { of: Subject; kind: Kind; type: GlassType; title?: string }
// How bright the image on frosted glass is from each side, against straight in line with the lens.
function spreadCurve(half: number) {
  const X = (deg: number) => 200 + deg * 3, Y = (v: number) => 76 - 58 * v, at = (deg: number) => 1 / (1 + (deg / half) ** 2), pts = Array.from({ length: 121 }, (_, i) => i - 60), n = (v: number) => v.toFixed(1);
  return `<svg class="spread" viewBox="0 0 400 96"><path d="M${X(-60)} ${Y(0)}${pts.map((d) => `L${n(X(d))} ${n(Y(at(d)))}`).join('')}L${X(60)} ${Y(0)}Z" fill="var(--acc)" fill-opacity="0.25" stroke="var(--acc)" stroke-width="1.5"/><path d="M${X(-half)} ${Y(0.5)}H${X(half)}" stroke="var(--ink)" stroke-width="1.5"/><g font-size="13" fill="var(--ink)"><text x="${X(half) + 8}" y="${Y(0.5) + 4}">half as bright ${half}° beside it</text><text x="200" y="12" text-anchor="middle">in line with the lens</text></g><g font-size="12" fill="var(--soft)" text-anchor="middle">${[-60, -30, 0, 30, 60].map((d) => `<text x="${X(d)}" y="92">${Math.abs(d)}°</text>`).join('')}</g></svg>`;
}
// What a picture shows, in a line.
function caption(x: Shot, deg: number): [string, string] {
  const seen = percent(x.type.gain), on = percent(x.type.through), half = halfOf(x.type.surfaces[0]), times = half ? 1 + (deg / half) ** 2 : 1, lit = x.of.some.length > 0;
  if (x.kind === 'past') return ['Where the rest lands', `${on} of the light goes ${x.type.name === 'Frosted glass' ? 'straight ' : ''}on. In colour: where it lands behind the glass.`];
  if (x.kind === 'inline') return ['In line with the lens', half ? 'The hot spot: the image is brightest from here.' : 'The lens itself can show through the glass.'];
  if (x.kind === 'side' || x.kind === 'far') return [`${deg}° to the side`, times < 1.15 ? 'The same image, just as bright.' : `The same image, about ${times < 2 ? count(times) : Math.round(times)} times dimmer.`];
  if (x.kind === 'other') return ['From the other side', x.type.name === 'Perforated sticker' ? 'The back is black: no image inside.' : 'What people behind the glass see.'];
  return [x.title ?? (x.type.name === 'Perforated sticker' ? 'The image on the film' : 'The image on the glass'), !lit ? 'No projector reaches it.' : x.type.name === 'Clear glass' ? `Only a ghost stays: ${seen} of a white screen.` : `About ${seen} as bright as on a white screen.`];
}
const count = (v: number) => v.toLocaleString('en-US', { maximumFractionDigits: v < 10 ? 1 : 0 });

async function kindOf(t: GlassType): Promise<GlassKind> {
  const s = (await computeStats(t.surfaces.map((x) => x.id)))?.stats, lit = s && s.lit.length > 0, lens = lit && sharpSpan(s.lit), names = t.surfaces.map((x) => x.name), frosted = t.name === 'Frosted glass', top = shineOf(t.surfaces[0]), hot = top && frosted ? top.extra / gainOf(t.surfaces[0]) : 0;
  return { name: t.name, ...glassWords(t), ...(frosted && halfOf(t.surfaces[0]) && { spread: halfOf(t.surfaces[0]) }), ...(lit && { pixels: `Pixels on it: ${s.pixelMm.avg.toFixed(1)} mm on average.${lens ? ` Focus of the lens: ${Math.round(100 * lens.avg)}% sharp, estimate.` : ''}` }), figures: [
    [t.surfaces.every((x) => !!x.rear === t.rear) ? `${t.rear ? 'Rear' : 'Front'} projection on` : 'Front and rear projection on', `${names[0]}${names.length > 1 ? ` + ${names.length - 1} more` : ''}`],
    ['Image, against matte white', percent(t.gain)], [frosted ? 'Light that goes straight on' : 'Light that goes through', percent(t.through)],
    ...(lit ? [['Light on it, estimate', `${count(s.lux.avg)} lux`], [hot ? 'Brightness on average, estimate' : 'Image brightness, estimate', `${count(s.nits.avg)} nits`], ...(hot ? [['In line with the lens, estimate', `${count(+(s.nits.avg * hot).toPrecision(2))} nits`]] : []), ['Light just past it, estimate', `${t.through.length > 1 ? `${count(s.lux.avg * t.through[0])} to ` : ''}${count(s.lux.avg * t.through[t.through.length - 1])} lux`]] as [string, string][]
      : [['Light on it', 'None: no projector reaches it']] as [string, string][])] };
}

// Which pictures: every type of glass first, then what is special about each, then other panes on their own, far from each other.
function choose(types: GlassType[], light: Light, all: Surface[], max: number): Shot[] {
  const lenses = light.projectors.map((x) => x.position), on = new Map(all.map((x, i) => [x.id, light.hits.filter((h) => h.of === i)])), about = (l: Surface[]) => subject(l, l.flatMap((x) => on.get(x.id)!), lenses);
  const main = types.map((type) => ({ type, of: about(type.surfaces) }));
  const first = main.map((x): Shot => ({ ...x, kind: x.type.name === 'Frosted glass' && x.of.rear && x.of.lens ? 'inline' : 'image' }));
  const second = first.map((x): Shot => ({ ...x, kind: x.kind === 'inline' ? 'side' : x.of.past.length ? 'past' : 'other' }));
  const third = second.flatMap((x): Shot[] => (x.kind === 'side' ? [{ ...x, kind: 'far' }] : x.kind === 'past' && x.type.name === 'Perforated sticker' ? [{ ...x, kind: 'other' }] : []));
  const out = [...first, ...second].slice(0, max), near: Vec3[] = [], most = Math.max(0, ...all.map((x) => power(on.get(x.id)!)));
  const panes = types.filter((t) => t.surfaces.length > 1).flatMap((type) => type.surfaces.filter((x) => power(on.get(x.id)!) > most / 10).map((x) => ({ type, name: x.name, of: about([x]), size: 0 }))).sort((a, b) => power(on.get(all.find((x) => x.name === b.name)!.id)!) - power(on.get(all.find((x) => x.name === a.name)!.id)!));
  const gap = (x: { of: Subject }) => Math.min(...near.map((m) => Math.hypot(...sub(m, x.of.mid))));
  while (out.length < max && panes.length) {
    const x = near.length ? panes.reduce((a, b) => (gap(b) > gap(a) ? b : a)) : panes[0]; panes.splice(panes.indexOf(x), 1);
    if (near.length && gap(x) < 2 * Math.hypot(...sub(x.of.pts[0], x.of.mid))) break; // right beside one already shown
    near.push(x.of.mid); out.push({ type: x.type, of: x.of, kind: 'image', title: x.name });
  }
  return [...out, ...third].slice(0, types.length > 1 ? max : Math.max(3, out.length)); // three large ones say more than four small ones
}

// w, h: room on the page in mm. shoot: a picture of a view, `wide` pixels across. full: the Technical report, with the figures.
export async function glassPage(p: Project, w: number, h: number, full: boolean, shoot: (v: View, mode: AnalysisMode, wide: number, high: number) => string, next: () => Promise<void> = async () => {}): Promise<string> {
  const types = glassTypes(p), all = types.flatMap((t) => t.surfaces).filter((x) => app.vp.sync.objectFor(x.id)), light = await faceLight(all.map((x) => x.id), true);
  const shots = choose(types, light, all, PICTURES), few = types.length, up = h > w; await next();
  const cols = up && shots.length === 4 ? 2 : Math.max(2, shots.length), cw = (w - 5 * (cols - 1)) / cols, room = (h * (up ? 0.42 : cols < 3 ? 0.54 : 0.46)) / (shots.length / cols) - 9, aspect = Math.min(16 / 9, Math.max(3 / 2, cw / room)), wide = Math.min(cw, room * aspect), kinds: GlassKind[] = []; // aspect: always the shape of a photo, 3:2 to 16:9, never what is left of the page
  for (const t of types) kinds.push(await kindOf(t));
  await next();
  const figures = shots.map((x) => { const { view, deg } = viewOf(x.of, x.kind, aspect), [title, text] = caption(x, deg);
    return `<figure><img src="${shoot(view, x.kind === 'past' ? 'brightness' : 'coverage', 1000, Math.round(1000 / aspect))}" alt="${esc(`${x.type.name}: ${title}`)}" style="aspect-ratio:${aspect.toFixed(3)}"><figcaption><b>${esc(few > 1 ? `${x.type.name}: ${title.replace(/^[A-Z](?=[a-z])/, (c) => (x.title ? c : c.toLowerCase()))}` : title)}</b><br>${esc(text)}</figcaption></figure>`; });
  await next();
  const ul = (l: string[]) => `<ul class="glass">${l.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`, H = full ? 'h2' : 'h4', shown = few > 2 ? 1 : full && few < 2 ? 4 : 3;
  const sharp = (g: GlassKind) => `<${H}>Sharpness</${H}><p>${esc(g.sharp)}</p>${g.pixels ? `<p><b>${g.pixels}</b></p>` : ''}`;
  const parts = kinds.map((g) => [
    `<${H}>${g.name}${few > 1 && full ? `: ${esc(g.figures[0][1])}` : ''}</${H}><p>${esc(g.how)}</p>${g.warn ? `<p class="warn">${esc(g.warn)}</p>` : ''}${full ? `<table class="glass">${g.figures.slice(few > 1 ? 3 : 0).map(([a, b]) => `<tr><th>${a}</th><td class="n">${esc(b.replace(/ (lux|nits)$/, '\u00a0$1'))}</td></tr>`).join('')}</table>` : ''}${few > 1 ? sharp(g) : ''}`,
    `${few === 1 && g.spread ? `<${H}>How it spreads the light</${H}>${spreadCurve(g.spread)}` : ''}<${H}>Downsides</${H}>${ul(g.down.slice(0, shown))}`, `${few === 1 ? sharp(g) : ''}<${H}>What helps</${H}>${ul(g.help.slice(0, few > 2 ? 1 : full && few < 2 ? 3 : 2))}`]);
  const cells = few === 1 ? parts[0] : parts.map((x) => x.join(''));
  return `<div class="expect">${EXPECT}</div><div class="shots" style="grid-template-columns:repeat(${cols},${cols < 3 ? `${wide.toFixed(1)}mm` : 'minmax(0,1fr)'})">${figures.join('')}</div><div class="glasskey">${legendRow(p, 'coverage')}${shots.some((x) => x.kind === 'past') ? legendRow(p, 'brightness') : ''}</div><div class="kinds${few === 2 && !up ? ' pair' : ''}" data-keep style="grid-template-columns:repeat(${cells.length},minmax(0,1fr))">${cells.map((x) => `<div>${x}</div>`).join('')}<p class="note">${full ? (kinds.some((g) => g.spread) ? (few > 1 ? `${GLASS_NOTE} ${FROST_TOO}` : FROST_NOTE) : GLASS_NOTE) : `${GLASS_LIMITS}${kinds.some((g) => g.spread) ? ' The hot spot is an estimate.' : ''}`}</p></div>`;
}
