// The report window: it floats over the stage, which stays in use. Choose a layout and what goes into it, add the view on screen, then preview a page,
// open the report (save as PDF from its tab) or download the full CSV.
// Technical: pages of tables on the paper chosen here. Presentation: 16:9 pages for a client, pages and text set here and saved with the project.
import { signal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { app, dragWindow, reportOpen } from './app-parts';
import { openReport, defaultReportOptions, type ReportOptions } from '../report/report';
import { resolveDesign, PRES_PAGES, type PresPage, TEXT_FIELDS, DETAILS, TECH_TEXT, TARGETS, PAPERS, sheetOf, isDark, textOf, type TextKey } from '../report/design';
import { loadDefaultDesign, saveDefaultDesign } from '../report/design-store';
import { cameraFigures } from './camera-figures';
import { camerasCsv, equipmentCsv, structuresCsv } from '../report/csv';
import { reportDate } from '../report/presentation';
import { projectorFacts } from '../report/facts';
import { download, dropUnused, toast } from '../actions';
import { newId } from '../core/ids';
import { rem, uiScale } from '../core/view-prefs';
import { projectTitle } from '../model/options';
import { copyPage, emptyPage, PAGE_PARTS } from '../report/pages';
import { AddPage, PageEditor, StandardEditor } from './PageEditor';
import { moveBeside, sortProps } from './sections';
import { IconEye, IconGrip, IconPencil, IconPicture } from './icons';
import { looking } from '../drive/config';
import { registerHelp } from './help';
import type { Project, ReportDesign, SavedView } from '../model/types';

const LONG = new Set<TextKey>(['overview', 'objectives', 'scope', 'assessment', 'outstanding', 'disclaimer', 'excluded']);

const TECH_PAGES = [['settingOut', 'Plan and section with dimensions'], ['faces', 'Faces, blend and canvas'], ['points', 'Nine points to measure on site'],
  ['photometric', 'Photometric pages: brightness, contrast, pixel size, stretch and sharpness'], ['surfaces', 'Surface table'], ['schedule', 'Projector schedule with every parameter'], ['lenses', 'Projectors and lenses list'],
  ['lensRoom', 'Room left in each lens'], ['power', 'Power, heat, noise, weight and signal'], ['lensViews', 'Through each lens'], ['structures', 'Structures: truss and scaffold pieces'],
  ['cameras', 'Calibration cameras'], ['approval', 'Assumptions, site checks and approval']] as const;
const place = signal<{ x: number; y: number } | null>(null); // where it was dragged to, for the next time it opens; null = over the inspector
const SIZE = 'pjx:report-size', EDGES = ['n', 'e', 's', 'w', 'ne', 'nw', 'sw', 'se'];
const size = signal<{ w: number; h: number } | null>(JSON.parse(globalThis.localStorage?.getItem(SIZE) ?? 'null')); // as it is at Tight, kept by this device; null = the standard size

// A small picture of a saved view as the report prints it, taken when the window opens and when the view changes.
function ViewPicture({ v }: { v: SavedView }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    let on = true;
    const t = setTimeout(async () => { await app.vp.sync.whenLoaded(); if (on) setSrc(app.vp.snapshot(v, 320, 206)); }); // after this frame, so the window is up first
    return () => { on = false; clearTimeout(t); };
  }, [JSON.stringify([v.position, v.target, v.up, v.zoom, v.kind, v.mode, v.look])]);
  return src ? <img alt="" src={src} /> : <i />;
}

export function ReportDialog() {
  const p = app.store.project.value;
  const [ticks, setO] = useState(() => defaultReportOptions(p)), [skip, setSkip] = useState<string[]>([]); // skip: views unticked; a view saved meanwhile is in
  const o: ReportOptions = { ...ticks, viewIds: p.views.length ? p.views.filter((v) => !skip.includes(v.id)).map((v) => v.id) : 'standard' };
  const [busy, setBusy] = useState(false), win = useRef<HTMLDivElement>(null);
  const d = resolveDesign(p.report, loadDefaultDesign());
  const save = (label: string, fn: (x: Required<ReportDesign>, draft: Project) => void, merge = label) =>
    app.store.commit(label, (draft) => { const x = resolveDesign(draft.report, loadDefaultDesign()); draft.report = x; fn(x, draft); }, { merge: `report:${merge}` });
  const [open, setOpen] = useState(''), edited = d.pages.find((x) => x.id === open), own = edited?.own; // the page being edited
  useEffect(() => { if (open) win.current?.querySelector('.page-edit')?.scrollIntoView({ block: 'nearest' }); }, [open]); // in a narrow window it is above the list
  // The page worked on last in each layout: Preview page shows that one.
  const pres = d.layout === 'presentation', [at, setAt] = useState({ technical: 'summary', presentation: 'cover' }), here = pres && !d.pages.some((x) => x.id === at.presentation) ? 'cover' : at[d.layout];
  const work = (page: string) => setAt((was) => ({ ...was, [d.layout]: page }));
  const presName = (pg: (typeof d.pages)[number]) => (pg.own ? pg.own.title || 'Page' : PRES_PAGES.find((x) => x[0] === pg.id)![1]);
  const hereName = pres ? presName(d.pages.find((x) => x.id === here)!) : here === 'summary' ? 'First page' : here === 'views' ? 'Views' : TECH_PAGES.find(([k]) => k === here)![1].split(':')[0];
  const run = async (everyZone: boolean, page?: string) => { setBusy(true); try { await openReport(o, d.layout, everyZone, page); } finally { setBusy(false); } };
  const eye = (page: string, name: string) => <button class="btn small" data-help="report.eye" aria-label={`Preview ${name}`} disabled={busy} onClick={() => { work(page); void run(false, page); }}><IconEye /></button>;
  const snap = () => { work('views'); app.actions.saveView(); };
  const close = () => { reportOpen.value = false; };
  // The side pulled moves with the pointer, the opposite one stays. Never off the screen, never too small to use.
  const from = useRef<{ r: DOMRect; x: number; y: number } | null>(null);
  const pull = (side: string) => (e: PointerEvent) => {
    if (!from.current) return;
    const { r, x, y } = from.current, dx = e.clientX - x, dy = e.clientY - y;
    const mw = 320 * uiScale.value, mh = 240 * uiScale.value, fit = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
    const l = side.includes('w') ? fit(r.left + dx, Math.min(0, r.left), r.right - mw) : r.left, t = side.includes('n') ? fit(r.top + dy, 0, r.bottom - mh) : r.top;
    const w = (side.includes('e') ? fit(r.right + dx, r.left + mw, Math.max(innerWidth, r.right)) : r.right) - l, h = (side.includes('s') ? fit(r.bottom + dy, r.top + mh, Math.max(innerHeight, r.bottom)) : r.bottom) - t;
    place.value = { x: l, y: t }; size.value = { w: w / uiScale.value, h: h / uiScale.value };
  };
  const letGo = () => { if (from.current && size.value) localStorage.setItem(SIZE, JSON.stringify(size.value)); from.current = null; };
  const { x, y } = place.value ?? {}, sz = size.value;
  const pick = (page: string, name: string, more?: ComponentChildren) => <button class="pick" data-help="report.pick" aria-label={`Select ${name}`} aria-pressed={page === here} onClick={() => work(page)}>{name}{more}{emptyPage(p, page) && <i class="muted"> · {emptyPage(p, page)![0]}</i>}</button>; // only the checkbox includes a page
  const tick = ([k, label]: (typeof TECH_PAGES)[number]) => <div key={k} class={`page-row${k === here ? ' on' : ''}`}>
    <label class="check"><input type="checkbox" aria-label={label} checked={o[k]} onChange={(e) => { work(k); setO({ ...ticks, [k]: e.currentTarget.checked }); }} /></label>{pick(k, label)}{eye(k, label)}</div>;
  const allNone = (on: (v: boolean) => void) => <span class="all-none">
    <button class="btn small" data-help="report.all" onClick={() => on(true)}>All</button>
    <button class="btn small" data-help="report.none" onClick={() => on(false)}>None</button></span>;
  const sort = sortProps((id, target, after) => {
    const ids = d.pages.map((x) => x.id), to = moveBeside(ids, id, target, after); work(id);
    if (to.join() !== ids.join()) save('Report page order', (x) => { x.pages.sort((a, b) => to.indexOf(a.id) - to.indexOf(b.id)); }, newId('order'));
  });
  const field = ([k, label]: (typeof TEXT_FIELDS)[number]) => (
    <label key={k} class="f" onFocusIn={() => work(pres ? (open || Object.entries(PAGE_PARTS).find(([, x]) => x.texts?.includes(k))?.[0]) ?? 'cover' : DETAILS.includes(k) ? 'summary' : 'approval')}><span>{label}</span>
      {LONG.has(k)
        ? <textarea class="field" rows={k === 'overview' || k === 'disclaimer' ? 3 : 2} aria-label={label} value={textOf(d, k)} placeholder={k === 'overview' || k === 'assessment' ? 'Written from the project' : ''} onInput={(e) => save('Report text', (x) => { x.text[k] = e.currentTarget.value; }, k)} />
        : <input class="field" aria-label={label} value={textOf(d, k)} placeholder={k === 'title' ? projectTitle(p) : k === 'date' ? reportDate() : ''} onInput={(e) => save('Report text', (x) => { x.text[k] = e.currentTarget.value; }, k)} />}
    </label>);
  const zones = p.zones?.length ?? 0, logo = p.logoAssetId ? p.assets[p.logoAssetId] : undefined;
  return (
    <div class="dialog wide report-win" role="dialog" aria-label="Report" ref={win} style={{ ...(sz && { width: rem(sz.w), height: rem(sz.h) }), ...(x != null ? { left: `${x}px`, top: `${y}px`, right: 'auto' } : sz && { top: `max(12px, min(126px, 100vh - 12px - ${rem(sz.h)}))` }) }}>
      {EDGES.map((side) => <div key={side} class={`win-edge ${side}`} role="separator" aria-label="Resize the report" data-help="report.size"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); e.preventDefault(); from.current = { r: win.current!.getBoundingClientRect(), x: e.clientX, y: e.clientY }; }} onPointerMove={pull(side)} onPointerUp={letGo} onPointerCancel={letGo}
        onDblClick={() => { size.value = null; localStorage.removeItem(SIZE); }} />)}
      <div class="aim-pop-head pat-head" data-help="report.window" onPointerDown={(e) => dragWindow(e, win.current!, (to) => { place.value = to; }, 120)}><strong>Projection report{zones > 1 && <span class="muted">{projectTitle(p)}</span>}</strong>
        <button class="btn ghost" aria-label="Close" onClick={close}>×</button></div>
      <div class="report-body">
        {zones > 1 && <label class="f report-zone" data-help="report.zone"><span>Zone</span><select class="field" aria-label="Zone" value={p.activeZoneId} onChange={(e) => app.actions.setZone(e.currentTarget.value)}>
          {p.zones!.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}</select></label>}
        <button class="btn primary snap" data-help="report.snapshot" disabled={looking.value} onClick={snap}><IconPicture /> Snapshot this view</button>
        {p.views.length > 0 && <div class="report-views" role="group" aria-label="Views in the report">{p.views.map((v) => <div key={v.id}>
          <button class="shot" data-help="view.go" aria-label={`Go to ${v.name}`} onClick={() => app.actions.goToView(v.id)}><ViewPicture v={v} /></button>
          {pres ? <span>{v.name}</span> : <div class="check"><input type="checkbox" aria-label={v.name} checked={!skip.includes(v.id)} onChange={(e) => { work('views'); setSkip(e.currentTarget.checked ? skip.filter((x) => x !== v.id) : [...skip, v.id]); }} /> {v.name}</div>}
          <button class="btn icon ghost" data-help="view.delete" aria-label={`Delete view ${v.name}`} disabled={looking.value} onClick={() => app.actions.deleteView(v.id)}>×</button></div>)}</div>}
        <div class="report-opts">
        <div class="f"><span>Layout</span><div class="seg" role="radiogroup" aria-label="Report layout">
          {([['technical', 'Technical (full detail)'], ['presentation', 'Presentation (client, 16:9)']] as const).map(([k, n]) =>
            <button key={k} role="radio" aria-checked={d.layout === k} class={d.layout === k ? 'on' : ''} onClick={() => save('Report layout', (x) => { x.layout = k; })}>{n}</button>)}
        </div></div>
        <div class="f"><span>Style</span><div class="seg" role="radiogroup" aria-label="Report style">
          {([['sheet', 'Drawing sheet'], ['classic', 'Classic']] as const).map(([k, n]) => { const on = (d.style[d.layout] ?? 'sheet') === k; return (
            <button key={k} role="radio" data-help="report.style" aria-checked={on} class={on ? 'on' : ''} onClick={() => save('Report style', (x) => { x.style = { ...x.style, [x.layout]: k }; })}>{n}</button>); })}
        </div></div>
        <div class="f"><span>Background</span><div class="seg" role="radiogroup" aria-label="Report background">
          {([['light', 'Light'], ['dark', 'Dark']] as const).map(([k, n]) => { const on = isDark(d, d.layout) === (k === 'dark'); return (
            <button key={k} role="radio" data-help="report.theme" aria-checked={on} class={on ? 'on' : ''} onClick={() => save('Report background', (x) => { x.theme = { ...x.theme, [x.layout]: k }; })}>{n}</button>); })}
        </div></div>
        <div class="f"><span>Logo</span><div class="report-logo">
          {logo && <label class="check" data-help="report.logo"><input type="checkbox" checked={d.logo} onChange={(e) => save('Report logo', (x) => { x.logo = e.currentTarget.checked; })} /> Show logo</label>}
          {logo && <img src={`data:${logo.format};base64,${logo.data}`} alt={logo.fileName} class={d.logo ? '' : 'off'} />}
          <button class="btn small" data-help="report.logoPick" onClick={app.actions.pickLogo}>{logo ? 'Replace logo…' : 'Add a logo…'}</button>
          <span class="muted small">{logo ? 'Both layouts' : 'Shows on both layouts'}</span>
        </div></div>
        {!pres && <>
          <label class="f" data-help="report.paper"><span>Paper size</span><select class="field" aria-label="Paper size" value={d.paper} onChange={(e) => { const v = e.currentTarget.value; save('Report paper', (x) => { x.paper = v; }); }}>
            {PAPERS.map(([id, name, w, h]) => <option key={id} value={id}>{name} ({w} × {h} mm)</option>)}</select></label>
          <div class="f"><span>Orientation</span><div class="seg" role="radiogroup" aria-label="Orientation">{(['Landscape', 'Portrait'] as const).map((name) => { const up = name === 'Portrait'; return (
            <button key={name} role="radio" data-help="report.orientation" aria-checked={d.portrait === up} class={d.portrait === up ? 'on' : ''} onClick={() => save('Report orientation', (x) => { x.portrait = up; })}>{name}</button>); })}</div></div>
        </>}
        </div>
        {!pres && <>
          <p class="muted">{sheetOf(d).name} pages. Open it, then use “Print or save as PDF”.</p>
          <div class="report-pres"><div>
          <h4>Views {eye('views', 'Views')}</h4>
          {!p.views.length && <p class="muted small">No saved views yet, so the report uses a standard set: 3D, plan and elevation. Press “Snapshot this view” to add your own.</p>}
          {p.views.length > 0 && <p class="muted small">Tick them under their pictures above.</p>}
          <h4>Pages {allNone((v) => setO({ ...ticks, ...Object.fromEntries(TECH_PAGES.map(([k]) => [k, v])) }))}</h4>
          {TECH_PAGES.map(tick)}
          </div><div>
          <h4>Details <span class="muted small">on page 1</span> {eye('summary', 'First page')}</h4>
          {TEXT_FIELDS.filter(([k]) => DETAILS.includes(k)).map(field)}
          <h4>On the approval page</h4>
          {TEXT_FIELDS.filter(([k]) => TECH_TEXT.includes(k) && !DETAILS.includes(k)).map(field)}
          <h4>Targets <span class="muted small">page 1 says pass or fail; blank = not checked</span></h4>
          {TARGETS.map(([k, label, unit]) => (
            <label key={k} class="f" onFocusIn={() => work('summary')}><span>{label} <i>{unit}</i></span><input class="field" type="number" min="0" step="any" aria-label={label} value={d.targets[k] ?? ''}
              onInput={(e) => { const v = e.currentTarget.valueAsNumber; save('Report targets', (x) => { if (v >= 0) x.targets[k] = v; else delete x.targets[k]; }, k); }} /></label>))}
          {d.targets.contrast != null && !p.settings.ambient && <p class="muted small">Contrast is checked once an ambient light is set in the Brightness legend.</p>}
          </div></div>
        </>}
        {pres && <div class="report-pres">
          <div>
            <h4>Pages <span class="muted small">tick to include, drag to reorder</span> {allNone((v) => save('Report pages', (x) => { for (const pg of x.pages) pg.on = v; }, 'all'))}</h4>
            <ol class="page-list">{d.pages.map((pg, i) => { const name = pg.own ? presName(pg) : pg.id, full = presName(pg), edit = () => { work(pg.id); setOpen(pg.id); }; return (
              <li key={pg.id} class={pg.id === here ? 'on' : ''} data-section={pg.id} tabIndex={-1} {...sort}>
                <span class="grip" data-help="page.move"><IconGrip size={12} /></span>
                <label class="check"><input type="checkbox" aria-label={full} checked={pg.on} onChange={(e) => { const on = e.currentTarget.checked; work(pg.id); save('Report pages', (x) => { x.pages[i].on = on; }, `on${pg.id}`); }} /></label>{pick(pg.id, full, pg.edit && Object.values(pg.edit).some((v) => (typeof v === 'string' ? v.trim() : v && Object.keys(v).length)) && <i class="muted"> · edited</i>)}
                {eye(pg.id, full)}<button class="btn small" data-help="page.edit" aria-label={`Edit page ${full}`} onClick={edit}><IconPencil /></button>
                {pg.own && <><button class="btn small" data-help="page.copy" aria-label={`Duplicate page ${name}`} onClick={() => { const to = copyPage(pg.own!); save('Duplicate page', (x) => { x.pages.splice(i + 1, 0, to); }, to.id); work(to.id); setOpen(to.id); }}>⧉</button>
                  <button class="btn small" data-help="page.delete" aria-label={`Delete page ${name}`} onClick={() => save('Delete page', (x, draft) => { x.pages.splice(i, 1); dropUnused(draft); }, `del${pg.id}`)}>×</button></>}
              </li>); })}
            </ol>
            <h4>Add a page <span class="muted small">goes before the conclusion</span></h4>
            <AddPage onAdd={(pg) => { save('Add page', (x) => { const at = x.pages.findIndex((y) => y.id === 'summary' || y.id === 'conclusion' || y.id === 'thanks'); x.pages.splice(at < 0 ? x.pages.length : at, 0, pg); }, pg.id); work(pg.id); setOpen(pg.id); }} />
            <p class="muted small">Views pages hold the standard 3D, plan and elevation views plus every saved view.</p>
          </div>
          {own ? <PageEditor key={open} own={own} close={() => setOpen('')} edit={(label, fn, merge) => save(label, (x, draft) => { const y = x.pages.find((z) => z.id === open)?.own; if (y) fn(y, draft); }, `${open}:${merge ?? newId('edit')}`)} /> :
          edited ? <StandardEditor key={open} id={open as PresPage} value={edited.edit ?? {}} close={() => setOpen('')} texts={TEXT_FIELDS.filter(([k]) => PAGE_PARTS[open as PresPage].texts?.includes(k)).map(field)}
            edit={(label, fn, merge) => save(label, (x, draft) => { const y = x.pages.find((z) => z.id === open); if (y) fn(y.edit ??= {}, draft); }, `${open}:${merge ?? newId('edit')}`)} /> :
          <div class="pres-text">
            <h4>Text <span class="muted small">blank = automatic</span></h4>
            {TEXT_FIELDS.filter(([k]) => !TECH_TEXT.includes(k) || DETAILS.includes(k)).map(field)}
          </div>}
        </div>}
      </div>
        <div class="dialog-foot">
          <button class="btn preview" data-help="report.preview" aria-label={`Preview page: ${hereName}`} disabled={busy} onClick={() => run(false, here)}><IconEye /> <span>Preview page: {hereName}</span></button>
          {pres && <button class="btn" title="New projects start with these pages and the house text (study type, your own pages without this job's pictures, prepared by, objectives, scope, requirements, disclaimer)"
            onClick={() => { saveDefaultDesign(d); toast('Saved as your default for new projects'); }}>Save as my default</button>}
          <button class="btn" onClick={() => download(`${projectTitle(p)}-projectors.csv`, equipmentCsv(p, p.activeLayerId, (x) => projectorFacts(x, app.vp.probe, p.settings.efficiency)), 'text/csv')}>Download CSV</button>
          <button class="btn" onClick={() => download(`${projectTitle(p)}-structures.csv`, structuresCsv(p, p.activeLayerId), 'text/csv')}>Structures CSV</button>
          {p.cameras.length > 0 && <button class="btn" onClick={async () => download(`${projectTitle(p)}-cameras.csv`, camerasCsv(p, await cameraFigures()), 'text/csv')}>Cameras CSV</button>}
          <button class={zones > 1 ? 'btn' : 'btn primary'} disabled={busy} onClick={() => run(false)}>Open report</button>
          {zones > 1 && <button class="btn primary" data-help="report.zones" disabled={busy} onClick={() => run(true)}>Open all {zones} zone reports</button>}
        </div>
    </div>
  );
}

for (const [id, name, tip, desc] of [
  ['report.window', 'Report window', 'Drag to move this window', 'It floats over the stage: orbit, pan, select and edit behind it while it is open. Drag any edge or corner to resize it.'],
  ['report.size', 'Resize the report', 'Drag to resize, double-click to reset', 'Any edge or corner of the window. This device remembers the size.'],
  ['report.zone', 'Zone', 'Choose the zone to work on', 'Its scene comes on the stage, and this window shows its views, pages, texts and paper. The same as picking it under Zone at the top of the app.'],
  ['report.snapshot', 'Snapshot this view', 'Add what the 3D view shows now to the report', 'Saves the camera, the analysis and the look as a saved view, ticked for the report. The report takes the picture fresh and sharp when you open it. Rename it under Saved views.'],
  ['report.pick', 'Select page', 'Click to select this page', 'The selected page is the one Preview page opens. Only the checkbox puts a page in the report or leaves it out.'],
  ['page.move', 'Move this page', 'Drag to move this page', 'Drag the page higher or lower in the list. With its name focused, Alt + ↑ / ↓ does the same. On a tablet, drag it by these dots.'],
  ['report.preview', 'Preview page', 'Open the page you work on, full size, in the browser', 'The page you selected, ticked, edited or typed in last. Nothing else is made, so it is quicker than the whole report.'],
  ['report.eye', 'Preview', 'Open this page, full size, in the browser', 'Also when it is not ticked for the report.'],
  ['report.style', 'Style', 'The look of the pages', 'Drawing sheet: a frame with a title block at the foot, and a colour legend under each picture. Classic: large titles at the top of the page and no frame. The pages, texts and figures are the same. Each layout keeps its own style, saved with the project.'],
  ['report.theme', 'Background', 'Light or dark pages', 'Light: white pages, the best for printing. Dark: dark pages, the best on a screen. Each layout keeps its own choice, and both styles have both. The pictures of the stage stay the same.'],
  ['report.paper', 'Paper size', 'The paper of the Technical report', 'The pages, the preview and the PDF take this size. Larger paper prints everything larger, with sharper pictures. Saved with the project.'],
  ['report.orientation', 'Orientation', 'Wide or upright pages', 'Portrait puts pictures above their tables, and more rows on a page. Saved with the project.'],
] as const) registerHelp(id, { name, tip, desc });
