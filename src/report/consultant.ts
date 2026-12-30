// The pages of the Technical report a consultant, a rigger and an electrician ask for: the faces of the building one by one, nine points to
// measure, how much room the lenses have left, power and weight, and the approval page. Loaded with the report.
import type { Tri, Face, Hit, Spot } from './faces';
import { behindFront, blends, cornersOf, depthOfLight, evenness, findFaces, judged, levelShift, mean, ninePoints, place, projectorsOn, together, views, zoomRoom } from './faces';
import { ballsOf, content, darkParts, domePages, domePoints, sideStudy } from './dome';
import { sideOf } from './ball';
import { frameFrom, lines, textOf } from './design';
import { esc } from './report';
import { gridHtml, gridPages, type Page } from './layout';
import { inFull, tags, text, wideOf, type Design, type Pt, type Shoot } from './setting-out';
import type { Check } from './checks';
import type { projectorFacts } from './facts';
import { app } from '../ui/app-parts';
import { faceLight } from '../ui/StatsPanel';
import { contrastRatio } from '../model/photometry';
import { countUnits, modelTotals, unitsOf } from '../model/stack';
import { tipOffset } from '../model/hardware';
import { glass, SHARP, sharpRange } from '../model/focus';
import { findModel } from '../library/library';
import { gainOf } from '../library/data/screens';
import power from '../library/data/power.json';
import { cross, normalize, sub } from '../core/vec';
import type { Projector, Surface, Vec3 } from '../model/types';
import * as THREE from 'three';
export { DOME_CSS, sidesOf, sidesTable } from './dome';

type Facts = Map<string, ReturnType<typeof projectorFacts>>;
const n = (v: number | null | undefined, d = 0) => (v == null || !Number.isFinite(v) ? '–' : v.toFixed(d));
const dot_ = (x: Projector) => `<i class="sw" style="background:${esc(x.color)}"></i>${esc(x.name)}`;
const some = (l: string[], most: number) => (l.length > most ? `${l.slice(0, most).join(', ')} + ${l.length - most} more` : l.join(', '));
const cells = (l: (string | number)[], left = 1) => `<tr>${l.map((c, i) => `<td${i >= left ? ' class="n"' : ''}>${c}</td>`).join('')}</tr>`;
const heads = (l: string[], left = 1) => `<tr>${l.map((c, i) => `<th${i >= left ? ' class="n"' : ''}>${c}</th>`).join('')}</tr>`;

// Tables one after the other. They stand on one page here; the report itself goes on on a next page where one is full (layOut in layout.ts).
export interface Block { title: string; head: string; rows: string[]; note?: string; cls?: string }
export const tables = (blocks: Block[]) => blocks.filter((b) => b.rows.length).map((b) => `<h2>${b.title}</h2><table class="${b.cls ?? ''}">${b.head}${b.rows.join('')}</table>${b.note ? `<p class="note">${b.note}</p>` : ''}`).join('');
export const flow = (blocks: Block[]): string[] => { const html = tables(blocks); return html ? [`<section class="page flow">${html}</section>`] : []; };

function* triangles(ids: string[]): Generator<Tri> {
  const a = new THREE.Vector3();
  for (const surface of ids) {
    const meshes: THREE.Mesh[] = [];
    app.vp.sync.objectFor(surface)?.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.visible && !m.userData.structure) meshes.push(m); });
    for (const m of meshes) {
      const at = m.geometry.attributes.position, idx = m.geometry.index, count = idx?.count ?? at.count;
      const corner = (i: number) => a.fromBufferAttribute(at, idx ? idx.getX(i) : i).applyMatrix4(m.matrixWorld).toArray() as Vec3;
      for (let i = 0; i + 2 < count; i += 3) {
        const p: Tri['p'] = [corner(i), corner(i + 1), corner(i + 2)], c = cross(sub(p[1], p[0]), sub(p[2], p[0]));
        if (Math.hypot(...c) > 1e-9) yield { p, n: normalize(c), surface };
      }
    }
  }
}

// Everything the pages below need, worked out once.
export async function study(prj: Projector[], shown: Surface[], facts: Facts, page: Page) {
  const ids = shown.map((x) => x.id), s = app.store.project.value.settings, light = await faceLight(ids), { projectors, hits, samples, shares } = light;
  const { faces, stray } = hits.length ? findFaces(hits as Hit[], triangles(ids), ballsOf(shown, samples)) : { faces: [], stray: 0 }, name = new Map(shown.map((x) => [x.id, x.name]));
  const on = projectorsOn(faces, projectors, tipOffset, s.efficiency), overlaps = blends(faces, projectors);
  const rows = faces.map((f) => {
    const by = on.filter((x) => x.face === f), round = f.round && sideStudy(f, light, by, s.efficiency, !!s.blend);
    if (round) return { f, name: `${name.get(f.surface!)}, ${round.side === 'in' ? 'inside' : 'outside'}`, share: round.s, lux: round.s.lux.avg, pix: round.s.pixelMm.avg, spots: round.spots as Spot[], by, round };
    const near = f.flat ? samples.filter((x) => isOn(f, x)) : [];
    return { f, name: (f.surface && name.get(f.surface)) || (f.flat ? '' : shown.length === 1 ? shown[0].name : 'Curved and small parts'), share: near.length ? shares(near) : null,
      lux: mean(f.hits, (h) => h.lux), pix: mean(f.hits, (h) => h.pix), spots: f.flat ? ninePoints(f) : [], by, round: undefined };
  });
  const lens = prj.map((x, i) => { const m = findModel(x.ref.modelId), l = m?.lenses.find((k) => k.id === x.ref.lensId); return { x, m, l, p: projectors[i], glass: glass(x), depth: depthOfLight(projectors[i], i, faces), facts: facts.get(x.id)! }; });
  // with several faces every target is judged on the weakest one, so a dim wing can't hide behind a bright one
  const hidden = new Set(behindFront(faces)), count = new Set(judged(faces).filter((f) => !hidden.has(f)));
  const weakest = (of: (r: (typeof rows)[number]) => number | null | undefined, sign = 1) => rows.flatMap((r) => { const v = of(r); return v == null || !count.has(r.f) ? [] : [{ value: v, face: faces.length > 1 ? r.f.key : '' }]; }).reduce<{ value: number; face: string } | null>((a, b) => (a && a.value * sign <= b.value * sign ? a : b), null);
  const worst = { even: weakest((r) => evenness(r.spots)), ...(faces.length > 1 && { lit: weakest((r) => r.share?.coveredPct), lux: weakest((r) => r.lux), pixel: weakest((r) => r.pix, -1) }) };
  // the faces together, walls, domes and globes; a dome lit on both sides has no average of the two, and on a mostly curved stage the whole of it counts
  const judgedRows = rows.filter((r) => count.has(r.f)), twoSided = rows.some((r) => r.round && rows.some((q) => q !== r && q.round?.ball.id === r.round!.ball.id));
  const together_ = faces.length > 1 && !twoSided && judgedRows.every((r) => r.f.flat || r.f.round) && judgedRows.some((r) => r.share?.coveredPct)
    ? { ...together(judgedRows), keys: judgedRows.map((r) => r.f.key), all: judgedRows.length === rows.length, round: judgedRows.some((r) => r.round), counts: (h: { point: Vec3; normal: Vec3 }) => judgedRows.some(({ f }) => isOn(f, h)) } : undefined;
  return { prj, faces, stray, rows, on, overlaps, lens, worst, mean: together_, ambient: s.ambient ?? 0, shown, page };
}
export type Study = Awaited<ReturnType<typeof study>>;
const isOn = (f: Face, h: { point: Vec3; normal: Vec3 }) => (f.round ? sideOf(f.round.ball, h) === f.round.side : Math.abs(h.normal[0] * f.n[0] + h.normal[1] * f.n[1] + h.normal[2] * f.n[2]) > 0.985 && inside(f, h.point));
const inside = (f: Face, p: Vec3) => { const on = (a: Vec3) => a[0] * p[0] + a[1] * p[1] + a[2] * p[2], u = on(f.u), v = on(f.v), out = on(f.n) - f.off; return out <= 0.41 && out >= -0.41 - (f.deep ?? 0) && u >= f.box[0] && u <= f.box[1] && v >= f.box[2] && v <= f.box[3]; };

// lens null: its weight is not published
const kg = ({ m, l }: Study['lens'][number]) => (m?.info?.weightKg == null ? null : { body: m.info.weightKg, lens: l?.builtIn ? 0 : l?.info?.weightKg ?? null });
const loads = (x: Projector) => (power as Record<string, { w: number; va?: number; db: number; outlet?: number; volts: string }>)[x.ref.modelId ?? ''];

// What stands between this design and an approval, in words, for page 1.
export function toClose(st: Study, fails: Partial<Record<Check['key'], boolean>>): string[] {
  const wide = st.overlaps.filter((o) => o.share > 50 && (o.side === 'side by side' || o.side === 'one above the other')), soft = st.lens.filter((e) => (e.depth?.sharp?.both ?? 1) < SOFT), name = (i: number) => esc(st.prj[i].name), l: string[] = [];
  if (fails.limits) l.push('A zoom, a lens shift or an image size is outside its lens: change the lens or the position.');
  if (fails.people) l.push('People stand in a beam. Raise the projectors, or keep the audience behind them.');
  if (fails.lit) l.push('Part of the surfaces stays dark: aim, move or add projectors.');
  l.push(...darkParts(st));
  if (fails.lux) l.push('Too little light for the target: a smaller image, more lumens or a stack.');
  else if (fails.loss) l.push('Bright enough when new, not after the light loss.');
  if (fails.even) l.push(`The light is uneven${st.worst.even?.face ? `, most on face ${st.worst.even.face}` : ''}: see the points to measure.`);
  if (fails.contrast) l.push('Too little contrast: less ambient light, or more projector light.');
  if (fails.pixel) l.push('Pixels are larger than the target: a shorter throw, a longer lens or more projectors.');
  if (wide.length) l.push(`Images overlap by more than half (${some([...new Set(wide.map((o) => `${name(o.a)} and ${name(o.b)}`))], 2)}). Say if this is a wide blend, or brightness and backup.`);
  if (soft.length) l.push(`The nearest and farthest parts can’t both be sharp for ${some(soft.map((e) => esc(e.x.name)), 3)}: see the lens page.`);
  return l;
}

// Drawings of the faces, straight on. place: how wide each one stands on its page, in mm, and the shape of that place.
function drawing(st: Study, shoot: Shoot, place: (i: number) => [number, number], mode: 'coverage' | 'brightness', over: (faces: Face[], xy: (p: Vec3) => Pt) => string) {
  const box = new THREE.Box3(); for (const x of st.shown) { const o = app.vp.sync.objectFor(x.id); if (o) box.expandByObject(o); }
  const all = box.isEmpty() ? [] : [0, 1, 2, 3, 4, 5, 6, 7].map((i): Vec3 => [i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z]);
  return views(st.faces).map((w, i) => {
    const [mm, aspect] = place(i), W = wideOf(mm), H = Math.round(W / Math.min(3, Math.max(0.7, aspect))), f = frameFrom(inFull(w.faces.flatMap(cornersOf), all), W, H, [50, 50], w), title = `Face${w.faces.length > 1 ? 's' : ''} ${w.faces.map((x) => x.key).join(', ')}, straight on`;
    return { w, html: `<figure class="drawing"><h2>${title}</h2><div><img src="${shoot({ name: title, mode, ...f.view }, W, H).img}" alt=""><svg viewBox="0 0 ${W} ${H}">${over(w.faces, f.xy)}</svg></div></figure>` };
  });
}

export function facesPages(st: Study, shoot: Shoot): string[] {
  if (!st.faces.length) return [];
  const size = (f: Face) => (f.box[1] - f.box[0]) * (f.box[3] - f.box[2]), ways = views(st.faces).length, one = ways === 1, page = st.page;
  const grids = gridPages(ways, 6, page.w, page.h, 7), place = (i: number): [number, number] => { if (one) return [page.w, page.w / Math.max(55, page.h - 25 - 5 * (st.faces.length + 2))]; const g = grids.find((x) => i < x.from + x.count)!, lead = i === g.from; return [(page.w / g.cols) * (lead ? g.first : 1), lead ? g.firstAspect : g.aspect]; };
  const amb = st.ambient, main = new Map(views(st.faces).flatMap((w) => { const m = w.faces.reduce((a, b) => (size(b) > size(a) ? b : a)); return w.faces.map((f) => [f, m] as const); }));
  const pics = drawing(st, shoot, place, 'coverage', (faces, xy) => faces.map((f) => `<path class="edge" d="M${cornersOf(f).map(xy).map((p) => p.map((v) => v.toFixed(1))).join('L')}Z"/>`).join('') + tags(faces, xy));
  const list = st.rows.map(({ f, name, share, lux, pix, by, round }) => {
    const [a, b, lo, hi] = f.box, m = main.get(f), off = m ? f.off - m.off : 0;
    return cells([`<b>${f.key}</b> ${esc(name)}`, some(by.map((x) => esc(st.prj[x.p].name)), 4), f.flat ? `${n(b - a, 2)} × ${n(hi - lo, 2)}` : round ? `Ø ${n(2 * round.ball.r, 2)}` : '–', !f.flat ? '–' : m === f ? 'main' : Math.abs(off) < 0.05 ? '0' : `${off > 0 ? '+' : '−'}${n(Math.abs(off), 2)}`,
      share ? `${n(share.coveredPct)}%` : '–', share ? `${n(share.blendPct)}%` : '–', share ? `${n(share.shadowPct)}%` : '–', n(lux), ...(amb ? [`${n(contrastRatio(lux, amb), 1)}:1`] : []), n(pix, 1),
      f.flat ? `${Math.round(((b - a) * 100) / pix) * 10} × ${Math.round(((hi - lo) * 100) / pix) * 10}` : round ? content(round) : '–'], 2);
  });
  const table: Block = { title: 'Faces', rows: st.faces.every((f) => f.round) ? [] : list, // a dome alone has all of this on its own pages
     head: heads(['Face', 'Lit by', 'W × H m', 'Stands out m', 'Lit', 'Blend', 'Shadow', 'Avg lux est.', ...(amb ? ['Contrast est.'] : []), 'Pixel mm', 'Canvas px'], 2),
    note: `A face is one flat part, with its windows and other recesses up to 0.4 m (less on a small wall), or one side of a dome. Stands out: in front of (+) or behind (−) the main face that looks the same way. Canvas: the face at its average pixel size, for the content team.${st.stray >= 1 ? ` ${n(st.stray)}% of the light lands elsewhere: side walls, ledges and other small parts.` : ''}` };
  const under = one && list.length <= 7; // one drawing has its table below it
  const pages = under ? [`<section class="page"><div class="drawings one">${pics[0].html}</div>${tables([table])}</section>`] : grids.map((g) => `<section class="page tall">${gridHtml(g, pics.slice(g.from, g.from + g.count).map((x) => x.html), 'drawings-grid')}</section>`);
  const by: Block = { title: 'Each projector on each face', cls: 'wide', head: heads(['Projector', 'Lens', 'Face', 'Share of its light', 'Throw used', 'Lens to face m', 'Off square', 'Image width there m', 'Pixel mm', 'Lux est., alone'], 3),
    rows: st.on.map((x) => { const p = st.prj[x.p]; return cells([dot_(p), esc(p.lensName), x.face.key, `${n(x.share)}%`, `${n(p.throwRatio, 2)}:1`, n(x.distance, 2), x.angle == null ? '–' : `${n(x.angle)}°`, n(x.width, 2), n(x.pixel, 1), n(x.lux)], 3); }),
    note: 'Lens to face: square to the face, from the front of the lens. On a dome both are taken where the middle of the image lands. Off square: how far the projector is turned or tilted away from facing it; the image needs that much keystone or warp correction.' };
  // a big show has hundreds of pairs: the ones that need a blend zone come first, the rest is counted
  const beside = st.overlaps.filter((o) => o.side === 'side by side' || o.side === 'one above the other'), listed = st.overlaps.length <= 40 ? st.overlaps : beside.slice(0, 40), unlisted = st.overlaps.length - listed.length;
  const blend: Block = { title: 'Blend', head: heads(['Between', 'Face', 'How', 'Overlap m', 'Share of the smaller image', 'Overlap px'], 3),
    rows: listed.map((o) => cells([`${dot_(st.prj[o.a])} and ${dot_(st.prj[o.b])}`, o.face.key, o.side, n(o.metres, 2), `${n(o.share)}%`, o.side === 'same area' ? 'all' : `about ${Math.round(o.pixels / 10) * 10}`], 3)), note: `Overlap in pixels of the first projector.${unlisted ? ` ${unlisted} more overlaps are not listed, most of them of images that lie on each other.` : ''}` };
  return [...domePages(st), ...pages, ...flow([...(under ? [] : [table]), by, blend])];
}

export function pointsPages(st: Study, shoot: Shoot): string[] {
  const domes = domePoints(st); if (!st.faces.some((f) => f.flat)) return domes;
  const label = (faces: Face[], xy: (p: Vec3) => Pt) => { const put: Pt[] = []; return faces.flatMap((f) => st.rows.find((r) => r.f === f)!.spots.map((s, i) => {
    if (s.lux == null) return ''; // dark, or behind a nearer face
    const [x, y] = xy(s.point); if (put.some((q) => Math.abs(q[0] - x) < 52 && Math.abs(q[1] - y) < 34)) return '';
    put.push([x, y]); return `<circle class="spot" cx="${x}" cy="${y}" r="6"/>${text(x, y - 14, `${f.key}${i + 1}`)}`;
  })).join(''); };
  return [...domes, ...drawing(st, shoot, () => (st.page.up ? [st.page.w, st.page.w / (st.page.h * 0.42)] : [st.page.w * 0.6, (st.page.w * 0.6) / (st.page.h - 18)]), 'brightness', label).flatMap(({ w, html }) => {
    const cards = w.faces.map((f) => {
      const { spots } = st.rows.find((r) => r.f === f)!, lit = spots.flatMap((s) => (s.lux == null ? [] : [s.lux])), e = evenness(spots);
      return `<div class="nine"><b>Face ${f.key}</b> <small>average ${n(lit.reduce((a, b) => a + b, 0) / lit.length)} lux · lowest ÷ highest ${e == null ? '–' : `${n(e)}%`}</small><table>${[0, 3, 6].map((r) => `<tr>${[0, 1, 2].map((c) => `<td><small>${r + c + 1}</small> <b>${n(spots[r + c].lux)}</b><i></i></td>`).join('')}</tr>`).join('')}</table></div>`;
    });
    return [`<section class="page points"><div>${html}<p class="note">Lux from the projectors only, a planning estimate, around nine points spread over each face, where the light lands. –: hardly any light in that ninth of the face, or behind another part.</p></div><div><h2>Design against site</h2><div class="nines${cards.length > 3 ? ' many' : ''}">${cards.join('')}</div><p class="note">Write the lux you measure on the line in each box, with the ambient light taken off.</p></div></section>`];
  })];
}

const SOFT = 0.5; // under this much sharpness a part is marked
const bar = (v: number, lo: number, hi: number, f: (x: number) => string) => (hi > lo ? `<div class="room"><i style="left:${(100 * place(v, lo, hi)).toFixed(1)}%"></i></div><small><span>${f(lo)}</span><b${v < lo - 1e-3 || v > hi + 1e-3 ? ' class="fail"' : ''}>${f(v)}</b><span>${f(hi)}</span></small>` : `<small><b>${f(v)}</b> fixed</small>`);
export function lensPages(st: Study, before: Block[] = []): string[] {
  const pct = (v: number) => `${+v.toFixed(1)}%`;
  const rows = st.lens.map(({ x, facts: f, depth: d }) => {
    const L = x.limits, free = x.ref.lensId === 'custom' || !x.ref.modelId, room = f.imageW && !free && L.throwMax > L.throwMin ? zoomRoom(x, f.imageW) : null, up = levelShift(x);
    const can = up != null && !free && up <= L.shiftVMax && up >= L.shiftVMin;
    return `<tr><td>${dot_(x)}<br><small>${esc(x.lensName)}</small></td>${free ? `<td>${n(x.throwRatio, 2)}</td><td>${pct(x.shiftV)}</td><td>${pct(x.shiftH)}</td>` : `<td>${bar(x.throwRatio, L.throwMin, L.throwMax, (v) => v.toFixed(2))}</td><td>${bar(x.shiftV, L.shiftVMin, L.shiftVMax, pct)}</td><td>${bar(x.shiftH, L.shiftHMin, L.shiftHMax, pct)}</td>`}<td class="n">${n(f.imageW, 2)}${room ? `<br><small>${n(room[0], 1)} to ${n(room[1], 1)}</small>` : ''}</td><td class="n nb">${d ? `${n(d.near, 1)} to ${n(d.far, 1)}` : '–'}</td><td>${up == null ? 'Level' : `Tilted ${n((x.tilt * 180) / Math.PI, 1)}°.${can ? ` Level with ${n(up)}% vertical shift keeps the image square.` : ' Needs keystone or warp.'}`}</td></tr>`;
  });
  // the focus of each lens: from where to where it stays sharp, and how sharp the nearest and farthest lit parts are
  const per = (v?: number) => (v == null ? '<td class="n">–</td>' : `<td class="n${v < SOFT ? ' fail b' : ''}">${n(100 * v)}%</td>`), focus = st.lens.map(({ x, p, glass: g, depth: d }) => {
    const r = sharpRange(p), k = d?.sharp, tip = tipOffset(p);
    return `<tr><td>${dot_(x)}<br><small>${esc(x.lensName)}</small></td>${g ? `<td class="n nb">${n(g.focal, 1)} mm, F${n(g.stop, 2)}</td>` : '<td class="n">not known</td>'}<td class="n nb">${r ? `${n(r.at, 2)}<br><small>${x.focus == null ? 'image centre' : 'set by hand'}</small>` : '–'}</td><td class="n nb">${r ? `${n(r.near, 1)} to ${r.far === Infinity ? 'any distance' : n(r.far, 1)}` : '–'}</td>${per(k?.near)}${per(k?.far)}<td class="n nb">${k ? `${n(k.best - tip, 2)}<br><small>leaves ${n(100 * k.both)}% on both</small>` : '–'}</td></tr>`;
  });
  return flow([...before, { title: 'Room left in each lens', cls: 'rooms', rows, head: '<tr><th>Projector</th><th>Zoom, throw ratio</th><th>Shift V</th><th>Shift H</th><th class="n">Image width m<br><small>zoom allows</small></th><th class="n">Lit depth m</th><th>To install</th></tr>',
    note: 'Lit depth: from the nearest to the farthest part it lights, along the lens.' },
  { title: 'Focus of each lens (estimate)', rows: focus, head: `<tr><th>Projector</th><th class="n">Lens at this zoom</th><th class="n">Focused at m</th><th class="n">Sharp from, to m<br><small>${100 * SHARP}% or better</small></th><th class="n">Nearest lit part</th><th class="n">Farthest lit part</th><th class="n">Best focus m</th></tr>`,
    note: `Sharpness: the contrast left in one-pixel lines; 100% is in focus, 0% is gone. Worked out from the maker’s focal length, F-number and chip size for a perfect lens, so the real picture is a little softer, most in the corners. Distances from the lens front, along the lens. Under ${100 * SOFT}% is marked.` }]);
}

export function powerPages(st: Study): string[] {
  const { prj } = st, of = new Map(st.lens.map((e) => [e.x.id, e])), totals = modelTotals(prj);
  let w = 0, kgs = 0, dark = 0, light = 0;
  const btu = (v: number) => Math.round((v * 3.412) / 10) * 10, th = (v: number) => v.toLocaleString('en-US');
  const rows = totals.map(({ x, n: q }) => {
    const p = loads(x), k = kg(of.get(x.id)!); if (p) w += p.w * q; else dark += q; if (k) kgs += (k.body + (k.lens ?? 0)) * q; if (k?.lens == null) light += q;
    return cells([esc(`${x.brand} ${x.model}`), esc(x.lensName), q, p ? `${th(p.w)} W${p.va ? ` (${th(p.va)} VA)` : ''}` : '–', p ? `${n((p.va ?? p.w) / 230, 1)} A` : '–', p ? `${th(btu(p.w))} BTU/h` : '–', p ? `${p.db} dB` : '–', k ? `${n(k.body + (k.lens ?? 0), 1)} kg${k.lens == null ? ' + lens' : ''}` : '–', p ? `${th(p.w * q)} W` : '–', k ? `${n((k.body + (k.lens ?? 0)) * q)} kg${k.lens == null ? ' +' : ''}` : '–'], 2);
  });
  rows.push(`<tr class="total"><td colspan="2">Total</td><td class="n">${countUnits(prj)}</td><td colspan="5" class="n">${dark ? '' : `${th(btu(w))} BTU/h`}</td><td class="n">${w ? `${th(w)} W${dark ? ' +' : ''}` : '–'}</td><td class="n">${kgs ? `${n(kgs)} kg${light ? ' +' : ''}` : '–'}</td></tr>`);
  const spots = prj.map((x) => {
    const p = loads(x), c = x.clearance ?? of.get(x.id)!.m?.clearance, u = unitsOf(x);
    const room = c && ([['front', c.front], ['back', c.back], ['left', c.left], ['right', c.right], ['top', c.top], ['bottom', c.bottom]] as const).filter(([, v]) => v).map(([k, v]) => `${k} ${v} m`).join(', ');
    return cells([`${dot_(x)}${u > 1 ? ` ×${u}` : ''}`, p ? `${p.volts}${p.outlet ? `, ${p.outlet} A outlet each` : ''}` : '–', `${u} × ${x.resX} × ${x.resY}`, room || '–', ''], 5);
  });
  const units = prj.flatMap((x) => Array.from({ length: unitsOf(x) }, (_, i) => ({ x, name: `${esc(x.name)}${unitsOf(x) > 1 ? `.${i + 1}` : ''}` })));
  const missing = [...new Set([...totals.filter(({ x }) => !loads(x) || kg(of.get(x.id)!)?.lens == null).map(({ x }) => esc(`${x.brand} ${x.model} with ${x.lensName}`))])];
  const pages = flow([
    { title: 'Loads', rows, head: heads(['Projector', 'Lens', 'Qty', 'Power each, max', 'Current at 230 V', 'Heat each', 'Noise each', 'Weight with lens', 'Total power', 'Total weight'], 2),
      note: `Power, noise and weight from the makers’ spec sheets; current and heat are worked out from the power. Servers, switches, cables and frames are not included.${missing.length ? ` Not published or not in the library for: ${some(missing, 4)}.` : ''}` },
    { title: 'At each position', rows: spots, head: heads(['Projector', 'Power', 'Signal, pixels', 'Free space around the case', 'Checked on site'], 5), note: 'Outlet: what the maker asks for at 200–240 V, where its sheet says so. The electrician confirms the circuits, the rigger the supports. Refresh rate and signal type: to confirm.' },
  ]);
  if (units.length <= 24) { // signal path
    const cols = units.length > 12 ? 2 : 1, per = Math.ceil(units.length / cols), rh = 62, boxed = (x: number, y: number, w0: number, a: string, b: string) => `<rect x="${x}" y="${y}" width="${w0}" height="46" rx="6"/><text x="${x + w0 / 2}" y="${y + 20}"><tspan font-weight="600">${a}</tspan><tspan x="${x + w0 / 2}" dy="17">${b}</tspan></text>`;
    const one = Array.from({ length: cols }, (_, c) => { const x0 = c * 860, own = units.slice(c * per, c * per + per), mid = (own.length * rh) / 2 - 31;
      return boxed(x0, mid, 190, 'Media server', `outputs ${c * per + 1} to ${c * per + own.length}`) + own.map(({ x, name }, i) => { const y = i * rh; return `<path d="M${x0 + 190} ${mid + 23}H${x0 + 235}V${y + 23}H${x0 + 280}M${x0 + 470} ${y + 23}H${x0 + 560}"/>${boxed(x0 + 280, y, 190, 'Extender', 'type to confirm')}${boxed(x0 + 560, y, 230, name, `${x.resX} × ${x.resY}`)}`; }).join(''); }).join('');
    const path = `<h2>Signal path</h2><svg class="signal" viewBox="-2 -2 ${cols * 860 - 40} ${per * rh}" style="width:${cols === 2 ? 100 : 60}%">${one}</svg>`, at = pages.length - 1;
    pages[at] = pages[at].replace(/<\/section>$/, `<div data-keep>${path}</div></section>`);
  }
  return pages;
}

export function approvalPage(st: Study, d: Design): string {
  const s = app.store.project.value.settings, box = new THREE.Box3(); for (const x of st.shown) { const o = app.vp.sync.objectFor(x.id); if (o) box.expandByObject(o); }
  const size = box.isEmpty() ? null : box.getSize(new THREE.Vector3()), gains = [...new Set(st.shown.map(gainOf))].sort((a, b) => a - b), far = Math.max(0, ...st.lens.map((e) => e.depth?.far ?? 0));
  const rows: [string, string, string][] = [
    ...(size ? [['Size of what is projected on', `${n(size.x, 2)} × ${n(size.z, 2)} × ${n(size.y, 2)} m (W × D × H)`, '3D model, to be checked on site'] as [string, string, string]] : []),
    ['Wall finish', `Gain ${gains.map((g) => +g.toFixed(2)).join(', ')}`, 'As set in the project; test on the real wall'], ['Ambient light', s.ambient ? `${s.ambient} lx` : 'None (dark)', 'As set in the project; measure at show time'],
    ['Projector light', `${st.prj.length ? some([...new Set(st.prj.map((x) => `${x.lumens.toLocaleString('en-US')} lm`))], 3) : '–'}, new`, 'Maker’s sheet'], ['Optical efficiency', `${s.efficiency}`, s.efficiency === 1 ? 'No loss taken into account' : 'As set in the project'],
    ['Light loss', d.targets.loss ? `${d.targets.loss}% allowed` : 'Not included', d.targets.loss ? 'Target for this job' : 'Set it under Targets'], ['Edge blend', s.blend ? 'On: the overlap is as bright as the rest' : 'Off: the overlap is brighter', 'As set in the project']];
  const site = [`Measure ${st.faces.filter((f) => f.flat).length > 1 ? `the width, height and step of each face (${st.faces.filter((f) => f.flat).map((f) => f.key).join(', ')})` : 'the width and height of the wall'}`, 'Mark the zero point and measure every lens from it', 'Measure the ambient light at show time', 'Test one projector on the real wall finish',
    ...(far ? [`Confirm nothing blocks the light, up to ${n(Math.ceil(far))} m away: trees, lamps, flags, vehicles`] : []), ...(st.rows.some((r) => r.round && st.rows.some((q) => q !== r && q.round?.ball.id === r.round!.ball.id)) ? ['Test if light passes through the dome’s skin: one projector on, the other side dark', 'Agree if the inside and the outside show at the same time'] : []), 'Confirm the power at every position', 'Confirm the permission for the projector positions', 'Agree the audience area and the barriers'];
  const blank = (k: number, l: number) => `<tr>${Array.from({ length: l }, () => '<td>&nbsp;</td>').join('')}</tr>`.repeat(k);
  return `<section class="page cols2"><div><h2>What this design assumes</h2><table>${heads(['Assumption', 'Value', 'Source'], 3)}${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</table>
<h2>Not in this document</h2><ul>${lines(textOf(d, 'excluded')).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>
<div><h2>Check on site before the installation</h2><ul class="boxes">${site.map((x) => `<li>${x}</li>`).join('')}</ul>
<h2>Revisions</h2><table><tr><th>Revision</th><th>Date</th><th>Change</th><th>By</th></tr><tr><td>${esc(textOf(d, 'revision'))}</td><td>${new Date().toLocaleDateString()}</td><td>${esc(textOf(d, 'change'))}</td><td>${esc(textOf(d, 'preparedBy'))}</td></tr>${blank(2, 4)}</table>
<h2>Approval</h2><table class="sign"><tr><th>Approved by</th><th>Name</th><th>Date</th><th>Signature</th></tr>${['Projectionist', 'AV consultant', 'Client'].map((x) => `<tr><td>${x}</td><td></td><td></td><td></td></tr>`).join('')}</table></div></section>`;
}

export const CONSULTANT_CSS = `.drawings.one { grid-template-columns: 1fr; margin-bottom: 4mm; } table.checks .n { white-space: nowrap; } .close { margin: 0; padding-left: 5mm; } .close li { margin-bottom: 1mm; } ul { margin: 0 0 3mm; padding-left: 5mm; } ul.boxes { list-style: none; padding: 0; } ul.boxes li { margin: 1.2mm 0; } ul.boxes li::before { content: ''; display: inline-block; width: 3mm; height: 3mm; border: var(--hair) solid var(--edge); margin-right: 2mm; vertical-align: -.4mm; }
.drawing .edge { fill: none; stroke: #fff; stroke-dasharray: 10 7; } .drawing .spot { fill: #fff; stroke: #1a1a1a; stroke-width: 2; }
.points { display: grid; grid-template-columns: 3fr 2fr; gap: 6mm; } .points > * { min-width: 0; min-height: 0; } .nines { display: grid; gap: 4mm 5mm; } .nines.many { grid-template-columns: 1fr 1fr; } .nine table { margin: 1mm 0 0; table-layout: fixed; } .nine td { border: var(--hair) solid var(--line); padding: .8mm 1.2mm; } .nine td i { display: block; height: 7mm; border-bottom: .6pt dotted var(--ink); margin: 0 1mm 1mm; } .nines.many .nine td i { height: 5mm; }
.nb { white-space: nowrap; } .rooms td { vertical-align: middle; } .room { position: relative; height: 1.6mm; width: 38mm; border-radius: 1mm; background: var(--line); margin: .6mm 0; } .room i { position: absolute; top: -.6mm; width: 2.8mm; height: 2.8mm; margin-left: -1.4mm; border-radius: 50%; background: #e0552f; } .room + small { display: flex; justify-content: space-between; width: 38mm; } small { color: var(--soft); font-size: 7pt; } small b { color: var(--ink); }
.signal rect { fill: var(--panel); stroke: var(--ink); } .signal path { fill: none; stroke: var(--ink); stroke-width: 1.5; } .signal text { font-size: 14px; text-anchor: middle; fill: var(--ink); } table.sign td { height: 12mm; }`;
