// The pages of the report as small pictures under the 3D view: click one to work on it, tick it to include it, drag it into order (Presentation).
import { useEffect, useRef } from 'preact/hooks';
import { app } from './app-parts';
import { uiScale } from '../core/view-prefs';
import { newId } from '../core/ids';
import { newPage, TEMPLATES } from '../report/pages';
import { looking } from '../drive/config';
import { busy, choose, designOf, follow, include, pageNow, pagesOf, run, save, shots, skip, ticks, unfollow, type Shot } from './report-state';
import { moveBeside, sortProps } from './sections';
import { IconEye, IconGrip, IconPlus } from './icons';
import { Menu, MenuItem } from './Menu';
import { registerHelp } from './help';

const HIGH = 78; // of a picture, at Tight
const Page = ({ x }: { x?: Shot }) => { const h = HIGH * uiScale.value, k = x ? h / x.h : 1; return (
  <span class="page-pic-in" style={{ width: `${x ? x.w * k : h * 1.42}px`, height: `${h}px` }}>{x && <iframe sandbox="" tabIndex={-1} aria-hidden="true" scrolling="no" srcdoc={x.html} style={{ width: `${x.w}px`, height: `${x.h}px`, transform: `scale(${k})` }} />}</span>); };

export function ReportStrip() {
  const p = app.store.project.value, d = designOf(p), pres = d.layout === 'presentation', pages = pagesOf(p).filter((x) => !x.empty), here = pageNow(p).id, box = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  useEffect(() => { follow(first.current); first.current = false; }, [p, ticks.value, skip.value]);
  useEffect(() => { shots.value = { of: '', by: {} }; follow(true); }, [d.layout, p.activeZoneId, p.activeLayerId]);
  useEffect(() => unfollow, []);
  useEffect(() => { box.current?.querySelector('.strip-page.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, [here]);
  const sort = sortProps((id, target, after) => {
    const ids = d.pages.map((x) => x.id), to = moveBeside(ids, id, target, after);
    if (to.join() !== ids.join()) save('Report page order', (x) => { x.pages.sort((a, b) => to.indexOf(a.id) - to.indexOf(b.id)); }, newId('order'));
  }, true);
  const add = (kind: (typeof TEMPLATES)[number][0]) => { const pg = newPage(kind);
    save('Add page', (x) => { const i = x.pages.findIndex((y) => y.id === 'summary' || y.id === 'conclusion' || y.id === 'thanks'); x.pages.splice(i < 0 ? x.pages.length : i, 0, pg); }, pg.id); choose(pg.id); };
  return <div class="report-strip" role="group" aria-label="Pages of the report" ref={box} onWheel={(e) => { if (!e.deltaX) box.current!.scrollLeft += e.deltaY; }}>
    {pages.map(({ id, name, on }) => { const x = shots.value.by[id]; return (
      <div key={id} class={`strip-page${on ? '' : ' off'}${id === here ? ' on' : ''}`} data-section={id} {...(pres ? { tabIndex: -1, ...sort } : {})}>
        <button class="pick" data-help="report.pick" aria-label={`Select ${name}`} aria-pressed={id === here} onClick={() => choose(id)}><Page x={x} />
          <span class="cap">{name.replace(/ \(.*/, '')}{x && x.count > 1 && <i> {x.count}</i>}</span></button>
        <label class="tick"><input type="checkbox" data-help="report.include" aria-label={name} checked={on} onChange={(e) => include(p, [id], e.currentTarget.checked)} /></label>
        <button class="eye" data-help="report.eye" aria-label={`Preview ${name}`} disabled={busy.value} onClick={() => void run(false, id)}><IconEye /></button>
        {pres && <span class="grip" data-help="page.move"><IconGrip size={12} /></span>}
      </div>); })}
    {pres && <Menu label={<><IconPlus /> Add a page</>} name="Add a page" help="report.add" align="up">{(close) => TEMPLATES.map(([kind, name]) =>
      <MenuItem key={kind} help={`page.${kind}`} disabled={looking.value} onClick={() => { close(); add(kind); }}><i class={`tpl ${kind}`} aria-hidden="true"><b /><b /><b /><b /></i>{name}</MenuItem>)}</Menu>}
  </div>;
}

for (const [id, name, tip, desc] of [
  ['report.pick', 'Select page', 'Work on this page', 'Its own fields and choices open in the panel on the right. Only the tick puts a page in the report or leaves it out.'],
  ['report.include', 'In the report', 'Tick to include this page', 'A page that is not ticked stays here, dimmed. The number beside a name says how many sheets the page takes.'],
  ['report.eye', 'Preview', 'Open this page, full size, in the browser', 'Also when it is not ticked for the report.'],
  ['report.add', 'Add a page', 'Add a page of your own', 'Six kinds: pictures, text, both, or a table. It goes before the conclusion.'],
  ['page.move', 'Move this page', 'Drag to move this page', 'Drag the page left or right. With its name focused, Alt + ← / → does the same. On a tablet, drag it by these dots.'],
] as const) registerHelp(id, { name, tip, desc });
