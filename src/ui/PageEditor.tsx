// Pages of the person's own in the Presentation report: the six templates to add, and the editor of the chosen one.
import { useEffect, useState } from 'preact/hooks';
import { app } from './app-parts';
import { dropUnused, pickImage, toast } from '../actions';
import { newId } from '../core/ids';
import { newPage, PICTURE_MODES, STANDARD, TEMPLATES, templateOf } from '../report/pages';
import { isoView, pageMode, pageView } from '../report/presentation';
import { standardViews } from '../report/report';
import { registerHelp } from './help';
import type { Asset, CustomPage, PagePicture, Project } from '../model/types';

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

function Picture({ n, v, set }: { n: number; v: PagePicture; set: (label: string, fn: (x: PagePicture, draft: Project) => void, merge?: string) => void }) {
  const p = app.store.project.value, file = v.asset ? p.assets[v.asset] : undefined, of = (t: string) => (n ? `${t} ${n}` : t);
  const upload = async () => {
    const a = await pickImage(), id = newId('page'); if (!a) return;
    const fit = await forPage(a); if (!fit) return toast(`Could not read ${a.fileName}`);
    set('Page picture', (x, draft) => { draft.assets[id] = fit; x.asset = id; delete x.view; delete x.mode; dropUnused(draft); });
  };
  return <div class="page-pic">
    <Thumb v={v} />
    <div>
      <label class="f"><span>{of('Picture')}</span><select class="field" aria-label={of('Picture')} data-help="page.view" value={file ? 'file' : v.view ?? 'std:3d'} onChange={(e) => { const to = e.currentTarget.value; if (to !== 'file') set('Page picture', (x) => { delete x.asset; x.view = to; }); }}>
        {file && <option value="file">{file.fileName}</option>}
        <optgroup label="Standard views">{STANDARD.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</optgroup>
        {p.views.length > 0 && <optgroup label="Saved views">{p.views.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup>}
      </select></label>
      {!file && <label class="f"><span>{of('Colours')}</span><select class="field" aria-label={of('Colours')} data-help="page.colours" value={v.mode ?? ''} onChange={(e) => { const to = e.currentTarget.value as NonNullable<PagePicture['mode']> | ''; set('Page colours', (x) => { if (to) x.mode = to; else delete x.mode; }); }}>
        <option value="">As the view was saved</option>
        {PICTURE_MODES.filter(([k]) => (k !== 'contrast' || p.settings.ambient) && (k !== 'cameras' || p.cameras.length)).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
      </select></label>}
      <label class="f"><span>{of('Caption')}</span><input class="field" aria-label={of('Caption')} data-help="page.caption" value={v.caption ?? ''} placeholder={file ? 'None' : pageName(v)} onInput={(e) => { const t = e.currentTarget.value; set('Page caption', (x) => { x.caption = t; }, 'caption'); }} /></label>
      <button class="btn small" aria-label={of('Your own picture')} data-help="page.upload" onClick={upload}>Your own picture…</button>
    </div>
  </div>;
}
const pageName = (v: PagePicture) => STANDARD.find(([k]) => k === v.view)?.[1] ?? app.store.project.value.views.find((x) => x.id === v.view)?.name ?? '3D view';

// The picture as the page will show it, small.
function Thumb({ v }: { v: PagePicture }) {
  const p = app.store.project.value, file = v.asset ? p.assets[v.asset] : undefined, [src, setSrc] = useState('');
  useEffect(() => {
    if (file) return;
    const [d3, plan, front] = standardViews(), view = pageView(p, v.view, [d3, plan, front, isoView(app.vp)]), { mode, unit } = pageMode(view, v.mode);
    setSrc(app.vp.snapshot({ ...view, mode }, 480, 270, unit));
  }, [v.view, v.mode, !!file]);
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
  ['page.edit', 'Edit page', 'Change this page', 'Its title, pictures, captions and text.'],
  ['page.copy', 'Duplicate page', 'Add a copy of this page below it', undefined],
  ['page.delete', 'Delete page', 'Delete this page', 'Undo brings it back.'],
  ['page.view', 'Picture', 'What the picture shows', 'A standard view, or one of your saved views. It is taken fresh each time you open the report.'],
  ['page.colours', 'Colours', 'The analysis the picture shows', 'Any analysis, whatever the view was saved with. Brightness and contrast are planning estimates.'],
  ['page.caption', 'Caption', 'The words with this picture', 'Blank = the name of the view.'],
  ['page.upload', 'Your own picture', 'Use an image of your own', 'A photo, a drawing or a render. It is saved in the project; a photo over 1920 pixels is made smaller.'],
] as const) registerHelp(id, { name, tip, desc });
registerHelp('Page title', { tip: 'The heading of the page, also its name in the list' });
registerHelp('Page text', { tip: 'The words on the page', desc: 'A new line starts a new paragraph. Start a line with - for a bullet.' });
registerHelp('Table rows', { tip: 'The rows of the table', desc: 'One row per line, the first is the heading. Cells are parted by a tab, as copied from a spreadsheet, or by |.' });
