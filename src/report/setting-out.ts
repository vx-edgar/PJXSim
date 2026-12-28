// The parts of the Technical report a consultant approves and an installer builds from: job details, pass or fail, and a plan
// and a section with dimensions. Loaded with the report, so it stays out of the app's first download.
import * as THREE from 'three';
import { app } from '../ui/app-parts';
import { esc } from './report';
import { DETAILS, FROM_ABOVE, TEXT_FIELDS, frameFrom, stacks, textOf, type resolveDesign } from './design';
import { inBeam, inLens, stops, targetChecks, type Check, type Figures } from './checks';
import type { projectorFacts } from './facts';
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

// Client, venue, document number…: only what was filled in.
export const detailsHtml = (d: Design) => {
  const rows = DETAILS.map((k) => [TEXT_FIELDS.find((f) => f[0] === k)![1], textOf(d, k)]).filter(([, v]) => v);
  if (!rows.some(([k]) => k !== 'Revision')) return ''; // the revision alone is in the page header
  return `<div class="details">${rows.map(([a, b]) => `<div><small>${a}</small>${esc(b)}</div>`).join('')}</div>`;
};

export function checksHtml(d: Design, prj: Projector[], facts: Map<string, ReturnType<typeof projectorFacts>>, surfaces: Surface[], figures: Figures | null) {
  const rows: Check[] = figures ? targetChecks(d.targets, figures) : [];
  const known = prj.filter((x) => x.ref.lensId !== 'custom'), good = known.filter((x) => {
    const f = facts.get(x.id)!;
    return inLens(x) && !(f.imageW && f.imageH && imageOutside({ width: f.imageW, height: f.imageH }, imageLimits(x.ref)));
  });
  if (known.length) rows.push({ key: 'limits', item: 'Zoom, shift and image size within the lens limits', target: 'all', design: `${good.length} of ${known.length}`, pass: good.length === known.length });
  const people = surfaces.filter((x) => x.visible && x.kind === 'person' && x.person), beams = prj.map(folded);
  const lit = people.filter((x) => beams.some((p) => inBeam(p, x.position, PEOPLE[x.person!].height, (at) => {
    const dir = sub(at, p.position), { from, k } = beamStart(p, dir), hit = app.vp.probe(from, dir);
    return hit ? hit.distance + k * Math.hypot(...dir) : Infinity;
  })));
  if (people.length) rows.push({ key: 'people', item: 'People clear of the beams', target: 'all', design: `${people.length - lit.length} of ${people.length}`, pass: !lit.length });
  const fails = Object.fromEntries(rows.filter((r) => !r.pass).map((r) => [r.key, true]));
  return { fails, html: !rows.length ? '' : `<h2>Checks</h2><table class="checks"><tr><th>Item</th><th class="n">Target</th><th class="n">Design</th><th>Result</th></tr>
${rows.map((r) => `<tr><td>${r.item}</td><td class="n">${r.target}</td><td class="n">${r.design}</td><td class="b ${r.pass ? 'pass' : 'fail'}">${r.pass ? 'PASS' : 'FAIL'}</td></tr>`).join('')}</table>${lit.length ? `<p class="note">In a beam: ${lit.slice(0, 6).map((x) => esc(x.name)).join(', ')}${lit.length > 6 ? ` and ${lit.length - 6} more` : ''}.</p>` : ''}` };
}

export const W = 1500;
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

// A plan, and a section for every way the projected faces look: a corner building gets one per side. Two drawings to a page, the lens table on the last.
export function settingOutPages(prj: Projector[], facts: Map<string, ReturnType<typeof projectorFacts>>, targets: string[], faces: Face[], shoot: Shoot, tall = 1): string[] {
  const vp = app.vp, box = new THREE.Box3(), H = tall > 1 ? 560 : prj.length > 8 ? 940 : 1180; // upright they stand one above the other; a long list of lenses needs the room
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
  const picture = (title: string, a: Axes, list: Projector[], shown: Vec3[], own: Face[]) => {
    const plan = a.n[1] > 0.9, f = frameFrom([[0, 0, 0], ...list.flatMap(case_), ...shown], W, H, tall > 1 ? 1.8 : 1.36, a); // room for the dimensions all round
    const ends = [[0, 0, 0] as Vec3, ...list.flatMap(case_), ...shown].map(f.xy), x0 = Math.min(...ends.map((p) => p[0])), x1 = Math.max(...ends.map((p) => p[0])), y0 = Math.min(...ends.map((p) => p[1])), y1 = Math.max(...ends.map((p) => p[1]));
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
  const ways = views(faces.filter((x) => Math.abs(x.n[1]) < 0.7)), pics = [picture('Plan', FROM_ABOVE, prj, whole, faces.filter((x) => x.flat && Math.abs(x.n[1]) < 0.7))];
  for (const w of ways.slice(0, 5)) {
    const out: Vec3 = [w.n[0], 0, w.n[2]].map((x) => x / Math.hypot(w.n[0], w.n[2])) as Vec3, own = prj.filter((x) => w.faces.some((f) => f.hits.some((h) => h.by.includes(prj.indexOf(x)))));
    pics.push(picture(ways.length > 1 ? `Section through face${w.faces.length > 1 ? 's' : ''} ${w.faces.map((f) => f.key).join(', ')}` : 'Section', { n: cross(out, Y), u: out, v: Y }, own, ways.length > 1 ? w.faces.flatMap(cornersOf) : whole, w.faces));
  }
  if (!ways.length) { // a dome, a floor: across the way most projectors shine
    const reach = (i: number) => prj.reduce((a, x) => a + Math.abs(basis(x).forward[i]), 0), out: Vec3 = reach(0) > reach(2) ? [1, 0, 0] : [0, 0, 1];
    pics.push(picture('Section', out[0] ? { n: [0, 0, 1], u: out, v: Y } : { n: cross(out, Y), u: out, v: Y }, prj, whole, []));
  }
  const shown = prj.slice(0, 16), half = Math.ceil(shown.length / 2), cols = shown.length > 6 ? [shown.slice(0, half), shown.slice(half)] : [shown];
  const table = (xs: Projector[]) => `<table><tr><th>Lens of</th><th class="n">X m</th><th class="n">Y m</th><th class="n">Z m (height)</th><th class="n">Throw m</th></tr>${xs.map((x) => `<tr><td><i class="sw" style="background:${esc(x.color)}"></i>${esc(x.name)}</td>${toUp(x.position).map((v) => `<td class="n">${v.toFixed(2)}</td>`).join('')}<td class="n">${facts.get(x.id)!.distance?.toFixed(2) ?? '–'}</td></tr>`).join('')}</table>`;
  const zero = '<p><i class="zero-dot"></i><b>Zero point, 0 / 0 / 0.</b> Every X, Y and Z in this report is measured from it: X to the right in the plan, Y up the plan, Z up from the ground. Dimensions run to the lens, not to the case.</p>';
  const pages: string[] = [];
  for (let i = 0; i < pics.length; i += 2) pages.push(`<section class="page"><div class="drawings">${pics.slice(i, i + 2).join('')}</div>${zero}
${i ? '' : `<div class="cols2">${cols.map(table).join('')}</div>${prj.length > 16 ? '<p class="note">The other projectors are in the projector schedule.</p>' : ''}`}<p class="note">Dimensions come from the 3D model. Check them on site.${ways.length > 5 ? ' More ways are projected on than the five drawn here.' : ''}</p></section>`);
  return pages;
}

// The letter of each face on a drawing.
export const tags = (faces: Face[], xy: (p: Vec3) => Pt, above = false) => faces.filter((f) => f.flat).map((f) => {
  const [x, y0] = xy(corner(f)), y = above ? y0 - 26 : y0;
  return `<g class="tag"><rect x="${x - 20}" y="${y - 20}" width="${22 + 18 * f.key.length}" height="40" rx="8"/><text x="${x - 9 + 9 * f.key.length}" y="${y + 10}" text-anchor="middle">${f.key}</text></g>`;
}).join('');

export const SETTING_OUT_CSS = `.details { display: grid; grid-template-columns: repeat(3, 1fr); gap: 2mm 4mm; margin-top: 3mm; } .details small { display: block; color: #5a5a5a; }
.pass { color: #1f7a33; } .fail { color: #c62828; } table.checks td:first-child { white-space: normal; }
.drawings { display: grid; grid-template-columns: 1fr 1fr; gap: 5mm; } .drawing > div { position: relative; } .drawing img { height: auto; } .drawing svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.drawing text { font: 600 27px system-ui, sans-serif; fill: #fff; stroke: #1a1a1a; stroke-width: 6px; paint-order: stroke; } .drawing path { stroke-width: 2.5; } .drawing .dim, .drawing .ground { stroke: #fff; fill: none; } .drawing .ground { stroke-dasharray: 14 8; opacity: .6; } .drawing .fold { fill: none; }
.drawing .tag rect { fill: #fff; } .drawing .tag text { fill: #1a1a1a; stroke: none; }
.drawing .zero { fill: none; stroke: #ff5a4d; stroke-width: 4; } .zero-dot { display: inline-block; width: 2.6mm; height: 2.6mm; border: .6mm solid #e0392c; border-radius: 50%; margin-right: 1.4mm; vertical-align: -.4mm; }`;
