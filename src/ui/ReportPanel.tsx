// The report, on the right in place of the inspector: rows that open one at a time, first the settings of the whole report, then the chosen page.
// The pages themselves are in the strip under the 3D view (ReportStrip.tsx), and the stage stays in use. Technical: pages of tables on paper. Presentation: 16:9 pages for a client, saved with the project.
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { app, reportOpen, setShut, shut, upright } from './app-parts';
import { PRES_PAGES, type PresPage, TEXT_FIELDS, DETAILS, TARGETS, PAPERS, sheetOf, isDark, TECH_PAGES, TECH_TEXT, textOf, type TextKey } from '../report/design';
import { saveDefaultDesign } from '../report/design-store';
import { cameraFigures } from './camera-figures';
import { camerasCsv, equipmentCsv, structuresCsv } from '../report/csv';
import { reportDate } from '../report/presentation';
import { projectorFacts } from '../report/facts';
import { download, dropUnused, toast } from '../actions';
import { newId } from '../core/ids';
import { projectTitle } from '../model/options';
import { copyPage, emptyPage, PAGE_PARTS } from '../report/pages';
import { PageEditor, StandardEditor } from './PageEditor';
import { busy, choose, designOf, include, pageNow, pagesOf, powerPoint, row, run, save, shots, skip, startReport, surfacesWarning, ticks } from './report-state';
import { moveBeside, sortProps } from './sections';
import { ViewName } from './ViewBar';
import { IconChevron, IconClose, IconGrip, IconPencil, IconPlus } from './icons';
import { Menu, MenuItem } from './Menu';
import { looking } from '../drive/config';
import { registerHelp } from './help';
import type { SavedView } from '../model/types';

const LONG = new Set<TextKey>(['overview', 'objectives', 'scope', 'assessment', 'outstanding', 'disclaimer', 'excluded']);

// A small picture of a saved view as the report prints it, taken when the row opens and when the view changes.
function ViewPicture({ v }: { v: SavedView }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    let on = true;
    const t = setTimeout(async () => { await app.vp.sync.whenLoaded(); if (on) setSrc(app.vp.snapshot(v, 320, 206)); }); // after this frame, so the panel is up first
    return () => { on = false; clearTimeout(t); };
  }, [JSON.stringify([v.position, v.target, v.up, v.zoom, v.kind, v.mode, v.look])]);
  return src ? <img alt="" draggable={false} src={src} /> : <i />;
}

// One saved view: its picture goes there, its place in the list is its place in the report. Drag it by the picture (by the dots on a tablet).
function ViewCard({ v, tick }: { v: SavedView; tick: boolean }) {
  const [renaming, setRenaming] = useState(false), { store, actions } = app;
  const sort = sortProps((id, target, after) => {
    const ids = store.project.value.views.map((x) => x.id), to = moveBeside(ids, id, target, after);
    if (to.join() !== ids.join()) store.commit('View order', (d) => { d.views.sort((a, b) => to.indexOf(a.id) - to.indexOf(b.id)); });
  }, 'grid');
  return <div data-section={v.id} tabIndex={-1} {...(looking.value || renaming ? {} : sort)}>
    <button class="shot" data-help="view.go" aria-label={`Go to ${v.name}`} onClick={() => actions.goToView(v.id)}><ViewPicture v={v} /></button>
    {renaming ? <ViewName sv={v} done={() => setRenaming(false)} /> : tick ? <label class="check"><input type="checkbox" aria-label={v.name} data-help="report.view" checked={!skip.value.includes(v.id)} onChange={(e) => { skip.value = e.currentTarget.checked ? skip.value.filter((x) => x !== v.id) : [...skip.value, v.id]; }} /> {v.name}</label> : <span class="name">{v.name}</span>}
    {!looking.value && <span class="grip" data-help="view.move"><IconGrip size={12} /></span>}
    <button class="btn icon ghost pen" data-help="view.rename" aria-label={`Rename view ${v.name}`} disabled={looking.value} onClick={() => setRenaming(true)}><IconPencil size={12} /></button>
    <button class="btn icon ghost" data-help="view.delete" aria-label={`Delete view ${v.name}`} disabled={looking.value} onClick={() => actions.deleteView(v.id)}><IconClose size={12} /></button></div>;
}

function Row({ id, name, value, children }: { id: string; name: string; value?: string; children: ComponentChildren }) {
  const open = row.value === id;
  return <section class="set-item">
    <button class="set-top" id={`report-top-${id}`} data-help={`report.row.${id}`} aria-label={id === 'page' ? `This page: ${name}` : name} aria-expanded={open} onClick={() => { row.value = open ? '' : id; }}><h4>{name}</h4>{!open && value && <span class="value">{value}</span>}<IconChevron size={12} /></button>
    {open && <div class="set-in" role="region" aria-labelledby={`report-top-${id}`}>{children}</div>}</section>;
}
// Buttons side by side, one of them on.
const Pick = <T extends string>({ name, label, help, now, of, set }: { name: string; label: string; help: string; now: T; of: readonly (readonly [T, string])[]; set: (v: T) => void }) =>
  <div class="set-row"><span>{name}</span><div class="choose" role="radiogroup" aria-label={label}>{of.map(([k, n]) => <button key={k} role="radio" data-help={help} aria-checked={k === now} class={k === now ? 'on' : ''} onClick={() => set(k)}>{n}</button>)}</div></div>;

export function ReportPanel() {
  const p = app.store.project.value, d = designOf(p), pres = d.layout === 'presentation', page = pageNow(p), here = page.id;
  useEffect(() => { // a panel folded away opens for the report, and folds again after it
    startReport(); const side = upright.value ? 'side' : 'right', was = shut.value[side];
    if (was) setShut(side, false);
    return () => { if (was) setShut(side, true); };
  }, []);
  const chosen = d.pages.find((x) => x.id === here), own = pres ? chosen?.own : undefined, tech = TECH_PAGES.find(([id]) => id === here), parts = tech?.[2] ?? [];
  const pages = pagesOf(p), full = pages.filter((x) => !x.empty), empty = pages.filter((x) => x.empty), views = p.views.filter((v) => !skip.value.includes(v.id)).length;
  const sheets = full.filter((x) => x.on).reduce((n, x) => n + (shots.value.by[x.id]?.count ?? 0), 0);
  const field = ([k, label]: (typeof TEXT_FIELDS)[number]) => (
    <label key={k} class={`f${LONG.has(k) || k === 'kicker' || k === 'title' ? ' full' : ''}`}><span>{label}</span>
      {LONG.has(k)
        ? <textarea class="field" rows={4} aria-label={label} value={textOf(d, k)} placeholder={k === 'overview' || k === 'assessment' ? 'Written from the project' : ''} onInput={(e) => save('Report text', (x) => { x.text[k] = e.currentTarget.value; }, k)} />
        : <input class="field" aria-label={label} value={textOf(d, k)} placeholder={k === 'title' ? projectTitle(p) : k === 'date' ? reportDate() : ''} onInput={(e) => save('Report text', (x) => { x.text[k] = e.currentTarget.value; }, k)} />}
    </label>);
  const fields = (keys: readonly TextKey[]) => <div class="report-two">{keys.map((k) => field(TEXT_FIELDS.find(([x]) => x === k)!))}</div>;
  const zones = p.zones?.length ?? 0, logo = p.logoAssetId ? p.assets[p.logoAssetId] : undefined;
  const style = d.style[d.layout] ?? 'sheet', dark = isDark(d, d.layout);
  const csv = (name: string, text: string) => void download(`${projectTitle(p)}-${name}.csv`, text, 'text/csv');

  const thisPage = own ? <>
    <PageEditor key={here} own={own} edit={(label, fn, merge) => save(label, (x, draft) => { const y = x.pages.find((z) => z.id === here)?.own; if (y) fn(y, draft); }, `${here}:${merge ?? newId('edit')}`)} />
    <div class="report-do"><button class="btn small" data-help="page.copy" aria-label={`Duplicate page ${page.name}`} onClick={() => { const to = copyPage(own); save('Duplicate page', (x) => { x.pages.splice(x.pages.findIndex((y) => y.id === here) + 1, 0, to); }, to.id); choose(to.id); }}>Duplicate</button>
      <button class="btn small" data-help="page.delete" aria-label={`Delete page ${page.name}`} onClick={() => save('Delete page', (x, draft) => { x.pages.splice(x.pages.findIndex((y) => y.id === here), 1); dropUnused(draft); }, `del${here}`)}>Delete</button></div>
  </> : pres ? <StandardEditor key={here} id={here as PresPage} value={chosen?.edit ?? {}} texts={PAGE_PARTS[here as PresPage].texts && fields(PAGE_PARTS[here as PresPage].texts!)}
    edit={(label, fn, merge) => save(label, (x, draft) => { const y = x.pages.find((z) => z.id === here); if (y) fn(y.edit ??= {}, draft); }, `${here}:${merge ?? newId('edit')}`)} />
  : here === 'summary' ? <>{fields(DETAILS)}
    <h5>Pass or fail, blank = not checked</h5>
    <div class="report-two">{TARGETS.map(([k, label, unit]) => (
      <label key={k} class="f" data-help={label}><span>{label.replace(/^Average (.)/, (_, c) => c.toUpperCase())} · {unit}</span><input class="field" type="number" min="0" step="any" data-reset="" aria-label={label} value={d.targets[k] ?? ''}
        onInput={(e) => { const v = e.currentTarget.valueAsNumber; save('Report targets', (x) => { if (v >= 0) x.targets[k] = v; else delete x.targets[k]; }, k); }} /></label>))}</div>
    {d.targets.contrast != null && !p.settings.ambient && <p class="muted small">Contrast is checked once an ambient light is set in the Brightness legend.</p>}</>
  : here === 'approval' ? fields(TECH_TEXT.filter((k) => !DETAILS.includes(k)))
  : here === 'views' ? <p class="muted small">{p.views.length ? 'Choose the views under Views below.' : 'No saved views yet, so the report uses a standard set: 3D, plan and elevation. Add your own under Views below.'}</p>
  : here === 'surfaces' ? <><p class="warn">{surfacesWarning(p)}</p><p class="muted small">Off until you tick it. One line for each surface: gain, light, contrast and pixel size.</p></>
  : parts.length > 1 ? parts.map(([k, label]) => { const why = emptyPage(p, k)?.[0]; return <label key={k} class="check"><input type="checkbox" data-help="report.part" checked={ticks.value[k]} disabled={!!why} onChange={(e) => { ticks.value = { ...ticks.value, [k]: e.currentTarget.checked }; }} /> {label}{why && <i class="muted">{why}</i>}</label>; })
  : <p class="muted small">Made from the project. Nothing to set here.</p>;

  return (
    <section class="report-panel" role="region" aria-label="Report">
      <header><h3>Report</h3>
        <Menu label={pres ? 'Presentation' : 'Technical'} name="Report layout" help="report.layout">{(close) => ([['technical', 'Technical, on paper'], ['presentation', 'Presentation, 16:9']] as const).map(([k, n]) =>
          <button key={k} class={`menu-item${d.layout === k ? ' on' : ''}`} role="menuitemradio" data-help={`report.layout.${k}`} aria-checked={d.layout === k} onClick={() => { close(); save('Report layout', (x) => { x.layout = k; }); row.value = 'page'; }}>{n}</button>)}</Menu>
        <button class="btn icon ghost" data-help="report.close" aria-label="Close the report" onClick={() => { reportOpen.value = false; }}><IconClose /></button></header>
      <div class="set-page">
        {zones > 1 && <label class="set-row" data-help="report.zone"><span>Zone</span><select class="field" data-help="report.zone" aria-label="Zone" value={p.activeZoneId} onChange={(e) => app.actions.setZone(e.currentTarget.value)}>
          {p.zones!.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}</select></label>}
        <Row id="settings" name="Settings" value={`${dark ? 'Dark' : 'Light'}${pres ? '' : `, ${sheetOf(d).name}`}`}>
          <div class="set-card"><h5>Look</h5>
            <Pick name="Style" label="Report style" help="report.style" now={style} of={[['sheet', 'Drawing sheet'], ['classic', 'Classic']] as const} set={(k) => save('Report style', (x) => { x.style = { ...x.style, [x.layout]: k }; })} />
            <Pick name="Background" label="Report background" help="report.theme" now={dark ? 'dark' : 'light'} of={[['light', 'Light'], ['dark', 'Dark']] as const} set={(k) => save('Report background', (x) => { x.theme = { ...x.theme, [x.layout]: k }; })} />
          </div>
          {!pres && <div class="set-card"><h5>Paper</h5>
            <label class="set-row" data-help="report.paper"><span>Size</span><select class="field wide" data-help="report.paper" aria-label="Paper size" value={d.paper} onChange={(e) => { const v = e.currentTarget.value; save('Report paper', (x) => { x.paper = v; }); }}>
              {PAPERS.map(([id, name, w, h]) => <option key={id} value={id}>{name} ({w} × {h} mm)</option>)}</select></label>
            <Pick name="Orientation" label="Orientation" help="report.orientation" now={d.portrait ? 'up' : 'wide'} of={[['wide', 'Landscape'], ['up', 'Portrait']] as const} set={(k) => save('Report orientation', (x) => { x.portrait = k === 'up'; })} />
          </div>}
          <div class="set-card"><h5>Logo</h5><div class="report-logo">
            {logo && <img src={`data:${logo.format};base64,${logo.data}`} alt={logo.fileName} class={d.logo ? '' : 'off'} />}
            {logo && <label class="check" data-help="report.logo"><input type="checkbox" checked={d.logo} onChange={(e) => save('Report logo', (x) => { x.logo = e.currentTarget.checked; })} /> Show logo</label>}
            <button class="btn small" data-help="report.logoPick" onClick={app.actions.pickLogo}>{logo ? 'Replace logo…' : 'Add a logo…'}</button>
            <span class="muted small">In both layouts</span></div></div>
        </Row>
        <Row id="page" name={page.name} value="this page">{thisPage}</Row>
        <Row id="pages" name="Pages" value={`${full.filter((x) => x.on).length} of ${full.length}`}>
          <label class="check"><input type="checkbox" data-help="report.all" checked={full.every((x) => x.on || (!pres && x.id === 'surfaces'))} onChange={(e) => { const on = e.currentTarget.checked; include(p, pages.map((x) => x.id).filter((id) => pres || !on || id !== 'surfaces'), on); }} /> All pages</label>
          {empty.length > 0 && <><h5>Nothing to show in this project</h5><ul class="report-none">{empty.map((x) => <li key={x.id} title={emptyPage(p, x.id)![1]}>{x.name}<i class="muted">{x.empty}</i></li>)}</ul></>}
        </Row>
        <Row id="views" name="Views" value={pres ? String(p.views.length) : p.views.length ? `${views} of ${p.views.length}` : 'Standard'}>
          <div class="report-views" role="group" aria-label="Views in the report">{p.views.map((v) => <ViewCard key={v.id} v={v} tick={!pres} />)}
            <button class="snap" data-help="report.snapshot" aria-label="Snapshot this view" disabled={looking.value} onClick={() => app.actions.saveView()}><IconPlus /> This view</button></div>
          {pres && <p class="muted small">All of them go on the Views pages. Choose that page to leave one off.</p>}
        </Row>
      </div>
      <footer><span class="muted">{sheets ? `${sheets} page${sheets === 1 ? '' : 's'}` : ''}</span>
        <div class="split-btn"><button class="btn primary" disabled={busy.value} onClick={() => run(false)}>Open report</button>
          <Menu label="" name="More of the report" help="report.more" align="up">{(close) => { const go = (fn: () => void) => () => { close(); fn(); }; return <>
            {pres && <MenuItem help="report.pptx" disabled={busy.value} onClick={go(() => void powerPoint())}>Save as PowerPoint</MenuItem>}
            {zones > 1 && <MenuItem help="report.zones" disabled={busy.value} onClick={go(() => run(true))}>Open all {zones} zone reports</MenuItem>}
            <MenuItem help="report.csv" onClick={go(() => csv('projectors', equipmentCsv(p, p.activeLayerId, (x) => projectorFacts(x, app.vp.probe, p.settings.efficiency))))}>Projectors as CSV</MenuItem>
            <MenuItem help="report.csvStructures" onClick={go(() => csv('structures', structuresCsv(p, p.activeLayerId)))}>Structures as CSV</MenuItem>
            {p.cameras.length > 0 && <MenuItem help="report.csvCameras" onClick={go(async () => csv('cameras', camerasCsv(p, await cameraFigures())))}>Cameras as CSV</MenuItem>}
            {pres && <MenuItem help="report.default" onClick={go(() => { saveDefaultDesign(d); toast('Saved as your default for new projects'); })}>Save as my default</MenuItem>}</>; }}</Menu></div></footer>
    </section>
  );
}

for (const [id, name, tip, desc] of [
  ['report.layout', 'Report layout', 'Technical or Presentation', 'Technical: every figure, on paper, for the crew and the integrator. Presentation: big 16:9 pages for a client.'],
  ['report.layout.technical', 'Technical', 'Every figure, on paper', 'For the crew and the integrator.'],
  ['report.layout.presentation', 'Presentation', 'Big 16:9 pages for a client', 'Drag its pages into order, change their titles, texts and pictures, and add pages of your own.'],
  ['report.close', 'Close the report', 'Back to the inspector', 'What you set for the report is saved with the project.'],
  ['report.row.settings', 'Report settings', 'Look, paper and logo of the whole report', 'The style and background of the pages, the paper of the Technical report, and your logo.'],
  ['report.row.page', 'This page', 'What this page shows', 'The fields and choices of the page chosen in the strip under the 3D view.'],
  ['report.row.pages', 'Pages', 'All pages on or off', 'Also lists the pages that have nothing to show in this project, and why.'],
  ['report.row.views', 'Views', 'The views in the report', 'Your saved views as pictures, in the order of the report. Drag one to move it; the pencil renames it. Add what the 3D view shows now with This view.'],
  ['report.part', 'Part of this page', 'Tick to include it', undefined],
  ['report.view', 'View in the report', 'Tick to include this view', undefined],
  ['report.all', 'All pages', 'All pages in the report, or none', 'Tick single pages in the strip under the 3D view. The Surfaces page of the Technical report takes time, so it only comes with its own tick.'],
  ['report.zone', 'Zone', 'Choose the zone to work on', 'Its scene comes on the stage, and the report shows its views, pages, texts and paper. The same as picking it under Zone at the top of the app.'],
  ['report.snapshot', 'Snapshot this view', 'Add what the 3D view shows now to the report', 'Saves the camera, the analysis and the look as a saved view, ticked for the report. The report takes the picture fresh and sharp when you open it. Rename it with the pencil on its picture.'],
  ['view.move', 'Move this view', 'Drag to move this view', 'The report and the Saved views list follow this order. With a view\'s picture focused, Alt + ← / → does the same. On a tablet, drag it by these dots.'],
  ['report.more', 'More of the report', 'PowerPoint, CSV files and more', undefined],
  ['report.pptx', 'Save as PowerPoint', 'The ticked pages as slides you can edit', 'Texts, lists and tables stay editable in PowerPoint, Keynote and Google Slides; views of the stage are pictures. In a project with zones it saves the open zone.'],
  ['report.default', 'Save as my default', 'New projects start with these pages and the house text', 'Study type, your own pages without this job\'s pictures, prepared by, objectives, scope, requirements and disclaimer.'],
  ['report.style', 'Style', 'The look of the pages', 'Drawing sheet: a frame with a title block at the foot, and a colour legend under each picture. Classic: large titles at the top of the page and no frame. The pages, texts and figures are the same. Each layout keeps its own style, saved with the project.'],
  ['report.theme', 'Background', 'Light or dark pages', 'Light: white pages, the best for printing. Dark: dark pages, the best on a screen. Each layout keeps its own choice, and both styles have both. The pictures of the stage stay the same.'],
  ['report.paper', 'Paper size', 'The paper of the Technical report', 'The pages, the preview and the PDF take this size. Larger paper prints everything larger, with sharper pictures. Saved with the project.'],
  ['report.orientation', 'Orientation', 'Wide or upright pages', 'Portrait puts pictures above their tables, and more rows on a page. Saved with the project.'],
] as const) registerHelp(id, { name, tip, desc });
