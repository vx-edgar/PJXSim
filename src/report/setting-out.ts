// The parts of the Technical report a consultant approves and an installer builds from: job details, pass or fail, and a plan
// and a section with dimensions. Loaded with the report, so it stays out of the app's first download.
import * as THREE from 'three';
import { app } from '../ui/app-parts';
import { esc } from './report';
import { DARK, FROM_ABOVE, frameFrom, stacks, type resolveDesign } from './design';
import { inBeam, inLens, stops, targetChecks, type Check, type Figures } from './checks';
import type { projectorFacts } from './facts';
import { gridHtml, gridPages, type Page } from './layout';
import { toUp } from '../core/axes';
import { add, cross, dot, scale, sub } from '../core/vec';
import { corner, cornersOf, views, type Face } from './faces';
import { beamStart, folded } from '../model/fold';
import { imageOutside, rayDirection } from '../model/frustum';
import { basis } from '../model/projector';
import { PEOPLE } from '../model/people';
import { countUnits } from '../model/stack';
import { imageLimits } from '../library/library';
import type { Projector, SavedView, Surface, Vec3 } from '../model/types';

export type Design = ReturnType<typeof resolveDesign>;
export type Shoot = (v: Omit<SavedView, 'id'>, w: number, h: number) => { img: string };

export function checksHtml(d: Design, prj: Projector[], facts: Map<string, ReturnType<typeof projectorFacts>>, surfaces: Surface[], figures: (Figures & { mean?: { all: boolean } }) | null) {
  const rows: Check[] = figures ? targetChecks(d.targets, figures) : [];
  const known = prj.filter((x) => x.ref.lensId !== 'custom'), good = known.filter((x) => {
    const f = facts.get(x.id)!;
    return inLens(x) && !(f.imageW && f.imageH && imageOutside({ width: f.imageW, height: f.imageH }, imageLimits(x.ref)));
  });
  if (known.length) rows.push({ key: 'limits', item: 'Zoom, shift, size in lens limits', target: 'all', design: `${good.length} of ${known.length}`, pass: good.length === known.length });
  const people = surfaces.filter((x) => x.visible && x.kind === 'person' && x.person), beams = prj.map(folded);
  const lit = people.filter((x) => beams.some((p) => inBeam(p, x.position, PEOPLE[x.person!].height, (at) => {
    const dir = sub(at, p.position), { from, k } = beamStart(p, dir), hit = app.vp.probe(from, dir);
    return hit ? hit.distance + k * Math.hypot(...dir) : Infinity;
  })));
  if (people.length) rows.push({ key: 'people', item: 'People clear of the beams', target: 'all', design: `${people.length - lit.length} of ${people.length}`, pass: !lit.length });
  const fails = Object.fromEntries(rows.filter((r) => !r.pass).map((r) => [r.key, true]));
  const two = !!figures?.mean && rows.some((r) => r.weakPass != null), cell = (v: string, ok = true) => `<td class="n${ok ? '' : ' fail'}">${v}</td>`;
  return { fails, rows: rows.length, html: !rows.length ? '' : `<h2>Checks: ${rows.filter((r) => r.pass).length} of ${rows.length} pass</h2><table class="checks"><tr><th>Item</th><th class="n">Target</th>${two ? '<th class="n">Average</th><th class="n">Weakest face</th>' : '<th class="n">Design</th>'}<th>Result</th></tr>
${rows.map((r) => `<tr><td>${r.item}</td><td class="n">${r.target}</td>${!two ? `<td class="n">${r.design}</td>` : r.weakPass == null ? `<td class="mid" colspan="2">${r.design}</td>` : `${cell(r.avg?.text ?? '–', r.avg?.pass)}${cell(r.design, r.weakPass)}`}<td><span class="verdict ${r.pass ? 'ok' : 'no'}">${r.pass ? 'PASS' : 'FAIL'}</span></td></tr>`).join('')}</table>${two ? `<p class="note">Average: all faces together. Weakest face: the one farthest from the target, with its letter. Both must pass.${figures!.mean!.all ? '' : ' Curved and small parts are not judged.'}</p>` : ''}${lit.length ? `<p class="note">In a beam: ${lit.slice(0, 6).map((x) => esc(x.name)).join(', ')}${lit.length > 6 ? ` and ${lit.length - 6} more` : ''}.</p>` : ''}` };
}

export const W = 1500; // of a drawing half a page wide; one on a third of it is drawn smaller, so its figures print as large
export const wideOf = (mm: number) => Math.round(Math.min(2000, Math.max(900, mm * 11)));
// All of what is projected on, unless that is far larger than the part this drawing is about (a model with its whole neighbourhood).
export const inFull = (part: Vec3[], box: Vec3[]) => { const span = (l: Vec3[]) => Math.hypot(...[0, 1, 2].map((i) => Math.max(...l.map((p) => p[i])) - Math.min(...l.map((p) => p[i])))); return part.length && box.length && span(box) > 2.5 * span(part) ? part : [...part, ...box]; };
const metres = (v: number) => `${v.toFixed(2)} m`;
export type Pt = [number, number];
const line = (a: Pt, b: Pt, cls = 'dim') => `<path class="${cls}" d="M${a[0].toFixed(1)} ${a[1].toFixed(1)}L${b[0].toFixed(1)} ${b[1].toFixed(1)}"/>`;
export const text = (x: number, y: number, s: string, anchor = 'middle') => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${anchor}">${s}</text>`;

// A chain of dimensions with a tick at every stop: px = where a stop falls, at = the line it runs on. A gap too small for its figure has it
// outside when it is at an end; in the middle it is left out (the table has every position).
function chain(vs: number[], px: (v: number) => number, at: number, upright = false) {
  const list = stops(vs);
  if (list.length < 2) return '';
  const P = (a: number, b = 0): Pt => (upright ? [at + b, a] : [a, at + b]);
  let out = list.map((v) => line(P(px(v), -9), P(px(v), 9))).join('');
  for (let i = 1; i < list.length; i++) {
    const a = px(list[i - 1]), b = px(list[i]), mid = (a + b) / 2, s = metres(list[i] - list[i - 1]), wide = Math.abs(b - a) >= (upright ? 34 : 120);
    out += line(P(a), P(b));
    if (upright) { if (wide) out += text(at - 14, mid + 10, s, 'end'); }
    else if (wide) out += text(mid, at - 12, s);
    else if (i === 1) out += text(a - 12, at + 10, s, 'end');
    else if (i === list.length - 1) out += text(b + 12, at + 10, s, 'start');
  }
  return out;
}

interface Axes { n: Vec3; u: Vec3; v: Vec3 }
const Y: Vec3 = [0, 1, 0];

// A plan, and a section for every way the projected faces look: a corner building gets one per side. A plan and one section share a page with the
// lens table; with more, the plan stands beside the table and the sections follow on a grid.
export function settingOutPages(prj: Projector[], facts: Map<string, ReturnType<typeof projectorFacts>>, targets: string[], faces: Face[], shoot: Shoot, page: Page): { pages: string[]; pics: string[] } {
  const vp = app.vp, box = new THREE.Box3();
  for (const id of targets) { const o = vp.sync.objectFor(id); if (o) box.expandByObject(o); }
  const beams = new Map(prj.map((x) => {
    const f = folded(x), start = f.fold ? [x.position, f.fold.c] : [x.position];
    // where the light lands; past the edge of what it lights, as deep as the image centre
    const fwd = basis(f).forward, mid = facts.get(x.id)!.point, depth = mid && dot(sub(mid, f.position), fwd);
    const land = (u: number, v: number) => { const dir = rayDirection(f, u, v), hit = vp.probe(beamStart(f, dir).from, dir)?.point as Vec3 | undefined; return hit ?? (depth ? add(f.position, scale(dir, depth / dot(dir, fwd))) : undefined); };
    return [x.id, { start, sides: [land(0, 0.5), land(1, 0.5)], heights: [land(0.5, 0), land(0.5, 1)] }];
  }));
  const case_ = (x: Projector): Vec3[] => [x.position, sub(x.position, scale(basis(x).forward, x.hardware?.body.depth ?? 0.8))]; // the lens and the back of its case
  const whole: Vec3[] = box.isEmpty() ? [] : [0, 1].flatMap((a) => [0, 1].flatMap((b) => [0, 1].map((c): Vec3 => [a ? box.max.x : box.min.x, b ? box.max.y : box.min.y, c ? box.max.z : box.min.z])));
  const picture = (title: string, a: Axes, list: Projector[], shown: Vec3[], own: Face[], mm: number, aspect: number) => {
    const W = wideOf(mm), H = Math.round(W / Math.min(2.6, Math.max(0.7, aspect))), plan = a.n[1] > 0.9, f = frameFrom([[0, 0, 0], ...list.flatMap(case_), ...inFull(shown, whole)], W, H, [215, 130], a); // room for the dimensions all round
    const ends = [[0, 0, 0] as Vec3, ...list.flatMap(case_), ...inFull(shown, whole)].map(f.xy), x0 = Math.min(...ends.map((p) => p[0])), x1 = Math.max(...ends.map((p) => p[0])), y0 = Math.min(...ends.map((p) => p[1])), y1 = Math.max(...ends.map((p) => p[1]));
    const px = (v: number) => f.xy(scale(a.u, v))[0], py = (v: number) => f.xy(scale(a.v, v))[1];
    const lens = (axis: Vec3) => [0, ...list.map((x) => dot(x.position, axis))], size = (axis: Vec3) => { const l = shown.map((p) => dot(p, axis)); return l.length ? [Math.min(...l), Math.max(...l)] : []; };
    const steps = own.filter((x) => dot(x.n, plan ? [0, 0, 1] : a.u) > 0.999).map((x) => (plan ? -x.off : x.off)); // how far each face stands out
    const light = list.map((x) => {
      const { start, sides, heights } = beams.get(x.id)!, ray = (plan ? sides : heights).filter((p) => !!p) as Vec3[], from = start.map(f.xy), last = from[from.length - 1], c = esc(x.color);
      return `<g stroke="${c}" fill="${c}">${ray.length === 2 ? `<path fill-opacity="${(0.14 / Math.max(1, list.length / 4)).toFixed(3)}" d="M${last}L${ray.map(f.xy).join('L')}Z"/>` : ''}${start.length > 1 ? line(from[0], last, 'fold') : ''}<circle cx="${from[0][0]}" cy="${from[0][1]}" r="9"/></g>`;
    }).join('');
    const spots = new Map<string, { at: Pt; down: boolean; names: string[] }>(); // projectors at one spot of the drawing share a label
    for (const g of stacks(list)) {
      const at = f.xy(g[0].position), k = at.map((v) => Math.round(v / 30)).join(), spot = spots.get(k) ?? { at, down: plan && basis(g[0]).forward[2] <= 0, names: [] };
      spot.names.push(`${esc(g[0].name)}${countUnits(g) > 1 ? ` ×${countUnits(g)}` : ''}`); spots.set(k, spot);
    }
    const row: Pt[] = []; // where names are already: one that would run into another is left out (the table has every one)
    const labels = [...spots.values()].filter(({ at }) => { const free = row.every((q) => Math.abs(q[0] - at[0]) > 110 || Math.abs(q[1] - at[1]) > 36); if (free) row.push(at); return free; }).map(({ at: [x, y], down: d, names: l }) => text(x, y + (d ? 40 : -22), l.length > 3 ? `${l[0]} + ${l.length - 1} more` : l.join(', '))).join('');
    const [ox, oy] = f.xy([0, 0, 0]);
    return `<figure class="drawing"><h2>${title}</h2><div><img src="${shoot({ name: title, mode: 'coverage', ...f.view }, W, H).img}" alt=""><svg viewBox="0 0 ${W} ${H}">${light}${plan ? '' : line([x0 - 40, oy], [x1 + 40, oy], 'ground')}
${chain(size(a.u), px, y0 - 40)}${chain(plan ? lens(a.u) : [...lens(a.u), ...steps], px, y1 + 78)}${chain(lens(a.v), py, x0 - 40, true)}${plan ? chain(steps, py, x1 + 170, true) : chain([0, ...size(a.v)], py, x1 + 170, true)}
<g class="zero"><circle cx="${ox}" cy="${oy}" r="13"/>${line([ox - 22, oy], [ox + 22, oy], '')}${line([ox, oy - 22], [ox, oy + 22], '')}</g>${labels}${own.length > 1 ? tags(own, f.xy, plan) : ''}</svg></div></figure>`;
  };
  const ways = views(faces.filter((x) => Math.abs(x.n[1]) < 0.7)), pics: string[] = [];
  // where each drawing goes, so that it is drawn in the shape of its place
  const few = ways.length < 2 && prj.length <= 16, lines_ = Math.ceil(prj.length / (prj.length > 6 ? 2 : 1)), beside = few ? { mm: page.up ? page.w : (page.w - 5) / 2, h: (page.h - 24 - 4.9 * (lines_ + 1)) / (page.up ? 2 : 1) - (page.up ? 8 : 0) } : page.up ? { mm: page.w, h: page.h * 0.48 } : { mm: page.w * 0.6, h: page.h - 8 };
  pics.push(picture('Plan', FROM_ABOVE, prj, whole, faces.filter((x) => x.flat && Math.abs(x.n[1]) < 0.7), beside.mm, beside.mm / Math.max(50, beside.h)));
  const grids = gridPages(Math.min(9, ways.length), 6, page.w, page.h - 16, 7), place = (i: number): [number, number] => { if (few) return [beside.mm, beside.mm / Math.max(50, beside.h)]; const g = grids.find((x) => i < x.from + x.count)!, lead = i === g.from, asp = lead ? g.firstAspect : g.aspect; return [(page.w / g.cols) * (lead ? g.first : 1), asp]; };
  for (const [i, w] of ways.slice(0, 9).entries()) {
    const out: Vec3 = [w.n[0], 0, w.n[2]].map((x) => x / Math.hypot(w.n[0], w.n[2])) as Vec3, own = prj.filter((x) => w.faces.some((f) => f.hits.some((h) => h.by.includes(prj.indexOf(x)))));
    pics.push(picture(ways.length > 1 ? `Section through face${w.faces.length > 1 ? 's' : ''} ${w.faces.map((f) => f.key).join(', ')}` : 'Section', { n: cross(out, Y), u: out, v: Y }, own, ways.length > 1 ? w.faces.flatMap(cornersOf) : whole, w.faces, ...place(i)));
  }
  if (!ways.length) { // a dome, a floor: across the way most projectors shine
    const reach = (i: number) => prj.reduce((a, x) => a + Math.abs(basis(x).forward[i]), 0), out: Vec3 = reach(0) > reach(2) ? [1, 0, 0] : [0, 0, 1];
    pics.push(picture('Section', out[0] ? { n: [0, 0, 1], u: out, v: Y } : { n: cross(out, Y), u: out, v: Y }, prj, whole, [], ...place(0)));
  }
  const shown = prj, half = Math.ceil(shown.length / 2), cols = few && shown.length > 6 ? [shown.slice(0, half), shown.slice(half)] : [shown];
  const table = (xs: Projector[]) => `<table${xs.length > 22 ? ' class="tight"' : ''}><tr><th>Lens of</th><th class="n">X m</th><th class="n">Y m</th><th class="n">Z m (height)</th><th class="n">Throw m</th></tr>${xs.map((x) => `<tr><td><i class="sw" style="background:${esc(x.color)}"></i>${esc(x.name)}</td>${toUp(x.position).map((v) => `<td class="n">${v.toFixed(2)}</td>`).join('')}<td class="n">${facts.get(x.id)!.distance?.toFixed(2) ?? '–'}</td></tr>`).join('')}</table>`;
  const zero = '<p><i class="zero-dot"></i><b>Zero point, 0 / 0 / 0.</b> Every X, Y and Z in this report is measured from it: X to the right in the plan, Y up the plan, Z up from the ground. Dimensions run to the lens, not to the case.</p>';
  const note = `<p class="note">Dimensions come from the 3D model. Check them on site.${ways.length > 9 ? ' More ways are projected on than the nine drawn here.' : ''}</p>`;
  if (few) return { pages: [`<section class="page tall"><div class="drawings">${pics.join('')}</div>${zero}<div class="cols2">${cols.map(table).join('')}</div>${note}</section>`], pics };
  const pages = [`<section class="page plan-list points"><div>${pics[0]}</div><div><h2>Lens positions</h2>${cols.map(table).join('')}${zero}${note}</div></section>`,
    ...grids.map((g) => `<section class="page tall">${gridHtml(g, pics.slice(1 + g.from, 1 + g.from + g.count), 'drawings-grid')}${zero}${note}</section>`)];
  return { pages, pics };
}

// The letter of each face on a drawing.
export const tags = (faces: Face[], xy: (p: Vec3) => Pt, above = false) => faces.filter((f) => f.flat).map((f) => {
  const [x, y0] = xy(corner(f)), y = above ? y0 - 26 : y0;
  return `<g class="tag"><rect x="${x - 20}" y="${y - 20}" width="${22 + 18 * f.key.length}" height="40" rx="8"/><text x="${x - 9 + 9 * f.key.length}" y="${y + 10}" text-anchor="middle">${f.key}</text></g>`;
}).join('');

export const SETTING_OUT_CSS = `.fail { color: var(--bad); } td.mid { text-align: center; } .verdict { display: inline-block; min-width: 10mm; padding: .3mm 1.6mm 0; line-height: 3.1mm; vertical-align: middle; border-radius: 3mm; background: #1f7a33; color: #fff; font-size: 7pt; font-weight: 600; text-align: center; } .verdict.no { background: #c62828; } table.checks td:first-child { white-space: normal; }
.drawings { display: grid; grid-template-columns: 1fr 1fr; gap: 5mm; } .drawing > div { position: relative; } .drawing img { height: auto; } .drawing svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.tall { display: flex; flex-direction: column; } .tall > * { flex: none; } .tall > .grid { flex: 1; margin-bottom: 2mm; } .grid.drawings-grid { gap: 3mm 5mm; } .grid > .drawing > div { flex: 1; min-height: 0; background: ${DARK}; } .grid > .drawing img { width: 100%; height: 100%; object-fit: contain; }
.drawing text { font: 600 27px system-ui, sans-serif; fill: #fff; stroke: #1a1a1a; stroke-width: 6px; paint-order: stroke; } .drawing path { stroke-width: 2.5; } .drawing .dim, .drawing .ground { stroke: #fff; fill: none; } .drawing .ground { stroke-dasharray: 14 8; opacity: .6; } .drawing .fold { fill: none; }
.drawing .tag rect { fill: #fff; } .drawing .tag text { fill: #1a1a1a; stroke: none; }
.drawing .zero { fill: none; stroke: #ff5a4d; stroke-width: 4; } .zero-dot { display: inline-block; width: 2.6mm; height: 2.6mm; border: .6mm solid #e0392c; border-radius: 50%; margin-right: 1.4mm; vertical-align: -.4mm; }`;
