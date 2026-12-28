// What the two halves of the report share: the page strip under the 3D view (ReportStrip.tsx) and the panel on the right (ReportPanel.tsx).
import { signal } from '@preact/signals';
import { app, reportOpen } from './app-parts';
import { defaultReportOptions, openReport, reportHtml, type ReportOptions } from '../report/report';
import { presentationHtml } from '../report/presentation';
import { onlyPage, partsOf, PRES_PAGES, resolveDesign, TECH_PAGES, TECH_PARTS, ticksOf, type TechPage, type TechPart } from '../report/design';
import { loadDefaultDesign } from '../report/design-store';
import { emptyPage } from '../report/pages';
import type { Project, ReportDesign } from '../model/types';

export const ticks = signal(ticksOf(TECH_PARTS)), skip = signal<string[]>([]); // skip: views unticked; a view saved meanwhile is in
export const at = signal({ technical: 'summary', presentation: 'cover' }); // the page chosen in each layout
export const row = signal('page'); // the open row of the panel
export const busy = signal(false);
// The first sheet of each page, as HTML of its own, its size, and how many sheets the page has.
export type Shot = { html: string; w: number; h: number; count: number };
export const shots = signal<{ of: string; by: Record<string, Shot> }>({ of: '', by: {} });
export const startReport = () => { ticks.value = ticksOf(TECH_PARTS); skip.value = []; row.value = 'page'; shots.value = { of: '', by: {} }; };

export const designOf = (p: Project) => resolveDesign(p.report, loadDefaultDesign());
export const save = (label: string, fn: (x: Required<ReportDesign>, draft: Project) => void, merge = label) =>
  app.store.commit(label, (draft) => { const x = designOf(draft); draft.report = x; fn(x, draft); }, { merge: `report:${merge}` });
export const optionsOf = (p: Project): ReportOptions => ({ ...ticks.value, viewIds: p.views.length ? p.views.filter((v) => !skip.value.includes(v.id)).map((v) => v.id) : 'standard' });

export interface ReportPage { id: string; name: string; on: boolean; empty?: string; own?: boolean }
const partOn = (p: Project, k: TechPart) => ticks.value[k] && (k !== 'views' || !p.views.length || p.views.some((v) => !skip.value.includes(v.id)));
export function pagesOf(p: Project): ReportPage[] {
  const d = designOf(p), why = (id: string) => emptyPage(p, id)?.[0];
  return d.layout === 'technical' ? TECH_PAGES.map(([id, name, parts]) => ({ id, name, on: parts.some(([k]) => partOn(p, k)), empty: why(id) }))
    : d.pages.map((x) => ({ id: x.id, name: x.own ? x.own.title || 'Page' : PRES_PAGES.find(([id]) => id === x.id)![1], on: x.on, own: !!x.own, empty: x.own ? undefined : why(x.id) }));
}
export const pageNow = (p: Project) => { const all = pagesOf(p).filter((x) => !x.empty), id = at.value[designOf(p).layout]; return all.find((x) => x.id === id) ?? all[0]; };
export const choose = (id: string) => { at.value = { ...at.value, [designOf(app.store.project.value).layout]: id }; row.value = 'page'; };
export function include(p: Project, ids: string[], on: boolean) {
  if (designOf(p).layout === 'presentation') return save('Report pages', (x) => { for (const pg of x.pages) if (ids.includes(pg.id)) pg.on = on; }, ids.length > 1 ? 'all' : `on${ids[0]}`);
  if (on && ids.includes('views')) skip.value = [];
  ticks.value = { ...ticks.value, ...Object.fromEntries(ids.flatMap((id) => partsOf(id as TechPage)).map((k) => [k, on])) };
}
export async function run(everyZone: boolean, page?: string) {
  const p = app.store.project.value;
  busy.value = true;
  try { await openReport(optionsOf(p), designOf(p).layout, everyZone, page); } finally { busy.value = false; }
}

// ---- the pictures of the pages ----
// The report itself, made with small pictures and laid out in a frame out of sight; the strip shows its sheets, made small.
// It leaves the stage alone: it waits while the mouse is on it, and gives up as soon as something changes (follow then starts again).
let wait = 0, turn = 0;
export function follow(soon: boolean) { clearTimeout(wait); turn++; wait = window.setTimeout(take, soon ? 60 : 900); }
export const unfollow = () => { clearTimeout(wait); turn++; };
const inUse = () => busy.value || document.hidden || !!document.querySelector('.viewport:hover');
async function take() {
  const mine = turn, p = app.store.project.value, d = designOf(p), key = `${p.id}:${p.activeZoneId}:${p.activeLayerId}:${d.layout}`, first = shots.value.of !== key;
  if (busy.value || (!first && inUse())) return void (wait = window.setTimeout(take, 900));
  const old = () => mine !== turn || busy.value || !reportOpen.value, pause = async () => { await new Promise((r) => setTimeout(r)); if (old()) throw 0; };
  try {
    await app.vp.sync.whenLoaded(); await pause();
    const o = optionsOf(p), all = pagesOf(p).filter((x) => !x.on).map((x) => x.id as TechPage);
    const small = d.layout === 'presentation' ? presentationHtml(undefined, pause, 0.25)
      : reportHtml({ ...o, ...ticksOf(TECH_PARTS.filter((k) => o[k] || all.some((id) => onlyPage(o, id)[k]))), ...(all.includes('views') && { viewIds: defaultReportOptions(p).viewIds }) }, pause, 0.35);
    const by = await sheets(await small); if (old()) return void (busy.value && follow(false));
    shots.value = { of: key, by };
  } catch (e) { if (e) console.warn('Page pictures:', e); else if (busy.value && mine === turn) follow(false); } // a page without a picture still has its name
}
async function sheets(html: string) {
  const f = document.createElement('iframe'); f.className = 'report-maker'; f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1; f.srcdoc = html;
  document.body.append(f);
  try {
    for (let i = 0; f.contentDocument?.documentElement.dataset.laidOut !== 'yes'; i++) { if (i > 600) throw new Error('the pages were not laid out'); await new Promise((r) => setTimeout(r, 50)); }
    const doc = f.contentDocument!, css = [...doc.querySelectorAll('head style')].map((x) => x.outerHTML).join(''), by: Record<string, Shot> = {};
    for (const x of doc.querySelectorAll<HTMLElement>('[data-page]')) {
      const id = x.dataset.page!, r = x.getBoundingClientRect();
      if (by[id]) by[id].count++; else by[id] = { count: 1, w: r.width, h: r.height, html: `<!doctype html>${css}<style>html, body { margin: 0 !important; overflow: hidden; } .sheet, .pg { margin: 0 !important; box-shadow: none !important; }</style>${x.outerHTML}` };
    }
    return by;
  } finally { f.remove(); }
}
