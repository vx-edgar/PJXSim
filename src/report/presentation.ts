// Client presentation report: dark 16:9 pages, one idea per page, printed to PDF from its tab like the technical report.
// Which pages and the editable text come from project.report (src/report/design.ts).
import { sharpSpan } from '../analysis/stats';
import { takesLight } from '../model/structures';
import { app } from '../ui/app-parts';
import { computeStats } from '../ui/StatsPanel';
import { reportSections, createAppApi } from '../sprinkles/host';
import { contrastRatio, contrastWord } from '../model/photometry';
import { resolveScene } from '../model/scene';
import { countUnits, totalLumens } from '../model/stack';
import { bandCss } from '../analysis/shader';
import { histogramSvg } from '../analysis/histogram';
import { projectorFacts } from './facts';
import { esc, GUARD, PRINT, MODE_NAME, standardViews, legendLine, fitAutoRanges, inLight, inContrast, ratio, photographer, GAIN_NOTE } from './report';
import { rangeFor } from '../core/view-prefs';
import { valueOf } from '../ui/Legend';
import { PAGE_PARTS, PICTURE_MODES, STANDARD, STD_VIEWS, tableRows, textPages, type Piece } from './pages';
import { resolveDesign, textOf, lines, stacks, planFrame, scaleSteps, scaleAt, range, PRES_PAGES, type PresPage, type TextKey } from './design';
import { loadDefaultDesign } from './design-store';
import type { Simulated } from './disclaimer';
import type { Step } from '../core/platform';
import { logoHtml } from './logo';
import { projectTitle } from '../model/options';
import type { CustomPage, PageEdit, PagePicture, Projector, SavedView, ShotUnit, Vec3 } from '../model/types';

const W = 1600, H = 900;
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
function standardPicture(id: PresPage, p: { views: SavedView[]; defaultViewId?: string }, [persp, , front, side]: View[]): View {
  if (id === 'cover') return p.views.find((v) => v.id === p.defaultViewId) ?? persp;
  if (id === 'audience') return p.views.find((v) => v.kind === 'seat') ?? p.views[0] ?? persp;
  return id === 'overview' ? { ...front, mode: 'coverage' } : id === 'uniformity' ? front : id === 'mounting' ? side : persp;
}
// The view and colours of a picture: on a page of the person's own, or on standard page `id`.
export function pictureView(v: PagePicture, p: { views: SavedView[]; defaultViewId?: string }, std: View[], id?: PresPage) {
  const view = !v.view && id ? standardPicture(id, p, std) : pageView(p, v.view, std), fixed = id && PAGE_PARTS[id].picture;
  return { view, ...pageMode(view, fixed && fixed !== true ? fixed : v.mode) };
}
export function isoView(vp: typeof app.vp): View { const was = vp.currentView(), wv = vp.view.value; vp.setView('iso'); const v = vp.currentView()!; if (was) vp.applyView(was); else vp.setView(wv); return { name: 'Isometric', mode: 'coverage', ...v }; }

// only: just this page, ticked or not (Preview page).
export async function presentationHtml(only?: string, step: Step = async () => {}): Promise<string> {
  const p = inLight(app.store.project.value), s = p.settings, vp = app.vp, nits = s.brightnessUnit === 'nits', bu = nits ? 'nits' : 'lx';
  const d = resolveDesign(p.report, loadDefaultDesign());
  const logo = await logoHtml(p, d.logo, true);
  const raw = (k: TextKey) => textOf(d, k);
  const title = raw('title') || projectTitle(p), kicker = raw('kicker'), rev = raw('revision');
  const date = raw('date') || reportDate(); // the day the report is made, unless a date is typed
  const prj = app.actions.activeProjectors();
  const facts = new Map(prj.map((x) => [x.id, projectorFacts(x, vp.probe, s.efficiency)]));
  const f = (x: Projector) => facts.get(x.id)!;
  const shown = resolveScene(p).surfaces.filter((x) => x.visible && takesLight(x)); // not truss, scaffold or surfaces set to take no light
  const all = (await computeStats(shown.map((x) => x.id)))?.stats, shine = nits ? all?.nits : all?.lux;
  fitAutoRanges(p, all);

  // views: the standard set (3D, plan, elevation, 3D brightness) plus every saved view
  const std = standardViews(), persp = std[0], front = std[2];
  const cache = new Map<string, string>(), light = new Map<string, string>(), shoot = await photographer(shown.map((x) => x.id), s); // light: small print per picture
  const shot = (v: View, mode = v.mode, w = W, h = H, unit: ShotUnit = mode === 'pixels' ? s.pixelUnit : s.brightnessUnit) => {
    const k = JSON.stringify([v, mode, w, h, unit]);
    if (!cache.has(k)) { const x = shoot({ ...v, mode }, w, h, unit); cache.set(k, x.img); light.set(x.img, x.light); }
    return cache.get(k)!;
  };
  const side = isoView(vp), four = [persp, std[1], front, side];

  const groups = stacks(prj);
  const gName = (g: Projector[]) => `${g[0].name}${countUnits(g) > 1 ? ` ×${countUnits(g)}` : ''}`;
  const lensKeys = [...new Set(prj.map((x) => `${x.lensName} · TR ${x.throwRatio.toFixed(2)}`))];
  const lensCol = (x: Projector) => LENS_COLS[lensKeys.indexOf(`${x.lensName} · TR ${x.throwRatio.toFixed(2)}`) % LENS_COLS.length];
  const models = [...new Set(prj.map((x) => `${x.brand} ${x.model}`.trim()))];
  const units = countUnits(prj); // a stack counts every projector in it
  const totalLm = prj.reduce((a, x) => a + totalLumens(x), 0);
  const throws = prj.map((x) => f(x).distance ?? NaN), centreLux = prj.map((x) => (f(x).lux == null ? NaN : (nits ? f(x).nits! : f(x).lux!))), centrePix = prj.map((x) => f(x).pixelMm ?? NaN), centreStretch = range(prj.map((x) => f(x).stretch ?? NaN), 1);
  const luxes = prj.map((x) => f(x).lux ?? NaN).filter(Number.isFinite), onTarget = luxes.length ? luxes.reduce((a, b) => a + b, 0) / luxes.length : NaN; // average lux at the image centres
  const chip = (t: string, k = 'sim') => `<span class="chip ${k}">${t}</span>`;
  const img = (src: string, cls = '') => `<div class="shot ${cls}"><img src="${src}" alt=""></div>`;
  const bullets = (xs: string[]) => `<ul>${xs.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
  const kpi = (label: string, value: string, cls = '') => `<div class="kpi ${cls}"><div class="lab">${label}</div><div class="val">${value}</div></div>`;

  const pages: { id: PresPage | 'extra'; label: string; html: string; bare?: boolean; note?: string; sim?: Simulated }[] = [];
  const add = (id: PresPage | 'extra', html: string, bare = false, label: string = PRES_PAGES.find((x) => x[0] === id)?.[1] ?? 'Notes') => pages.push({ id, label, html, bare, sim: SIMULATED[id] });

  // A picture of a page of the person's own, and the lines that go with it.
  const own = (v: PagePicture, w: number, h: number) => {
    const file = v.asset ? p.assets[v.asset] : undefined;
    if (file) return { src: esc(`data:${file.format};base64,${file.data}`), title: v.caption ?? '', small: '' };
    const { view, mode, unit } = pictureView(v, p, four), src = shot(view, mode, w, h, unit), name = PICTURE_MODES.find(([k]) => k === (v.mode ?? mode))![1];
    return { src, title: v.caption || view.name, small: [`${name} · ${v.mode === 'stretch' ? 'green 1 is square, yellow 1.5, red 2 or more (long side ÷ short side of a pixel)' : v.mode === 'sharp' ? 'green 100 % is in focus, yellow half, red 0 %: one-pixel detail is gone' : mode === 'brightness' || mode === 'pixels' ? scaleLine(mode, unit) : legendLine(mode)}`, light.get(src)].filter(Boolean).join('<br>') };
  };
  const scaleLine = (mode: 'brightness' | 'pixels', unit?: ShotUnit) => { const S = unit === 'contrast' ? inContrast(p).settings : s, [lo, hi] = rangeFor(S, mode); return `blue ${+lo.toFixed(1)} to red ${+hi.toFixed(1)}${unit === 'contrast' ? ' :1' : ` ${mode === 'pixels' ? s.pixelUnit : bu}`}`; };
  const words = (ps: Piece[]) => ps.map((x) => (x.bullet ? `<p class="li">${esc(x.text)}</p>` : `<p>${esc(x.text)}</p>`)).join('');
  const drawOwn = ({ kind, title, pictures, text }: CustomPage) => {
    const label = title.trim() || 'Page', put = (html: string, bare = false) => add('extra', html, bare, label);
    const note = (x: ReturnType<typeof own>) => `${x.title ? `<b>${esc(x.title)}</b>` : ''}${x.small ? `<p class="muted small">${x.small}</p>` : ''}`;
    if (kind === 'picture') { const x = own(pictures[0] ?? {}, 1920, 822); put(`<div class="hero own"><img src="${x.src}" alt=""><div class="hb2"><div class="kick">{{n}} · ${esc(label)}</div>${note(x)}</div></div>`, true); }
    else if (kind === 'mixed') { const x = own(pictures[0] ?? {}, W, H); textPages(text, 900, 48).forEach((ps) => put(`<div class="two wide"><div>${img(x.src, 'mid')}<div class="cap">${note(x)}</div></div><div class="words">${words(ps)}</div></div>`)); }
    else if (kind === 'two') put(`<div class="two own">${pictures.slice(0, 2).map((v) => { const x = own(v, 1200, 860); return `<figure><div class="shot tall"><img src="${x.src}" alt=""></div><figcaption class="cap">${note(x)}</figcaption></figure>`; }).join('')}</div>`);
    else if (kind === 'four') { const xs = pictures.slice(0, 4).map((v) => own(v, W, H)); put(`<div class="vgrid"><div class="g4">${xs.map((x, j) => `<figure><b class="acc">${j + 1}</b>${img(x.src, 'v')}</figure>`).join('')}</div><div class="vlist">${xs.map((x, j) => `<div><span class="acc">${j + 1}</span> ${note(x)}</div>`).join('')}</div></div>`); }
    else if (kind === 'table') { const [head, ...rows] = tableRows(text), num = (c: string) => (/^[-+]?[\d.,]+\s?(%|°|m|mm|lx|lux|nits|lm|kg|W|kW)?$/.test(c) ? ' class="n"' : ''); if (head) for (let i = 0; i < Math.max(1, rows.length); i += 13) put(`<table class="grid sum"><tr>${head.map((c, j) => `<th${num(rows[0]?.[j] ?? '')}>${esc(c)}</th>`).join('')}</tr>${rows.slice(i, i + 13).map((r) => `<tr>${r.map((c) => `<td${num(c)}>${esc(c)}</td>`).join('')}</tr>`).join('')}</table>`); }
    else textPages(text, 2400, 80).forEach((ps) => put(`<div class="words${text.length > 900 ? ' cols' : ' large'}">${words(ps)}</div>`));
  };

  const wanted = d.pages.filter((x) => (only ? x.id === only : x.on)) as { id: PresPage; own?: CustomPage; edit?: PageEdit }[];
  for (const [n, { id, own: mine, edit = {} }] of wanted.entries()) {
    await step((n + 1) / (wanted.length + 1)); // the figures were the first step
    if (mine) { const n = pages.length; drawOwn(mine); if (!['text', 'table'].includes(mine.kind) && mine.pictures.some((x) => !x.asset)) for (const pg of pages.slice(n)) pg.sim = 'pictures'; continue; }
    const pic = (w = W, h = H) => { // the page's picture, as standard or as chosen in its editor
      const v = edit.picture ?? {}, file = v.asset ? p.assets[v.asset] : undefined;
      if (file) return { src: esc(`data:${file.format};base64,${file.data}`), name: '' };
      const { view, mode, unit } = pictureView(v, p, four, id);
      return { src: shot(view, mode, w, h, unit), name: `${view.name} · ${MODE_NAME[mode]}` };
    };
    const points = (auto: string[]) => bullets(edit.points?.trim() ? lines(edit.points) : auto), from = pages.length;
    if (id === 'cover') {
      add(id, `<div class="cover"><div class="cl">${logo}
<div class="kick">${esc(kicker)}</div><h1>${esc(title)}</h1>${raw('location') ? `<p class="sub">${esc(raw('location'))}</p>` : ''}${raw('client') ? `<p class="sub">Prepared for ${esc(raw('client'))}</p>` : ''}
${chip('Simulation study', 'prop')}<p class="meta">${[raw('docNo'), rev, date, raw('preparedBy') && `Prepared by ${raw('preparedBy')}`].filter(Boolean).map(esc).join(' · ')}</p></div>
<div class="cr"><img src="${pic().src}" alt=""></div></div>`, true);
    } else if (id === 'overview') {
      const names = shown.map((x) => x.name);
      const auto = `Video projection onto ${names.slice(0, 4).join(', ')}${names.length > 4 ? ` and ${names.length - 4} more surfaces` : ''}. ${units} projector${units === 1 ? '' : 's'} ${units === 1 ? 'covers' : 'cover'} the target surfaces.`;
      add(id, `<div class="two"><div><p class="lead">${esc(raw('overview') || auto)}</p><h4>Projection objectives</h4>${bullets(lines(raw('objectives')))}<h4>Scope of study</h4><p class="muted">${esc(raw('scope'))}</p></div>${img(pic().src)}</div>`);
    } else if (id === 'system') {
      const res = [...new Set(prj.map((x) => `${x.resX} × ${x.resY}`))];
      const conf = lensKeys.map((k) => `${countUnits(prj.filter((x) => `${x.lensName} · TR ${x.throwRatio.toFixed(2)}` === k))} × ${k.replace(' · TR ', ' at ')}`);
      add(id, `<div class="kpis4">${kpi('Projectors', String(units), 'acc')}${kpi('Model', esc(models.join(', ') || '–'), 'small')}${kpi('Total output', `${totalLm.toLocaleString()} lm`)}${kpi('Resolution', esc(res.join(', ') || '–'))}</div>
<div class="two wide">${img(pic().src, 'mid')}<div><h4>Configuration</h4><dl>${conf.map((c) => `<dt>Lens</dt><dd>${esc(c)}</dd>`).join('')}
<dt>Output</dt><dd>${esc(range(prj.map((x) => x.lumens)))} lm per projector (rated)</dd><dt>Throw distance</dt><dd>${range(throws, 1)} m</dd></dl>${chip('Proposed', 'prop')}</div></div>`);
    } else if (id === 'equipment') {
      const card = (kind: string, name: string, qty: number, rows: [string, string][]) => `<div class="card"><div class="lab">${kind}</div><div class="ch"><b>${esc(name)}</b><span class="acc">× ${qty}</span></div><table>${rows.map(([a, b]) => `<tr><th>${a}</th><td>${b.split('\n').map((l) => `<span>${esc(l)}</span>`).join(' ')}</td></tr>`).join('')}</table></div>`;
      const byModel = models.map((m) => { const xs = prj.filter((x) => `${x.brand} ${x.model}`.trim() === m), x = xs[0]; return card('Projector', m, countUnits(xs), [['Resolution', `${x.resX} × ${x.resY}`], ['Light output', `${x.lumens.toLocaleString()} lm`], ['Used on', xs.map((y) => y.name).join(', ')]]); });
      const byLens = [...new Set(prj.map((x) => x.lensName))].map((l) => { const xs = prj.filter((x) => x.lensName === l), L = xs[0].limits; return card('Lens', l || '–', countUnits(xs), [['Throw ratio used', xs.map((x) => `${x.name} · ${x.throwRatio.toFixed(2)}:1`).join('\n')], ['Throw ratio range', `${L.throwMin} – ${L.throwMax}:1`], ['Lens shift V', `${L.shiftVMin} to ${L.shiftVMax} %`], ['Lens shift H', `${L.shiftHMin} to ${L.shiftHMax} %`], ['Used on', xs.map((y) => y.name).join(', ')]]); });
      add(id, `<div class="cards">${[...byModel, ...byLens].join('')}</div><p class="note">Specifications as entered in the project, from the manufacturers' public data.</p>`);
    } else if (id === 'positioning') {
      const box = vp.sceneBox(), pts: Vec3[] = prj.map((x) => x.position);
      if (!box.isEmpty()) pts.push(box.min.toArray() as Vec3, box.max.toArray() as Vec3);
      const pw = 1500, ph = 980;
      const pf = pts.length ? planFrame(pts, pw, ph) : null;
      const svg = pf ? groups.map((g) => {
        const x = g[0], c = lensCol(x), [lx, ly] = pf.xy(x.position), t = f(x).point, [tx, ty] = t ? pf.xy(t) : [lx, ly];
        const dx = lx - tx, dy = ly - ty, len = Math.hypot(dx, dy) || 1, ox = lx + (dx / len) * 34, oy = ly + (dy / len) * 34 + 8;
        return `<line x1="${lx}" y1="${ly}" x2="${tx}" y2="${ty}" stroke="${c}" stroke-width="3"/>${t ? `<circle cx="${tx}" cy="${ty}" r="8" fill="none" stroke="${c}" stroke-width="3"/>` : ''}<circle cx="${lx}" cy="${ly}" r="12" fill="${c}"/>
<text x="${ox}" y="${oy}" text-anchor="middle" class="pl">${esc(gName(g))}</text><text x="${ox}" y="${oy + 26}" text-anchor="middle" class="pl2">throw ${n1(f(x).distance)} m</text>`;
      }).join('') : '';
      const legend = lensKeys.map((k, i) => `<span><i style="background:${LENS_COLS[i % LENS_COLS.length]}"></i>${esc(k)}</span>`).join('');
      add(id, `<div class="two plan">${pf ? `<div class="shot planbox"><img src="${shot({ name: 'Plan', mode: 'coverage', ...pf.view }, 'coverage', pw, ph)}" alt=""><svg viewBox="0 0 ${pw} ${ph}">${svg}</svg>
<div class="pkey"><span>● lens position</span><span>○ image centre</span><span>label = name and throw distance</span></div><div class="lkey">${legend}</div></div>` : ''}
<div><h4>Projector schedule</h4><table class="grid"><tr><th>Projector</th><th class="n">Qty</th><th class="n">Throw</th><th class="n">TR</th></tr>
${groups.flatMap((g) => [...new Set(g.map((x) => x.throwRatio.toFixed(2)))].map((t) => g.filter((x) => x.throwRatio.toFixed(2) === t))).map((g) => `<tr><td class="acc">${esc(g[0].name)}</td><td class="n">${countUnits(g)}</td><td class="n">${n1(f(g[0]).distance)} m</td><td class="n">${g[0].throwRatio.toFixed(2)}</td></tr>`).join('')}</table>
<p class="muted small">Lens height ${range(prj.map((x) => x.position[1]), 1)} m above ground (Z). Positions come from the 3D model.</p>${chip('Simulated')}</div></div>`);
    } else if (id === 'mounting') {
      add(id, `<div class="two wide">${img(pic().src, 'mid')}<div>${kpi('Throw distance', `${range(throws, 1)} m`)}${kpi('Lens height', `${range(prj.map((x) => x.position[1]), 1)} m`)}
${kpi('Tilt', `${range(prj.map((x) => deg(x.tilt)), 1)}°`)}${kpi('Pan', `${range(prj.map((x) => deg(x.pan)), 1)}°`)}${chip('Proposed', 'prop')}</div></div>`);
    } else if (id === 'coverage') {
      const bl = groups.map((g) => { const x = f(g[0]); return `${gName(g)}: ${x.imageW ? `${n1(x.imageW)} × ${n1(x.imageH)} m image` : 'no surface hit'} at ${n1(x.distance)} m`; });
      if (all) bl.push(`${all.coveredPct.toFixed(0)}% of the target surfaces lit, ${all.blendPct.toFixed(0)}% in a blend zone, ${all.shadowPct.toFixed(0)}% in shadow.`);
      add(id, `<div class="two wide">${img(pic().src, 'mid')}<div><h4>Coverage</h4>${points(bl)}<p class="muted small">${legendLine('coverage')}</p>${chip('Simulated')}</div></div>`);
    } else if (id === 'illuminance' || id === 'contrast') {
      const con = id === 'contrast';
      if (con && !s.ambient) continue; // no ambient light set: nothing to compare with
      const S = con ? inContrast(p).settings : s, A = s.ambient ?? 0;
      const [lo, hi] = rangeFor(S, 'brightness');
      const su = con ? ':1' : ` ${bu}`; // the map's own unit
      const steps = s.steps || 8, fmt = (v: number) => (hi - lo >= 20 ? Math.round(v).toLocaleString() : (+v.toFixed(1)).toString());
      const c = con ? luxes : centreLux.filter(Number.isFinite), mid = c.length ? c.reduce((a, b) => a + b, 0) / c.length : NaN;
      const bands = scaleSteps(lo, hi, steps).map((b) => `<div class="band" style="background:${bandCss(b.i, steps)}"><span>${b.i === steps - 1 ? '≥ ' : ''}${fmt(b.from)}${su}</span></div>`).join('');
      const mark = Number.isFinite(mid) ? `<div class="mark" style="bottom:${(scaleAt(con ? Math.min(contrastRatio(mid, A), hi) : mid, lo, hi) * 100).toFixed(1)}%"><b>${con ? ratio(mid, A) : `${range(c)} ${bu}`}</b> at image centres</div>` : '';
      add(id, `<div class="two wide">${img(pic().src, 'mid')}<div><div class="row"><h4>Colour scale</h4>${chip('Simulated')}</div>
<div class="scale">${bands}${mark}</div><p class="muted small">${con ? `In ${A} lx ambient · under 3:1 washed out, 5:1 readable, 10:1 strong` : `${nits ? 'Luminance' : 'Illuminance'} · ${steps} steps · same bands as the 3D view`}</p>${all?.lit.length ? `<div class="hist">${histogramSvg(all.lit.map((x) => ({ v: valueOf(S, 'brightness', x), area: x.area })), lo, hi)}</div><div class="hist-ticks"><span>${fmt(lo)}${con ? su : ''}</span><span>${fmt(hi)}${su}</span></div><p class="muted small">Histogram: share of the lit surface at each value</p>` : ''}${con ? `<div class="kpirow">${Number.isFinite(mid) ? kpi('On-target contrast (estimate)', `${ratio(mid, A)} · ${contrastWord(contrastRatio(mid, A))}`) : ''}</div>` : kpi(`On-target ${nits ? 'luminance' : 'illuminance'} (estimate)`, `${range(c)} ${bu}`)}</div></div>`);
    } else if (id === 'uniformity') {
      const bl = all ? [`Average ${shine!.avg.toFixed(0)} ${bu}, from ${shine!.min.toFixed(0)} to ${shine!.max.toFixed(0)} ${bu} across the lit surfaces.`,
        `Uniformity (min ÷ average) ${(all.lux.min / Math.max(all.lux.avg, 1e-9)).toFixed(2)}.`,
        `${all.blendPct.toFixed(0)}% of the lit area is in a blend zone, where the light adds up until edge blending evens it out.`] : [];
      bl.push(...groups.map((g) => `${gName(g)}: ${n1(centreLux[prj.indexOf(g[0])] * g.length, 0)} ${bu} at the image centre.`));
      bl.push(`The simulation uses the rated lumens × ${s.efficiency} optical efficiency. ${GAIN_NOTE} ${s.ambient ? `Lux and nits are projector light only; contrast is worked out against ${s.ambient} lx of ambient light.` : 'No ambient light (a dark site).'}`);
      add(id, `<div class="two wide">${img(pic().src, 'mid')}<div><h4>Key observations</h4>${points(bl)}<p class="muted small">Simulated values only. Not on-site measurements.</p></div></div>`);
    } else if (id === 'pixels') {
      const sharp = all && sharpSpan(all.lit), top = Math.max(1e-9, ...centrePix.filter(Number.isFinite));
      const bars = groups.map((g) => { const v = centrePix[prj.indexOf(g[0])]; return `<div class="hb"><span class="hl">${esc(gName(g))}</span><span class="hbar" style="width:${Number.isFinite(v) ? (70 * v) / top : 0}%;background:${lensCol(g[0])}"></span><span>${n1(v, 2)}</span></div>`; }).join('');
      add(id, `<div class="two"><div>${kpi('Pixel size at image centres', `${range(centrePix, 1)} mm`)}${all ? kpi('Across the lit surfaces', `${range([all.pixelMm.min, all.pixelMm.max], 1)} mm`) : ''}
${kpi('Pixel density', `${range(centrePix.map((v) => 1000 / v), 0)} px/m`)}${kpi('Pixel stretch, long side ÷ short side', centreStretch)}${sharp ? kpi('Average sharpness, 100 % is in focus (estimate)', `${(100 * sharp.avg).toFixed(0)} %`) : ''}${chip('Simulated')}<p class="muted small">Stacked projectors add brightness, not resolution.</p></div>
<div><p class="muted small c">Pixel size on the surface at each image centre (mm)</p><div class="bars">${bars}</div></div></div>`);
    } else if (id === 'views') {
      const vs: View[] = [...std.filter((_, i) => !edit.hide?.includes(STD_VIEWS[i][0])), ...p.views.filter((v) => !edit.hide?.includes(v.id))];
      for (let i = 0; i < vs.length; i += 4) {
        const chunk = vs.slice(i, i + 4);
        add(id, `<div class="vgrid"><div class="g4">${chunk.map((v, j) => `<figure><b class="acc">${i + j + 1}</b>${img(shot(v), 'v')}</figure>`).join('')}</div>
<div class="vlist">${chunk.map((v, j) => `<div><h5><span class="acc">${i + j + 1}</span> ${esc(v.name)}</h5><p class="muted small">${MODE_NAME[v.mode]} · ${legendLine(v.mode)}</p><p class="small">${light.get(shot(v))}</p></div>`).join('')}</div></div>`);
      }
    } else if (id === 'audience') {
      const x = pic(1920, 1080), small = light.get(x.src), cap = edit.picture?.caption?.trim() || x.name;
      add(id, `<div class="hero"><img src="${x.src}" alt=""><div class="hb2"><div class="kick">{{n}} · ${esc(edit.title?.trim() || 'Audience perspective')}</div><div class="row"><b>${esc(cap)}</b>${small ? chip('Simulated') : ''}</div>${small ? `<p class="muted small">${small}</p>` : ''}</div></div>`, true);
    } else if (id === 'summary') {
      const rows: [string, string, string][] = [
        ['Projectors', `${units} × ${models.join(', ')}`, 'prop'], ['Light output', `${range(prj.map((x) => x.lumens))} lm each, ${totalLm.toLocaleString()} lm total`, 'prop'],
        ['Resolution', [...new Set(prj.map((x) => `${x.resX} × ${x.resY}`))].join(', '), 'prop'], ['Lenses', lensKeys.map((k) => `${countUnits(prj.filter((x) => `${x.lensName} · TR ${x.throwRatio.toFixed(2)}` === k))} × ${k.replace(' · TR ', ' at ')}`).join(', '), 'prop'],
        ['Throw distance', `${range(throws, 1)} m`, 'sim'], [`On-target ${nits ? 'luminance' : 'illuminance'}`, `${range(centreLux)} ${bu} (estimate)`, 'sim'],
        ...(s.ambient && Number.isFinite(onTarget) ? [[`Contrast in ${s.ambient} lx ambient`, `${ratio(onTarget, s.ambient)}, ${contrastWord(contrastRatio(onTarget, s.ambient))} (estimate)`, 'sim'] as [string, string, string]] : []),
        ['Pixel size on surface', `${range(centrePix, 1)} mm, stretch ${centreStretch}`, 'sim'], ['Projector positions', 'From the 3D model, not surveyed', 'conf']];
      const st: Record<string, string> = { prop: 'Proposed', sim: 'Simulated', conf: 'To confirm', meas: 'Measured' };
      add(id, `<div class="two wide"><table class="grid sum"><tr><th>Parameter</th><th>Value</th><th>Status</th></tr>${rows.map(([a, b, k]) => `<tr><td>${a}</td><td><b>${esc(b)}</b></td><td class="st ${k}">${st[k]}</td></tr>`).join('')}</table>
<div><h4>Status key</h4>${chip('Simulated')}<p class="muted small">Result from the projection simulation</p>${chip('Proposed', 'prop')}<p class="muted small">Design intent, not yet confirmed</p>${chip('Measured', 'meas')}<p class="muted small">Verified on site</p>${chip('To confirm', 'conf')}<p class="muted small">Needs site or client information</p></div></div>`);
    } else if (id === 'conclusion') {
      const out = prj.filter((x) => x.throwRatio < x.limits.throwMin - 1e-6 || x.throwRatio > x.limits.throwMax + 1e-6);
      const auto = [`${units} projector${units === 1 ? '' : 's'} (${models.join(', ')}) light ${all ? `${all.coveredPct.toFixed(0)}%` : 'the'} of the target surfaces.`,
        out.length ? `${out.length} lens${out.length === 1 ? ' is' : 'es are'} outside the zoom range: ${out.map((x) => x.name).join(', ')}.` : 'All lenses are within their zoom range.',
        `On-target ${nits ? 'luminance' : 'illuminance'} ${range(centreLux)} ${bu} (estimate)${all ? `, ${all.shadowPct.toFixed(0)}% of the surface in shadow` : ''}.`,
        ...(s.ambient && Number.isFinite(onTarget) ? [`Contrast in ${s.ambient} lx of ambient light ${ratio(onTarget, s.ambient)}: ${contrastWord(contrastRatio(onTarget, s.ambient))} (estimate).`] : []),
        `Pixel size ${range(centrePix, 1)} mm at the image centres.`];
      add(id, `<div class="two"><div><h4>Assessment</h4>${bullets(lines(raw('assessment')).length ? lines(raw('assessment')) : auto)}<h4>Disclaimer</h4><p class="muted small">${esc(raw('disclaimer'))}</p></div>
<div class="card"><h4>Outstanding requirements</h4>${bullets(lines(raw('outstanding')))}</div></div>`);
    } else if (id === 'thanks') {
      add(id, `<div class="thanks">${logo}<i class="bar"></i><h1>${esc(edit.title?.trim() || 'Thank you')}</h1><p class="sub">${esc(title)} · ${esc(kicker)}</p>${raw('location') ? `<p class="sub">${esc(raw('location'))}</p>` : ''}<div class="kick">${esc(raw('preparedBy'))}</div></div>`, true);
    }
    for (const pg of pages.slice(from)) { pg.label = edit.title?.trim() || pg.label; pg.note = edit.note?.trim(); if (edit.picture?.asset && pg.sim === 'pictures') pg.sim = undefined; } // their own picture is not simulated
  }
  const api = createAppApi(app);
  const extra = reportSections.value.map((sec) => { try { return sec.render(api); } catch { return ''; } }).join('');
  const ti = pages.findIndex((x) => x.id === 'thanks');
  if (extra && !only) pages.splice(ti < 0 ? pages.length : ti, 0, { id: 'extra', label: 'Notes', html: extra });

  const foot = `<footer>${esc([title, kicker, rev].filter(Boolean).join('  ·  '))}</footer>`;
  const { disclaimer, DISCLAIMER_CSS } = await import('./disclaimer');
  const body = pages.map((pg, i) => {
    const small = disclaimer(i || only ? pg.sim : 'general'); // the general one is on the first page, also when that is not the cover
    const num = String(i + 1).padStart(2, '0');
    if (pg.bare) return `<section class="pg bare">${pg.html.replace('{{n}}', num)}${small}</section>`;
    return `<section class="pg">${logo}${pg.note ? `<div class="top${logo ? ' by-logo' : ''}"><div>` : ''}<div class="kick">${num} · ${esc(pg.label)}</div><h2>${esc(pg.label)}</h2>${pg.note ? `</div><p class="pnote">${esc(pg.note)}</p></div>` : ''}<div class="body">${pg.html}</div>${small}${foot}<b class="num">${i + 1}</b></section>`;
  }).join('\n');
  return `<!doctype html><html><head>${GUARD}<title>${esc(title)} · ${esc(kicker)}</title><style>${CSS}${DISCLAIMER_CSS}</style></head><body>${PRINT}
${body}</body></html>`;
}

// What each page says at the bottom, when it shows something simulated.
const SIMULATED: Partial<Record<PresPage | 'extra', Simulated>> = { cover: 'general', overview: 'pictures', system: 'pictures', positioning: 'place', mounting: 'place', coverage: 'place', illuminance: 'light', contrast: 'contrast', uniformity: 'light',
  pixels: 'pixels', views: 'pictures', audience: 'pictures', summary: 'figures', conclusion: 'figures' };

const CSS = `@page { size: 338.67mm 190.5mm; margin: 0; }
* { box-sizing: border-box; } html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; font: 10.5pt/1.45 system-ui, -apple-system, 'Segoe UI', sans-serif; color: #f2f2f2; background: #000; }
:root { --acc: #47b4e6; --muted: #9a9aa0; --panel: #1c1c1f; --line: #2e2e33; }
.pg { width: 338.67mm; height: 190.5mm; background: #121214; position: relative; overflow: hidden; break-after: page; padding: 13mm 16mm 16mm; display: flex; flex-direction: column; }
.pg.bare { padding: 0; }
.kick { color: var(--acc); font-size: 8.5pt; font-weight: 700; letter-spacing: 3pt; text-transform: uppercase; }
h1 { font-size: 34pt; line-height: 1.05; margin: 4mm 0 3mm; text-transform: uppercase; font-weight: 800; }
h2 { font-size: 24pt; margin: 2mm 0 6mm; text-transform: uppercase; font-weight: 800; letter-spacing: -.2pt; }
h4 { font-size: 7.5pt; letter-spacing: 2.5pt; text-transform: uppercase; color: var(--muted); margin: 5mm 0 2mm; } h4:first-child { margin-top: 0; }
h5 { margin: 0 0 1mm; font-size: 10pt; letter-spacing: 1.5pt; text-transform: uppercase; }
.top { display: flex; justify-content: space-between; gap: 12mm; } .top.by-logo { padding-right: 64mm; } .pnote { flex: 0 0 90mm; margin: 0; font-size: 8.5pt; line-height: 1.35; color: #c8c8cc; overflow-wrap: anywhere; }
.body { flex: 1; min-height: 0; } .acc { color: var(--acc); font-weight: 700; } .muted { color: var(--muted); } .small { font-size: 8.5pt; } .c { text-align: center; }
.lead { font-size: 13pt; margin: 0 0 4mm; } ul { margin: 0; padding-left: 5mm; } li { margin-bottom: 2mm; }
.sim-note { position: absolute; left: 16mm; right: 30mm; bottom: 11.3mm; color: #c4c6cc; } .bare .sim-note { right: 16mm; bottom: 4mm; z-index: 1; }
footer { position: absolute; left: 16mm; bottom: 7mm; font-size: 7pt; letter-spacing: 2.5pt; text-transform: uppercase; color: #6e6e73; }
.num { position: absolute; right: 7mm; bottom: 1mm; font-size: 56pt; font-weight: 800; color: #2a2a2e; line-height: 1; }
.two { display: grid; grid-template-columns: 1fr 1fr; gap: 12mm; height: 100%; align-items: center; } .two.wide { grid-template-columns: 1.75fr 1fr; } .two.plan { grid-template-columns: 1.6fr 1fr; }
.shot { background: #000; border-radius: 1.5mm; overflow: hidden; position: relative; aspect-ratio: 16 / 9; width: 100%; } .shot img { width: 100%; height: 100%; object-fit: contain; display: block; }

.kpis4 { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8mm; margin-bottom: 6mm; }
.kpirow { display: flex; gap: 8mm; } .kpirow .kpi { flex: 1; }
.kpis4 + .two { height: auto; }
.kpi { margin-bottom: 6mm; } .kpi .lab { font-size: 7.5pt; letter-spacing: 2.5pt; text-transform: uppercase; color: var(--muted); margin-bottom: 1mm; }
.kpi .val { font-size: 21pt; font-weight: 800; line-height: 1.1; } .kpi.acc .val { color: var(--acc); } .kpi.small .val { font-size: 14pt; }
dl { display: grid; grid-template-columns: auto 1fr; gap: 1.5mm 3mm; margin: 0 0 5mm; } dt { color: var(--muted); } dd { margin: 0; }
.chip { display: inline-block; padding: 1.6mm 5mm; border-radius: 5mm; font-size: 7.5pt; font-weight: 700; letter-spacing: 2.5pt; text-transform: uppercase; margin: 1mm 0; }
.chip.sim { background: var(--acc); color: #06222f; } .chip.prop { background: #2c2c30; color: #d0d0d4; } .chip.conf { background: #4a3510; color: #f0b54a; } .chip.meas { background: #1f5c36; color: #bff0cf; }
.st { font-size: 8pt; letter-spacing: 2pt; text-transform: uppercase; } .st.sim { color: var(--acc); } .st.prop { color: #b0b0b5; } .st.conf { color: #f0b54a; }
table { border-collapse: collapse; width: 100%; } th, td { text-align: left; padding: 2mm 2.5mm; border-bottom: .4pt solid var(--line); vertical-align: top; }
th { font-weight: 500; color: var(--muted); } td.n, th.n { text-align: right; font-variant-numeric: tabular-nums; }
table.grid { border: .4pt solid var(--line); } table.grid th { font-size: 7pt; letter-spacing: 1.5pt; text-transform: uppercase; } table.sum td { padding: 2.6mm 2.5mm; }
.cards { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5mm; } .card { background: var(--panel); border-radius: 1.5mm; padding: 6mm; align-self: stretch; }
.card .lab { font-size: 7.5pt; letter-spacing: 2.5pt; text-transform: uppercase; color: var(--muted); } .ch { display: flex; justify-content: space-between; font-size: 14pt; margin: 1mm 0 4mm; }
.card th { width: 42%; font-size: 9pt; } .card td { font-weight: 600; font-size: 9pt; } .card td span { display: inline-block; min-width: 48%; } .note { font-size: 7.5pt; color: var(--muted); margin-top: 3mm; }
.shot.planbox { aspect-ratio: 1500 / 980; } .planbox svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.pl { fill: #fff; font: 600 22px system-ui, sans-serif; } .pl2 { fill: #cfcfd4; font: 20px system-ui, sans-serif; }
.pkey { position: absolute; left: 4mm; top: 3mm; display: flex; gap: 5mm; font-size: 7.5pt; color: #cfcfd4; }
.lkey { position: absolute; right: 4mm; top: 3mm; display: flex; flex-direction: column; gap: 1mm; font-size: 8pt; } .lkey i { display: inline-block; width: 3mm; height: 3mm; border-radius: 50%; margin-right: 2mm; vertical-align: -.3mm; }
.row { display: flex; align-items: center; justify-content: space-between; gap: 4mm; }
.hist { height: 14mm; margin-top: 2mm; border-bottom: 1px solid rgba(255,255,255,.3); } .hist-ticks { display: flex; justify-content: space-between; font-size: 7pt; opacity: .7; }
.scale { position: relative; width: 22mm; margin: 3mm 0 3mm 22mm; height: 72mm; display: flex; flex-direction: column; }
.band { flex: 1; position: relative; } .band span { position: absolute; right: 25mm; bottom: -1.6mm; font-size: 8pt; white-space: nowrap; color: #d6d6da; }
.mark { position: absolute; left: -2mm; width: 50mm; border-top: 1.2pt solid #fff; font-size: 8.5pt; padding-left: 26mm; transform: translateY(-.6pt); white-space: nowrap; } .mark b { color: #fff; }
.bars { display: flex; flex-direction: column; gap: 6mm; } .hb { display: flex; align-items: center; gap: 3mm; } .hl { width: 30%; text-align: right; font-size: 9.5pt; } .hbar { height: 11mm; border-radius: .5mm; }
.vgrid { display: grid; grid-template-columns: 1.9fr 1fr; gap: 10mm; height: 100%; } .g4 { display: grid; grid-template-columns: 1fr 1fr; gap: 4mm 5mm; align-content: start; }
.hero.own img { object-fit: contain; } .hero.own .hb2 b, .cap b { display: block; } .cap { margin-top: 3mm; } .cap p { margin: 1mm 0 0; } .cap b { font-size: 11pt; }
.two.own { align-items: start; gap: 8mm; } .shot.tall { aspect-ratio: 1200 / 860; }
.words p { margin: 0 0 3mm; overflow-wrap: anywhere; } .words .li { position: relative; padding-left: 5mm; } .words .li::before { content: '•'; position: absolute; left: 0; color: var(--acc); } .words.large { font-size: 14pt; max-width: 240mm; } .words.cols { columns: 2; column-gap: 14mm; column-fill: auto; height: 100%; }
figure { margin: 0; } figure > b { display: block; margin-bottom: 1mm; } .vlist { display: flex; flex-direction: column; gap: 5mm; }
.cover { display: grid; grid-template-columns: 45% 55%; height: 100%; } .cl { padding: 16mm; display: flex; flex-direction: column; justify-content: center; position: relative; }
.logo { position: absolute; top: 12mm; right: 16mm; height: 12mm; max-width: 60mm; object-fit: contain; object-position: right; } .logo.plate, .logo.round { background: #fff; border-radius: 2mm; } .logo.plate { padding: 1.5mm 2.5mm; }
.cover .logo, .thanks .logo { top: 14mm; left: 16mm; right: auto; height: 22mm; max-width: 80mm; object-position: left; } .cover .sub { color: #c8c8cc; font-size: 13pt; margin: 0 0 1mm; }
.cover .meta { position: absolute; bottom: 12mm; left: 16mm; color: var(--muted); font-size: 9pt; } .cover .chip { align-self: flex-start; margin-top: 6mm; }
.cr { position: relative; background: #000; } .cr img { width: 100%; height: 100%; object-fit: cover; } .cr::before { content: ''; position: absolute; inset: 0; background: linear-gradient(90deg, #121214, transparent 30%); }
.hero { position: relative; height: 100%; background: #000; } .hero img { width: 100%; height: 76%; object-fit: cover; display: block; }
.hb2 { position: absolute; left: 0; right: 0; bottom: 0; height: 24%; background: #0d0d0f; padding: 8mm 16mm; } .hb2 b { font-size: 14pt; }
.thanks { padding: 16mm; height: 100%; display: flex; flex-direction: column; justify-content: center; } .thanks .bar { display: block; width: 22mm; height: 1.6mm; background: var(--acc); }
.thanks h1 { font-size: 50pt; } .thanks .sub { color: #c8c8cc; font-size: 13pt; margin: 0 0 2mm; } .thanks .kick { margin-top: 30mm; }
.print { position: fixed; top: 8px; right: 8px; padding: 6px 12px; z-index: 9; } @media print { .print { display: none; } }
@media screen { body { width: max-content; margin: 16px auto; } .pg { margin-bottom: 16px; box-shadow: 0 4px 24px rgba(0,0,0,.6); } }`;

export const reportDate = () => new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
