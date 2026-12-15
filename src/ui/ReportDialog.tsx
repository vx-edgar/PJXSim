// Choose what goes into the report, then open it (save as PDF from its tab) or download the full CSV.
import { useState } from 'preact/hooks';
import { app, overlay } from './app-parts';
import { openReport, defaultReportOptions, type ReportOptions } from '../report/report';
import { equipmentCsv } from '../report/csv';
import { projectorFacts } from '../report/facts';
import { download } from '../actions';

export function ReportDialog() {
  const p = app.store.project.value;
  const [o, setO] = useState<ReportOptions>(defaultReportOptions(p));
  const close = () => { overlay.value = null; };
  const tick = (k: keyof Omit<ReportOptions, 'viewIds'>, label: string) => (
    <label class="check"><input type="checkbox" checked={o[k]} onChange={(e) => setO({ ...o, [k]: e.currentTarget.checked })} /> {label}</label>
  );
  const ids = o.viewIds === 'standard' ? [] : o.viewIds;
  return (
    <div class="overlay" role="dialog" aria-label="Report" onClick={(e) => e.target === e.currentTarget && close()}>
      <div class="dialog">
        <h2>Projection report</h2>
        <p class="muted">A4 landscape pages. Open it, then use “Print or save as PDF”.</p>
        <h4>Views</h4>
        {p.views.length ? p.views.map((v) => (
          <label key={v.id} class="check"><input type="checkbox" checked={ids.includes(v.id)}
            onChange={(e) => setO({ ...o, viewIds: e.currentTarget.checked ? [...ids, v.id] : ids.filter((x) => x !== v.id) })} /> {v.name}</label>
        )) : <p class="muted small">No saved views yet, so the report uses a standard set: 3D, plan and elevation. Save your own under “Saved views” above the 3D view.</p>}
        <h4>Pages</h4>
        {tick('photometric', 'Photometric pages: brightness and pixel size with stepped scales')}
        {tick('surfaces', 'Surface table')}
        {tick('schedule', 'Projector schedule with every parameter')}
        {tick('lenses', 'Projectors and lenses list')}
        {tick('lensViews', 'Through each lens')}
        <div class="dialog-foot">
          <button class="btn" onClick={() => download(`${p.name}-projectors.csv`, equipmentCsv(p, p.activeLayerId, (x) => projectorFacts(x, app.vp.probe, p.settings.efficiency)), 'text/csv')}>Download CSV</button>
          <button class="btn primary" onClick={() => { openReport(o); close(); }}>Open report</button>
        </div>
      </div>
    </div>
  );
}
