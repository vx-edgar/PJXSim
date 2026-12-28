// Choose a report layout and what goes into it, then open it (save as PDF from its tab) or download the full CSV.
// Technical: A4 pages of tables. Presentation: dark 16:9 pages for a client, pages and text set here and saved with the project.
import { useState } from 'preact/hooks';
import { app, overlay } from './app-parts';
import { openReport, defaultReportOptions, type ReportOptions } from '../report/report';
import { resolveDesign, PRES_PAGES, TEXT_FIELDS, DETAILS, TECH_TEXT, TARGETS, textOf, type TextKey } from '../report/design';
import { loadDefaultDesign, saveDefaultDesign } from '../report/design-store';
import { cameraFigures } from './camera-figures';
import { camerasCsv, equipmentCsv, structuresCsv } from '../report/csv';
import { reportDate } from '../report/presentation';
import { projectorFacts } from '../report/facts';
import { download, dropUnused, toast } from '../actions';
import { newId } from '../core/ids';
import { projectTitle } from '../model/options';
import { copyPage } from '../report/pages';
import { AddPage, PageEditor } from './PageEditor';
import { IconPencil } from './icons';
import type { Project, ReportDesign } from '../model/types';

const LONG = new Set<TextKey>(['overview', 'objectives', 'scope', 'assessment', 'outstanding', 'disclaimer', 'excluded']);

export function ReportDialog() {
  const p = app.store.project.value;
  const [o, setO] = useState<ReportOptions>(defaultReportOptions(p));
  const d = resolveDesign(p.report, loadDefaultDesign());
  const save = (label: string, fn: (x: Required<ReportDesign>, draft: Project) => void, merge = label) =>
    app.store.commit(label, (draft) => { const x = resolveDesign(draft.report, loadDefaultDesign()); draft.report = x; fn(x, draft); }, { merge: `report:${merge}` });
  const [open, setOpen] = useState(''), own = d.pages.find((x) => x.id === open)?.own; // the person's own page being edited
  const close = () => { overlay.value = null; };
  const tick = (k: keyof Omit<ReportOptions, 'viewIds'>, label: string) => (
    <label class="check"><input type="checkbox" checked={o[k]} onChange={(e) => setO({ ...o, [k]: e.currentTarget.checked })} /> {label}</label>
  );
  const PAGE_TICKS = ['settingOut', 'faces', 'points', 'photometric', 'surfaces', 'schedule', 'lenses', 'lensRoom', 'power', 'lensViews', 'structures', 'cameras', 'approval'] as const;
  const allNone = (on: (v: boolean) => void) => <span class="all-none">
    <button class="btn small" data-help="report.all" onClick={() => on(true)}>All</button>
    <button class="btn small" data-help="report.none" onClick={() => on(false)}>None</button></span>;
  const ids = o.viewIds === 'standard' ? [] : o.viewIds;
  const move = (i: number, by: number) => save('Report page order', (x) => { const [pg] = x.pages.splice(i, 1); x.pages.splice(i + by, 0, pg); }, `order${i}`);
  const field = ([k, label]: (typeof TEXT_FIELDS)[number]) => (
    <label key={k} class="f"><span>{label}</span>
      {LONG.has(k)
        ? <textarea class="field" rows={k === 'overview' || k === 'disclaimer' ? 3 : 2} aria-label={label} value={textOf(d, k)} placeholder={k === 'overview' || k === 'assessment' ? 'Written from the project' : ''} onInput={(e) => save('Report text', (x) => { x.text[k] = e.currentTarget.value; }, k)} />
        : <input class="field" aria-label={label} value={textOf(d, k)} placeholder={k === 'title' ? projectTitle(p) : k === 'date' ? reportDate() : ''} onInput={(e) => save('Report text', (x) => { x.text[k] = e.currentTarget.value; }, k)} />}
    </label>);
  const pres = d.layout === 'presentation', zones = p.zones?.length ?? 0, logo = p.logoAssetId ? p.assets[p.logoAssetId] : undefined;
  return (
    <div class="overlay" role="dialog" aria-label="Report" onClick={(e) => e.target === e.currentTarget && close()}>
      <div class="dialog wide">
        <h2>Projection report{zones > 1 && <span class="muted"> · {projectTitle(p)}</span>}</h2>
        <div class="f"><span>Layout</span><div class="seg" role="radiogroup" aria-label="Report layout">
          {([['technical', 'Technical (A4, full detail)'], ['presentation', 'Presentation (client, dark 16:9)']] as const).map(([k, n]) =>
            <button key={k} role="radio" aria-checked={d.layout === k} class={d.layout === k ? 'on' : ''} onClick={() => save('Report layout', (x) => { x.layout = k; })}>{n}</button>)}
        </div></div>
        <div class="report-logo">
          {logo && <label class="check" data-help="report.logo"><input type="checkbox" checked={d.logo} onChange={(e) => save('Report logo', (x) => { x.logo = e.currentTarget.checked; })} /> Show logo</label>}
          {logo && <img src={`data:${logo.format};base64,${logo.data}`} alt={logo.fileName} class={d.logo ? '' : 'off'} />}
          <button class="btn small" data-help="report.logoPick" onClick={app.actions.pickLogo}>{logo ? 'Replace logo…' : 'Add a logo…'}</button>
          <span class="muted small">{logo ? 'Both layouts' : 'Shows on both layouts'}</span>
        </div>
        {!pres && <>
          <p class="muted">A4 landscape pages. Open it, then use “Print or save as PDF”.</p>
          <div class="report-pres"><div>
          <h4>Views</h4>
          {p.views.length ? p.views.map((v) => (
            <label key={v.id} class="check"><input type="checkbox" checked={ids.includes(v.id)}
              onChange={(e) => setO({ ...o, viewIds: e.currentTarget.checked ? [...ids, v.id] : ids.filter((x) => x !== v.id) })} /> {v.name}</label>
          )) : <p class="muted small">No saved views yet, so the report uses a standard set: 3D, plan and elevation. Save your own under “Saved views” above the 3D view.</p>}
          <h4>Pages {allNone((v) => setO({ ...o, ...Object.fromEntries(PAGE_TICKS.map((k) => [k, v])) }))}</h4>
          {tick('settingOut', 'Plan and section with dimensions')}
          {tick('faces', 'Faces, blend and canvas')}
          {tick('points', 'Nine points to measure on site')}
          {tick('photometric', 'Photometric pages: brightness, contrast, pixel size, stretch and sharpness')}
          {tick('surfaces', 'Surface table')}
          {tick('schedule', 'Projector schedule with every parameter')}
          {tick('lenses', 'Projectors and lenses list')}
          {tick('lensRoom', 'Room left in each lens')}
          {tick('power', 'Power, heat, noise, weight and signal')}
          {tick('lensViews', 'Through each lens')}
          {tick('structures', 'Structures: truss and scaffold pieces')}
          {tick('cameras', 'Calibration cameras')}
          {tick('approval', 'Assumptions, site checks and approval')}
          </div><div>
          <h4>Details <span class="muted small">on page 1</span></h4>
          {TEXT_FIELDS.filter(([k]) => DETAILS.includes(k)).map(field)}
          <h4>On the approval page</h4>
          {TEXT_FIELDS.filter(([k]) => TECH_TEXT.includes(k) && !DETAILS.includes(k)).map(field)}
          <h4>Targets <span class="muted small">page 1 says pass or fail; blank = not checked</span></h4>
          {TARGETS.map(([k, label, unit]) => (
            <label key={k} class="f"><span>{label} <i>{unit}</i></span><input class="field" type="number" min="0" step="any" aria-label={label} value={d.targets[k] ?? ''}
              onInput={(e) => { const v = e.currentTarget.valueAsNumber; save('Report targets', (x) => { if (v >= 0) x.targets[k] = v; else delete x.targets[k]; }, k); }} /></label>))}
          {d.targets.contrast != null && !p.settings.ambient && <p class="muted small">Contrast is checked once an ambient light is set in the Brightness legend.</p>}
          </div></div>
        </>}
        {pres && <div class="report-pres">
          <div>
            <h4>Pages <span class="muted small">tick to include, arrows to reorder</span> {allNone((v) => save('Report pages', (x) => { for (const pg of x.pages) pg.on = v; }, 'all'))}</h4>
            <ol class="page-list">{d.pages.map((pg, i) => { const name = pg.own ? pg.own.title || 'Page' : pg.id; return (
              <li key={pg.id} class={pg.id === open ? 'on' : ''}>
                <label class="check"><input type="checkbox" checked={pg.on} onChange={(e) => { const on = e.currentTarget.checked; save('Report pages', (x) => { x.pages[i].on = on; }, `on${pg.id}`); }} /> {pg.own ? name : PRES_PAGES.find((x) => x[0] === pg.id)?.[1]}</label>
                {pg.own && <><button class="btn small" data-help="page.edit" aria-label={`Edit page ${name}`} onClick={() => setOpen(pg.id)}><IconPencil /></button>
                  <button class="btn small" data-help="page.copy" aria-label={`Duplicate page ${name}`} onClick={() => { const to = copyPage(pg.own!); save('Duplicate page', (x) => { x.pages.splice(i + 1, 0, to); }, to.id); setOpen(to.id); }}>⧉</button>
                  <button class="btn small" data-help="page.delete" aria-label={`Delete page ${name}`} onClick={() => save('Delete page', (x, draft) => { x.pages.splice(i, 1); dropUnused(draft); }, `del${pg.id}`)}>×</button></>}
                <button class="btn small" aria-label={`Move ${name} up`} disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
                <button class="btn small" aria-label={`Move ${name} down`} disabled={i === d.pages.length - 1} onClick={() => move(i, 1)}>↓</button>
              </li>); })}
            </ol>
            <h4>Add a page <span class="muted small">goes before the conclusion</span></h4>
            <AddPage onAdd={(pg) => { save('Add page', (x) => { const at = x.pages.findIndex((y) => y.id === 'summary' || y.id === 'conclusion' || y.id === 'thanks'); x.pages.splice(at < 0 ? x.pages.length : at, 0, pg); }, pg.id); setOpen(pg.id); }} />
            <p class="muted small">Views pages hold the standard 3D, plan and elevation views plus every saved view.</p>
          </div>
          {own ? <PageEditor key={open} own={own} close={() => setOpen('')} edit={(label, fn, merge) => save(label, (x, draft) => { const y = x.pages.find((z) => z.id === open)?.own; if (y) fn(y, draft); }, `${open}:${merge ?? newId('edit')}`)} /> :
          <div class="pres-text">
            <h4>Text <span class="muted small">blank = automatic</span></h4>
            {TEXT_FIELDS.filter(([k]) => !TECH_TEXT.includes(k) || DETAILS.includes(k)).map(field)}
          </div>}
        </div>}
        <div class="dialog-foot">
          {pres && <button class="btn" title="New projects start with these pages and the house text (study type, your own pages without this job's pictures, prepared by, objectives, scope, requirements, disclaimer)"
            onClick={() => { saveDefaultDesign(d); toast('Saved as your default for new projects'); }}>Save as my default</button>}
          <button class="btn" onClick={() => download(`${projectTitle(p)}-projectors.csv`, equipmentCsv(p, p.activeLayerId, (x) => projectorFacts(x, app.vp.probe, p.settings.efficiency)), 'text/csv')}>Download CSV</button>
          <button class="btn" onClick={() => download(`${projectTitle(p)}-structures.csv`, structuresCsv(p, p.activeLayerId), 'text/csv')}>Structures CSV</button>
          {p.cameras.length > 0 && <button class="btn" onClick={async () => download(`${projectTitle(p)}-cameras.csv`, camerasCsv(p, await cameraFigures()), 'text/csv')}>Cameras CSV</button>}
          <button class={zones > 1 ? 'btn' : 'btn primary'} onClick={() => { openReport(o, d.layout); close(); }}>Open report</button>
          {zones > 1 && <button class="btn primary" data-help="report.zones" onClick={() => { openReport(o, d.layout, true); close(); }}>Open all {zones} zone reports</button>}
        </div>
      </div>
    </div>
  );
}
