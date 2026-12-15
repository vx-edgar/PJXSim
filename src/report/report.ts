// One-page report: A4 landscape HTML in a new tab, printed to PDF by the browser.
import { app } from '../ui/app';
import { computeStats } from '../ui/StatsPanel';
import { reportSections, createAppApi } from '../sprinkles/host';
import { nitsFromLux } from '../model/photometry';
import { resolveScene } from '../model/scene';
import { toast } from '../actions';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

export function reportHtml(): string {
  const p = app.store.project.value, s = p.settings, nits = s.brightnessUnit === 'nits';
  const layer = p.layers.find((l) => l.id === p.activeLayerId)!;
  const prj = app.actions.activeProjectors();
  const shot = app.vp.screenshot();
  const b = (v: number) => (nits ? nitsFromLux(v) : v).toFixed(0);
  const shown = resolveScene(p).surfaces.filter((x) => x.visible);
  const rows = shown.slice(0, 8).map((x) => ({ name: x.name, r: computeStats([x.id])?.stats }));
  const all = computeStats(shown.map((x) => x.id))?.stats;
  const api = createAppApi(app);
  const extra = reportSections.value.map((sec) => { try { return sec.render(api); } catch { return ''; } }).join('');
  const totalLm = prj.reduce((a, x) => a + x.lumens, 0);
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(p.name)} report</title><style>
@page { size: A4 landscape; margin: 10mm; }
* { box-sizing: border-box; } body { font: 9pt/1.35 system-ui, -apple-system, sans-serif; color: #1c2128; margin: 0; }
.page { width: 277mm; height: 190mm; display: grid; grid-template-columns: 150mm 1fr; grid-template-rows: auto 1fr auto; gap: 4mm 6mm; overflow: hidden; }
header { grid-column: 1 / -1; display: flex; justify-content: space-between; align-items: baseline; border-bottom: 1.5pt solid #1c2128; padding-bottom: 2mm; }
h1 { font-size: 16pt; margin: 0; } h2 { font-size: 10pt; margin: 3mm 0 1mm; }
img { width: 150mm; height: 100mm; object-fit: cover; border-radius: 2mm; background: #14171c; }
table { width: 100%; border-collapse: collapse; } th, td { text-align: left; padding: .8mm 1.5mm; border-bottom: .5pt solid #d5dae1; font-variant-numeric: tabular-nums; }
td.n, th.n { text-align: right; } i.sw { display: inline-block; width: 2.5mm; height: 2.5mm; border-radius: 50%; margin-right: 1.5mm; }
.kpis { display: flex; gap: 6mm; margin: 2mm 0; } .kpis div b { display: block; font-size: 14pt; }
footer { grid-column: 1 / -1; font-size: 7.5pt; color: #5b6573; border-top: .5pt solid #d5dae1; padding-top: 1.5mm; }
.print { position: fixed; top: 8px; right: 8px; } @media print { .print { display: none; } }
@media screen { html { background: #dfe3e8; } body { width: max-content; margin: 16px auto; } .page { background: #fff; padding: 10mm; box-sizing: content-box; box-shadow: 0 4px 20px rgba(0,0,0,.15); } }
</style></head><body><button class="print" onclick="print()">Print or save as PDF</button><div class="page">
<header><h1>${esc(p.name)}</h1><span>Design option: <b>${esc(layer.name)}</b> &nbsp; ${new Date().toLocaleDateString()}</span></header>
<div><img src="${shot}" alt="3D view">
<div class="kpis"><div><b>${prj.length}</b>projectors</div><div><b>${totalLm.toLocaleString()}</b>lumens in total</div>
${all ? `<div><b>${all.coveredPct.toFixed(0)}%</b>of surfaces lit</div><div><b>${all.blendPct.toFixed(0)}%</b>in blend</div><div><b>${all.shadowPct.toFixed(0)}%</b>in shadow</div>` : ''}</div>
${extra}</div>
<div><h2>Projectors</h2><table><tr><th>Name</th><th>Model and lens</th><th class="n">Lumens</th><th class="n">Throw</th><th class="n">Shift H / V</th><th>Position (m)</th></tr>
${prj.map((x) => `<tr><td><i class="sw" style="background:${esc(x.color)}"></i>${esc(x.name)}</td><td>${esc(`${x.brand} ${x.model}`)}<br><small>${esc(x.lensName)}</small></td><td class="n">${x.lumens.toLocaleString()}</td><td class="n">${x.throwRatio.toFixed(2)}</td><td class="n">${x.shiftH.toFixed(0)} / ${x.shiftV.toFixed(0)} %</td><td>${x.position.map((v) => v.toFixed(2)).join(', ')}</td></tr>`).join('')}</table>
<h2>Surfaces</h2><table><tr><th>Surface</th><th class="n">Lit</th><th class="n">Blend</th><th class="n">Shadow</th><th class="n">Avg ${nits ? 'nits' : 'lux'} (estimate)</th><th class="n">Avg pixel mm</th></tr>
${rows.map(({ name, r }) => r ? `<tr><td>${esc(name)}</td><td class="n">${r.coveredPct.toFixed(0)}%</td><td class="n">${r.blendPct.toFixed(0)}%</td><td class="n">${r.shadowPct.toFixed(0)}%</td><td class="n">${b(r.lux.avg)}</td><td class="n">${r.pixelMm.avg.toFixed(1)}</td></tr>` : '').join('')}</table>
${shown.length > 8 ? `<p><small>First 8 of ${shown.length} surfaces shown.</small></p>` : ''}</div>
<footer>Brightness figures are planning estimates (lumens × ${s.efficiency} optical efficiency spread over the lit area, adjusted for angle), not site measurements. Surface gain and ambient light are not included. Made with PJX Sim.</footer>
</div></body></html>`;
}

export function openReport() {
  const w = window.open('', '_blank');
  if (!w) return toast('The browser blocked the report tab: allow pop-ups for this page and try again');
  w.document.open(); w.document.write(reportHtml()); w.document.close();
}
