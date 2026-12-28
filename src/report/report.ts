// Projection report: pages in a new tab, A4 landscape unless the person chose another paper, saved as PDF with the browser's print dialog.
// Pages: summary, saved views (each with its own analysis), photometric pages with stepped scales,
// the full projector schedule, the lens list and the through-lens views.
import * as THREE from 'three';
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
import { lookCss } from '../analysis/looks';
import { bandCss, RAMP_CSS } from '../analysis/shader';
import { projectorFacts } from './facts';
import { imageOutside } from '../model/frustum';
import { imageLimits } from '../library/library';
import type { Projector } from '../model/types';
// Outside the maker's image size range for the lens: said in the image cell.
export const sizeNote = (f: { imageW: number | null; imageH: number | null }, x: Projector) => {
  const lim = x.ref.lensId === 'custom' ? undefined : imageLimits(x.ref), o = imageOutside({ width: f.imageW!, height: f.imageH! }, lim);
  return !o || !lim ? '' : `<br><b style="color:#c62828">${o === 'big' ? `over the maker's ${Math.round(lim[1] / 0.0254)} in max` : `under the maker's ${Math.round(lim[0] / 0.0254)} in min`}</b>`;
};
import { presentationHtml } from './presentation';
import { logoHtml } from './logo';
import { closeIn, DARK, KEY_CSS, resolveDesign, sheetOf, textOf, type TextKey } from './design';
import type { Block } from './consultant';
import type { Simulated } from './disclaimer';
import { isClassic, loadDefaultDesign } from './design-store';
import { valueOf } from '../ui/Legend';
import { autoFit, coverageLook, rangeFor, shadowsOn, solo } from '../core/view-prefs';
import { download, toast, isDesktop } from '../actions';
import { inZone, projectTitle } from '../model/options';
import { onStage } from '../share/on-stage';
import type { AnalysisMode, Project, SavedView, Settings, ShotUnit, Vec3 } from '../model/types';

export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
// A project file can come from anyone, so a report page runs only the scripts marked with this session's number, and loads nothing from outside.
// One number for all: a zone's report sits in a page that must allow the same scripts.
const NONCE = crypto.randomUUID();
export const GUARD = `<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${NONCE}'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:">`;
const onPress = (js: string) => `<script nonce="${NONCE}">document.currentScript.previousElementSibling.onclick = function () { ${js} };</script>`; // for the button just before it
export const PRINT = `<button class="print">Print or save as PDF</button>${onPress('print()')}`;
export const MODE_NAME: Record<AnalysisMode, string> = { coverage: 'Coverage', overlap: 'Overlap', pixels: 'Pixel size', brightness: 'Brightness (estimate)', acuity: 'Acuity from seat', cameras: 'What the cameras see' };
export const deg = (r: number) => (r * 180 / Math.PI).toFixed(1);
export const n = (v: number | null | undefined, d = 2) => (v == null || !Number.isFinite(v) ? '–' : v.toFixed(d));

export interface ReportOptions { viewIds: string[] | 'standard'; photometric: boolean; schedule: boolean; lenses: boolean; lensViews: boolean; surfaces: boolean; settingOut?: boolean; faces?: boolean; points?: boolean; lensRoom?: boolean; power?: boolean; approval?: boolean; structures?: boolean; cameras?: boolean; page?: string; /* only this page (Preview page): 'summary', 'views' or one of the ticks */ }
export const defaultReportOptions = (p: Project): ReportOptions => ({ viewIds: p.views.length ? p.views.map((v) => v.id) : 'standard', photometric: true, schedule: true, lenses: true, lensViews: true, surfaces: true, settingOut: true, faces: true, points: true, lensRoom: true, power: true, approval: true, structures: true, cameras: true });

type Shot = { title: string; sub: string; img: string; mode: AnalysisMode; light: string };

// The corners of what the projectors shine on, and of the projectors too when `all`.
function litPoints(all = false): Vec3[] {
  const prj = app.actions.activeProjectors(), hit = new Set(prj.map((x) => projectorFacts(x, app.vp.probe, 1).hitSurface)), box = new THREE.Box3();
  for (const id of hit) { const o = id && app.vp.sync.objectFor(id); if (o) box.expandByObject(o); }
  if (box.isEmpty()) return [];
  if (all) for (const x of prj) box.expandByPoint(new THREE.Vector3(...x.position));
  return [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z]);
}
const near = <T extends Parameters<typeof closeIn>[0]>(v: T, close: boolean, all = false) => (close ? closeIn(v, litPoints(all), app.vp.halfTan()) : v);

// When no views are saved: the current 3D view in coverage (close: moved in to what is lit), top and front, plus the two photometric looks.
export function standardViews(close = true): Omit<SavedView, 'id'>[] {
  const vp = app.vp, was = vp.view.value, here = vp.currentView();
  const box = vp.sceneBox(), side = (a: 'x' | 'y' | 'z') => box.max[a] - box.min[a];
  // the whole stage in the picture: a flat view shows 20 / zoom metres high, and the report's wide frames crop a quarter of that
  const flat = (k: 'top' | 'front') => { vp.setView(k); const v = vp.currentView()!; return box.isEmpty() ? v : { ...v, zoom: Math.min(v.zoom, 20 / Math.max(1.45 * side(k === 'top' ? 'z' : 'y'), side('x') / 1.4)) }; };
  const top = flat('top'), front = near(flat('front'), close);
  if (here) vp.applyView(here); else vp.setView(was);
  const persp = here ? near(here, close) : top;
  return [
    { name: '3D view', mode: 'coverage', ...persp }, { name: 'Plan', mode: 'coverage', ...top },
    { name: 'Elevation', mode: 'overlap', ...front }, { name: '3D view', mode: 'brightness', ...persp },
  ];
}
// The standard pictures of the Presentation's pages: 3D, plan, elevation, isometric, and the 3D view with the projectors in it.
export function pageViews(close = true): Omit<SavedView, 'id'>[] {
  const vp = app.vp, [persp, top, front] = standardViews(close), was = vp.currentView(), before = vp.view.value;
  vp.setView('iso'); const iso = vp.currentView()!;
  if (was) vp.applyView(was); else vp.setView(before);
  return [persp, top, front, { name: 'Isometric', mode: 'coverage', ...near(iso, close, true) }, { ...persp, ...(was && near(was, close, true)) }];
}

// The colour scale of a photometric page: smooth for the pixel maps, in steps with their share of the lit area for brightness.
export function scaleHtml(p: Project, mode: 'pixels' | 'brightness', stats: SurfaceStats | undefined, ink = '#333') {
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
  const curve = stats?.lit.length ? `<div class="hist">${histogramSvg(stats.lit.map((x) => ({ v: value(x), area: x.area })), lo, hi, ink)}</div>` : '';
  if (pix) return `${smooth(`${s.pixelUnit === 'mm' ? 'Pixel size' : 'Pixel density'} · ${unit}`, RAMP_CSS, [lab(lo), lab((lo + hi) / 2), `${lab(hi)} ${unit}`], curve)}
<p class="note">Curve: how much of the lit surface has each value. ${s.pixelUnit === 'mm' ? 'Smaller' : 'Higher'} is sharper.</p>`;
  const hist = curve && `${curve}<div class="hist-ticks"><span>${lab(lo)}</span><span>${lab((lo + hi) / 2)}</span><span>${lab(hi)}${con ? '' : ` ${unit}`}</span></div><p class="note">Histogram: share of the lit surface at each value.</p>`;
  return `${hist}<table class="scale"><caption>${con ? `Contrast in ${s.ambient ?? 0} lx ambient` : `Brightness · ${unit}`} · estimate</caption>${rows}</table>
<p class="note">Bars: share of the lit surface in each step.</p>`;
}

// The key under a picture, on one line: the legend of the 3D view, small. A scale is a bar between its lowest and highest value.
export function legendRow(p: Project, mode: AnalysisMode, unit: ShotUnit = mode === 'pixels' ? p.settings.pixelUnit : p.settings.brightnessUnit) {
  const row = (name: string, ...keys: string[]) => `<span class="key"><b>${name}</b>${keys.join('')}</span>`, k = (css: string, words: string) => `<span><i style="background:${css}"></i>${words}</span>`;
  if (mode === 'overlap') return row('Overlap', k('#3ccf6e', '1 projector'), k('#f2d43a', '2'), k('#e8452c', '3 or more'));
  const smooth = (name: string, from: string, css: string, to: string) => row(name, `<span>${from}<i class="scale" style="background:${css}"></i>${to}</span>`);
  if (mode === 'acuity') return smooth(MODE_NAME.acuity, 'pixels can’t be seen', GOOD_FIRST_CSS, 'visible');
  if (mode === 'pixels' && unit === 'stretch') return smooth('Pixel stretch', '1', GOOD_FIRST_CSS, '2 or more');
  if (mode === 'pixels' && unit === 'sharp') return smooth('Sharpness (estimate)', '0 %', SHARP_CSS, '100 %');
  if (mode === 'coverage' || mode === 'cameras') {
    const look = mode === 'coverage' && lookCss(coverageLook.value), own = 'linear-gradient(90deg,#ff6b4a,#3fb6ff)', striped = 'repeating-linear-gradient(45deg,#d4d4d4 0 3px,#808080 3px 6px)', cam = mode === 'cameras';
    return row(MODE_NAME[mode], k(look ? look.light : own, cam ? 'seen, in the camera’s colour' : 'lit'), k(cam || !p.settings.blend ? (look ? look.over : striped) : look ? look.light : own, cam ? '2 or more' : p.settings.blend ? 'blend (faded)' : 'blend'),
      cam || shadowsOn.value ? k(look ? look.shadow : 'repeating-linear-gradient(45deg,#b3141b 0 3px,#2a2a2a 3px 6px)', cam ? 'hidden' : 'shadow') : '');
  }
  const con = mode === 'brightness' && unit === 'contrast', s = con ? inContrast(p).settings : { ...p.settings, ...(mode === 'pixels' ? { pixelUnit: unit as Settings['pixelUnit'] } : { brightnessUnit: unit as Settings['brightnessUnit'] }) };
  const [lo, hi] = rangeFor(s, mode as 'pixels' | 'brightness'), n = mode === 'pixels' ? 0 : s.steps ?? 8, v = (x: number) => (con ? `${+x.toFixed(1)}:1` : hi - lo >= 20 ? Math.round(x).toLocaleString() : `${+x.toFixed(2)}`);
  const bar = n ? `linear-gradient(90deg,${Array.from({ length: n }, (_, i) => `${bandCss(i, n)} ${(100 * i) / n}% ${(100 * (i + 1)) / n}%`).join(',')})` : RAMP_CSS;
  return smooth(mode === 'pixels' ? (unit === 'mm' ? 'Pixel size' : 'Pixel density') : con ? 'Contrast (estimate)' : 'Brightness (estimate)', v(lo), bar, `${v(hi)}${con ? '' : ` ${unit}`}`);
}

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
export const inMap = (p: Project, pixelUnit: Settings['pixelUnit']): Project => ({ ...p, settings: { ...p.settings, pixelUnit } });
export const GAIN_NOTE = 'Nits include each surface’s gain, seen from straight in front; lux does not depend on it.';
type Span = SurfaceStats['lux'];
export const ratio = (lux: number, ambient: number) => `${contrastRatio(lux, ambient).toFixed(1)}:1`;
// Small print under a view: average light and contrast on the surfaces that picture shows.
export const viewLight = (light: { lux: number; nits: number } | null, s: Settings) => light == null ? 'No lit surface faces this view'
  : `Avg ${s.brightnessUnit === 'nits' ? `${light.nits.toFixed(0)} nits` : `${light.lux.toFixed(0)} lux`}${s.ambient ? ` · contrast ${ratio(light.lux, s.ambient)} in ${s.ambient} lx ambient` : ''} (estimate)`;
export const CONTRAST_NOTE = 'Contrast = (projector + ambient) ÷ ambient. Under 3:1 looks washed out, 3 to 5 weak, 5 to 10 readable, 10:1 or more strong. An estimate: the projector’s own black level is not included.';

// Takes the report's pictures, each with its small print. Light that a view hides (the inside of a dome seen from outside) is shown as an X-ray.
export async function photographer(ids: string[], s: Settings, sharp = 1) {
  const meter = await lightMeter(ids), vp = app.vp;
  return (v: Omit<SavedView, 'id'>, w: number, h: number, unit: ShotUnit = v.mode === 'pixels' ? s.pixelUnit : s.brightnessUnit) => {
    const size = [w, h].map((x) => Math.round(x * sharp)) as [number, number], img = vp.snapshot(v, ...size, unit), seen = meter(vp.shotCamera), all = meter(vp.shotCamera, true);
    if (!all || (seen?.area ?? 0) > 0.05 * all.area) return { img, light: viewLight(seen, s) };
    return { img: vp.snapshot(v, ...size, unit, undefined, true), light: `X-ray, the light is inside · ${viewLight(all, s)}` };
  };
}

export async function reportHtml(opts: ReportOptions = defaultReportOptions(app.store.project.value)): Promise<string> {
  if (isClassic(app.store.project.value, 'technical')) return (await import('./classic/report')).reportHtml(opts);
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
  const shots: Shot[] = (!opts.page || opts.page === 'views' ? views : opts.page === 'summary' ? views.slice(0, 1) : []).map((v) => ({ title: v.name, sub: MODE_NAME[v.mode], mode: v.mode, ...shoot(v, 1400, 900) }));
  const on = (page: string) => !opts.page || opts.page === page;
  const star = p.views.find((v) => v.id === p.defaultViewId); // the starred view leads page 1, also when it is not ticked for the Views pages
  const hero = star ? shots[views.indexOf(star)]?.img ?? shoot(star, 1400, 900).img : shots[0]?.img;
  const base = views.find((v) => v.kind === 'persp') ?? views[0];
  const photo = opts.photometric && base ? ([['brightness', p], ...(amb ? [['brightness', inContrast(p)]] : []), ['pixels', p], ['pixels', inMap(p, 'stretch')], ...(all && sharpSpan(all.lit) ? [['pixels', inMap(p, 'sharp')]] : [])] as ['brightness' | 'pixels', Project][])
    .map(([m, q]) => ({ mode: m, q, con: q.settings.brightnessUnit === 'contrast', img: shoot({ ...base, mode: m }, 1400, 900, m === 'pixels' ? q.settings.pixelUnit : q.settings.brightnessUnit).img })) : [];
  const lensShots = opts.lensViews ? prj.map((x) => ({ x, img: vp.snapshot({ lens: x.id, mode: 'coverage' }, Math.round(600 * aspect(x)), 600) })) : [];

  const api = createAppApi(app);
  const extra = reportSections.value.map((sec) => { try { return sec.render(api); } catch { return ''; } }).join('');
  const totalLm = prj.reduce((a, x) => a + totalLumens(x), 0);
  const used = modelTotals(prj);
  const pages: string[] = [], { checksHtml, settingOutPages, SETTING_OUT_CSS } = await import('./setting-out'), pro = await import('./consultant'), { disclaimer, DISCLAIMER_CSS } = await import('./disclaimer');
  const about: { name: string; sim?: Simulated }[] = [], says = (name: string, sim?: Simulated) => { while (about.length < pages.length) about.push({ name, sim }); }; // the pages just added: their name in the title block, and what they say above it
  const seen = await pro.study(prj, shown, facts, paper.rows);
  const checks = checksHtml(design, prj, facts, resolveScene(p).surfaces, all ? { lit: all.coveredPct, lux: all.lux.avg, contrast: amb ? contrastRatio(all.lux.avg, amb) : null, pixel: all.pixelMm.avg, ambient: amb, worst: seen.worst } : null);
  const logo = await logoHtml(p, design.logo, false);

  const sides = pro.sidesTable(seen); // a dome lit inside and outside has no single average

  const split = shown.flatMap((x) => pro.sidesOf(seen, x.id) ?? []).map((x) => ({ name: `${esc(x.name)}: `, r: x.r })), parts = sides && split.length ? split : all ? [{ name: '', r: all }] : [];
  const blk = (html: string) => (html ? `<div class="blk">${html}</div>` : ''); // a part of the column beside a picture
  const drawn = prj.length && (on('summary') || opts.settingOut !== false) ? settingOutPages(prj, facts, shown.map((x) => x.id), seen.faces, shoot, paper.rows) : null; // the plan is on page 1 and beside the schedule too

  // 1 summary
  if (on('summary')) {
    const todo = pro.toClose(seen, checks.fails), close = todo.length ? `<h2>To close before approval</h2><ol class="close">${todo.map((x) => `<li>${x}</li>`).join('')}</ol>` : '';
    const roomy = checks.rows + Math.min(used.length, 12) + 2 * todo.length + (sides ? 9 : 0) + (extra ? 6 : 0) <= (logo ? 10 : 13); // else the list takes the place of the drawings
    pages.push(`<section class="page summary split"><div class="left"><div class="hero">${hero ? `<img src="${hero}" alt="">` : ''}</div>${roomy ? (drawn ? `<div class="strip">${drawn.pics.slice(0, 2).join('')}</div>` : '') : blk(close)}</div><div class="side">
${blk(`${logo}<div class="kpis"><div><b>${countUnits(prj)}</b>projectors</div><div><b>${totalLm.toLocaleString()}</b>lumens in total</div>
${all && !sides ? `<div><b>${all.coveredPct.toFixed(0)}%</b>lit</div><div><b>${all.blendPct.toFixed(0)}%</b>in blend</div><div><b>${all.shadowPct.toFixed(0)}%</b>in shadow</div>
<div><b>${b(all, 'avg')} ${nits ? 'nits' : 'lux'}</b>average, estimate</div>${amb ? `<div><b>${ratio(all.lux.avg, amb)}</b>contrast in ${amb} lx, estimate</div>` : ''}<div><b>${all.pixelMm.avg.toFixed(1)} mm</b>average pixel</div>` : ''}</div>${sides}
${all && !sides ? '<p class="note">Of the area the projectors can face, without backs and insides.</p>' : ''}`)}
${blk(checks.html)}
${blk(`<h2>Projectors used</h2><table class="used"><tr><th>Projector</th><th>Lens</th><th class="n">Qty</th><th class="n">Total lumens</th></tr>
${used.slice(0, 12).map(({ x, n: c, lumens }) => `<tr><td>${esc(`${x.brand} ${x.model}`)}</td><td>${esc(x.lensName)}</td><td class="n b">${c}</td><td class="n">${lumens.toLocaleString()}</td></tr>`).join('')}
${used.length > 12 ? `<tr><td colspan="4">and ${used.length - 12} more kinds, on the Projectors and lenses page</td></tr>` : ''}<tr class="total"><td colspan="2">Total</td><td class="n">${countUnits(prj)}</td><td class="n">${totalLm.toLocaleString()}</td></tr></table>`)}
${roomy ? blk(close) : ''}${blk(extra)}</div></section>`);
  }
  says('Summary', 'general');

  // 2 views, four to a page, six upright
  const four = design.portrait ? 6 : 4;
  if (on('views')) for (let i = 0; i < shots.length; i += four) pages.push(`<section class="page"><h2>Views</h2><div class="grid4">${shots.slice(i, i + four).map((v) => `<figure><img src="${v.img}" alt=""><figcaption><b>${esc(v.title)}</b><small>${legendRow(p, v.mode)}${v.light}</small></figcaption></figure>`).join('')}</div></section>`);
  says('Views', 'pictures');

  // 2b plan and section with dimensions
  if (opts.settingOut !== false && drawn) pages.push(...drawn.pages);
  says('Plan and section', 'place');

  // 2c face by face, and the surface table in the room below its tables
  const surfaces: Block[] = [];
  if (opts.surfaces && shown.length) {
    const rows: { name: string; gain: number; r: SurfaceStats | undefined }[] = [];
    for (const x of shown) for (const y of pro.sidesOf(seen, x.id) ?? [null]) rows.push(y ? { ...y, gain: gainOf(x) } : { name: x.rear ? `${x.name} (rear projection)` : x.name, gain: gainOf(x), r: (await computeStats([x.id]))?.stats });
    surfaces.push({ title: 'Surfaces', cls: 'surfaces', size: 1.1, head: `<tr><th>Surface</th><th class="n">Gain</th><th class="n">Lit</th><th class="n">Blend</th><th class="n">Shadow</th><th class="n">Min ${nits ? 'nits' : 'lux'}</th><th class="n">Avg</th><th class="n">Max</th>${amb ? '<th class="n">Min contrast</th><th class="n">Avg</th>' : ''}<th class="n">Min pixel mm</th><th class="n">Avg</th><th class="n">Max</th><th class="n">Avg stretch</th></tr>`,
      rows: rows.map(({ name, gain, r }) => r ? `<tr><td>${esc(name)}</td><td class="n">${gain}</td><td class="n">${r.coveredPct.toFixed(0)}%</td><td class="n">${r.blendPct.toFixed(0)}%</td><td class="n">${r.shadowPct.toFixed(0)}%</td><td class="n">${b(r, 'min')}</td><td class="n">${b(r, 'avg')}</td><td class="n">${b(r, 'max')}</td>${amb ? `<td class="n">${ratio(r.lux.min, amb)}</td><td class="n">${ratio(r.lux.avg, amb)}</td>` : ''}<td class="n">${r.pixelMm.min.toFixed(1)}</td><td class="n">${r.pixelMm.avg.toFixed(1)}</td><td class="n">${r.pixelMm.max.toFixed(1)}</td><td class="n">${r.stretch.avg.toFixed(1)}</td></tr>` : '') });
  }
  pages.push(...(opts.faces !== false ? pro.facesPages(seen, shoot, surfaces) : pro.flow(surfaces, 27 * paper.rows)));
  says(opts.faces !== false && seen.faces.length ? 'Faces and surfaces' : 'Surfaces', 'figures');
  if (opts.points !== false) pages.push(...pro.pointsPages(seen, shoot)); // 2d nine points
  says('Points to measure', 'light');

  // 3 photometric pages: brightness, contrast, the two about pixels on one, and sharpness
  const about3 = (ph: (typeof photo)[number]) => blk(`<h2>${ph.mode === 'pixels' ? ({ stretch: 'Pixel stretch', sharp: 'Sharpness (estimate)' }[ph.q.settings.pixelUnit as string] ?? 'Pixel size') : ph.con ? 'Contrast in ambient light (estimate)' : 'Brightness (estimate)'}</h2>${scaleHtml(ph.q, ph.mode, all)}
${all ? `<table><tr><th></th><th class="n">min</th><th class="n">avg</th><th class="n">max</th></tr>${parts.map(({ name, r }) => ph.mode === 'pixels' && ph.q.settings.pixelUnit === 'sharp'
    ? ((q) => (q ? `<tr><th>${name}Sharpness %</th>${(['min', 'avg', 'max'] as const).map((k) => `<td class="n">${(100 * q[k]).toFixed(0)}</td>`).join('')}</tr>` : ''))(sharpSpan(r.lit)) : ph.mode === 'pixels' && ph.q.settings.pixelUnit === 'stretch'
    ? `<tr><th>${name}Stretch</th>${(['min', 'avg', 'max'] as const).map((k) => `<td class="n">${r.stretch[k].toFixed(1)}</td>`).join('')}</tr>` : ph.mode === 'pixels'
    ? `<tr><th>${name}Pixel mm</th>${(['min', 'avg', 'max'] as const).map((k) => `<td class="n">${r.pixelMm[k].toFixed(1)}</td>`).join('')}</tr>`
    : `<tr><th>${name}${nits ? 'Nits' : 'Lux'}</th>${(['min', 'avg', 'max'] as const).map((k) => `<td class="n">${b(r, k)}</td>`).join('')}</tr>${s.ambient ? `<tr><th>${name}Contrast</th>${(['min', 'avg', 'max'] as const).map((k) => `<td class="n">${contrastRatio(r.lux[k], s.ambient!).toFixed(1)}:1</td>`).join('')}</tr>` : ''}`).join('')}</table>` : ''}${ph.con ? `${all && !sides ? `<p>On average the image looks <b>${contrastWord(contrastRatio(all.lux.avg, amb))}</b> in ${amb} lx of ambient light.</p>` : ''}<p class="note">${CONTRAST_NOTE}</p>` : ''}`);
  for (const list of [...photo.filter((x) => x.mode === 'brightness').map((x) => [x]), photo.filter((x) => x.mode === 'pixels' && x.q.settings.pixelUnit !== 'sharp'), photo.filter((x) => x.q.settings.pixelUnit === 'sharp')]) if (list.length) {
    pages.push(`<section class="page photo split"><div class="left">${list.map((x) => `<img src="${x.img}" alt="">`).join('')}</div><div class="side">${list.map(about3).join('')}</div></section>`);
    const sharp = list[0].q.settings.pixelUnit === 'sharp';
    says(sharp ? 'Sharpness' : list[0].mode === 'pixels' ? 'Pixel size and stretch' : list[0].con ? 'Contrast' : 'Brightness', sharp ? 'lens' : list[0].mode === 'pixels' ? 'pixels' : list[0].con ? 'contrast' : 'light');
  }

  // 5 projector schedule: every parameter, a column per projector; a few projectors have the plan beside it and their lens pictures in it
  const few = prj.length <= 4, inTable = few && opts.schedule ? lensShots : [];
  if (opts.schedule && prj.length) {
    const parent = (id?: string) => (id ? esc(p.nodes.find((x) => x.id === id)?.name ?? '') : '');
    type Row = { x: Projector; f: ReturnType<typeof projectorFacts> };
    const what: [string, (r: Row) => string | number][] = [
      ['Model', ({ x }) => esc(`${x.brand} ${x.model}`)], ['Lens', ({ x }) => `${esc(x.lensName)}${x.mirror?.on ? ` · fold mirror ${Math.round(x.mirror.width * 1000)}×${Math.round(x.mirror.height * 1000)} mm` : ''}`],
      ['Lumens', ({ x }) => x.lumens.toLocaleString()], ['Resolution', ({ x }) => `${x.resX} × ${x.resY}`], ['Throw used', ({ x }) => `${x.throwRatio.toFixed(2)}:1`], ['Lens range', ({ x }) => `${x.limits.throwMin}–${x.limits.throwMax}:1`],
      ['Shift H / V', ({ x }) => `${x.shiftH.toFixed(0)}% / ${x.shiftV.toFixed(0)}%`],
      ['X / Y / Z m', ({ x }) => toUp(x.position).map((v) => v.toFixed(2)).join(' / ')], ['Pan / tilt / roll', ({ x }) => `${deg(x.pan)}° / ${deg(x.tilt)}° / ${deg(x.roll)}°`], ['Distance', ({ f }) => (f.distance == null ? '–' : `${n(f.distance)} m`)],
      ['Image W × H', ({ x, f }) => (f.imageW ? `${n(f.imageW)} × ${n(f.imageH)} m${sizeNote(f, x)}` : '–')], ['Pixel', ({ f }) => (f.pixelMm == null ? '–' : `${n(f.pixelMm)} mm`)], ['Stretch', ({ f }) => n(f.stretch, 1)],
      [`${nits ? 'Nits' : 'Lux'}, estimate`, ({ f }) => (f.lux == null ? '–' : (nits ? f.nits! : f.lux).toFixed(0))], ...(amb ? [['Contrast, estimate', ({ f }: Row) => (f.lux == null ? '–' : ratio(f.lux, amb))] as (typeof what)[number]] : []),
      ...(prj.some((x) => x.parentId) ? [['Child of', ({ x }: Row) => parent(x.parentId) || '–'] as (typeof what)[number]] : [])];
    const each = few ? 4 : design.portrait ? 5 : 7, note = `<p class="note">Distance, image size, pixel size, stretch (its long side ÷ short side)${amb ? ', contrast' : ''} and ${nits ? 'nits' : 'lux'} are measured at the image centre on the surface it hits.${prj.some((x) => x.stack) ? ` ×2 and up: a stack on one image. Lumens are per projector, ${nits ? 'nits' : 'lux'} are for the whole stack.` : ''}</p>`;
    for (let i = 0; i < prj.length; i += each) {
      const list = prj.slice(i, i + each), html = `<h2>Projector schedule</h2><table class="wide by-column"><tr><th></th>${list.map((x) => `<th><i class="sw" style="background:${esc(x.color)}"></i>${esc(x.name)}${x.stack ? ` ×${x.stack.units}` : ''}</th>`).join('')}${'<th></th>'.repeat(i ? each - list.length : 0)}</tr>
${what.map(([h, cell]) => `<tr><th>${h}</th>${list.map((x) => `<td>${cell({ x, f: facts.get(x.id)! })}</td>`).join('')}</tr>`).join('')}
${inTable.length ? `<tr class="lenses"><th>Through each lens</th>${inTable.map(({ x, img }) => `<td><img src="${img}" alt="" style="border-color:${esc(x.color)}">${esc(x.name)}</td>`).join('')}</tr>` : ''}</table>${note}`;
      const plan = few && !design.portrait && drawn?.pics[0];
      pages.push(plan ? `<section class="page split plan"><div class="left">${plan}</div><div class="side">${blk(html)}</div></section>` : `<section class="page">${html}</section>`);
    }
  }
  says('Projector schedule', 'figures');

  // 6 lenses
  const lenses: Block[] = [];
  if (opts.lenses && prj.length) {
    // a line per projector with its own throw ratio; model, lens and quantity once, on the first line of their kind
    const rows = used.flatMap(({ x, n: c, list }) => list.map((y, i) => ({ y, first: i === 0 && { x, c } })));
    lenses.push({ title: 'Projectors and lenses', size: 1.1, head: '<tr><th>Brand</th><th>Model</th><th>Lens</th><th class="n">Qty</th><th>Projector</th><th class="n">Throw used</th><th class="n">Throw range</th><th class="n">Shift H %</th><th class="n">Shift V %</th><th class="n">Lumens</th><th class="n">Resolution</th></tr>',
      rows: rows.map(({ y, first: k }) => `<tr>${k ? `<td>${esc(k.x.brand)}</td><td>${esc(k.x.model)}</td><td>${esc(k.x.lensName)}</td><td class="n b">${k.c}</td>` : '<td colspan="4"></td>'}<td><i class="sw" style="background:${esc(y.color)}"></i>${esc(y.name)}${y.stack ? ` ×${y.stack.units}` : ''}</td><td class="n b">${y.throwRatio.toFixed(2)}:1</td><td class="n">${y.limits.throwMin}–${y.limits.throwMax}:1</td><td class="n">${y.limits.shiftHMin} to ${y.limits.shiftHMax}</td><td class="n">${y.limits.shiftVMin} to ${y.limits.shiftVMax}</td><td class="n">${y.lumens.toLocaleString()}</td><td class="n">${y.resX}×${y.resY}</td></tr>`) });
  }
  const room = opts.lensRoom !== false && prj.length > 0;
  pages.push(...(room ? pro.lensPages(seen, lenses) : pro.flow(lenses, 27 * paper.rows)));
  says('Projectors and lenses', room ? 'lens' : undefined); // the list alone is the makers' data
  if (opts.power !== false && prj.length) pages.push(...pro.powerPages(seen));
  says('Power and signal');

  // 6b structures: rental pull list (totals) and what each structure is built from
  // shortcut: one page, so a very long list (30+ structures) runs off it; split into pages if Edgar's jobs get that big.
  const st = structureReport(resolveScene(p).surfaces.filter((x) => x.visible));
  if (opts.structures !== false && st.rows.length) pages.push(`<section class="page"><h2>Structures</h2><div class="cols2"><div><h3>Totals</h3><table><tr><th>Piece</th><th class="n">Qty</th></tr>
${st.totals.map((x) => `<tr><td>${esc(x.name)}</td><td class="n b">${x.count}</td></tr>`).join('')}</table></div><div><h3>Per structure</h3><table><tr><th>Structure</th><th>Pieces</th></tr>
${st.rows.map((r) => `<tr><td>${esc(r.name)}</td><td>${r.pieces.map((x) => `${x.count} × ${esc(x.name)}`).join('<br>')}</td></tr>`).join('')}</table></div></div>
<p class="note">Catalogue sizes for planning (30 cm truss, Layher Allround). No load check: the rigger signs the structures off.</p></section>`);

  says('Structures');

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
    says('Calibration cameras', 'place');
    const pics = cams.map((c) => ({ c, img: vp.snapshot({ lens: c.id, mode: 'coverage' }, Math.round(600 * cameraAspect(c)), 600) }));
    for (let i = 0; i < pics.length; i += 6) pages.push(`<section class="page"><h2>Through each camera</h2><div class="grid6">${pics.slice(i, i + 6).map(({ c, img }) => `<figure><img src="${img}" alt="" style="width:auto;max-width:100%"><figcaption><i class="sw" style="background:${esc(c.color)}"></i><b>${esc(c.name)}</b> · ${esc(c.model)} · ${esc(c.lens)}</figcaption></figure>`).join('')}</div></section>`);
  }

  // 7 through-lens views, six to a page
  if (!inTable.length) for (let i = 0; i < lensShots.length; i += 6) pages.push(`<section class="page"><h2>Through each lens</h2><div class="grid6">${lensShots.slice(i, i + 6).map(({ x, img }) => `<figure><img src="${img}" alt=""><figcaption><i class="sw" style="background:${esc(x.color)}"></i><b>${esc(x.name)}</b> · ${esc(x.model)} · ${x.throwRatio.toFixed(2)}:1</figcaption></figure>`).join('')}</div></section>`);

  says('Through the lenses', 'pictures');
  if (opts.approval !== false) pages.push(pro.approvalPage(seen, design)); // the last page, for signing
  says('Approval');

  const total = pages.length, cell = (name: string, value: string, cls = '') => (value ? `<div class="${cls}"><small>${name}</small><b>${esc(value)}</b></div>` : ''), t = (k: TextKey) => textOf(design, k);
  // The title block: at the foot of the page, though it comes first for a screen reader.
  const head = (i: number) => `<header>${logo ? `<div>${logo}</div>` : ''}<div class="long first"><small>Project</small><h1>${esc(projectTitle(p))}</h1></div>${cell('Sheet', about[i].name, 'long')}${p.layers.length > 1 ? cell('Option', layer.name, 'long') : ''}${cell('Client', t('client'), 'long')}${cell('Location', t('location'), 'long')}${i ? '' : cell('Prepared by', t('preparedBy'))}${cell('Document', t('docNo'))}${cell('Revision', t('revision'))}${cell('Date', new Date().toLocaleDateString())}${cell('Page', `${i + 1} of ${total}`)}</header>`;
  const foot = (i: number) => `<footer>${disclaimer(about[i].sim)}Brightness figures are planning estimates: lumens × ${s.efficiency} efficiency over the lit area, adjusted for angle. Nits include the surface’s gain, lux does not. ${s.ambient ? `Contrast is against ${s.ambient} lx of ambient light, not in lux and nits.` : 'No ambient light (a dark site).'} Made with PJxSim.</footer>`;
  return `<!doctype html><html><head>${GUARD}<title>${esc(projectTitle(p))} report</title><style>
@page { size: ${paper.page}; margin: 10mm; } :root { --hair: .25pt; }
* { box-sizing: border-box; } html { -webkit-print-color-adjust: exact; print-color-adjust: exact; } body { font: 8.5pt/1.35 system-ui, -apple-system, sans-serif; color: #1a1a1a; margin: 0; }
.sheet { width: ${paper.w}mm; height: ${paper.h}mm; display: flex; flex-direction: column; overflow: hidden; contain: size layout; break-after: page; }
.sheet > * { zoom: ${paper.zoom.toFixed(4)}; border: var(--hair) solid #a6a6a6; border-top: 0; } /* the frame round the page, and the title block's top line */
.sheet > section { flex: 1; min-height: 0; border-top: var(--hair) solid #a6a6a6; border-bottom: 0; padding: 4mm; } .sheet > section.split { padding: 0; }
footer { border-bottom: 0 !important; font-size: 7pt; color: #5a5a5a; padding: 1.2mm 3mm; background: linear-gradient(#dadada, #dadada) top / 100% var(--hair) no-repeat; }
header { order: 3; display: flex; border-top: var(--hair) solid #a6a6a6 !important; } header > div { flex: 0 1 auto; min-width: 0; padding: 1.2mm 3mm; border-left: var(--hair) solid #dadada; } header > div:first-child { border-left: 0; } header > .long { flex: 1 1 12mm; } header > .first { flex-grow: 1.6; }
header small { display: block; font-size: 6.5pt; } header b, h1 { display: block; margin: 0; font-size: 9pt; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.logo { width: auto; height: 7mm; max-width: 40mm; object-fit: contain; border-radius: 0; background: none; } .side .logo { height: 13mm; max-width: 70mm; margin-bottom: 3mm; } /* larger on page 1 */
.split { display: flex; } .left { flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; background: ${DARK}; } .side { flex: 0 0 114mm; border-left: var(--hair) solid #dadada; } .photo .side { flex-basis: 84mm; } .plan .side { flex-basis: 156mm; }
.blk { padding: 3mm 4mm 1mm; border-bottom: var(--hair) solid #dadada; } .side > .blk:last-child { border-bottom: 0; } .left > .blk { background: #fff; }
.photo .left img { flex: 1; min-height: 0; object-fit: contain; } .photo .left img + img { border-top: var(--hair) solid #4c4c4c; }
h2 { font-size: 10.5pt; margin: 0 0 2mm; font-weight: 600; } :is(table, .note, .drawings, .shotbox, p) + h2 { margin-top: 5mm; }
img { width: 100%; display: block; background: ${DARK}; object-fit: cover; }
table { width: 100%; border-collapse: collapse; margin-bottom: 3mm; } th, td { text-align: left; padding: .7mm 1.4mm; border-bottom: var(--hair) solid #e4e4e4; font-variant-numeric: tabular-nums; vertical-align: top; }
td.n, th.n { text-align: right; } .b { font-weight: 600; } td:first-child { white-space: nowrap; } i.sw { display: inline-block; width: 2.4mm; height: 2.4mm; border-radius: 50%; margin-right: 1.4mm; }
table.wide { font-size: 7.2pt; } .by-column { table-layout: fixed; } .by-column th:first-child { width: 31mm; font-weight: 400; color: #5a5a5a; } .by-column td { white-space: normal !important; font-weight: 600; border-left: var(--hair) solid #e4e4e4; } .by-column tr:first-child th + th { border-left: var(--hair) solid #e4e4e4; font-size: 9pt; } .by-column tr:first-child th + th:empty { border: 0; }
.by-column .lenses td { padding: 3mm 4mm 2mm; } .lenses img { height: auto; max-height: 40mm; object-fit: contain; margin-bottom: 1mm; border-top: 1mm solid; } /* each lens picture apart from the next, under its own projector and in its colour */
 .note { font-size: 7.5pt; color: #5a5a5a; margin: 1mm 0; }
.total td { font-weight: 600; border-top: var(--hair) solid #a6a6a6; border-bottom: 0; }
.summary .hero { flex: 1; min-height: 0; } .hero img { height: 100%; } .strip { display: flex; border-top: var(--hair) solid #4c4c4c; } .strip .drawing { flex: 1; text-align: center; } .strip .drawing + .drawing { border-left: var(--hair) solid #4c4c4c; }
.strip h2, .plan .drawing h2 { display: none; } .strip .drawing > div { display: inline-block; vertical-align: top; } .strip .drawing img { width: auto; height: ${design.portrait ? 38 : 50}mm; } .plan .left { justify-content: center; }
.kpis { display: grid; grid-template-columns: repeat(4, auto); gap: 2.5mm 4mm; margin: 0 0 2mm; font-size: 7.5pt; color: #5a5a5a; } .kpis div b { display: block; font-size: 12pt; color: #1a1a1a; white-space: nowrap; }
.cols2 { display: grid; grid-template-columns: 1fr 1fr; gap: 5mm; align-items: start; } h3 { font-size: 9.5pt; margin: 0 0 1.5mm; }
.grid4 { display: grid; grid-template-columns: 1fr 1fr; gap: 3mm 5mm; } .grid4 img { height: 62mm; }
.grid6 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 3mm 4mm; } .grid6 img { height: 50mm; object-fit: contain; }
figure { margin: 0; } ${KEY_CSS} ${SETTING_OUT_CSS} ${pro.CONSULTANT_CSS} ${pro.DOME_CSS} figcaption { margin-top: 1mm; }
.hist { height: 22mm; border-bottom: 1px solid #999; } .hist-ticks { display: flex; justify-content: space-between; font-size: 7.5pt; color: #5a5a5a; }
table.scale caption { text-align: left; font-weight: 600; font-size: 10pt; margin-bottom: 1.5mm; } table.scale td { border: 0; padding: .5mm 1.4mm; font-size: 9.5pt; }
i.sq { display: block; width: 5mm; height: 4mm; border-radius: .8mm; } td.barc { width: 40%; } span.bar { display: block; height: 2.6mm; border-radius: 1.3mm; min-width: .4mm; }
.drawings, .four, .domes, .signal { max-width: 269mm; } ${design.portrait ? UPRIGHT : ''}
${DISCLAIMER_CSS} .sim-note { display: block; color: #1a1a1a; margin-bottom: .6mm; }
.print { position: fixed; top: 8px; right: 8px; padding: 6px 12px; } @media print { .print { display: none; } }
@media screen { html { background: #d9d9d9; } body { width: max-content; margin: 16px auto; } .sheet { background: #fff; padding: 10mm; box-sizing: content-box; box-shadow: 0 4px 20px rgba(0,0,0,.15); margin-bottom: 16px; } }
</style></head><body>${PRINT}
${pages.map((pg, i) => `<div class="sheet">${head(i)}${pg}${foot(i)}</div>`).join('\n')}
</body></html>`;
}

// Upright paper is 215 mm wide on these pages: what stands side by side on a wide page goes one above the other.
const UPRIGHT = `.points, section.cols2, .drawings:has(.drawing) { grid-template-columns: 1fr; align-content: start; } .split { flex-direction: column; } .split > .side { flex: none; border-left: 0; border-top: var(--hair) solid #dadada; } .summary .side, .photo .side:has(.blk + .blk) { display: grid; grid-template-columns: 1fr 1fr; } .side .blk { border-bottom: 0; } header { flex-wrap: wrap; } header > .long { flex-basis: 46mm; } header > :not(.long) { flex-grow: 1; border-top: var(--hair) solid #dadada; } .room, .room + small { width: 25mm; }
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
  const own = app.store.project.value, one = async (o = opts) => {
    if (!page) return layout === 'presentation' ? presentationHtml() : reportHtml(o);
    if (layout === 'presentation') return fullPage(await presentationHtml(page), emptyPage(app.store.project.value, page)?.[1]);
    const all = o ?? defaultReportOptions(own), off = Object.fromEntries(Object.entries(all).filter(([, v]) => v === true).map(([k]) => [k, false]));
    return fullPage(await reportHtml({ ...all, ...off, [page]: true, page }), emptyPage(app.store.project.value, page)?.[1]);
  };
  const all = async () => {
    const list: { zone: string; title: string; html: string }[] = [], zones = own.zones ?? [];
    await onStage(zones.map((z) => inZone(own, z.id)), async (p) => {
      list.push({ zone: zones[list.length].name, title: `${projectTitle(p)} report`, html: await one(p === own || !opts ? opts : { ...opts, viewIds: defaultReportOptions(p).viewIds }) });
    });
    return zonesPage(own.name, list);
  };
  const make = async () => { // the report counts every projector, whatever is soloed on screen
    const was = solo.value, sel = app.store.selection.value;
    solo.value = null; app.actions.select([]); // nor the blue of what is selected
    try { return await (everyZone ? all() : one()); } finally { solo.value = was; app.actions.select(sel); }
  };
  if (isDesktop) { // no pop-up tabs in the desktop app: the report opens in the default browser to print or save as PDF
    const close = toast('Making the report…', 0);
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      await invoke('open_report', { name: `${app.store.project.value.name}${page ? ' page' : ''}`, html: await make() });
    } catch (e) { toast(`Could not open the report: ${e}`); }
    finally { close(); }
    return;
  }
  if ((globalThis as any).claude?.use) { // the claude.ai preview blocks pop-ups and printing
    const file = `${app.store.project.value.name.replace(/[^\w-]+/g, '_') || 'project'}-${page ? 'page' : 'report'}.html`;
    const close = toast('Making the report…', 0);
    try {
      // Installed as an app, and once the person allows it: a temporary file, opened in the default browser. Anywhere else: save the page.
      const desktop = await (globalThis as any).claude.use('desktop');
      let dir = '';
      if (desktop?.shell) try { dir = await desktop.os.tmpdir(); } catch { /* not allowed: save the file instead */ }
      const html = await make();
      if (dir) try {
        const path = `${dir.replace(/[\\/]$/, '')}${dir.includes('\\') ? '\\' : '/'}${file}`;
        await desktop.fs.writeFile(path, html, 'utf8');
        await desktop.shell.openPath(path);
        return;
      } catch (e: any) { toast(`Could not open the browser: ${e?.message ?? e}`, 8000); }
      const saved = await download(file, html, 'text/html');
      if (saved) toast('Open the saved report file in your browser, then press “Print or save as PDF”', 10000);
    } catch (e) { toast(`Could not make the report: ${e}`, 8000); }
    finally { close(); }
    return;
  }
  const w = window.open('', '_blank');
  if (!w) return toast('The browser blocked the report tab: allow pop-ups for this page and try again');
  const close = toast('Making the report…', 0);
  try { const html = withBack(await make()); w.document.open(); w.document.write(html); w.document.close(); }
  finally { close(); }
}
