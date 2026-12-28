// Pages of the Presentation report: the editor of a standard page, the six templates to add, and the editor of a page of the person's own.
import { useEffect, useState } from 'preact/hooks';
import type { ComponentChild } from 'preact';
import { app } from './app-parts';
import { dropUnused, pickImage, toast } from '../actions';
import { newId } from '../core/ids';
import { newPage, PAGE_PARTS, PICTURE_MODES, STANDARD, STD_VIEWS, TEMPLATES, templateOf } from '../report/pages';
import { isClassic } from '../report/design-store';
import { PRES_PAGES, type PresPage } from '../report/design';
import { pictureView } from '../report/presentation';
import { pageViews } from '../report/report';
import { registerHelp } from './help';
import type { Asset, CustomPage, PageEdit, PagePicture, Project } from '../model/types';

type Edit = (label: string, fn: (own: CustomPage, draft: Project) => void, merge?: string) => void;

export function AddPage({ onAdd }: { onAdd: (page: ReturnType<typeof newPage>) => void }) {
  return <div class="templates" role="group" aria-label="Add a page">{TEMPLATES.map(([kind, name]) =>
    <button key={kind} class="btn" data-help={`page.${kind}`} aria-label={`Add page: ${name}`} onClick={() => onAdd(newPage(kind))}><i class={`tpl ${kind}`} aria-hidden="true"><b /><b /><b /><b /></i>{name}</button>)}</div>;
}

export function PageEditor({ own, edit, close }: { own: CustomPage; edit: Edit; close: () => void }) {
  const [, name, , words] = templateOf(own.kind);
  return <div class="page-edit" role="group" aria-label="Page">
    <h4>{name} <button class="btn small" data-help="page.done" onClick={close}>Done</button></h4>
    <label class="f"><span>Page title</span><input class="field" aria-label="Page title" value={own.title} onInput={(e) => { const v = e.currentTarget.value; edit('Page title', (x) => { x.title = v; }, 'title'); }} /></label>
    {own.pictures.map((v, i) => <Picture key={i} n={own.pictures.length > 1 ? i + 1 : 0} v={v} set={(label, fn, merge) => edit(label, (x, draft) => fn(x.pictures[i], draft), merge && `${merge}${i}`)} />)}
    {words && <label class="f"><span>{own.kind === 'table' ? 'Table' : 'Text'}</span>
      <textarea class="field" rows={own.kind === 'mixed' ? 6 : 12} aria-label={own.kind === 'table' ? 'Table rows' : 'Page text'} value={own.text}
        placeholder={own.kind === 'table' ? 'Item | Quantity | Note\nProjector | 4 | On two towers' : 'Start a line with - for a bullet'}
        onInput={(e) => { const v = e.currentTarget.value; edit('Page text', (x) => { x.text = v; }, 'text'); }} /></label>}
    {own.kind === 'table' && <p class="muted small">One row per line, the first is the heading. Paste from Excel or Sheets, or part the cells with |.</p>}
  </div>;
}

// A standard page: its title, a note, the texts it prints (texts: their fields, from the dialog), and its picture, bullets or views. Its figures come from the project.
export function StandardEditor({ id, value, edit, texts, close }: { id: PresPage; value: PageEdit; edit: (label: string, fn: (x: PageEdit, draft: Project) => void, merge?: string) => void; texts: ComponentChild; close: () => void }) {
  const parts = PAGE_PARTS[id], name = PRES_PAGES.find((x) => x[0] === id)![1], views = [...STD_VIEWS, ...app.store.project.value.views.map((v) => [v.id, v.name] as const)];
  const word = (k: 'title' | 'note' | 'points', label: string, rows: number, placeholder: string, max?: number) => <label class="f"><span>{label}</span>{rows
    ? <textarea class="field" rows={rows} maxLength={max} aria-label={label} value={value[k] ?? ''} placeholder={placeholder} onInput={(e) => { const v = e.currentTarget.value; edit(label, (x) => { x[k] = v; }, k); }} />
    : <input class="field" aria-label={label} value={value[k] ?? ''} placeholder={placeholder} onInput={(e) => { const v = e.currentTarget.value; edit(label, (x) => { x[k] = v; }, k); }} />}</label>;
  return <div class="page-edit" role="group" aria-label="Page">
    <h4>{name} <span><button class="btn small" data-help="page.reset" disabled={!Object.keys(value).length} onClick={() => edit('Page as standard', (x, draft) => { for (const k of Object.keys(x) as (keyof PageEdit)[]) delete x[k]; dropUnused(draft); })}>Reset</button> <button class="btn small" data-help="page.done" onClick={close}>Done</button></span></h4>
    {id !== 'cover' && word('title', 'Page title', 0, name)}
    {parts.note !== false && word('note', 'Page note', 2, 'A few words beside the title', 220)}
    {texts}
    {parts.points && word('points', 'Points (one per line)', 5, 'Written from the project')}
    {parts.picture && !(id === 'pixels' && isClassic(app.store.project.value, 'presentation')) && <Picture n={0} page={id} v={value.picture ?? {}} set={(label, fn, merge) => edit(label, (x, draft) => fn(x.picture ??= {}, draft), merge)} />}
    {parts.views && <div role="group" aria-label="Views on this page">{views.map(([k, t]) => <label key={k} class="check" data-help="page.show"><input type="checkbox" checked={!value.hide?.includes(k)}
      onChange={(e) => { const on = e.currentTarget.checked; edit('Views on the page', (x) => { x.hide = [...(x.hide ?? []).filter((y) => y !== k), ...(on ? [] : [k])]; }, `hide${k}`); }} /> {t}</label>)}</div>}
    <p class="muted small">Figures and tables come from the project, so they always match the stage.</p>
  </div>;
}

// page: the standard page it is on, which has a picture of its own until another is chosen.
function Picture({ n, v, page, set }: { n: number; v: PagePicture; page?: PresPage; set: (label: string, fn: (x: PagePicture, draft: Project) => void, merge?: string) => void }) {
  const p = app.store.project.value, file = v.asset ? p.assets[v.asset] : undefined, of = (t: string) => (n ? `${t} ${n}` : t);
  const fixed = page && PAGE_PARTS[page].picture !== true; // a page about one map keeps its colours
  const upload = async () => {
    const a = await pickImage(), id = newId('page'); if (!a) return;
    const fit = await forPage(a); if (!fit) return toast(`Could not read ${a.fileName}`);
    set('Page picture', (x, draft) => { draft.assets[id] = fit; x.asset = id; delete x.view; delete x.mode; dropUnused(draft); });
  };
  return <div class="page-pic">
    <Thumb v={v} page={page} />
    <div>
      <label class="f"><span>{of('Picture')}</span><select class="field" aria-label={of('Picture')} data-help="page.view" value={file ? 'file' : v.view ?? (page ? '' : 'std:3d')} onChange={(e) => { const to = e.currentTarget.value; if (to !== 'file') set('Page picture', (x, draft) => { delete x.asset; if (to) x.view = to; else delete x.view; dropUnused(draft); }); }}>
        {page && <option value="">As standard</option>}
        {file && <option value="file">{file.fileName}</option>}
        <optgroup label="Standard views">{STANDARD.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</optgroup>
        {p.views.length > 0 && <optgroup label="Saved views">{p.views.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup>}
      </select></label>
      {!file && !fixed && <label class="f"><span>{of('Colours')}</span><select class="field" aria-label={of('Colours')} data-help="page.colours" value={v.mode ?? ''} onChange={(e) => { const to = e.currentTarget.value as NonNullable<PagePicture['mode']> | ''; set('Page colours', (x) => { if (to) x.mode = to; else delete x.mode; }); }}>
        <option value="">As the view was saved</option>
        {PICTURE_MODES.filter(([k]) => (k !== 'contrast' || p.settings.ambient) && (k !== 'cameras' || p.cameras.length)).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
      </select></label>}
      {(!page || page === 'audience') && <label class="f"><span>{of('Caption')}</span><input class="field" aria-label={of('Caption')} data-help="page.caption" value={v.caption ?? ''} placeholder={file ? 'None' : page && !v.view ? 'The name of the view' : pageName(v)} onInput={(e) => { const t = e.currentTarget.value; set('Page caption', (x) => { x.caption = t; }, 'caption'); }} /></label>}
      {!fixed && <button class="btn small" aria-label={of('Your own picture')} data-help="page.upload" onClick={upload}>Your own picture…</button>}
    </div>
  </div>;
}
const pageName = (v: PagePicture) => STANDARD.find(([k]) => k === v.view)?.[1] ?? app.store.project.value.views.find((x) => x.id === v.view)?.name ?? '3D view';

// The picture as the page will show it, small.
function Thumb({ v, page }: { v: PagePicture; page?: PresPage }) {
  const p = app.store.project.value, file = v.asset ? p.assets[v.asset] : undefined, [src, setSrc] = useState('');
  useEffect(() => {
    if (file) return;
    const { view, mode, unit } = pictureView(v, p, pageViews(!isClassic(p, 'presentation')), page);
    setSrc(app.vp.snapshot({ ...view, mode }, 480, 270, unit));
  }, [v.view, v.mode, !!file, page]);
  return <img class="thumb" alt="" src={file ? `data:${file.format};base64,${file.data}` : src} />;
}

// A page is 1920 wide on a screen: a bigger photo only makes the project heavy. A small one stays as it is.
async function forPage(a: Asset, side = 1920): Promise<Asset | null> {
  const img = new Image(); img.src = `data:${a.format};base64,${a.data}`;
  try { await img.decode(); } catch { return null; }
  const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
  if (k === 1 || a.format.includes('svg')) return a;
  const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
  const g = c.getContext('2d')!; g.drawImage(img, 0, 0, c.width, c.height);
  const url = c.toDataURL(a.format === 'image/png' ? 'image/png' : 'image/jpeg', 0.88);
  return { format: url.slice(5, url.indexOf(';')), fileName: a.fileName, data: url.slice(url.indexOf(',') + 1) };
}

for (const [id, name, tip, desc] of [
  ['page.picture', 'Full picture', 'Add a page with one large picture', 'The picture fills the page, with its caption below.'],
  ['page.mixed', 'Picture and text', 'Add a page with a picture and your text', 'Picture on the left, text on the right. Long text runs on to another page.'],
  ['page.two', 'Compare two', 'Add a page with two pictures side by side', 'Such as coverage next to brightness, or before and after.'],
  ['page.four', 'Four pictures', 'Add a page with four pictures', 'Four views with numbered captions.'],
  ['page.text', 'Text', 'Add a page of text', 'Paragraphs and bullets. Long text goes in two columns, then on to another page.'],
  ['page.table', 'Table', 'Add a page with a table', 'One row per line. Paste it from Excel or Sheets, or part the cells with |.'],
  ['page.done', 'Done', 'Close this page and show the texts again', undefined],
  ['page.reset', 'Reset', 'Put this page back as standard', 'Its title, note, picture, points and views. The texts stay. Undo brings your changes back.'],
  ['page.show', 'Show this view', 'Untick to leave this view off the page', 'The standard views come first, then your saved views. The view itself stays under Saved views.'],
  ['page.edit', 'Edit page', 'Change this page', 'Its title, pictures and text. On a standard page the figures and tables stay as the project has them.'],
  ['page.copy', 'Duplicate page', 'Add a copy of this page below it', undefined],
  ['page.delete', 'Delete page', 'Delete this page', 'Undo brings it back.'],
  ['page.view', 'Picture', 'What the picture shows', 'A standard view, or one of your saved views. It is taken fresh each time you open the report.'],
  ['page.colours', 'Colours', 'The analysis the picture shows', 'Any analysis, whatever the view was saved with. Brightness and contrast are planning estimates.'],
  ['page.caption', 'Caption', 'The words with this picture', 'Blank = the name of the view.'],
  ['page.upload', 'Your own picture', 'Use an image of your own', 'A photo, a drawing or a render. It is saved in the project; a photo over 1920 pixels is made smaller.'],
] as const) registerHelp(id, { name, tip, desc });
registerHelp('Page note', { tip: 'A few words beside the title', desc: 'Up to 220 characters, at the top right of this page.' });
registerHelp('Points (one per line)', { tip: 'The bullets on this page', desc: 'Blank = written from the project. Figures you type here do not follow the stage.' });
registerHelp('Page title', { tip: 'The heading of the page, also its name in the list' });
registerHelp('Page text', { tip: 'The words on the page', desc: 'A new line starts a new paragraph. Start a line with - for a bullet.' });
registerHelp('Table rows', { tip: 'The rows of the table', desc: 'One row per line, the first is the heading. Cells are parted by a tab, as copied from a spreadsheet, or by |.' });
