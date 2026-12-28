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
import { projectorFacts } from './facts';
import { esc, GUARD, PRINT, MODE_NAME, standardViews, pageViews, scaleHtml, legendRow, fitAutoRanges, inLight, inContrast, ratio, photographer, GAIN_NOTE } from './report';
import { rangeFor } from '../core/view-prefs';
import { PAGE_PARTS, STANDARD, STD_VIEWS, tableRows, textPages, type Piece } from './pages';
import { resolveDesign, textOf, lines, stacks, planFrame, range, DARK, KEY_CSS, PRES_PAGES, type PresPage, type TextKey } from './design';
import { isClassic, loadDefaultDesign } from './design-store';
import type { Simulated } from './disclaimer';
import { logoHtml } from './logo';
import { projectTitle } from '../model/options';
import type { CustomPage, PageEdit, PagePicture, Projector, SavedView, ShotUnit, Vec3 } from '../model/types';

const W = 1600, H = 900, BESIDE = [1500, 1066] as const, HEAD = '<!--head-->'; // where a page's title goes; text typed by the person can't hold it, esc() turns its < round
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
function standardPicture(id: PresPage, p: { views: SavedView[]; defaultViewId?: string }, [persp, , front, side, whole]: View[]): View {
  if (id === 'cover') return p.views.find((v) => v.id === p.defaultViewId) ?? persp;
  if (id === 'audience') return p.views.find((v) => v.kind === 'seat') ?? p.views[0] ?? persp;
  return id === 'overview' ? { ...front, mode: 'coverage' } : id === 'uniformity' ? front : id === 'mounting' ? side : id === 'system' ? whole : persp;
}
// The view and colours of a picture: on a page of the person's own, or on standard page `id`.
export function pictureView(v: PagePicture, p: { views: SavedView[]; defaultViewId?: string }, std: View[], id?: PresPage) {
  const view = !v.view && id ? standardPicture(id, p, std) : pageView(p, v.view, std), fixed = id && PAGE_PARTS[id].picture;
  return { view, ...pageMode(view, fixed && fixed !== true ? fixed : v.mode) };
}

// only: just this page, ticked or not (Preview page).
export async function presentationHtml(only?: string): Promise<string> {
  if (isClassic(app.store.project.value, 'presentation')) return (await import('./classic/presentation')).presentationHtml(only);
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
  const std = standardViews(), four = pageViews(); // four: the pages' own pictures
  const cache = new Map<string, string>(), light = new Map<string, string>(), shoot = await photographer(shown.map((x) => x.id), s); // light: small print per picture
  const shot = (v: View, mode = v.mode, w = W, h = H, unit: ShotUnit = mode === 'pixels' ? s.pixelUnit : s.brightnessUnit) => {
    const k = JSON.stringify([v, mode, w, h, unit]);
    if (!cache.has(k)) { const x = shoot({ ...v, mode }, w, h, unit); cache.set(k, x.img); light.set(x.img, x.light); }
    return cache.get(k)!;
  };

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
  const blk = (...html: string[]) => html.filter(Boolean).map((x) => `<div class="blk">${x}</div>`).join(''); // the parts of the column beside a picture, a line between them
  const split = (picture: string, ...side: string[]) => `<div class="split"><div class="pic">${picture}</div><div class="side">${HEAD}${blk(...side)}</div></div>`, full = (src: string) => `<img src="${src}" alt="">`;
  const kpi = (label: string, value: string, cls = '') => `<div class="kpi ${cls}"><div class="lab">${label}</div><div class="val">${value}</div></div>`;

  const pages: { id: PresPage | 'extra'; label: string; html: string; bare?: boolean; note?: string; sim?: Simulated }[] = [];
  const add = (id: PresPage | 'extra', html: string, bare = false, label: string = PRES_PAGES.find((x) => x[0] === id)?.[1] ?? 'Notes') => pages.push({ id, label, html, bare, sim: SIMULATED[id] });

  // A picture of a page of the person's own, and the lines that go with it.
  const own = (v: PagePicture, w: number, h: number) => {
    const file = v.asset ? p.assets[v.asset] : undefined;
    if (file) return { src: esc(`data:${file.format};base64,${file.data}`), title: v.caption ?? '', small: '' };
    const { view, mode, unit } = pictureView(v, p, four), src = shot(view, mode, w, h, unit);
    return { src, title: v.caption || view.name, small: [legendRow(p, mode, unit), light.get(src)].filter(Boolean).join('') };
  };
  const words = (ps: Piece[]) => ps.map((x) => (x.bullet ? `<p class="li">${esc(x.text)}</p>` : `<p>${esc(x.text)}</p>`)).join('');
  const drawOwn = ({ kind, title, pictures, text }: CustomPage) => {
    const label = title.trim() || 'Page', put = (html: string, bare = false) => add('extra', html, bare, label);
    const note = (x: ReturnType<typeof own>) => `${x.title ? `<b>${esc(x.title)}</b>` : ''}${x.small ? `<div class="muted small">${x.small}</div>` : ''}`;
    if (kind === 'picture') { const x = own(pictures[0] ?? {}, 1920, 822); put(`<div class="hero own"><img src="${x.src}" alt=""><div class="hb2"><h2>${esc(label)}</h2>${note(x)}</div></div>`, true); }
    else if (kind === 'mixed') { const x = own(pictures[0] ?? {}, ...BESIDE); textPages(text, 900, 48).forEach((ps) => put(split(full(x.src), `<div class="words">${words(ps)}</div>`, `<div class="cap">${note(x)}</div>`))); }
    else if (kind === 'two') put(`<div class="two own">${pictures.slice(0, 2).map((v) => { const x = own(v, 1200, 860); return `<figure><div class="shot tall"><img src="${x.src}" alt=""></div><figcaption class="cap">${note(x)}</figcaption></figure>`; }).join('')}</div>`);
    else if (kind === 'four') { const xs = pictures.slice(0, 4).map((v) => own(v, W, H)); put(`<div class="vgrid"><div class="g4">${xs.map((x, j) => `<figure><b class="acc">${j + 1}</b>${img(x.src, 'v')}</figure>`).join('')}</div><div class="vlist">${xs.map((x, j) => `<div><span class="acc">${j + 1}</span> ${note(x)}</div>`).join('')}</div></div>`); }
    else if (kind === 'table') { const [head, ...rows] = tableRows(text), num = (c: string) => (/^[-+]?[\d.,]+\s?(%|°|m|mm|lx|lux|nits|lm|kg|W|kW)?$/.test(c) ? ' class="n"' : ''); if (head) for (let i = 0; i < Math.max(1, rows.length); i += 13) put(`<table class="grid sum"><tr>${head.map((c, j) => `<th${num(rows[0]?.[j] ?? '')}>${esc(c)}</th>`).join('')}</tr>${rows.slice(i, i + 13).map((r) => `<tr>${r.map((c) => `<td${num(c)}>${esc(c)}</td>`).join('')}</tr>`).join('')}</table>`); }
    else textPages(text, 2400, 80).forEach((ps) => put(`<div class="words${text.length > 900 ? ' cols' : ' large'}">${words(ps)}</div>`));
  };

  for (const { id, own: mine, edit = {} } of d.pages.filter((x) => (only ? x.id === only : x.on)) as { id: PresPage; own?: CustomPage; edit?: PageEdit }[]) {
    if (mine) { const n = pages.length; drawOwn(mine); if (!['text', 'table'].includes(mine.kind) && mine.pictures.some((x) => !x.asset)) for (const pg of pages.slice(n)) pg.sim = 'pictures'; continue; }
    const pic = (w: number = BESIDE[0], h: number = BESIDE[1]) => { // the page's picture, as standard or as chosen in its editor
      const v = edit.picture ?? {}, file = v.asset ? p.assets[v.asset] : undefined;
      if (file) return { src: esc(`data:${file.format};base64,${file.data}`), name: '', key: '' };
      const { view, mode, unit } = pictureView(v, p, four, id);
      return { src: shot(view, mode, w, h, unit), name: view.name, key: legendRow(p, mode, unit) };
    };
    const points = (auto: string[]) => bullets(edit.points?.trim() ? lines(edit.points) : auto), from = pages.length;
    if (id === 'cover') {
      add(id, `<div class="cover"><div class="cl">${logo}<div class="kick">${esc(kicker)}</div><h1>${esc(title)}</h1>${raw('location') ? `<p class="sub">${esc(raw('location'))}</p>` : ''}${raw('client') ? `<p class="sub">Prepared for ${esc(raw('client'))}</p>` : ''}
${chip('Simulation study', 'prop')}<p class="meta">${[raw('docNo'), rev, date, raw('preparedBy') && `Prepared by ${raw('preparedBy')}`].filter(Boolean).map(esc).join(' · ')}</p></div>
<div class="cr"><img src="${pic().src}" alt=""></div></div>`, true);
    } else if (id === 'overview') {
      const names = shown.map((x) => x.name);
      const auto = `Video projection onto ${names.slice(0, 4).join(', ')}${names.length > 4 ? ` and ${names.length - 4} more surfaces` : ''}. ${units} projector${units === 1 ? '' : 's'} ${units === 1 ? 'covers' : 'cover'} the target surfaces.`;
      add(id, split(full(pic().src), `<p class="lead">${esc(raw('overview') || auto)}</p>`, `<h4>Projection objectives</h4>${bullets(lines(raw('objectives')))}`, `<h4>Scope of study</h4><p class="muted">${esc(raw('scope'))}</p>`));
    } else if (id === 'system') {
      const res = [...new Set(prj.map((x) => `${x.resX} × ${x.resY}`))];
      const conf = lensKeys.map((k) => `${countUnits(prj.filter((x) => `${x.lensName} · TR ${x.throwRatio.toFixed(2)}` === k))} × ${k.replace(' · TR ', ' at ')}`);
      add(id, split(full(pic().src), `<div class="kpis2">${kpi('Projectors', String(units))}${kpi('Total output', `${totalLm.toLocaleString()} lm`)}${kpi('Model', esc(models.join(', ') || '–'), 'small')}${kpi('Resolution', esc(res.join(', ') || '–'), 'small')}</div>`,
        `<h4>Configuration</h4><dl>${conf.map((c) => `<dt>Lens</dt><dd>${esc(c)}</dd>`).join('')}
<dt>Output</dt><dd>${esc(range(prj.map((x) => x.lumens)))} lm per projector (rated)</dd><dt>Throw distance</dt><dd>${range(throws, 1)} m</dd></dl>${chip('Proposed', 'prop')}`));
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
      const put: [number, number][] = []; // names already on the plan: one that would run into another is left out, the table has them all
      const free = (x: number, y: number, w: number) => { const ok = put.every(([a, b]) => Math.abs(a - x) > w || Math.abs(b - y) > 24); if (ok) put.push([x, y]); return ok; };
      const rows = groups.flatMap((g) => [...new Set(g.map((x) => x.throwRatio.toFixed(2)))].map((t) => g.filter((x) => x.throwRatio.toFixed(2) === t)));
      const table = (gs: Projector[][]) => `<table class="grid"><tr><th>Projector</th><th class="n">Qty</th><th class="n">Throw</th><th class="n">TR</th></tr>
${gs.map((g) => `<tr><td class="acc">${esc(g[0].name)}</td><td class="n">${countUnits(g)}</td><td class="n">${n1(f(g[0]).distance)} m</td><td class="n">${g[0].throwRatio.toFixed(2)}</td></tr>`).join('')}</table>`;
      const svg = pf ? groups.map((g) => {
        const x = g[0], c = lensCol(x), [lx, ly] = pf.xy(x.position), t = f(x).point, [tx, ty] = t ? pf.xy(t) : [lx, ly];
        const dx = lx - tx, dy = ly - ty, len = Math.hypot(dx, dy) || 1, ox = lx + (dx / len) * 34, oy = ly + (dy / len) * 34 + 8;
        return `<line x1="${lx}" y1="${ly}" x2="${tx}" y2="${ty}" stroke="${c}" stroke-width="3"/>${t ? `<circle cx="${tx}" cy="${ty}" r="8" fill="none" stroke="${c}" stroke-width="3"/>` : ''}<circle cx="${lx}" cy="${ly}" r="12" fill="${c}"/>
${free(ox, oy, 14 * gName(g).length) ? `<text x="${ox}" y="${oy}" text-anchor="middle" class="pl">${esc(gName(g))}</text>` : ''}`;
      }).join('') : '';
      const legend = lensKeys.map((k, i) => `<span><i style="background:${LENS_COLS[i % LENS_COLS.length]}"></i>${esc(k)}</span>`).join('');
      add(id, split(pf ? `<div class="shot planbox"><img src="${shot({ name: 'Plan', mode: 'coverage', ...pf.view }, 'coverage', pw, ph)}" alt=""><svg viewBox="0 0 ${pw} ${ph}">${svg}</svg>
<div class="pkey"><span>● lens position</span><span>○ image centre</span><span>label = name</span></div><div class="lkey">${legend}</div></div>` : '', `<h4>Projector schedule</h4>${table(rows.slice(0, 10))}`, `<p class="muted small">Lens height ${range(prj.map((x) => x.position[1]), 1)} m above ground (Z). Positions come from the 3D model.</p>`));
      for (let i = 10; i < rows.length; i += 39) add(id, `<div class="cards">${[i, i + 13, i + 26].filter((k) => k < rows.length).map((k) => table(rows.slice(k, k + 13))).join('')}</div>`);
    } else if (id === 'mounting') {
      add(id, split(full(pic().src), `<div class="kpis2">${kpi('Throw distance', `${range(throws, 1)} m`)}${kpi('Lens height', `${range(prj.map((x) => x.position[1]), 1)} m`)}</div>`,
        `<div class="kpis2">${kpi('Tilt', `${range(prj.map((x) => deg(x.tilt)), 1)}°`)}${kpi('Pan', `${range(prj.map((x) => deg(x.pan)), 1)}°`)}</div>`, chip('Proposed', 'prop')));
    } else if (id === 'coverage') {
      const w = prj.map((x) => f(x).imageW ?? NaN), bl = groups.length > 10 ? [`${groups.length} images, ${range(w, 1)} m wide, at ${range(throws, 1)} m.`] : groups.map((g) => { const x = f(g[0]); return `${gName(g)}: ${x.imageW ? `${n1(x.imageW)} × ${n1(x.imageH)} m image` : 'no surface hit'} at ${n1(x.distance)} m`; });
      if (all) bl.push(`${all.coveredPct.toFixed(0)}% of the target surfaces lit, ${all.blendPct.toFixed(0)}% in a blend zone, ${all.shadowPct.toFixed(0)}% in shadow.`);
      add(id, split(full(pic().src), points(bl), `<div class="muted small">${legendRow(p, 'coverage')}</div>`));
    } else if (id === 'illuminance' || id === 'contrast') {
      const con = id === 'contrast';
      if (con && !s.ambient) continue; // no ambient light set: nothing to compare with
      const A = s.ambient ?? 0, c = con ? luxes : centreLux.filter(Number.isFinite), avg = all && (con ? ratio(all.lux.avg, A) : `${shine!.avg.toFixed(0)} ${bu}`);
      add(id, split(full(pic().src), `<div class="kpis2">${avg ? kpi('Average, estimate', avg) : ''}${con ? (Number.isFinite(onTarget) ? kpi('On-target contrast (estimate)', `${ratio(onTarget, A)} · ${contrastWord(contrastRatio(onTarget, A))}`) : '') : kpi(`On-target ${nits ? 'luminance' : 'illuminance'} (estimate)`, `${range(c)} ${bu}`)}</div>`,
        `${scaleHtml(con ? inContrast(p) : p, 'brightness', all, '#ddd')}${con ? `<p class="note">In ${A} lx ambient: under 3:1 washed out, 5:1 readable, 10:1 strong. On target: at the image centres.</p>` : '<p class="note">On target: at the image centres. Same steps as the 3D view.</p>'}`));
    } else if (id === 'uniformity') {
      const bl = all ? [`Average ${shine!.avg.toFixed(0)} ${bu}, from ${shine!.min.toFixed(0)} to ${shine!.max.toFixed(0)} ${bu} across the lit surfaces.`,
        `Uniformity (min ÷ average) ${(all.lux.min / Math.max(all.lux.avg, 1e-9)).toFixed(2)}.`,
        `${all.blendPct.toFixed(0)}% of the lit area is in a blend zone, where the light adds up until edge blending evens it out.`] : [];
      const centres = groups.map((g) => centreLux[prj.indexOf(g[0])] * g.length);
      bl.push(...(groups.length > 6 ? [`${range(centres)} ${bu} at the image centres of ${groups.length} positions.`] : groups.map((g, i) => `${gName(g)}: ${n1(centres[i], 0)} ${bu} at the image centre.`)));
      bl.push(`The simulation uses the rated lumens × ${s.efficiency} optical efficiency. ${GAIN_NOTE} ${s.ambient ? `Lux and nits are projector light only; contrast is worked out against ${s.ambient} lx of ambient light.` : 'No ambient light (a dark site).'}`);
      add(id, split(full(pic().src), points(bl)));
    } else if (id === 'pixels') {
      const sharp = all && sharpSpan(all.lit), top = Math.max(1e-9, ...centrePix.filter(Number.isFinite));
      const bars = groups.slice(0, 6).map((g) => { const v = centrePix[prj.indexOf(g[0])]; return `<div class="hb"><span class="hl">${esc(gName(g))}</span><span class="hbar" style="width:${Number.isFinite(v) ? (70 * v) / top : 0}%;background:${lensCol(g[0])}"></span><span>${n1(v, 2)}</span></div>`; }).join('');
      add(id, split(full(pic().src), `<div class="kpis2">${kpi('Pixel size at image centres', `${range(centrePix, 1)} mm`)}${all ? kpi('Across the lit surfaces', `${range([all.pixelMm.min, all.pixelMm.max], 1)} mm`) : ''}
${kpi('Pixel density', `${range(centrePix.map((v) => 1000 / v), 0)} px/m`)}${kpi('Pixel stretch, long side ÷ short side', centreStretch)}${sharp ? kpi('Average sharpness (estimate)', `${(100 * sharp.avg).toFixed(0)} %`) : ''}</div>`, `<h4>Pixel size at each image centre, mm</h4><div class="bars">${bars}</div><p class="note">${groups.length > 6 ? `The first 6 of ${groups.length} positions. ` : ''}Stacked projectors add brightness, not resolution.</p>`));
    } else if (id === 'views') {
      const vs: View[] = [...std.filter((_, i) => !edit.hide?.includes(STD_VIEWS[i][0])), ...p.views.filter((v) => !edit.hide?.includes(v.id))];
      for (let i = 0; i < vs.length; i += 4) {
        const chunk = vs.slice(i, i + 4);
        add(id, `<div class="vgrid"><div class="g4">${chunk.map((v, j) => `<figure><b class="acc">${i + j + 1}</b>${img(shot(v), 'v')}</figure>`).join('')}</div>
<div class="vlist">${chunk.map((v, j) => `<div><h5><span class="acc">${i + j + 1}</span> ${esc(v.name)}</h5><div class="muted small">${legendRow(p, v.mode)}</div><p class="small">${light.get(shot(v))}</p></div>`).join('')}</div></div>`);
      }
    } else if (id === 'audience') {
      const x = pic(1920, 1080), small = light.get(x.src), cap = edit.picture?.caption?.trim() || x.name, sub = x.key + (small ?? '');
      add(id, `<div class="hero"><img src="${x.src}" alt=""><div class="hb2"><h2>${esc(edit.title?.trim() || 'Audience perspective')}</h2><b>${esc(cap)}</b>${sub ? `<div class="muted small">${sub}</div>` : ''}</div></div>`, true);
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
      add(id, `<div class="two lined"><div><h4>Assessment</h4>${bullets(lines(raw('assessment')).length ? lines(raw('assessment')) : auto)}<h4>Disclaimer</h4><p class="muted small">${esc(raw('disclaimer'))}</p></div>
<div><h4>Outstanding requirements</h4>${bullets(lines(raw('outstanding')))}</div></div>`);
    } else if (id === 'thanks') {
      add(id, `<div class="thanks">${logo}<h1>${esc(edit.title?.trim() || 'Thank you')}</h1><p class="sub">${esc(title)} · ${esc(kicker)}</p>${raw('location') ? `<p class="sub">${esc(raw('location'))}</p>` : ''}<div class="kick">${esc(raw('preparedBy'))}</div></div>`, true);
    }
    for (const pg of pages.slice(from)) { pg.label = edit.title?.trim() || pg.label; pg.note = edit.note?.trim(); if (edit.picture?.asset && pg.sim === 'pictures') pg.sim = undefined; } // their own picture is not simulated
  }
  const api = createAppApi(app);
  const extra = reportSections.value.map((sec) => { try { return sec.render(api); } catch { return ''; } }).join('');
  const ti = pages.findIndex((x) => x.id === 'thanks');
  if (extra && !only) pages.splice(ti < 0 ? pages.length : ti, 0, { id: 'extra', label: 'Notes', html: extra });

  const { disclaimer, DISCLAIMER_CSS } = await import('./disclaimer');
  const cell = (name: string, value: string, long = '') => (value ? `<div class="${long}"><small>${name}</small><b>${esc(value)}</b></div>` : '');
  const body = pages.map((pg, i) => {
    const small = disclaimer(i || only ? pg.sim : 'general'); // the general one is on the first page, also when that is not the cover
    const head = `<div class="head"><h2>${esc(pg.label)}</h2>${pg.note ? `<p class="pnote">${esc(pg.note)}</p>` : ''}</div>`;
    const block = `<header>${logo && !(pg.bare && pg.html.includes(logo)) ? `<div>${logo}</div>` : ''}${cell('Project', title, 'long')}${cell('Sheet', pg.label, 'long')}${cell('Client', raw('client'), 'long')}${cell('Location', raw('location'), 'long')}${cell('Document', raw('docNo'))}${cell('Revision', rev)}${cell('Date', date)}${cell('Page', `${i + 1} of ${pages.length}`)}</header>`;
    return `<section class="pg${pg.bare ? ' bare' : ''}"><div class="body">${pg.bare ? pg.html : pg.html.includes(HEAD) ? pg.html.replace(HEAD, () => head) : `<div class="plain">${head}<div class="rest">${pg.html}</div></div>`}</div>${small ? `<footer>${small}</footer>` : ''}${block}</section>`;
  }).join('\n');
  return `<!doctype html><html><head>${GUARD}<title>${esc(title)} · ${esc(kicker)}</title><style>${CSS}${DISCLAIMER_CSS}</style></head><body>${PRINT}
${body}</body></html>`;
}

// What each page says at the bottom, when it shows something simulated.
const SIMULATED: Partial<Record<PresPage | 'extra', Simulated>> = { cover: 'general', overview: 'pictures', system: 'pictures', positioning: 'place', mounting: 'place', coverage: 'place', illuminance: 'light', contrast: 'contrast', uniformity: 'light',
  pixels: 'pixels', views: 'pictures', audience: 'pictures', summary: 'figures', conclusion: 'figures' };

const CSS = `${KEY_CSS}
@page { size: 338.67mm 190.5mm; margin: 0; }
* { box-sizing: border-box; } html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; font: 10.5pt/1.45 system-ui, -apple-system, 'Segoe UI', sans-serif; color: #f2f2f2; background: #000; }
:root { --acc: #47b4e6; --muted: #a3a3a9; --line: #37373c; --edge: #5c5c63; --hair: .25pt; }
.pg { width: 338.67mm; height: 190.5mm; background: #202022; position: relative; overflow: hidden; break-after: page; padding: 7mm; display: flex; flex-direction: column; }
.pg > * { border: var(--hair) solid var(--edge); border-top: 0; } .pg > .body { flex: 1; min-height: 0; border-top: var(--hair) solid var(--edge); border-bottom: 0; } /* the frame round the page, and the title block's top line */
.pg > footer { border-bottom: 0; padding: 1.2mm 4mm; background: linear-gradient(var(--line), var(--line)) top / 100% var(--hair) no-repeat; } .sim-note { color: #c4c6cc; }
.pg > header { display: flex; border-top: var(--hair) solid var(--edge); } header > div { flex: 0 1 auto; min-width: 0; padding: 1.4mm 4mm; border-left: var(--hair) solid var(--line); } header > div:first-child { border-left: 0; } header > .long { flex: 1 1 14mm; }
header small { display: block; font-size: 7pt; color: var(--muted); } header b { display: block; font-size: 9.5pt; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.split { display: flex; height: 100%; } .pic { flex: 1; min-width: 0; background: ${DARK}; display: flex; align-items: center; } .pic > img { width: 100%; height: 100%; object-fit: contain; display: block; }
.side { flex: 0 0 104mm; border-left: var(--hair) solid var(--line); overflow: hidden; } .side > * { padding: 5mm 6mm; border-bottom: var(--hair) solid var(--line); } .side > :last-child { border-bottom: 0; }
.plain { padding: 7mm 9mm; height: 100%; display: flex; flex-direction: column; } .plain > .head { display: flex; justify-content: space-between; gap: 12mm; margin-bottom: 6mm; } .rest { flex: 1; min-height: 0; }
h1 { font-size: 34pt; line-height: 1.08; margin: 3mm 0; font-weight: 600; } h2 { font-size: 19pt; line-height: 1.2; margin: 0; font-weight: 600; } h4 { font-size: 10pt; font-weight: 600; margin: 0 0 2mm; } h5 { margin: 0 0 1mm; font-size: 11pt; font-weight: 600; }
.pnote { margin: 0; font-size: 8.5pt; line-height: 1.35; color: #c8c8cc; overflow-wrap: anywhere; } .plain .pnote { flex: 0 0 110mm; } .side .pnote { margin-top: 2mm; }
.kick { color: #c8c8cc; font-size: 11pt; } .acc { color: var(--acc); font-weight: 600; } .muted { color: var(--muted); } .small { font-size: 8.5pt; } .side p { margin: 0 0 2mm; } .side p:last-child { margin: 0; }
.lead { font-size: 12.5pt; } ul { margin: 0; padding-left: 5mm; } li { margin-bottom: 1.6mm; }
.two { display: grid; grid-template-columns: 1fr 1fr; gap: 10mm; height: 100%; align-items: start; } .two.wide { grid-template-columns: 1.9fr 1fr; } .two.lined > * { height: 100%; } .two.lined > * + * { border-left: var(--hair) solid var(--line); padding-left: 10mm; } .cards > table { align-self: start; } .two.lined h4 + p, .two.lined ul { margin-bottom: 8mm; }
.shot { background: ${DARK}; overflow: hidden; position: relative; aspect-ratio: 16 / 9; width: 100%; } .shot img { width: 100%; height: 100%; object-fit: contain; display: block; }
.kpis2 { display: grid; grid-template-columns: 1fr 1fr; gap: 4mm 5mm; } .kpi .lab { font-size: 8.5pt; color: var(--muted); } .kpi .val { font-size: 19pt; font-weight: 500; line-height: 1.2; } .kpi.small .val { font-size: 12pt; }
dl { display: grid; grid-template-columns: auto 1fr; gap: 1.5mm 3mm; margin: 0 0 4mm; } dt { color: var(--muted); } dd { margin: 0; }
.chip { display: inline-block; padding: .6mm 3mm; border-radius: 4mm; font-size: 8.5pt; font-weight: 600; margin: 1mm 0; }
.chip.sim { background: var(--acc); color: #06222f; } .chip.prop { background: #3a3a3f; color: #e0e0e4; } .chip.conf { background: #4a3510; color: #f0b54a; } .chip.meas { background: #1f5c36; color: #bff0cf; }
.st.sim { color: var(--acc); } .st.prop { color: #b0b0b5; } .st.conf { color: #f0b54a; }
table { border-collapse: collapse; width: 100%; } th, td { text-align: left; padding: 1.8mm 2.5mm; border-bottom: var(--hair) solid var(--line); vertical-align: top; }
th { font-weight: 500; color: var(--muted); } td.n, th.n { text-align: right; font-variant-numeric: tabular-nums; } table.grid { border: var(--hair) solid var(--line); } .side table.grid { border: 0; } .side table.grid td, .side table.grid th { padding: 1.4mm 1.5mm; } table.sum td { padding: 2.2mm 2.5mm; }
.cards { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5mm; } .card { border: var(--hair) solid var(--line); padding: 5mm; align-self: stretch; }
.card .lab { font-size: 8.5pt; color: var(--muted); } .ch { display: flex; justify-content: space-between; font-size: 14pt; margin: 1mm 0 3mm; }
.card th { width: 42%; font-size: 9pt; padding-left: 0; } .card td { font-weight: 600; font-size: 9pt; } .card td span { display: inline-block; min-width: 48%; } .note { font-size: 8pt; color: var(--muted); margin: 2mm 0 0 !important; }
.planbox { position: relative; width: 100%; aspect-ratio: 1500 / 980; } .planbox img { width: 100%; height: 100%; display: block; } .planbox svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.pl { fill: #fff; font: 600 22px system-ui, sans-serif; } .pl2 { fill: #cfcfd4; font: 20px system-ui, sans-serif; }
.pkey { position: absolute; left: 4mm; top: 3mm; display: flex; gap: 5mm; font-size: 7.5pt; color: #cfcfd4; }
.lkey { position: absolute; right: 4mm; top: 3mm; display: flex; flex-direction: column; gap: 1mm; font-size: 8pt; } .lkey i { display: inline-block; width: 3mm; height: 3mm; border-radius: 50%; margin-right: 2mm; vertical-align: -.3mm; }
.hist { height: 13mm; border-bottom: 1px solid rgba(255,255,255,.3); } .hist-ticks { display: flex; justify-content: space-between; font-size: 7pt; opacity: .7; }
table.scale { margin-top: 3mm; } table.scale caption { text-align: left; font-weight: 600; margin-bottom: 1.5mm; } table.scale td { border: 0; padding: .7mm 1mm; font-size: 9pt; white-space: nowrap; } i.sq { display: block; width: 4mm; height: 4mm; border-radius: .6mm; } td.barc { width: 45%; vertical-align: middle; } span.bar { display: block; height: 1.8mm; border-radius: 1mm; min-width: .4mm; }
.bars { display: flex; flex-direction: column; gap: 1.5mm; font-size: 9pt; } .hb { display: flex; align-items: center; gap: 2.5mm; } .hl { flex: 0 0 24mm; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .hbar { height: 3mm; border-radius: .5mm; }
.vgrid { display: grid; grid-template-columns: 1.9fr 1fr; gap: 9mm; height: 100%; } .g4 { display: grid; grid-template-columns: 1fr 1fr; gap: 2.5mm 5mm; align-content: start; } .g4 .shot { aspect-ratio: 16 / 8.6; } .g4 .shot img { object-fit: cover; }
.hero { height: 100%; display: flex; flex-direction: column; background: ${DARK}; } .hero > img { flex: 1; min-height: 0; width: 100%; object-fit: cover; display: block; } .hero.own > img { object-fit: contain; }
.hb2 { background: #202022; border-top: var(--hair) solid var(--line); padding: 4mm 6mm; } .hb2 p { margin: .5mm 0 0; } .hb2 b, .cap b { display: block; } .cap p { margin: 1mm 0 0; }
.two.own { gap: 6mm; } .shot.tall { aspect-ratio: 1200 / 860; } .two.own .cap { margin-top: 2mm; }
.words p { margin: 0 0 3mm; overflow-wrap: anywhere; } .words .li { position: relative; padding-left: 5mm; } .words .li::before { content: '•'; position: absolute; left: 0; } .words.large { font-size: 14pt; max-width: 240mm; } .words.cols { columns: 2; column-gap: 14mm; column-fill: auto; height: 100%; }
figure { margin: 0; } figure > b { display: block; margin-bottom: .5mm; } .vlist { display: flex; flex-direction: column; gap: 4mm; } .vlist p { margin: 0 0 1mm; }
.cover { display: grid; grid-template-columns: 40% 60%; height: 100%; } .cl { padding: 12mm; display: flex; flex-direction: column; justify-content: center; position: relative; border-right: var(--hair) solid var(--line); min-width: 0; } .cr { background: ${DARK}; min-height: 0; } .cr img { width: 100%; height: 100%; object-fit: cover; display: block; }
.logo { height: 8mm; max-width: 44mm; object-fit: contain; display: block; } .logo.plate, .logo.round { background: #fff; border-radius: 1mm; } .logo.plate { padding: .8mm 1.6mm; }
.cover .logo, .thanks .logo { position: absolute; top: 12mm; left: 12mm; height: 22mm; max-width: 80mm; object-position: left; } .cover .sub, .thanks .sub { color: #c8c8cc; font-size: 13pt; margin: 0 0 1mm; }
.cover .meta { position: absolute; bottom: 10mm; left: 12mm; right: 12mm; margin: 0; color: var(--muted); font-size: 9pt; } .cover .chip { align-self: flex-start; margin-top: 5mm; }
.thanks { padding: 12mm; height: 100%; display: flex; flex-direction: column; justify-content: center; position: relative; } .thanks h1 { font-size: 46pt; } .thanks .kick { margin-top: 20mm; }
.print { position: fixed; top: 8px; right: 8px; padding: 6px 12px; z-index: 9; } @media print { .print { display: none; } }
@media screen { body { width: max-content; margin: 16px auto; } .pg { margin-bottom: 16px; box-shadow: 0 4px 24px rgba(0,0,0,.6); } }`;

export const reportDate = () => new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
