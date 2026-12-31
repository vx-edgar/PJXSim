// Client presentation report: 16:9 pages, light or dark, in two styles (look.ts), one idea per page, printed to PDF from its tab like the technical report.
// Which pages and the editable text come from project.report (src/report/design.ts).
import { glassIn } from './glass-text';
import { sharpSpan } from '../analysis/stats';
import { takesLight } from '../model/structures';
import { app } from '../ui/app-parts';
import { computeStats } from '../ui/StatsPanel';
import { reportSections, createAppApi } from '../sprinkles/host';
import { contrastRatio, contrastWord } from '../model/photometry';
import { resolveScene } from '../model/scene';
import { countUnits, totalLumens } from '../model/stack';
import { outputText } from '../model/output';
import { findModel } from '../library/library';
import { projectorFacts } from './facts';
import { esc, GUARD, PRINT, standardViews, pageViews, scaleHtml, legendRow, fitAutoRanges, inLight, inContrast, litPoints, ratio, photographer, GAIN_NOTE } from './report';
import { gridHtml, gridPages, whole } from './layout';
import { presentationCss } from './look';
import { rangeFor } from '../core/view-prefs';
import { bandCss, overCss } from '../analysis/shader';
import { PAGE_PARTS, STANDARD, STD_VIEWS, tableRows, textPages, type Piece } from './pages';
import { resolveDesign, textOf, lines, stacks, planFrame, range, isDark, PRES_PAGES, type PresPage, type TextKey } from './design';
import { isClassic, loadDefaultDesign } from './design-store';
import type { Simulated } from './disclaimer';
import type { Step } from '../core/platform';
import { logoHtml } from './logo';
import { projectTitle } from '../model/options';
import type { CustomPage, PageEdit, PagePicture, Projector, SavedView, ShotUnit, Vec3 } from '../model/types';

const W = 1600, H = 900, HEAD = '<!--head-->'; // where a page's title goes; text typed by the person can't hold it, esc() turns its < round
const LENS_COLS = ['#ff5fa2', '#3fb6ff', '#7ee06a', '#ffcc33', '#c77dff', '#4de3d0', '#ffa04d', '#ff6b4a'];
const deg = (r: number) => (r * 180) / Math.PI;
const n1 = (v: number | null | undefined, d = 1) => (v == null || !Number.isFinite(v) ? '–' : v.toFixed(d));
type View = Omit<SavedView, 'id'>;

// The standard pictures a page of the person's own can show, beside the saved views.
export function pageView(p: { views: SavedView[] }, id: string | undefined, standard: View[]): View { // a view deleted since: the 3D view
  const i = STANDARD.findIndex(([k]) => k === id);
  return i >= 0 ? standard[i] : p.views.find((v) => v.id === id) ?? standard[0];
}
export const pageMode = (v: View, mode: PagePicture['mode']): { mode: SavedView['mode']; unit?: ShotUnit } => mode === 'stretch' || mode === 'sharp' ? { mode: 'pixels', unit: mode } : mode === 'contrast' ? { mode: 'brightness', unit: 'contrast' } : { mode: mode ?? v.mode };
// What a standard page shows until its picture is changed. std: 3D, plan, elevation, isometric.
function standardPicture(id: PresPage, p: { views: SavedView[]; defaultViewId?: string }, [persp, , front, side, iso]: View[]): View {
  if (id === 'cover') return p.views.find((v) => v.id === p.defaultViewId) ?? persp;
  if (id === 'audience') return p.views.find((v) => v.kind === 'seat') ?? p.views[0] ?? persp;
  return id === 'overview' ? { ...front, mode: 'coverage' } : id === 'uniformity' ? front : id === 'mounting' ? side : id === 'system' ? iso : persp;
}
// The view and colours of a picture: on a page of the person's own, or on standard page `id`.
export function pictureView(v: PagePicture, p: { views: SavedView[]; defaultViewId?: string }, std: View[], id?: PresPage) {
  const view = !v.view && id ? standardPicture(id, p, std) : pageView(p, v.view, std), fixed = id && PAGE_PARTS[id].picture;
  return { view, ...pageMode(view, fixed && fixed !== true ? fixed : v.mode) };
}

// only: just this page, ticked or not (Preview page).
// small: the pages that are not ticked too, with pictures at this share of their size (the page strip).
export async function presentationHtml(only?: string, step: Step = async () => {}, small?: number): Promise<string> {
  const p = inLight(app.store.project.value), s = p.settings, vp = app.vp, nits = s.brightnessUnit === 'nits', bu = nits ? 'nits' : 'lx';
  const d = resolveDesign(p.report, loadDefaultDesign());
  const classic = isClassic(app.store.project.value, 'presentation'), dark = isDark(d, 'presentation');
  // pictures in the shape of their place, in pixels: beside the words, on the cover, across the page; and the room of a page's contents in mm
  const BESIDE = [1500, classic ? 1090 : 1066] as const, COVER = [1500, classic ? 1380 : 1225] as const, ACROSS = [1920, classic ? 850 : 800] as const, ROOM = [306, 132] as const;
  const logo = await logoHtml(p, d.logo, dark);
  const raw = (k: TextKey) => textOf(d, k);
  const title = raw('title') || projectTitle(p), kicker = raw('kicker'), rev = raw('revision');
  const date = raw('date') || reportDate(); // the day the report is made, unless a date is typed
  const prj = app.actions.activeProjectors();
  const facts = new Map(prj.map((x) => [x.id, projectorFacts(x, vp.probe, s.efficiency)]));
  const f = (x: Projector) => facts.get(x.id)!;
  const shown = resolveScene(p).surfaces.filter((x) => x.visible && takesLight(x)); // not truss, scaffold or surfaces set to take no light
  const all = (await computeStats(shown.map((x) => x.id)))?.stats;
  // a building with several faces: the figures of its faces, as in the Technical report; ledges, window sides and other small parts would pull them down
  const walls = all && (await (await import('./consultant')).study(prj, shown, facts, { w: 0, h: 0, up: false })).mean, fig = walls ?? all;
  const shine = nits ? fig?.nits : fig?.lux, faces = walls ? 'main faces' : 'target surfaces', uncounted = walls && !walls.all ? ' Small parts (ledges, window sides, small domes) and walls hidden far behind the front are not counted.' : '';
  fitAutoRanges(p, all);

  // views: the standard set (3D, plan, elevation, 3D brightness) plus every saved view
  const std = standardViews(), four = pageViews(); // four: the pages' own pictures
  const cache = new Map<string, string>(), light = new Map<string, string>(), shoot = await photographer(shown.map((x) => x.id), s, small, walls?.counts); // light: small print per picture
  const shot = (v: View, mode = v.mode, w = W, h = H, unit: ShotUnit = mode === 'pixels' ? s.pixelUnit : s.brightnessUnit) => {
    const k = JSON.stringify([v, mode, w, h, unit]);
    if (!cache.has(k)) { const x = shoot({ ...v, mode }, w, h, unit); cache.set(k, x.img); light.set(x.img, x.light); }
    return cache.get(k)!;
  };

  const groups = stacks(prj);
  const gName = (g: Projector[]) => `${g[0].name}${countUnits(g) > 1 ? ` ×${countUnits(g)}` : ''}`;
  const lensKeys = [...new Set(prj.map((x) => `${x.lensName} · TR ${x.throwRatio.toFixed(2)}`))];
  const lensNames = [...new Set(prj.map((x) => x.lensName))], byLensOnly = lensKeys.length > LENS_COLS.length; // more zooms than colours: a colour per lens
  const lensCol = (x: Projector) => LENS_COLS[(byLensOnly ? lensNames.indexOf(x.lensName) : lensKeys.indexOf(`${x.lensName} · TR ${x.throwRatio.toFixed(2)}`)) % LENS_COLS.length];
  // the same thing listed once, with how many: "1.55:1 ×3"
  const once = (xs: string[]) => [...new Set(xs)].map((x) => { const n = xs.filter((y) => y === x).length; return n > 1 ? `${x} ×${n}` : x; });
  const lensList = lensNames.map((l) => { const xs = prj.filter((x) => x.lensName === l); return `${countUnits(xs)} × ${l || '–'} at ${[...new Set(xs.map((x) => x.throwRatio.toFixed(2)))].sort((a, b) => +a - +b).join(', ')}`; });
  const models = [...new Set(prj.map((x) => `${x.brand} ${x.model}`.trim()))];
  const units = countUnits(prj); // a stack counts every projector in it
  const totalLm = prj.reduce((a, x) => a + totalLumens(x), 0);
  const throws = prj.map((x) => f(x).distance ?? NaN), centreLux = prj.map((x) => (f(x).lux == null ? NaN : (nits ? f(x).nits! : f(x).lux!))), centrePix = prj.map((x) => f(x).pixelMm ?? NaN), centreStretch = range(prj.map((x) => f(x).stretch ?? NaN), 1);
  const luxes = prj.map((x) => f(x).lux ?? NaN).filter(Number.isFinite), onTarget = luxes.length ? luxes.reduce((a, b) => a + b, 0) / luxes.length : NaN; // average lux at the image centres
  const chip = (t: string, k = 'sim') => `<span class="chip ${k}">${t}</span>`;
  const bullets = (xs: string[]) => `<ul>${xs.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
  const blk = (...html: string[]) => html.filter(Boolean).map((x) => `<div class="blk">${x}</div>`).join(''); // the parts of the column beside a picture, a line between them
  const split = (picture: string, ...side: string[]) => `<div class="split"><div class="pic">${picture}</div><div class="side">${HEAD}${blk(...side)}</div></div>`, full = (src: string, alt = '') => `<img src="${src}" alt="${esc(alt)}">`;
  const kpi = (label: string, value: string, cls = '') => `<div class="kpi ${cls}"><div class="lab">${label}</div><div class="val">${value}</div></div>`;

  let now = ''; // the page of the list being made
  const pages: { of: string; id: PresPage | 'extra'; label: string; html: string; bare?: boolean; flow?: boolean; note?: string; sim?: Simulated }[] = [];
  const add = (id: PresPage | 'extra', html: string, bare = false, label: string = PRES_PAGES.find((x) => x[0] === id)?.[1] ?? 'Notes') => pages.push({ of: now, id, label, html, bare, sim: SIMULATED[id] });

  // A picture of a page of the person's own, and the lines that go with it.
  const own = (v: PagePicture, w: number, h: number) => {
    const file = v.asset ? p.assets[v.asset] : undefined;
    if (file) return { src: esc(`data:${file.format};base64,${file.data}`), title: v.caption ?? '', small: '' };
    const { view, mode, unit } = pictureView(v, p, four), src = shot(whole(view, w / h), mode, w, h, unit);
    return { src, title: v.caption || view.name, small: [legendRow(p, mode, unit), light.get(src)].filter(Boolean).join('') };
  };
  const words = (ps: Piece[]) => ps.map((x) => (x.bullet ? `<p class="li">${esc(x.text)}</p>` : `<p>${esc(x.text)}</p>`)).join('');
  const drawOwn = ({ kind, title, pictures, text }: CustomPage) => {
    const label = title.trim() || 'Page', put = (html: string, bare = false) => add('extra', html, bare, label);
    const note = (x: ReturnType<typeof own>) => `${x.title ? `<b>${esc(x.title)}</b>` : ''}${x.small ? `<div class="muted small">${x.small}</div>` : ''}`;
    if (kind === 'picture') { const x = own(pictures[0] ?? {}, ...ACROSS); put(`<div class="hero own"><img src="${x.src}" alt=""><div class="hb2">${heroHead(label)}${note(x)}</div></div>`, true); }
    else if (kind === 'mixed') { const x = own(pictures[0] ?? {}, ...BESIDE); textPages(text, 900, 48).forEach((ps) => put(split(full(x.src), `<div class="words">${words(ps)}</div>`, `<div class="cap">${note(x)}</div>`))); }
    else if (kind === 'two') put(`<div class="two own">${pictures.slice(0, 2).map((v) => { const x = own(v, 1200, 860); return `<figure><div class="shot tall"><img src="${x.src}" alt=""></div><figcaption class="cap">${note(x)}</figcaption></figure>`; }).join('')}</div>`);
    else if (kind === 'four') put(grid(pictures.slice(0, 4), 4, (v, w, h) => { const x = own(v, w, h); return { src: x.src, alt: x.title, text: note(x) }; })[0] ?? '');
    else if (kind === 'table') { const [head, ...rows] = tableRows(text), num = (c: string) => (/^[-+]?[\d.,]+\s?(%|°|m|mm|lx|lux|nits|lm|kg|W|kW)?$/.test(c) ? ' class="n"' : ''); if (head) { put(`<table class="sched sum"><tr>${head.map((c, j) => `<th${num(rows[0]?.[j] ?? '')}>${esc(c)}</th>`).join('')}</tr>${rows.map((r) => `<tr>${r.map((c) => `<td${num(c)}>${esc(c)}</td>`).join('')}</tr>`).join('')}</table>`); pages[pages.length - 1].flow = true; } }
    else textPages(text, 2400, 80).forEach((ps) => put(`<div class="words${text.length > 900 ? ' cols' : ' large'}">${words(ps)}</div>`));
  };

  // Pictures on a grid that fills the page, each numbered over all pages.
  const grid = <T,>(list: T[], max: number, draw: (v: T, w: number, h: number) => { src: string; alt: string; text: string }) => gridPages(list.length, max, ...ROOM, 13).map((g) => `<div class="views">${gridHtml(g, list.slice(g.from, g.from + g.count).map((v, i) => {
    const x = draw(v, W, Math.round(W / (i ? g.aspect : g.firstAspect)));
    return `<figure>${full(x.src, x.alt)}<figcaption>${x.text.replace(/^<(h5|b)>/, `<$1><span class="acc">${g.from + i + 1}</span> `)}</figcaption></figure>`;
  }))}</div>`);
  const heroHead = (t: string) => (classic ? `<div class="kick"><span class="pno2"></span> · ${esc(t)}</div>` : `<h2>${esc(t)}</h2>`);

  const wanted = d.pages.filter((x) => (only ? x.id === only : small || x.on)) as { id: PresPage; own?: CustomPage; edit?: PageEdit }[];
  for (const [at, { id, own: mine, edit = {} }] of wanted.entries()) {
    now = id; await step((at + 1) / (wanted.length + 1)); // the figures were the first step
    if (mine) { const n = pages.length; drawOwn(mine); if (!['text', 'table'].includes(mine.kind) && mine.pictures.some((x) => !x.asset)) for (const pg of pages.slice(n)) pg.sim = 'pictures'; continue; }
    const pic = (w: number = BESIDE[0], h: number = BESIDE[1]) => { // the page's picture, as standard or as chosen in its editor
      const v = edit.picture ?? {}, file = v.asset ? p.assets[v.asset] : undefined;
      if (file) return { src: esc(`data:${file.format};base64,${file.data}`), name: '', key: '' };
      const { view, mode, unit } = pictureView(v, p, four, id);
      return { src: shot(whole(view, w / h), mode, w, h, unit), name: view.name, key: legendRow(p, mode, unit) };
    };
    const points = (auto: string[]) => bullets(edit.points?.trim() ? lines(edit.points) : auto), from = pages.length;
    if (id === 'cover') {
      add(id, `<div class="cover"><div class="cl">${logo}<div class="mid"><div class="kick">${esc(kicker)}</div><h1>${esc(title)}</h1>${raw('location') ? `<p class="sub">${esc(raw('location'))}</p>` : ''}${raw('client') ? `<p class="sub">Prepared for ${esc(raw('client'))}</p>` : ''}
${chip('Simulation study', 'prop')}</div><p class="meta">${[raw('docNo'), rev, date, raw('preparedBy') && `Prepared by ${raw('preparedBy')}`].filter(Boolean).map(esc).join(' · ')}</p></div>
<div class="cr"><img src="${pic(...COVER).src}" alt=""></div></div>`, true);
    } else if (id === 'overview') {
      const names = shown.map((x) => x.name);
      const auto = `Video projection onto ${names.slice(0, 4).join(', ')}${names.length > 4 ? ` and ${names.length - 4} more surfaces` : ''}. ${units} projector${units === 1 ? '' : 's'} ${units === 1 ? 'covers' : 'cover'} the target surfaces.`;
      add(id, split(full(pic().src), `<p class="lead">${esc(raw('overview') || auto)}</p>`, `<h4>Projection objectives</h4>${bullets(lines(raw('objectives')))}`, `<h4>Scope of study</h4><p class="muted">${esc(raw('scope'))}</p>`));
    } else if (id === 'system') {
      const res = [...new Set(prj.map((x) => `${x.resX} × ${x.resY}`))];
      add(id, split(full(pic().src), `<div class="kpis2">${kpi('Projectors', String(units), 'acc')}${kpi('Total output', `${totalLm.toLocaleString()} lm`)}${kpi('Model', esc(models.join(', ') || '–'), 'small')}${kpi('Resolution', res.map((x) => esc(x.replaceAll(' ', '\u00a0'))).join(', ') || '–', 'small')}</div>`,
        `<h4>Configuration</h4><dl>${lensList.map((c) => `<dt>Lens</dt><dd>${esc(c)}</dd>`).join('')}
<dt>Output</dt><dd>${esc(range(prj.map((x) => x.lumens)))} lm per projector (rated)</dd><dt>Throw distance</dt><dd>${range(throws, 1)} m</dd></dl>${chip('Proposed', 'prop')}`));
    } else if (id === 'equipment') {
      const card = (kind: string, name: string, qty: number, rows: [string, string][]) => `<div class="card"><div class="lab">${kind}</div><div class="ch"><b>${esc(name)}</b><span class="acc">× ${qty}</span></div><table>${rows.map(([a, b]) => `<tr><th>${a}</th><td>${b.split('\n').map((l) => `<span>${esc(l)}</span>`).join(' ')}</td></tr>`).join('')}</table></div>`;
      const byModel = models.map((m) => { const xs = prj.filter((x) => `${x.brand} ${x.model}`.trim() === m), x = xs[0]; return card('Projector', m, countUnits(xs), [['Resolution', once(xs.map((y) => `${y.resX} × ${y.resY} (${outputText(y, findModel(y.ref.modelId))})`)).join('\n')], ['Light output', `${x.lumens.toLocaleString()} lm`], ['Used on', once(xs.map((y) => y.name)).join(', ')]]); });
      const byLens = [...new Set(prj.map((x) => x.lensName))].map((l) => { const xs = prj.filter((x) => x.lensName === l), L = xs[0].limits; return card('Lens', l || '–', countUnits(xs), [['Throw ratio used', once(xs.map((x) => `${xs.length > 12 ? '' : `${x.name} · `}${x.throwRatio.toFixed(2)}:1`)).join('\n')], ['Throw ratio range', `${L.throwMin} – ${L.throwMax}:1`], ['Lens shift V', `${L.shiftVMin} to ${L.shiftVMax} %`], ['Lens shift H', `${L.shiftHMin} to ${L.shiftHMax} %`], ...(xs.length > 12 ? [['Used on', once(xs.map((y) => y.name)).join(', ')] as [string, string]] : [])]); });
      add(id, `<div class="cards">${[...byModel, ...byLens].join('')}</div><p class="note">Specifications as entered in the project, from the manufacturers' public data.</p>`);
    } else if (id === 'positioning') {
      const lit = litPoints(true), box = vp.sceneBox(), pts: Vec3[] = lit.length ? lit : prj.map((x) => x.position); // close in on the projectors and what they light, not on the whole model
      if (!pts.length && !box.isEmpty()) pts.push(box.min.toArray() as Vec3, box.max.toArray() as Vec3);
      const [pw, ph] = BESIDE, pf = pts.length ? planFrame(pts, pw, ph, 1.2) : null;
      const put: [number, number, number][] = []; // names already on the plan: one that would run into another is left out, the table has them all
      const free = (x: number, y: number, w: number) => { const ok = put.every(([a, b, c]) => Math.abs(a - x) > (w + c) / 2 || Math.abs(b - y) > 28); if (ok) put.push([x, y, w]); return ok; };
      const rows = groups.flatMap((g) => [...new Set(g.map((x) => x.throwRatio.toFixed(2)))].map((t) => g.filter((x) => x.throwRatio.toFixed(2) === t)));
      const svg = pf ? groups.map((g) => {
        const x = g[0], c = lensCol(x), [lx, ly] = pf.xy(x.position), t = f(x).point, [tx, ty] = t ? pf.xy(t) : [lx, ly];
        const dx = lx - tx, dy = t ? ly - ty : 1, len = Math.hypot(dx, dy) || 1, wide = 14 * gName(g).length;
        const ox = Math.min(pw - wide / 2 - 8, Math.max(wide / 2 + 8, lx + (dx / len) * 34)), oy = Math.min(ph - 12, Math.max(60, ly + (dy / len) * 34 + 8));
        return { line: `<line x1="${lx}" y1="${ly}" x2="${tx}" y2="${ty}" stroke="${c}" stroke-width="3"/>${t ? `<circle cx="${tx}" cy="${ty}" r="8" fill="none" stroke="${c}" stroke-width="3"/>` : ''}<circle cx="${lx}" cy="${ly}" r="12" fill="${c}"/>`,
          name: wide < pw / 3 && free(ox, oy, wide) ? `<text x="${ox}" y="${oy}" text-anchor="middle" class="pl">${esc(gName(g))}</text>` : '' };
      }) : [];
      const legend = (byLensOnly ? lensNames : lensKeys).map((k, i) => `<div><i class="dot" style="background:${LENS_COLS[i % LENS_COLS.length]}"></i>${esc(k || '–')}</div>`).join('');
      const few = rows.length <= 10, high = `Lens height ${range(prj.map((x) => x.position[1]), 1)} m above ground (Z). Positions come from the 3D model.`;
      add(id, split(pf ? `<div class="shot planbox"><img src="${shot({ name: 'Plan', mode: 'coverage', ...pf.view }, 'coverage', pw, ph)}" alt=""><svg viewBox="0 0 ${pw} ${ph}">${svg.map((x) => x.line).join('')}${svg.map((x) => x.name).join('')}</svg>
<div class="pkey"><span>● lens position</span><span>○ image centre</span></div></div>` : '', ...(few ? [`<h4>Projector schedule</h4><table class="sched"><tr><th>Projector</th><th class="n">Qty</th><th class="n">Throw</th><th class="n">TR</th></tr>
${rows.map((g) => `<tr><td class="acc">${esc(g[0].name)}</td><td class="n">${countUnits(g)}</td><td class="n">${n1(f(g[0]).distance)} m</td><td class="n">${g[0].throwRatio.toFixed(2)}</td></tr>`).join('')}</table>`]
        : [`<div class="kpis2">${kpi('Projectors', String(units))}${kpi('Positions', String(groups.length))}</div>`, `<div class="kpis2">${kpi('Throw distance', `${range(throws, 1)} m`, 'small')}${kpi('Lens height', `${range(prj.map((x) => x.position[1]), 1)} m`, 'small')}</div>`]),
        `<h4>Lenses</h4>${legend}`, `<p class="muted small">${few ? high : `${high} Every projector is in the schedule on the next page.`}</p>`));
      if (!few) {
        add(id, `<table class="sched list"><tr><th>Projector</th><th class="n">Qty</th><th>Lens</th><th class="n">Throw ratio</th><th class="n">Throw</th><th class="n">Image</th><th class="n">Lens height</th><th class="n">${nits ? 'Nits' : 'Lux'} at centre (est.)</th><th class="n">Pixel</th></tr>
${rows.map((g) => { const x = g[0], y = f(x), at = prj.indexOf(x); return `<tr><td><i class="dot" style="background:${lensCol(x)}"></i>${esc(x.name)}</td><td class="n">${countUnits(g)}</td><td>${esc(x.lensName)}</td><td class="n">${x.throwRatio.toFixed(2)}:1</td><td class="n">${n1(y.distance)} m</td><td class="n">${y.imageW ? `${n1(y.imageW)} × ${n1(y.imageH)} m` : '–'}</td><td class="n">${n1(x.position[1])} m</td><td class="n">${n1(centreLux[at], 0)}</td><td class="n">${n1(centrePix[at], 1)} mm</td></tr>`; }).join('')}</table>`);
        Object.assign(pages[pages.length - 1], { flow: true, label: 'Projector schedule' });
      }
    } else if (id === 'mounting') {
      add(id, split(full(pic().src), `<div class="kpis2">${kpi('Throw distance', `${range(throws, 1)} m`)}${kpi('Lens height', `${range(prj.map((x) => x.position[1]), 1)} m`)}</div>`,
        `<div class="kpis2">${kpi('Tilt', `${range(prj.map((x) => deg(x.tilt)), 1)}°`)}${kpi('Pan', `${range(prj.map((x) => deg(x.pan)), 1)}°`)}</div>`, chip('Proposed', 'prop')));
    } else if (id === 'coverage') {
      const w = prj.map((x) => f(x).imageW ?? NaN), bl = groups.length > 10 ? [`${groups.length} images, ${range(w, 1)} m wide, at ${range(throws, 1)} m.`] : groups.map((g) => { const x = f(g[0]); return `${gName(g)}: ${x.imageW ? `${n1(x.imageW)} × ${n1(x.imageH)} m image` : 'no surface hit'} at ${n1(x.distance)} m`; });
      if (fig) bl.push(`${fig.coveredPct.toFixed(0)}% of the ${faces} lit, ${fig.blendPct.toFixed(0)}% in a blend zone, ${fig.shadowPct.toFixed(0)}% in shadow.`);
      add(id, split(full(pic().src), points(bl), `<div class="muted small">${legendRow(p, 'coverage')}</div>`));
    } else if (id === 'illuminance' || id === 'contrast') {
      const con = id === 'contrast';
      if (con && !s.ambient) continue; // no ambient light set: nothing to compare with
      const A = s.ambient ?? 0, c = con ? luxes : centreLux.filter(Number.isFinite), avg = fig && (con ? ratio(fig.lux.avg, A) : `${shine!.avg.toFixed(0)} ${bu}`);
      const S = con ? inContrast(p).settings : s, [lo, hi] = rangeFor(S, 'brightness'), steps = s.steps || 8, unit = con ? ':1' : ` ${bu}`, fmt = (v: number) => (hi - lo >= 20 ? Math.round(v).toLocaleString() : (+v.toFixed(1)).toString());
      const mid = c.length ? c.reduce((a, b) => a + b, 0) / c.length : NaN, at = con ? contrastRatio(mid, A) : mid; // Classic: the steps one above the other, with a mark at the image centres
      const upright = classic ? `<div class="scale">${con ? '' : `<div class="band" style="background:${overCss()}"><span>&gt; ${fmt(hi)}${unit}</span></div>`}${Array.from({ length: steps }, (_, k) => steps - 1 - k).map((k) => `<div class="band" style="background:${bandCss(k, steps)}"><span>${k === steps - 1 && con ? '≥ ' : ''}${fmt(lo + ((hi - lo) * k) / steps)}${unit}</span></div>`).join('')}${Number.isFinite(mid) ? `<div class="mark" style="bottom:${(Math.min(1, Math.max(0, (at - lo) / Math.max(hi - lo, 1e-9))) * (con ? 100 : (100 * steps) / (steps + 1))).toFixed(1)}%"><span><b>${con ? ratio(mid, A) : `${range(c)} ${bu}`}</b> at image centres</span></div>` : ''}</div>` : '';
      add(id, split(full(pic().src), `<div class="kpis2">${avg ? kpi(walls ? 'Average of the main faces, estimate' : 'Average, estimate', avg) : ''}${con ? (Number.isFinite(onTarget) ? kpi('On-target contrast (estimate)', `${ratio(onTarget, A)} · ${contrastWord(contrastRatio(onTarget, A))}`) : '') : kpi(`On-target ${nits ? 'luminance' : 'illuminance'} (estimate)`, `${range(c)} ${bu}`)}</div>`,
        `${upright || scaleHtml(con ? inContrast(p) : p, 'brightness', fig, undefined, all)}${con ? `<p class="note">In ${A} lx ambient: under 3:1 washed out, 5:1 readable, 10:1 strong. On target: at the image centres.${uncounted}</p>` : `<p class="note">On target: at the image centres. Same steps as the 3D view.${uncounted}</p>`}`));
    } else if (id === 'uniformity') {
      const bl = fig ? [`Average ${shine!.avg.toFixed(0)} ${bu}, from ${shine!.min.toFixed(0)} to ${shine!.max.toFixed(0)} ${bu} across the ${walls ? faces : 'lit surfaces'}.`,
        `Uniformity (min ÷ average) ${(fig.lux.min / Math.max(fig.lux.avg, 1e-9)).toFixed(2)}.`,
        `${fig.blendPct.toFixed(0)}% of the ${walls ? faces : 'lit area'} is in a blend zone, where the light adds up until edge blending evens it out.`] : [];
      const centres = groups.map((g) => centreLux[prj.indexOf(g[0])] * g.length);
      bl.push(...(groups.length > 6 ? [`${range(centres)} ${bu} at the image centres of ${groups.length} positions.`] : groups.map((g, i) => `${gName(g)}: ${n1(centres[i], 0)} ${bu} at the image centre.`)));
      bl.push(`The simulation uses the rated lumens × ${s.efficiency} optical efficiency. ${GAIN_NOTE} ${s.ambient ? `Lux and nits are projector light only; contrast is worked out against ${s.ambient} lx of ambient light.` : 'No ambient light (a dark site).'}`);
      add(id, split(full(pic().src), points(bl)));
    } else if (id === 'pixels') {
      const sharp = fig && sharpSpan(fig.lit), top = Math.max(1e-9, ...centrePix.filter(Number.isFinite));
      const bars = groups.slice(0, 6).map((g) => { const v = centrePix[prj.indexOf(g[0])]; return `<div class="hb"><span class="hl">${esc(gName(g))}</span><span class="hbar" style="width:${Number.isFinite(v) ? (70 * v) / top : 0}%;background:${lensCol(g[0])}"></span><span>${n1(v, 2)}</span></div>`; }).join('');
      add(id, split(full(pic().src), `<div class="kpis2">${kpi('Pixel size at image centres', `${range(centrePix, 1)} mm`)}${fig ? kpi(walls ? 'Across the main faces' : 'Across the lit surfaces', `${range([fig.pixelMm.min, fig.pixelMm.max], 1)} mm`) : ''}
${kpi('Pixel density', `${range(centrePix.map((v) => 1000 / v), 0)} px/m`)}${kpi('Pixel stretch, long side ÷ short side', centreStretch)}${sharp ? kpi('Average sharpness (estimate)', `${(100 * sharp.avg).toFixed(0)} %`) : ''}</div>`, `<h4>Pixel size at each image centre, mm</h4><div class="bars">${bars}</div><p class="note">${groups.length > 6 ? `The first 6 of ${groups.length} positions. ` : ''}Stacked projectors add brightness, not resolution.</p>`));
    } else if (id === 'glass') {
      if (glassIn(p).length) add(id, await (await import('./glass')).glassPage(p, ...ROOM, false, (v, mode, w, h) => shot(v, mode, w, h)));
    } else if (id === 'views') {
      const vs: View[] = [...std.filter((_, i) => !edit.hide?.includes(STD_VIEWS[i][0])), ...p.views.filter((v) => !edit.hide?.includes(v.id))];
      for (const html of grid(vs, 6, (v, w, h) => { const src = shot(whole(v, w / h), v.mode, w, h); return { src, alt: v.name, text: `<h5>${esc(v.name)}</h5><div class="muted">${legendRow(p, v.mode)}</div><p>${light.get(src)}</p>` }; })) add(id, html);
    } else if (id === 'audience') {
      const x = pic(...ACROSS), small = light.get(x.src), cap = edit.picture?.caption?.trim() || x.name, sub = x.key + (small ?? '');
      add(id, `<div class="hero"><img src="${x.src}" alt=""><div class="hb2">${heroHead(edit.title?.trim() || 'Audience perspective')}<b>${esc(cap)}</b>${sub ? `<div class="muted small">${sub}</div>` : ''}</div></div>`, true);
    } else if (id === 'summary') {
      const rows: [string, string, string][] = [
        ['Projectors', `${units} × ${models.join(', ')}`, 'prop'], ['Light output', `${range(prj.map((x) => x.lumens))} lm each, ${totalLm.toLocaleString()} lm total`, 'prop'],
        ['Resolution', [...new Set(prj.map((x) => `${x.resX} × ${x.resY}`))].join(', '), 'prop'], ['Lenses', lensList.join('; '), 'prop'],
        ['Throw distance', `${range(throws, 1)} m`, 'sim'], [`On-target ${nits ? 'luminance' : 'illuminance'}`, `${range(centreLux)} ${bu} (estimate)`, 'sim'],
        ...(s.ambient && Number.isFinite(onTarget) ? [[`Contrast in ${s.ambient} lx ambient`, `${ratio(onTarget, s.ambient)}, ${contrastWord(contrastRatio(onTarget, s.ambient))} (estimate)`, 'sim'] as [string, string, string]] : []),
        ['Pixel size on surface', `${range(centrePix, 1)} mm, stretch ${centreStretch}`, 'sim'], ['Projector positions', 'From the 3D model, not surveyed', 'conf']];
      const st: Record<string, string> = { prop: 'Proposed', sim: 'Simulated', conf: 'To confirm', meas: 'Measured' };
      add(id, `<div class="two wide"><table class="sched sum"><tr><th>Parameter</th><th>Value</th><th>Status</th></tr>${rows.map(([a, b, k]) => `<tr><td>${a}</td><td><b>${esc(b)}</b></td><td class="st ${k}">${st[k]}</td></tr>`).join('')}</table>
<div><h4>Status key</h4>${chip('Simulated')}<p class="muted small">Result from the projection simulation</p>${chip('Proposed', 'prop')}<p class="muted small">Design intent, not yet confirmed</p>${chip('Measured', 'meas')}<p class="muted small">Verified on site</p>${chip('To confirm', 'conf')}<p class="muted small">Needs site or client information</p></div></div>`);
    } else if (id === 'conclusion') {
      const out = prj.filter((x) => x.throwRatio < x.limits.throwMin - 1e-6 || x.throwRatio > x.limits.throwMax + 1e-6);
      const auto = [`${units} projector${units === 1 ? '' : 's'} (${models.join(', ')}) light ${fig ? `${fig.coveredPct.toFixed(0)}%` : 'the'} of the ${faces}.`,
        out.length ? `${out.length} lens${out.length === 1 ? ' is' : 'es are'} outside the zoom range: ${out.map((x) => x.name).join(', ')}.` : 'All lenses are within their zoom range.',
        `On-target ${nits ? 'luminance' : 'illuminance'} ${range(centreLux)} ${bu} (estimate)${fig ? `, ${fig.shadowPct.toFixed(0)}% of the ${walls ? faces : 'surface'} in shadow` : ''}.`,
        ...(s.ambient && Number.isFinite(onTarget) ? [`Contrast in ${s.ambient} lx of ambient light ${ratio(onTarget, s.ambient)}: ${contrastWord(contrastRatio(onTarget, s.ambient))} (estimate).`] : []),
        `Pixel size ${range(centrePix, 1)} mm at the image centres.`];
      add(id, `<div class="two lined"><div><h4>Assessment</h4>${bullets(lines(raw('assessment')).length ? lines(raw('assessment')) : auto)}<h4>Disclaimer</h4><p class="muted small">${esc(raw('disclaimer'))}</p></div>
<div><h4>Outstanding requirements</h4>${bullets(lines(raw('outstanding')))}</div></div>`);
    } else if (id === 'thanks') {
      add(id, `<div class="thanks">${logo}<div class="mid">${classic ? '<i class="bar"></i>' : ''}<h1>${esc(edit.title?.trim() || 'Thank you')}</h1><p class="sub">${esc(title)} · ${esc(kicker)}</p>${raw('location') ? `<p class="sub">${esc(raw('location'))}</p>` : ''}<div class="kick">${esc(raw('preparedBy'))}</div></div></div>`, true);
    }
    for (const pg of pages.slice(from)) { pg.label = (pg.flow ? '' : edit.title?.trim()) || pg.label; pg.note = edit.note?.trim(); if (edit.picture?.asset && pg.sim === 'pictures') pg.sim = undefined; } // their own picture is not simulated
  }
  const api = createAppApi(app);
  const extra = reportSections.value.map((sec) => { try { return sec.render(api); } catch { return ''; } }).join('');
  const ti = pages.findIndex((x) => x.id === 'thanks');
  if (extra && !only) pages.splice(ti < 0 ? pages.length : ti, 0, { of: '', id: 'extra', label: 'Notes', html: extra });

  const { disclaimer, DISCLAIMER_CSS } = await import('./disclaimer');
  const cell = (name: string, value: string, long = '') => (value ? `<div class="${long}"><small>${name}</small><b>${esc(value)}</b></div>` : '');
  const foot = `<footer>${esc([title, kicker, rev].filter(Boolean).join('  ·  '))}</footer>`;
  const body = pages.map((pg, i) => {
    const small = disclaimer(i || only ? pg.sim : 'general'); // the general one is on the first page, also when that is not the cover
    if (classic) {
      const note = pg.note ? `<p class="pnote">${esc(pg.note)}</p>` : '', top = pg.bare ? '' : `${logo}<div class="top${logo ? ' by-logo' : ''}"><div><div class="kick"><span class="pno2"></span> · ${esc(pg.label)}</div><h2>${esc(pg.label)}</h2></div>${note}</div>`;
      return `<section data-page="${pg.of}" class="pg${pg.bare ? ' bare' : ''}">${top}<div class="body${pg.flow ? ' flow' : ''}">${pg.html.replace(HEAD, '')}</div>${small}${pg.bare ? '' : `${foot}<b class="num pno">${i + 1}</b>`}</section>`;
    }
    const head = `<div class="head"><h2>${esc(pg.label)}</h2>${pg.note ? `<p class="pnote">${esc(pg.note)}</p>` : ''}</div>`;
    const block = `<header>${logo && !(pg.bare && pg.html.includes(logo)) ? `<div>${logo}</div>` : ''}${cell('Project', title, 'long first')}${cell('Sheet', pg.label, 'long')}${cell('Client', raw('client'), 'long')}${cell('Location', raw('location'), 'long')}${cell('Document', raw('docNo'))}${cell('Revision', rev)}${cell('Date', date)}<div><small>Page</small><b><span class="pno">${i + 1}</span> of <span class="pall">${pages.length}</span></b></div></header>`;
    return `<section data-page="${pg.of}" class="pg${pg.bare ? ' bare' : ''}"><div class="body${pg.flow ? ' flow' : ''}">${pg.bare ? pg.html : pg.html.includes(HEAD) ? pg.html.replace(HEAD, () => head) : `<div class="plain">${head}<div class="rest">${pg.html}</div></div>`}</div>${small ? `<footer>${small}</footer>` : ''}${block}</section>`;
  }).join('\n');
  return `<!doctype html><html><head>${GUARD}<title>${esc(title)} · ${esc(kicker)}</title><style>${presentationCss(classic, dark)}${DISCLAIMER_CSS}</style></head><body>${PRINT}
${body}</body></html>`;
}

// What each page says at the bottom, when it shows something simulated.
const SIMULATED: Partial<Record<PresPage | 'extra', Simulated>> = { cover: 'general', overview: 'pictures', system: 'pictures', positioning: 'place', mounting: 'place', coverage: 'place', illuminance: 'light', contrast: 'contrast', uniformity: 'light',
  pixels: 'pixels', glass: 'light', views: 'pictures', audience: 'pictures', summary: 'figures', conclusion: 'figures' };

export const reportDate = () => new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
