// Projection report: pages in a new tab, A4 landscape unless the person chose another paper, saved as PDF with the browser's print dialog.
// Pages: summary, saved views (each with its own analysis), photometric pages with stepped scales,
// the full projector schedule, the lens list and the through-lens views.
import { emptyPage } from './pages';
import { takesLight, structureReport } from '../model/structures';
import { app } from '../ui/app-parts';
import { computeStats, lightMeter } from '../ui/StatsPanel';
import { reportSections, createAppApi } from '../sprinkles/host';
import { contrastRatio, contrastWord, STRETCH_MAX, STRETCH_OK } from '../model/photometry';
import { gainOf } from '../library/data/screens';
import { resolveScene } from '../model/scene';
import { countUnits, modelTotals, totalLumens } from '../model/stack';
import { aspect } from '../model/projector';
import { cameraAspect, cameraLens } from '../model/camera';
import { cameraFigures } from '../ui/camera-figures';
import { toUp } from '../core/axes';
import { GOOD_FIRST_CSS, SHARP, SHARP_CSS } from '../model/focus';
import { bandShares, fitRange, sharpSpan, stretchShares, type SurfaceStats } from '../analysis/stats';
import { histogramSvg } from '../analysis/histogram';
import { bandCss, RAMP_CSS } from '../analysis/shader';
import { projectorFacts } from './facts';
import { imageOutside } from '../model/frustum';
import { imageLimits } from '../library/library';
import type { Projector } from '../model/types';
// Outside the maker's image size range for the lens: said in the image cell.
const sizeNote = (f: { imageW: number | null; imageH: number | null }, x: Projector) => {
  const lim = x.ref.lensId === 'custom' ? undefined : imageLimits(x.ref), o = imageOutside({ width: f.imageW!, height: f.imageH! }, lim);
  return !o || !lim ? '' : `<br><b style="color:#c62828">${o === 'big' ? `over the maker's ${Math.round(lim[1] / 0.0254)} in max` : `under the maker's ${Math.round(lim[0] / 0.0254)} in min`}</b>`;
};
import { presentationHtml } from './presentation';
import { logoHtml } from './logo';
import { resolveDesign, sheetOf, textOf } from './design';
import type { Simulated } from './disclaimer';
import { loadDefaultDesign } from './design-store';
import { valueOf } from '../ui/Legend';
import { autoFit, coverageLook, rangeFor, solo } from '../core/view-prefs';
import { download, progress, toast, isDesktop } from '../actions';
import type { Step } from '../core/platform';
import { inZone, projectTitle } from '../model/options';
import { hold, onStage } from '../share/on-stage';
import type { AnalysisMode, Project, SavedView, Settings, ShotUnit } from '../model/types';

export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
// A project file can come from anyone, so a report page runs only the scripts marked with this session's number, and loads nothing from outside.
// One number for all: a zone's report sits in a page that must allow the same scripts.
const NONCE = crypto.randomUUID();
export const GUARD = `<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${NONCE}'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:">`;
const onPress = (js: string) => `<script nonce="${NONCE}">document.currentScript.previousElementSibling.onclick = function () { ${js} };</script>`; // for the button just before it
export const PRINT = `<button class="print">Print or save as PDF</button>${onPress('print()')}`;
export const MODE_NAME: Record<AnalysisMode, string> = { coverage: 'Coverage', overlap: 'Overlap', pixels: 'Pixel size', brightness: 'Brightness (estimate)', acuity: 'Acuity from seat', cameras: 'What the cameras see' };
const deg = (r: number) => (r * 180 / Math.PI).toFixed(1);
const n = (v: number | null | undefined, d = 2) => (v == null || !Number.isFinite(v) ? '–' : v.toFixed(d));

export interface ReportOptions { viewIds: string[] | 'standard'; photometric: boolean; schedule: boolean; lenses: boolean; lensViews: boolean; surfaces: boolean; settingOut?: boolean; faces?: boolean; points?: boolean; lensRoom?: boolean; power?: boolean; approval?: boolean; structures?: boolean; cameras?: boolean; page?: string; /* only this page (Preview page): 'summary', 'views' or one of the ticks */ }
export const defaultReportOptions = (p: Project): ReportOptions => ({ viewIds: p.views.length ? p.views.map((v) => v.id) : 'standard', photometric: true, schedule: true, lenses: true, lensViews: true, surfaces: true, settingOut: true, faces: true, points: true, lensRoom: true, power: true, approval: true, structures: true, cameras: true });

type Shot = { title: string; sub: string; img: string; mode: AnalysisMode; light: string };

// When no views are saved: the current 3D view in coverage, top and front, plus the two photometric looks.
export function standardViews(): Omit<SavedView, 'id'>[] {
  const vp = app.vp, was = vp.view.value, here = vp.currentView();
  const box = vp.sceneBox(), side = (a: 'x' | 'y' | 'z') => box.max[a] - box.min[a];
  // the whole stage in the picture: a flat view shows 20 / zoom metres high, and the report's wide frames crop a quarter of that
  const flat = (k: 'top' | 'front') => { vp.setView(k); const v = vp.currentView()!; return box.isEmpty() ? v : { ...v, zoom: Math.min(v.zoom, 20 / Math.max(1.45 * side(k === 'top' ? 'z' : 'y'), side('x') / 1.4)) }; };
  const top = flat('top'), front = flat('front');
  if (here) vp.applyView(here); else vp.setView(was);
  const persp = here ?? top;
  return [
    { name: '3D view', mode: 'coverage', ...persp }, { name: 'Plan', mode: 'coverage', ...top },
    { name: 'Elevation', mode: 'overlap', ...front }, { name: '3D view', mode: 'brightness', ...persp },
  ];
}

// The colour scale of a photometric page: smooth for the pixel maps, in steps with their share of the lit area for brightness.
function scaleHtml(p: Project, mode: 'pixels' | 'brightness', stats: SurfaceStats | undefined) {
  const smooth = (caption: string, css: string, ticks: string[], curve = '') => `<table class="scale"><caption>${caption}</caption></table>${curve}<div style="height:5mm;border-radius:1mm;background:${css}"></div><div class="hist-ticks">${ticks.map((t) => `<span>${t}</span>`).join('')}</div>`;
  if (mode === 'pixels' && p.settings.pixelUnit === 'stretch') { const r = stretchShares(stats?.lit ?? []); return `${smooth('Pixel stretch · long side ÷ short side', GOOD_FIRST_CSS, ['1', '1.5', '2 or more'])}
<p><b>${r[0].toFixed(0)} %</b> of the lit surface is fine (${STRETCH_OK} or less), <b>${r[2].toFixed(0)} %</b> is too stretched (over ${STRETCH_MAX}).</p>
<p class="note">1 is a square pixel; 2 is twice as long as it is wide.</p>`; }
  if (mode === 'pixels' && p.settings.pixelUnit === 'sharp') { const r = sharpSpan(stats?.lit ?? []); return `${smooth('Sharpness · % · estimate', SHARP_CSS, ['0 %', '50 %', '100 %'])}
${r ? `<p><b>${r.good.toFixed(0)} %</b> of the lit surface is ${100 * SHARP} % sharp or better.${r.known < 99.5 ? ` Grey stripes: ${(100 - r.known).toFixed(0)} % is lit by lenses whose figures are not known.` : ''}</p>` : ''}
<p class="note">Sharpness is the contrast left in one-pixel lines: 100 % is in focus, 0 % is gone. From the maker’s focal length, F-number and chip size, with each projector focused as in the project. Focus only: a real lens is a little softer, most in the corners.</p>`; }
  const s = p.settings, pix = mode === 'pixels', con = !pix && s.brightnessUnit === 'contrast', steps = s.steps || 8;
  const unit = pix ? s.pixelUnit : s.brightnessUnit;
  const value = (x: { lux: number; pix: number }) => valueOf(s, mode, x);
  const [lo, hi] = (!con && s.autoRange !== false && stats && fitRange(stats.lit.map((x) => ({ v: value(x), area: x.area })))) || (con ? rangeFor(s, mode) : s.ranges[mode]);
  const shares = stats ? bandShares(stats.lit.map((x) => ({ v: value(x), area: x.area })), lo, hi, steps) : new Array(steps).fill(0);
  const lab = (v: number) => con ? `${+v.toFixed(1)}:1` : (Math.abs(hi - lo) >= 20 ? Math.round(v).toLocaleString() : (+v.toFixed(2)).toString());
  const edge = (i: number) => lo + ((hi - lo) * i) / steps;
  const top = Math.max(1, ...shares);
  const rows = Array.from({ length: steps }, (_, i) => steps - 1 - i).map((i) => {
    const r = i === steps - 1 ? `≥ ${lab(edge(i))}` : i === 0 ? `< ${lab(edge(1))}` : `${lab(edge(i))} – ${lab(edge(i + 1))}`;
    const c = bandCss(i, steps);
    return `<tr><td><i class="sq" style="background:${c}"></i></td><td class="n b">${r}</td><td class="barc"><span class="bar" style="width:${(100 * shares[i]) / top}%;background:${c}"></span></td><td class="n">${shares[i].toFixed(0)} %</td></tr>`;
  }).join('');
  const curve = stats?.lit.length ? `<div class="hist">${histogramSvg(stats.lit.map((x) => ({ v: value(x), area: x.area })), lo, hi, '#333')}</div>` : '';
  if (pix) return `${smooth(`${s.pixelUnit === 'mm' ? 'Pixel size' : 'Pixel density'} · ${unit}`, RAMP_CSS, [lab(lo), lab((lo + hi) / 2), `${lab(hi)} ${unit}`], curve)}
<p class="note">Curve: how much of the lit surface has each value. ${s.pixelUnit === 'mm' ? 'Smaller' : 'Higher'} is sharper.</p>`;
  const hist = curve && `${curve}<div class="hist-ticks"><span>${lab(lo)}</span><span>${lab((lo + hi) / 2)}</span><span>${lab(hi)}${con ? '' : ` ${unit}`}</span></div><p class="note">Histogram: share of the lit surface at each value.</p>`;
  return `${hist}<table class="scale"><caption>${con ? `Contrast in ${s.ambient ?? 0} lx ambient` : `Brightness · ${unit}`} · estimate</caption>${rows}</table>
<p class="note">Bars: share of the lit surface in each step.</p>`;
}

export const legendLine = (mode: AnalysisMode) => ({
  coverage: coverageLook.value === 'projector' ? 'Colour = projector · striped = blend · dark red = shadow' : coverageLook.value === 'halftone' ? 'Dots = lit · bigger dots = blend · dark = shadow' : 'Coloured = lit · brighter = more light · dark = shadow',
  overlap: 'Green 1 projector · yellow 2 · red 3 or more',
  acuity: 'Green: pixels can’t be seen · yellow 1′: the limit of the eye · red 2′ or more: visible pixels',
  cameras: 'Colour = camera · striped = 2 or more · dark red = hidden from them',
  pixels: 'Smooth scale: see the photometric page', brightness: 'Stepped scale: see the photometric page',
}[mode]);

// The 3D view's auto range is fitted by the legend only for the mode on screen: fit both here, so every snapshot's colours match the report's scales.
export function fitAutoRanges(p: Project, stats: SurfaceStats | undefined) {
  if (p.settings.autoRange === false || !stats) return;
  for (const key of ['pixels', 'brightness'] as const) {
    const f = fitRange(stats.lit.map((x) => ({ v: valueOf(p.settings, key, x), area: x.area })));
    if (f) autoFit.value = { ...autoFit.value, [key]: f };
  }
}

// Lux or nits for the report's brightness figures, mm or px/m for its pixels; contrast, stretch and sharpness have pages of their own, whatever the legend shows now.
export const inLight = (p: Project): Project => ({ ...p, settings: { ...p.settings, ...(p.settings.brightnessUnit === 'contrast' && { brightnessUnit: 'lux' as const }), ...((p.settings.pixelUnit === 'stretch' || p.settings.pixelUnit === 'sharp') && { pixelUnit: 'mm' as const }) } });
export const inContrast = (p: Project): Project => ({ ...p, settings: { ...p.settings, brightnessUnit: 'contrast' } });
const inMap = (p: Project, pixelUnit: Settings['pixelUnit']): Project => ({ ...p, settings: { ...p.settings, pixelUnit } });
export const GAIN_NOTE = 'Nits include each surface’s gain, seen from straight in front; lux does not depend on it.';
type Span = SurfaceStats['lux'];
export const ratio = (lux: number, ambient: number) => `${contrastRatio(lux, ambient).toFixed(1)}:1`;
// Small print under a view: average light and contrast on the surfaces that picture shows.
export const viewLight = (light: { lux: number; nits: number } | null, s: Settings) => light == null ? 'No lit surface faces this view'
  : `Avg ${s.brightnessUnit === 'nits' ? `${light.nits.toFixed(0)} nits` : `${light.lux.toFixed(0)} lux`}${s.ambient ? ` · contrast ${ratio(light.lux, s.ambient)} in ${s.ambient} lx ambient` : ''} (estimate)`;
const CONTRAST_NOTE = 'Contrast = (projector + ambient) ÷ ambient. Under 3:1 looks washed out, 3 to 5 weak, 5 to 10 readable, 10:1 or more strong. An estimate: the projector’s own black level is not included.';

// Takes the report's pictures, each with its small print. Light that a view hides (the inside of a dome seen from outside) is shown as an X-ray.
export async function photographer(ids: string[], s: Settings, sharp = 1) {
  const meter = await lightMeter(ids), vp = app.vp;
  return (v: Omit<SavedView, 'id'>, w: number, h: number, unit: ShotUnit = v.mode === 'pixels' ? s.pixelUnit : s.brightnessUnit) => {
    const size = [w, h].map((x) => Math.round(x * sharp)) as [number, number], img = vp.snapshot(v, ...size, unit), seen = meter(vp.shotCamera), all = meter(vp.shotCamera, true);
    if (!all || (seen?.area ?? 0) > 0.05 * all.area) return { img, light: viewLight(seen, s) };
    return { img: vp.snapshot(v, ...size, unit, undefined, true), light: `X-ray, the light is inside · ${viewLight(all, s)}` };
  };
}

// step: told how far it is, and gets the time to show it.
export async function reportHtml(opts: ReportOptions = defaultReportOptions(app.store.project.value), step: Step = async () => {}): Promise<string> {
  const p = inLight(app.store.project.value), s = p.settings, vp = app.vp, nits = s.brightnessUnit === 'nits', amb = s.ambient ?? 0;
  const layer = p.layers.find((l) => l.id === p.activeLayerId)!;
  const prj = app.actions.activeProjectors();
  const facts = new Map(prj.map((x) => [x.id, projectorFacts(x, vp.probe, s.efficiency)]));
  const shown = resolveScene(p).surfaces.filter((x) => x.visible && takesLight(x)); // not truss, scaffold or surfaces set to take no light
  const design = resolveDesign(p.report, loadDefaultDesign()), paper = sheetOf(design), most = (rows: number) => Math.floor(rows * paper.rows);
  const all = (await computeStats(shown.map((x) => x.id)))?.stats;
  const b = (x: { lux: Span; nits: Span }, k: keyof Span) => (nits ? x.nits : x.lux)[k].toFixed(0);
  fitAutoRanges(p, all);

  // snapshots
  const views: Omit<SavedView, 'id'>[] = opts.viewIds === 'standard' ? standardViews() : p.views.filter((v) => (opts.viewIds as string[]).includes(v.id));
  const shoot = await photographer(shown.map((x) => x.id), s, Math.min(2, Math.max(1, paper.zoom))); // sharper on larger paper
  const wanted = !opts.page || opts.page === 'views' ? views : opts.page === 'summary' ? views.slice(0, 1) : [], shots: Shot[] = [];
  const on = (page: string) => !opts.page || opts.page === page;
  const base = views.find((v) => v.kind === 'persp') ?? views[0];
  const maps = opts.photometric && base ? ([['brightness', p], ...(amb ? [['brightness', inContrast(p)]] : []), ['pixels', p], ['pixels', inMap(p, 'stretch')], ...(all && sharpSpan(all.lit) ? [['pixels', inMap(p, 'sharp')]] : [])] as ['brightness' | 'pixels', Project][]) : [];
  const photo: { mode: 'brightness' | 'pixels'; q: Project; con: boolean; img: string }[] = [], lensShots: { x: Projector; img: string }[] = [], lenses = opts.lensViews ? prj : [];
  const steps = wanted.length + maps.length + lenses.length + 5; // the pictures, and five steps for the figures
  let done = 0;
  const next = () => step(++done / steps);
  await next();
  for (const v of wanted) { shots.push({ title: v.name, sub: MODE_NAME[v.mode], mode: v.mode, ...shoot(v, 1400, 900) }); await next(); }
  for (const [m, q] of maps) { photo.push({ mode: m, q, con: q.settings.brightnessUnit === 'contrast', img: shoot({ ...base, mode: m }, 1400, 900, m === 'pixels' ? q.settings.pixelUnit : q.settings.brightnessUnit).img }); await next(); }
  for (const x of lenses) { lensShots.push({ x, img: vp.snapshot({ lens: x.id, mode: 'coverage' }, Math.round(600 * aspect(x)), 600) }); await next(); }
  const star = p.views.find((v) => v.id === p.defaultViewId); // the starred view leads page 1, also when it is not ticked for the Views pages
  const hero = star ? shots[views.indexOf(star)]?.img ?? shoot(star, 1400, 900).img : shots[0]?.img;

  const api = createAppApi(app);
  const extra = reportSections.value.map((sec) => { try { return sec.render(api); } catch { return ''; } }).join('');
  const totalLm = prj.reduce((a, x) => a + totalLumens(x), 0);
  const used = modelTotals(prj);
  const pages: string[] = [], { detailsHtml, checksHtml, settingOutPages, SETTING_OUT_CSS } = await import('./setting-out'), pro = await import('./consultant'), { disclaimer, DISCLAIMER_CSS } = await import('./disclaimer');
  const sims: (Simulated | undefined)[] = [], says = (k?: Simulated) => { while (sims.length < pages.length) sims.push(k); }; // what the pages just added say at the bottom
  const seen = await pro.study(prj, shown, facts, paper.rows);
  const checks = checksHtml(design, prj, facts, resolveScene(p).surfaces, all ? { lit: all.coveredPct, lux: all.lux.avg, contrast: amb ? contrastRatio(all.lux.avg, amb) : null, pixel: all.pixelMm.avg, ambient: amb, worst: seen.worst } : null);

  const sides = pro.sidesTable(seen); // a dome lit inside and outside has no single average

  const split = shown.flatMap((x) => pro.sidesOf(seen, x.id) ?? []).map((x) => ({ name: `${esc(x.name)}: `, r: x.r })), parts = sides && split.length ? split : all ? [{ name: '', r: all }] : [];

  // 1 summary
  if (on('summary')) pages.push(`<section class="page summary"><div class="hero">${hero ? `<img src="${hero}" alt="">` : ''}${detailsHtml(design)}${pro.toClose(seen, checks.fails)}</div><div>
<div class="kpis"><div><b>${countUnits(prj)}</b>projectors</div><div><b>${totalLm.toLocaleString()}</b>lumens in total</div>
${all && !sides ? `<div><b>${all.coveredPct.toFixed(0)}%</b>lit</div><div><b>${all.blendPct.toFixed(0)}%</b>in blend</div><div><b>${all.shadowPct.toFixed(0)}%</b>in shadow</div>
<div><b>${b(all, 'avg')}</b>avg ${nits ? 'nits' : 'lux'} (estimate)</div>${amb ? `<div><b>${ratio(all.lux.avg, amb)}</b>avg contrast in ${amb} lx ambient (estimate)</div>` : ''}<div><b>${all.pixelMm.avg.toFixed(1)}</b>avg pixel mm</div>` : ''}</div>${sides}
${all && !sides ? '<p class="note">Of the area the projectors can face: the back and the inside of a building do not count.</p>' : ''}
${checks.html}
<h2>Projectors used</h2><table class="used"><tr><th>Projector</th><th>Lens</th><th class="n">Qty</th><th class="n">Total lumens</th></tr>
${used.slice(0, 12).map(({ x, n: c, lumens }) => `<tr><td>${esc(`${x.brand} ${x.model}`)}</td><td>${esc(x.lensName)}</td><td class="n b">${c}</td><td class="n">${lumens.toLocaleString()}</td></tr>`).join('')}
${used.length > 12 ? `<tr><td colspan="4">and ${used.length - 12} more kinds, on the Projectors and lenses page</td></tr>` : ''}<tr class="total"><td colspan="2">Total</td><td class="n">${countUnits(prj)}</td><td class="n">${totalLm.toLocaleString()}</td></tr></table>
${extra}</div></section>`);
  says('general');

  // 2 views, four to a page, six upright
  const four = design.portrait ? 6 : 4;
  if (on('views')) for (let i = 0; i < shots.length; i += four) pages.push(`<section class="page"><h2>Views</h2><div class="grid4">${shots.slice(i, i + four).map((v) => `<figure><img src="${v.img}" alt=""><figcaption><b>${esc(v.title)}</b> · ${v.sub}<br><small>${v.light}</small><br><small>${legendLine(v.mode)}</small></figcaption></figure>`).join('')}</div></section>`);
  says('pictures');

  // 2b plan and section with dimensions
  if (opts.settingOut !== false && prj.length) pages.push(...settingOutPages(prj, facts, shown.map((x) => x.id), seen.faces, shoot, paper.rows));
  says('place'); await next();
  if (opts.faces !== false) pages.push(...pro.facesPages(seen, shoot)); // 2c face by face, 2d nine points
  says('figures'); await next();
  if (opts.points !== false) pages.push(...pro.pointsPages(seen, shoot));
  says('light'); await next();

  // 3 photometric pages
  for (const ph of photo) { pages.push(`<section class="page photo"><h2>${ph.mode === 'pixels' ? ({ stretch: 'Pixel stretch', sharp: 'Sharpness (estimate)' }[ph.q.settings.pixelUnit as string] ?? 'Pixel size') : ph.con ? 'Contrast in ambient light (estimate)' : 'Brightness (estimate)'}</h2><div class="pgrid"><img src="${ph.img}" alt="">
<div>${scaleHtml(ph.q, ph.mode, all)}
${all ? `<table><tr><th></th><th class="n">min</th><th class="n">avg</th><th class="n">max</th></tr>${parts.map(({ name, r }) => ph.mode === 'pixels' && ph.q.settings.pixelUnit === 'sharp'
    ? ((q) => (q ? `<tr><th>${name}Sharpness %</th>${(['min', 'avg', 'max'] as const).map((k) => `<td class="n">${(100 * q[k]).toFixed(0)}</td>`).join('')}</tr>` : ''))(sharpSpan(r.lit)) : ph.mode === 'pixels' && ph.q.settings.pixelUnit === 'stretch'
    ? `<tr><th>${name}Stretch</th>${(['min', 'avg', 'max'] as const).map((k) => `<td class="n">${r.stretch[k].toFixed(1)}</td>`).join('')}</tr>` : ph.mode === 'pixels'
    ? `<tr><th>${name}Pixel mm</th>${(['min', 'avg', 'max'] as const).map((k) => `<td class="n">${r.pixelMm[k].toFixed(1)}</td>`).join('')}</tr>`
    : `<tr><th>${name}${nits ? 'Nits' : 'Lux'}</th>${(['min', 'avg', 'max'] as const).map((k) => `<td class="n">${b(r, k)}</td>`).join('')}</tr>${s.ambient ? `<tr><th>${name}Contrast</th>${(['min', 'avg', 'max'] as const).map((k) => `<td class="n">${contrastRatio(r.lux[k], s.ambient!).toFixed(1)}:1</td>`).join('')}</tr>` : ''}`).join('')}</table>` : ''}${ph.con ? `${all && !sides ? `<p>On average the image looks <b>${contrastWord(contrastRatio(all.lux.avg, amb))}</b> in ${amb} lx of ambient light.</p>` : ''}<p class="note">${CONTRAST_NOTE}</p>` : ''}
</div></div></section>`); says(ph.mode === 'pixels' ? (ph.q.settings.pixelUnit === 'sharp' ? 'lens' : 'pixels') : ph.con ? 'contrast' : 'light'); }

  // 4 surfaces
  if (opts.surfaces && shown.length) {
    const rows: { name: string; gain: number; r: SurfaceStats | undefined }[] = [];
    for (const x of shown) for (const y of pro.sidesOf(seen, x.id) ?? [null]) rows.push(y ? { ...y, gain: gainOf(x) } : { name: x.rear ? `${x.name} (rear projection)` : x.name, gain: gainOf(x), r: (await computeStats([x.id]))?.stats });
    for (let i = 0; i < rows.length; i += most(22)) pages.push(`<section class="page"><h2>Surfaces</h2><table><tr><th>Surface</th><th class="n">Gain</th><th class="n">Lit</th><th class="n">Blend</th><th class="n">Shadow</th><th class="n">Min ${nits ? 'nits' : 'lux'}</th><th class="n">Avg</th><th class="n">Max</th>${amb ? '<th class="n">Min contrast</th><th class="n">Avg</th>' : ''}<th class="n">Min pixel mm</th><th class="n">Avg</th><th class="n">Max</th><th class="n">Avg stretch</th></tr>
${rows.slice(i, i + most(22)).map(({ name, gain, r }) => r ? `<tr><td>${esc(name)}</td><td class="n">${gain}</td><td class="n">${r.coveredPct.toFixed(0)}%</td><td class="n">${r.blendPct.toFixed(0)}%</td><td class="n">${r.shadowPct.toFixed(0)}%</td><td class="n">${b(r, 'min')}</td><td class="n">${b(r, 'avg')}</td><td class="n">${b(r, 'max')}</td>${amb ? `<td class="n">${ratio(r.lux.min, amb)}</td><td class="n">${ratio(r.lux.avg, amb)}</td>` : ''}<td class="n">${r.pixelMm.min.toFixed(1)}</td><td class="n">${r.pixelMm.avg.toFixed(1)}</td><td class="n">${r.pixelMm.max.toFixed(1)}</td><td class="n">${r.stretch.avg.toFixed(1)}</td></tr>` : '').join('')}</table></section>`);
  }

  // 5 projector schedule: every parameter
  if (opts.schedule && prj.length) {
    const parent = (id?: string) => (id ? esc(p.nodes.find((x) => x.id === id)?.name ?? '') : '');
    type Row = { x: Projector; f: ReturnType<typeof projectorFacts> };
    const name = ({ x }: Row) => `<i class="sw" style="background:${esc(x.color)}"></i>${esc(x.name)}${x.stack ? ` ×${x.stack.units}` : ''}`;
    // [heading, cell, numbers?]; upright the columns make two tables, one under the other
    const what: [string, (r: Row) => string | number, boolean?][] = [
      ['Name', name], ['Brand · model', ({ x }) => esc(`${x.brand} ${x.model}`)], ['Lens', ({ x }) => `${esc(x.lensName)}${x.mirror?.on ? ` · fold mirror ${Math.round(x.mirror.width * 1000)}×${Math.round(x.mirror.height * 1000)} mm` : ''}`],
      ['Lumens', ({ x }) => x.lumens.toLocaleString(), true], ['Resolution', ({ x }) => `${x.resX}×${x.resY}`, true], ['Throw used', ({ x }) => x.throwRatio.toFixed(2), true], ['Lens range', ({ x }) => `${x.limits.throwMin}–${x.limits.throwMax}`, true],
      ['Shift H / V %', ({ x }) => `${x.shiftH.toFixed(0)} / ${x.shiftV.toFixed(0)}`, true]];
    const where: typeof what = [
      ['X / Y / Z m', ({ x }) => toUp(x.position).map((v) => v.toFixed(2)).join(' / '), true], ['Pan / tilt / roll °', ({ x }) => `${deg(x.pan)} / ${deg(x.tilt)} / ${deg(x.roll)}`, true], ['Distance m', ({ f }) => n(f.distance), true],
      ['Image W × H m', ({ x, f }) => (f.imageW ? `${n(f.imageW)} × ${n(f.imageH)}${sizeNote(f, x)}` : '–'), true], ['Pixel mm', ({ f }) => n(f.pixelMm), true], ['Stretch', ({ f }) => (f.stretch == null ? '–' : f.stretch.toFixed(1)), true],
      [`${nits ? 'Nits' : 'Lux'} est.`, ({ f }) => (f.lux == null ? '–' : (nits ? f.nits! : f.lux).toFixed(0)), true], ...(amb ? [['Contrast est.', ({ f }: Row) => (f.lux == null ? '–' : ratio(f.lux, amb)), true] as (typeof what)[number]] : []), ['Child of', ({ x }) => parent(x.parentId)]];
    const table = (cols: typeof what, list: Projector[]) => `<table class="wide"><tr>${cols.map(([h, , num]) => `<th${num ? ' class="n"' : ''}>${h}</th>`).join('')}</tr>
${list.map((x) => `<tr>${cols.map(([, cell, num]) => `<td${num ? ' class="n"' : ''}>${cell({ x, f: facts.get(x.id)! })}</td>`).join('')}</tr>`).join('')}</table>`;
    for (let i = 0; i < prj.length; i += 12) pages.push(`<section class="page"><h2>Projector schedule</h2>${(design.portrait ? [what, [what[0], ...where]] : [[...what, ...where]]).map((cols) => table(cols, prj.slice(i, i + 12))).join('')}
<p class="note">Distance, image size, pixel size, stretch (its long side ÷ short side)${amb ? ', contrast' : ''} and ${nits ? 'nits' : 'lux'} are measured at the image centre on the surface it hits.${prj.some((x) => x.stack) ? ` ×2 and up: a stack on one image. Lumens are per projector, ${nits ? 'nits' : 'lux'} are for the whole stack.` : ''}</p></section>`);
  }

  says('figures'); // surfaces and schedule

  // 6 lenses
  if (opts.lenses && prj.length) {
    // a line per projector with its own throw ratio; model, lens and quantity once, on the first line of their kind
    const rows = used.flatMap(({ x, n: c, list }) => list.map((y, i) => ({ y, first: i === 0 && { x, c } })));
    for (let i = 0; i < rows.length; i += most(22)) pages.push(`<section class="page"><h2>Projectors and lenses</h2><table><tr><th>Brand</th><th>Model</th><th>Lens</th><th class="n">Qty</th><th>Projector</th><th class="n">Throw used</th><th class="n">Throw range</th><th class="n">Shift H %</th><th class="n">Shift V %</th><th class="n">Lumens</th><th class="n">Resolution</th></tr>
${rows.slice(i, i + most(22)).map(({ y, first: k }) => `<tr>${k ? `<td>${esc(k.x.brand)}</td><td>${esc(k.x.model)}</td><td>${esc(k.x.lensName)}</td><td class="n b">${k.c}</td>` : '<td colspan="4"></td>'}<td><i class="sw" style="background:${esc(y.color)}"></i>${esc(y.name)}${y.stack ? ` ×${y.stack.units}` : ''}</td><td class="n b">${y.throwRatio.toFixed(2)}:1</td><td class="n">${y.limits.throwMin}–${y.limits.throwMax}:1</td><td class="n">${y.limits.shiftHMin} to ${y.limits.shiftHMax}</td><td class="n">${y.limits.shiftVMin} to ${y.limits.shiftVMax}</td><td class="n">${y.lumens.toLocaleString()}</td><td class="n">${y.resX}×${y.resY}</td></tr>`).join('')}</table></section>`);
  }

  says(); // the makers' data
  if (opts.lensRoom !== false && prj.length) pages.push(...pro.lensPages(seen));
  says('lens');
  if (opts.power !== false && prj.length) pages.push(...pro.powerPages(seen));

  // 6b structures: rental pull list (totals) and what each structure is built from
  // shortcut: one page, so a very long list (30+ structures) runs off it; split into pages if Edgar's jobs get that big.
  const st = structureReport(resolveScene(p).surfaces.filter((x) => x.visible));
  if (opts.structures !== false && st.rows.length) pages.push(`<section class="page"><h2>Structures</h2><div class="cols2"><div><h3>Totals</h3><table><tr><th>Piece</th><th class="n">Qty</th></tr>
${st.totals.map((x) => `<tr><td>${esc(x.name)}</td><td class="n b">${x.count}</td></tr>`).join('')}</table></div><div><h3>Per structure</h3><table><tr><th>Structure</th><th>Pieces</th></tr>
${st.rows.map((r) => `<tr><td>${esc(r.name)}</td><td>${r.pieces.map((x) => `${x.count} × ${esc(x.name)}`).join('<br>')}</td></tr>`).join('')}</table></div></div>
<p class="note">Catalogue sizes for planning (30 cm truss, Layher Allround). No load check: the rigger signs the structures off.</p></section>`);

  says();

  // 6c calibration cameras: what each one is, where it stands and what it sees
  const cams = opts.cameras !== false ? resolveScene(p).cameras : [];
  if (cams.length) {
    const figs = await cameraFigures(), share = (v?: number) => (v == null ? '–' : `${v > 99.5 ? 100 : Math.floor(v)}%`);
    for (let i = 0; i < cams.length; i += most(16)) pages.push(`<section class="page"><h2>Calibration cameras</h2><table>
<tr><th>Name</th><th>Kit</th><th class="n">Field of view</th><th>Sensor</th><th class="n">Pixels</th><th class="n">X / Y / Z m</th><th class="n">Pan / tilt / roll °</th><th class="n">Images fully seen</th></tr>
${cams.slice(i, i + most(16)).map((c) => { const l = cameraLens(c), full = figs?.rows.filter((r) => (r.each.get(c.id)?.seen ?? 0) > 99.5).length; return `<tr><td><i class="sw" style="background:${esc(c.color)}"></i>${esc(c.name)}</td><td>${esc(c.model)}</td><td class="n">${c.fovH.toFixed(1)}° × ${c.fovV.toFixed(1)}°</td><td>${esc(c.sensor)}</td><td class="n">${c.resX} × ${c.resY}</td><td class="n">${toUp(c.position).map((v) => v.toFixed(2)).join(' / ')}</td><td class="n">${[l.pan, l.tilt, l.roll].map((v) => deg(v).replace(/^-0\.0$/, '0.0')).join(' / ')}</td><td class="n">${full == null ? '–' : `${full} of ${figs!.rows.length}`}</td></tr>`; }).join('')}</table>
<p class="note">Kit figures as VIOSO publishes them. Lens distortion is not published and not included.</p></section>`);
    for (let i = 0; figs && i < figs.rows.length; i += most(28)) pages.push(`<section class="page"><h2>What the cameras see</h2><table>
<tr><th>Projector</th><th class="n">Seen by the cameras</th><th class="n">Hidden from them</th><th>Seen by</th><th class="n">Camera px per projector px, lowest</th><th class="n">average</th></tr>
${figs.rows.slice(i, i + most(28)).map(({ projector: x, each, all: v }) => `<tr><td><i class="sw" style="background:${esc(x.color)}"></i>${esc(x.name)}</td><td class="n b">${share(v.seen)}</td><td class="n">${share(v.hidden)}</td><td>${cams.filter((c) => (each.get(c.id)?.seen ?? 0) > 0).map((c) => `${esc(c.name)} ${share(each.get(c.id)!.seen)}`).join(', ') || '–'}</td><td class="n">${n(v.ratio?.min, 1)}</td><td class="n">${n(v.ratio?.avg, 1)}</td></tr>`).join('')}</table>
<p class="note">Share of each projector's image on the surfaces that the cameras have in their picture with nothing in the way.</p></section>`);
    says('place');
    const pics = cams.map((c) => ({ c, img: vp.snapshot({ lens: c.id, mode: 'coverage' }, Math.round(600 * cameraAspect(c)), 600) }));
    for (let i = 0; i < pics.length; i += 6) pages.push(`<section class="page"><h2>Through each camera</h2><div class="grid6">${pics.slice(i, i + 6).map(({ c, img }) => `<figure><img src="${img}" alt="" style="width:auto;max-width:100%"><figcaption><i class="sw" style="background:${esc(c.color)}"></i><b>${esc(c.name)}</b> · ${esc(c.model)} · ${esc(c.lens)}</figcaption></figure>`).join('')}</div></section>`);
  }

  // 7 through-lens views, six to a page
  for (let i = 0; i < lensShots.length; i += 6) pages.push(`<section class="page"><h2>Through each lens</h2><div class="grid6">${lensShots.slice(i, i + 6).map(({ x, img }) => `<figure><img src="${img}" alt=""><figcaption><i class="sw" style="background:${esc(x.color)}"></i><b>${esc(x.name)}</b> · ${esc(x.model)} · ${x.throwRatio.toFixed(2)}:1</figcaption></figure>`).join('')}</div></section>`);

  says('pictures');
  if (opts.approval !== false) pages.push(pro.approvalPage(seen, design)); // the last page, for signing

  const total = pages.length, logo = await logoHtml(p, design.logo, false), doc = [textOf(design, 'docNo'), textOf(design, 'revision')].filter(Boolean).map((x) => `${esc(x)} · `).join('');
  const head = (i: number) => `<header>${logo}<h1>${esc(projectTitle(p))}</h1><span>${doc}Option <b>${esc(layer.name)}</b> · ${new Date().toLocaleDateString()} · page ${i + 1} of ${total}</span></header>`;
  const foot = (i: number) => `<footer>${disclaimer(sims[i])}Brightness figures are planning estimates: lumens × ${s.efficiency} efficiency over the lit area, adjusted for angle. Nits include the surface’s gain, lux does not. ${s.ambient ? `Contrast is against ${s.ambient} lx of ambient light, which lux and nits leave out.` : 'No ambient light (a dark site).'} Made with PJxSim.</footer>`;
  return `<!doctype html><html><head>${GUARD}<title>${esc(projectTitle(p))} report</title><style>
@page { size: ${paper.page}; margin: 10mm; }
* { box-sizing: border-box; } body { font: 8.5pt/1.35 system-ui, -apple-system, sans-serif; color: #1a1a1a; margin: 0; }
.sheet { width: ${paper.w}mm; height: ${paper.h}mm; display: flex; flex-direction: column; overflow: hidden; contain: size layout; break-after: page; }
.sheet > * { zoom: ${paper.zoom.toFixed(4)}; } .sheet > section { flex: 1; min-height: 0; }
header { display: flex; justify-content: space-between; align-items: baseline; border-bottom: 1.5pt solid #1a1a1a; padding-bottom: 2mm; margin-bottom: 3mm; }
header .logo { width: auto; height: 7mm; max-width: 60mm; object-fit: contain; border-radius: 0; background: none; align-self: center; margin-right: 4mm; }
.sheet:first-of-type header .logo { height: 14mm; } header h1 { flex: 1; } header:has(.logo) { align-items: center; } /* larger on page 1, which has room to spare */
h1 { font-size: 15pt; margin: 0; } h2 { font-size: 11pt; margin: 0 0 2mm; }
img { width: 100%; display: block; border-radius: 1.5mm; background: #1a1a1a; object-fit: cover; }
table { width: 100%; border-collapse: collapse; margin-bottom: 3mm; } th, td { text-align: left; padding: .7mm 1.4mm; border-bottom: .4pt solid #d6d6d6; font-variant-numeric: tabular-nums; vertical-align: top; }
td.n, th.n { text-align: right; } .b { font-weight: 600; } td:first-child { white-space: nowrap; } i.sw { display: inline-block; width: 2.4mm; height: 2.4mm; border-radius: 50%; margin-right: 1.4mm; }
table.wide { font-size: 7.2pt; } .note { font-size: 7.5pt; color: #5a5a5a; margin: 1mm 0; }
.total td { font-weight: 600; border-top: .8pt solid #1a1a1a; border-bottom: 0; }
.summary { display: flex; gap: 6mm; } .summary > * { flex: 1; min-width: 0; } .summary .hero { flex: 0 0 150mm; display: flex; flex-direction: column; min-height: 0; } .hero > * { flex: none; } .summary .hero img { flex: 0 1 100mm; min-height: 40mm; } /* the picture gives way to a long page 1 */
.kpis { display: flex; flex-wrap: wrap; gap: 3mm 6mm; margin: 0 0 3mm; } .kpis div b { display: block; font-size: 13pt; }
.cols2 { display: grid; grid-template-columns: 1fr 1fr; gap: 5mm; align-items: start; } h3 { font-size: 9.5pt; margin: 0 0 1.5mm; }
.grid4 { display: grid; grid-template-columns: 1fr 1fr; gap: 3mm 5mm; } .grid4 img { height: 62mm; }
.grid6 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 3mm 4mm; } .grid6 img { height: 50mm; object-fit: contain; }
figure { margin: 0; } ${SETTING_OUT_CSS} ${pro.CONSULTANT_CSS} ${pro.DOME_CSS} figcaption { margin-top: 1mm; }
.pgrid { display: grid; grid-template-columns: 170mm 1fr; gap: 6mm; } .pgrid img { height: 110mm; }
.hist { height: 22mm; border-bottom: 1px solid #999; } .hist-ticks { display: flex; justify-content: space-between; font-size: 7.5pt; color: #5a5a5a; }
table.scale caption { text-align: left; font-weight: 600; font-size: 10pt; margin-bottom: 1.5mm; } table.scale td { border: 0; padding: .5mm 1.4mm; font-size: 9.5pt; }
i.sq { display: block; width: 5mm; height: 4mm; border-radius: .8mm; } td.barc { width: 40%; } span.bar { display: block; height: 2.6mm; border-radius: 1.3mm; min-width: .4mm; }
.drawings, .four, .domes, .signal { max-width: 277mm; } ${design.portrait ? UPRIGHT : ''}
${DISCLAIMER_CSS} .sim-note { display: block; color: #1a1a1a; margin-bottom: .6mm; }
footer { font-size: 7pt; color: #5a5a5a; border-top: .4pt solid #d6d6d6; padding-top: 1.5mm; margin-top: 2mm; }
.print { position: fixed; top: 8px; right: 8px; padding: 6px 12px; } @media print { .print { display: none; } }
@media screen { html { background: #d9d9d9; } body { width: max-content; margin: 16px auto; } .sheet { background: #fff; padding: 10mm; box-sizing: content-box; box-shadow: 0 4px 20px rgba(0,0,0,.15); margin-bottom: 16px; } }
</style></head><body>${PRINT}
${pages.map((pg, i) => `<div class="sheet">${head(i)}${pg}${foot(i)}</div>`).join('\n')}
</body></html>`;
}

// Upright paper is 215 mm wide on these pages: what stands side by side on a wide page goes one above the other.
const UPRIGHT = `.summary, .pgrid, .points, section.cols2, .drawings:has(.drawing) { grid-template-columns: 1fr; align-content: start; } section.summary { display: flex; flex-direction: column; } .summary > * { flex: none; } .summary .hero { flex: 0 1 auto; } .summary .hero img { flex-basis: 92mm; } .pgrid img { height: 114mm; }
.grid4 img { height: 68mm; } .grid6 { grid-template-columns: 1fr 1fr; } .grid6 img { height: 60mm; }
.domes { grid-template-columns: 1fr 1fr; } .above, .above.small { grid-template-columns: 62mm 62mm 1fr; } .domes > :nth-child(3), .above > :nth-child(4) { grid-column: 1 / -1; } .rings { grid-template-columns: 1fr; } .rings .ball { max-width: 82mm; }`;

// On a tablet: a way back to the app (Edgar). Opened from the Home Screen icon the report has no tabs or Back of its own, so when
// closing it is not allowed the button loads the app again, with the project as it was last saved by itself.
const withBack = (html: string) => (document.documentElement.classList.contains('touch') ? html.replace('<body>', `<body><style>
.print { top: 10px; height: 48px; padding: 0 20px; font: 600 18px system-ui, sans-serif; color: #fff; background: #1d1d1d; border: 1px solid #555; border-radius: 12px; } .print.back { left: 10px; right: auto; }
@media screen { body { padding-top: 60px; } }</style><button class="print back">‹ Back to PJxSim</button>${onPress(`window.close(); setTimeout(function () { location.replace('${location.href.split('#')[0].replace(/'/g, '%27')}'); }, 400)`)}`) : html);

// One page with a tab for each zone's report. Each is a document of its own in there, so its Print button makes a PDF of that zone only.
const zonesPage = (name: string, list: { zone: string; title: string; html: string }[]) => `<!doctype html><html><head>${GUARD}<title>${esc(list[0].title)}</title><style>
body { margin: 0; height: 100vh; box-sizing: border-box; display: flex; flex-direction: column; font: 14px system-ui, -apple-system, sans-serif; background: #1d1d1d; color: #fff; }
nav { display: flex; gap: 6px; align-items: center; padding: 8px 12px; overflow-x: auto; } nav b { margin-right: 8px; white-space: nowrap; }
nav button { font: inherit; color: inherit; background: none; border: 1px solid #555; border-radius: 8px; padding: 6px 12px; white-space: nowrap; cursor: pointer; } nav button[aria-pressed=true] { background: #fff; color: #111; }
iframe { flex: 1; border: 0; background: #d9d9d9; } iframe[hidden] { display: none; }
</style></head><body><nav aria-label="Zones"><b>${esc(name)}</b>${list.map((x, i) => `<button aria-pressed="${!i}" data-title="${esc(x.title)}">${esc(x.zone)}</button>${onPress(`show(${i})`)}`).join('')}</nav>
${list.map((x, i) => `<iframe title="${esc(x.zone)}"${i ? ' hidden' : ''} srcdoc="${esc(x.html)}"></iframe>`).join('\n')}
<script nonce="${NONCE}">function show(n) { document.querySelectorAll('iframe').forEach(function (f, i) { f.hidden = i !== n; }); document.querySelectorAll('nav button').forEach(function (b, i) { b.setAttribute('aria-pressed', i === n); if (i === n) document.title = b.dataset.title; }); }</script>
</body></html>`;

// A preview of one page: as large as the window allows on screen, its own size on paper.
const fullPage = (html: string, why = 'This page has nothing to show in this project.') => html.replace('</body>', () => `${/<(div class="sheet|section class="pg)/.test(html) ? '' : `<p class="none"><b>Not in the report yet</b><br>${why}</p><style>.print { display: none; } html, body { background: #1d1d1d !important; margin: 0; } .none { font: 18px/1.6 system-ui, sans-serif; color: #fff; margin: 0; padding: 30vh max(24px, 50vw - 320px); width: 100vw; box-sizing: border-box; text-align: center; }</style>`}
<style id="fit"></style><script nonce="${NONCE}">(function () { var one = document.querySelector('.sheet, .pg'), w = one && one.offsetWidth, h = one && one.offsetHeight;
function fit() { if (one) document.getElementById('fit').textContent = '@media screen { body { margin: 0 auto; } .sheet, .pg { margin-bottom: 0; zoom: ' + Math.min(document.documentElement.clientWidth / w, innerHeight / h) + '; } }'; }
fit(); addEventListener('resize', fit); })();</script></body>`);

// everyZone: a report for each zone of the project; the views ticked count for the open one, the others show all of theirs.
// page: just that page, filling the window (Preview page); in the Technical layout it is one of the ticks, 'summary' or 'views'.
export async function openReport(opts?: ReportOptions, layout: 'technical' | 'presentation' = 'technical', everyZone = false, page?: string) {
  const own = app.store.project.value, one = async (step: Step, o = opts) => {
    if (!page) return layout === 'presentation' ? presentationHtml(undefined, step) : reportHtml(o, step);
    if (layout === 'presentation') return fullPage(await presentationHtml(page, step), emptyPage(app.store.project.value, page)?.[1]);
    const all = o ?? defaultReportOptions(own), off = Object.fromEntries(Object.entries(all).filter(([, v]) => v === true).map(([k]) => [k, false]));
    return fullPage(await reportHtml({ ...all, ...off, [page]: true, page }, step), emptyPage(app.store.project.value, page)?.[1]);
  };
  const all = async (step: Step) => {
    const list: { zone: string; title: string; html: string }[] = [], zones = own.zones ?? [];
    await onStage(zones.map((z) => inZone(own, z.id)), async (p) => {
      list.push({ zone: zones[list.length].name, title: `${projectTitle(p)} report`, html: await one((at) => step(((at ?? 0) + list.length) / zones.length), p === own || !opts ? opts : { ...opts, viewIds: defaultReportOptions(p).viewIds }) });
    });
    return zonesPage(own.name, list);
  };
  const make = async (step: Step) => { // the report counts every projector, whatever is soloed on screen
    const was = solo.value, sel = app.store.selection.value;
    solo.value = null; app.actions.select([]); // nor the blue of what is selected
    const free = hold();
    try { await step(0); return await (everyZone ? all(step) : one(step)); } finally { free(); solo.value = was; app.actions.select(sel); }
  };
  if (isDesktop) { // no pop-up tabs in the desktop app: the report opens in the default browser to print or save as PDF
    const bar = progress('Making the report…', 0);
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      await invoke('open_report', { name: `${app.store.project.value.name}${page ? ' page' : ''}`, html: await make(bar.step) });
    } catch (e) { toast(`Could not open the report: ${e}`); }
    finally { bar.close(); }
    return;
  }
  if ((globalThis as any).claude?.use) { // the claude.ai preview blocks pop-ups and printing
    const file = `${app.store.project.value.name.replace(/[^\w-]+/g, '_') || 'project'}-${page ? 'page' : 'report'}.html`;
    const bar = progress('Making the report…', 0);
    try {
      // Installed as an app, and once the person allows it: a temporary file, opened in the default browser. Anywhere else: save the page.
      const desktop = await (globalThis as any).claude.use('desktop');
      let dir = '';
      if (desktop?.shell) try { dir = await desktop.os.tmpdir(); } catch { /* not allowed: save the file instead */ }
      const html = await make(bar.step);
      if (dir) try {
        const path = `${dir.replace(/[\\/]$/, '')}${dir.includes('\\') ? '\\' : '/'}${file}`;
        await desktop.fs.writeFile(path, html, 'utf8');
        await desktop.shell.openPath(path);
        return;
      } catch (e: any) { toast(`Could not open the browser: ${e?.message ?? e}`, 8000); }
      const saved = await download(file, html, 'text/html');
      if (saved) toast('Open the saved report file in your browser, then press “Print or save as PDF”', 10000);
    } catch (e) { toast(`Could not make the report: ${e}`, 8000); }
    finally { bar.close(); }
    return;
  }
  const w = window.open('', '_blank') as (Window & typeof globalThis) | null;
  if (!w) return toast('The browser blocked the report tab: allow pop-ups for this page and try again');
  const bar = progress('Making the report…', 0);
  try { const html = withBack(await make(inTab(w, bar.step))); w.document.open(); w.document.write(html); w.document.close(); }
  catch (e) { if (!w.closed) toast(`Could not make the report: ${(e as Error).message ?? e}`, 8000); w.close(); } // closed by the person: they don't want it
  finally { bar.close(); }
}
// The new tab is in front, so the bar shows there too. That tab gives the pauses to draw: the timers of the one behind it are slow.
function inTab(w: Window & typeof globalThis, step: Step): Step {
  const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent');
  w.document.title = 'Making the report…';
  w.document.body.innerHTML = `<style>body { margin: 0; height: 100vh; display: grid; place-content: center; gap: 12px; background: #161616; color: #e4e4e4; font: 15px system-ui, sans-serif; } p { margin: 0; display: flex; justify-content: space-between; }
div { width: min(340px, 80vw); height: 6px; border-radius: 3px; overflow: hidden; background: #343434; } i { display: block; height: 100%; background: ${accent}; transform: scaleX(0); transform-origin: left; }</style><p><span>Making the report…</span><b></b></p><div role="progressbar" aria-label="Making the report" aria-valuemin="0" aria-valuemax="100"><i></i></div>`;
  const [num, line, fill] = ['b', 'div', 'i'].map((x) => w.document.querySelector<HTMLElement>(x)!);
  let drawn = -Infinity;
  return async (at) => {
    if (w.closed) throw new Error('its tab was closed');
    const n = Math.round((at ?? 0) * 100);
    num.textContent = `${n}%`; line.setAttribute('aria-valuenow', String(n)); fill.style.transform = `scaleX(${at ?? 0})`;
    if (w.document.hidden) return step(at);
    void step(at);
    if (performance.now() - drawn < 100) return;
    await new Promise<void>((r) => { w.requestAnimationFrame(() => w.setTimeout(r)); setTimeout(r, 300); }); // 300: it went out of sight or was closed just now
    drawn = performance.now();
  };
}
