// The Technical report in the Classic style: a title line at the top of every page, no frame. The figures, tables and drawings are the ones of
// ../report.ts, ../setting-out.ts and ../consultant.ts; only how the pages are laid out is here. A new page or column goes in both styles.
import { takesLight, structureReport } from '../../model/structures';
import { app } from '../../ui/app-parts';
import { computeStats } from '../../ui/StatsPanel';
import { reportSections, createAppApi } from '../../sprinkles/host';
import { contrastRatio, contrastWord } from '../../model/photometry';
import { gainOf } from '../../library/data/screens';
import { resolveScene } from '../../model/scene';
import { countUnits, modelTotals, totalLumens } from '../../model/stack';
import { aspect } from '../../model/projector';
import { cameraAspect, cameraLens } from '../../model/camera';
import { cameraFigures } from '../../ui/camera-figures';
import { toUp } from '../../core/axes';
import { sharpSpan, type SurfaceStats } from '../../analysis/stats';
import { projectorFacts } from '../facts';
import { CONTRAST_NOTE, defaultReportOptions, deg, esc, fitAutoRanges, GUARD, inContrast, inLight, inMap, MODE_NAME, n, photographer, PRINT, ratio, scaleHtml, sizeNote, standardViews, type ReportOptions } from '../report';
import { logoHtml } from '../logo';
import { DETAILS, resolveDesign, sheetOf, TEXT_FIELDS, textOf } from '../design';
import type { Simulated } from '../disclaimer';
import { loadDefaultDesign } from '../design-store';
import { coverageLook } from '../../core/view-prefs';
import { projectTitle } from '../../model/options';
import type { AnalysisMode, Project, Projector, SavedView } from '../../model/types';

type Shot = { title: string; sub: string; img: string; mode: AnalysisMode; light: string };
type Span = SurfaceStats['lux'];

export const legendLine = (mode: AnalysisMode) => ({
  coverage: coverageLook.value === 'projector' ? 'Colour = projector · striped = blend · dark red = shadow' : coverageLook.value === 'halftone' ? 'Dots = lit · bigger dots = blend · dark = shadow' : 'Coloured = lit · brighter = more light · dark = shadow',
  overlap: 'Green 1 projector · yellow 2 · red 3 or more',
  acuity: 'Green: pixels can’t be seen · yellow 1′: the limit of the eye · red 2′ or more: visible pixels',
  cameras: 'Colour = camera · striped = 2 or more · dark red = hidden from them',
  pixels: 'Smooth scale: see the photometric page', brightness: 'Stepped scale: see the photometric page',
}[mode]);

// Client, venue, document number…: only what was filled in.
const detailsHtml = (d: ReturnType<typeof resolveDesign>) => {
  const rows = DETAILS.map((k) => [TEXT_FIELDS.find((f) => f[0] === k)![1], textOf(d, k)]).filter(([, v]) => v);
  if (!rows.some(([k]) => k !== 'Revision')) return ''; // the revision alone is in the page header
  return `<div class="details">${rows.map(([a, b]) => `<div><small>${a}</small>${esc(b)}</div>`).join('')}</div>`;
};

// What the shared tables and drawings look like in this style.
const CSS = `.details { display: grid; grid-template-columns: repeat(3, 1fr); gap: 2mm 4mm; margin-top: 3mm; } .details small { display: block; color: #5a5a5a; } .hero h2 { margin-top: 4mm; }
.verdict { min-width: 0; padding: 0; background: none; color: #1f7a33; font-size: inherit; } .verdict.no { background: none; color: #c62828; } ul.boxes li::before { border: .8pt solid #1a1a1a; } .nine td { border-color: #b5b5b5; }`;

export async function reportHtml(opts: ReportOptions = defaultReportOptions(app.store.project.value)): Promise<string> {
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
  const views: Omit<SavedView, 'id'>[] = opts.viewIds === 'standard' ? standardViews(false) : p.views.filter((v) => (opts.viewIds as string[]).includes(v.id));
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
  const pages: string[] = [], { checksHtml, settingOutPages, SETTING_OUT_CSS } = await import('../setting-out'), pro = await import('../consultant'), { disclaimer, DISCLAIMER_CSS } = await import('../disclaimer');
  const sims: (Simulated | undefined)[] = [], says = (k?: Simulated) => { while (sims.length < pages.length) sims.push(k); }; // what the pages just added say at the bottom
  const seen = await pro.study(prj, shown, facts, paper.rows);
  const checks = checksHtml(design, prj, facts, resolveScene(p).surfaces, all ? { lit: all.coveredPct, lux: all.lux.avg, contrast: amb ? contrastRatio(all.lux.avg, amb) : null, pixel: all.pixelMm.avg, ambient: amb, worst: seen.worst } : null);

  const toClose = pro.toClose(seen, checks.fails), sides = pro.sidesTable(seen); // a dome lit inside and outside has no single average

  const split = shown.flatMap((x) => pro.sidesOf(seen, x.id) ?? []).map((x) => ({ name: `${esc(x.name)}: `, r: x.r })), parts = sides && split.length ? split : all ? [{ name: '', r: all }] : [];

  // 1 summary
  if (on('summary')) pages.push(`<section class="page summary"><div class="hero">${hero ? `<img src="${hero}" alt="">` : ''}${detailsHtml(design)}${toClose.length ? `<h2>To close before approval</h2><ol class="close">${toClose.map((x) => `<li>${x}</li>`).join('')}</ol>` : ''}</div><div>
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
  if (opts.settingOut !== false && prj.length) pages.push(...settingOutPages(prj, facts, shown.map((x) => x.id), seen.faces, shoot, paper.rows).pages);
  says('place');
  if (opts.faces !== false) pages.push(...pro.facesPages(seen, shoot)); // 2c face by face, 2d nine points
  says('figures');
  if (opts.points !== false) pages.push(...pro.pointsPages(seen, shoot));
  says('light');

  // 3 photometric pages
  for (const ph of photo) { pages.push(`<section class="page photo"><h2>${ph.mode === 'pixels' ? ({ stretch: 'Pixel stretch', sharp: 'Sharpness (estimate)' }[ph.q.settings.pixelUnit as string] ?? 'Pixel size') : ph.con ? 'Contrast in ambient light (estimate)' : 'Brightness (estimate)'}</h2><div class="pgrid"><img src="${ph.img}" alt="">
<div>${scaleHtml(ph.q, ph.mode, all)}
${all ? `<table><tr><th></th><th class="n">min</th><th class="n">avg</th><th class="n">max</th></tr>${parts.map(({ name, r }) => ph.mode === 'pixels' && ph.q.settings.pixelUnit === 'sharp'
    ? ((q) => (q ? `<tr><th>${name}Sharpness %</th>${(['min', 'avg', 'max'] as const).map((k) => `<td class="n">${(100 * q[k]).toFixed(0)}</td>`).join('')}</tr>` : ''))(sharpSpan(r.lit)) : ph.mode === 'pixels' && ph.q.settings.pixelUnit === 'stretch'
    ? `<tr><th>${name}Stretch</th>${(['min', 'avg', 'max'] as const).map((k) => `<td class="n">${r.stretch[k].toFixed(1)}</td>`).join('')}</tr>` : ph.mode === 'pixels'
    ? `<tr><th>${name}Pixel mm</th>${(['min', 'avg', 'max'] as const).map((k) => `<td class="n">${r.pixelMm[k].toFixed(1)}</td>`).join('')}</tr>`
    : `<tr><th>${name}${nits ? 'Nits' : 'Lux'}</th>${(['min', 'avg', 'max'] as const).map((k) => `<td class="n">${b(r, k)}</td>`).join('')}</tr>${s.ambient ? `<tr><th>${name}Contrast</th>${(['min', 'avg', 'max'] as const).map((k) => `<td class="n">${contrastRatio(r.lux[k], s.ambient!).toFixed(1)}:1</td>`).join('')}</tr>` : ''}`).join('')}</table>` : ''}${ph.con ? `${all && !sides ? `<p>On average the image looks <b>${contrastWord(contrastRatio(all.lux.avg, amb))}</b> in ${amb} lx of ambient light.</p>` : ''}<p class="note">${CONTRAST_NOTE}</p>` : ''}
</div></div></section>`); says(ph.q.settings.pixelUnit === 'sharp' ? 'lens' : ph.mode === 'pixels' ? 'pixels' : ph.con ? 'contrast' : 'light'); }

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
* { box-sizing: border-box; } body { --hair: .4pt; font: 8.5pt/1.35 system-ui, -apple-system, sans-serif; color: #1a1a1a; margin: 0; }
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
figure { margin: 0; } ${SETTING_OUT_CSS} ${pro.CONSULTANT_CSS} ${pro.DOME_CSS} ${CSS} figcaption { margin-top: 1mm; }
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
