// How a report uses its pages: the grid the pictures stand in, light or dark, and the pass that keeps everything inside the frame.

// Pictures shared out in full grids, so that no page has a hole or a lonely picture; where three or five are left, the first one goes over the full width.
// max: the most on one page. aspect: of a cell, and of the first one.
export interface Grid { from: number; count: number; cols: number; rows: number; first: number; aspect: number; firstAspect: number }
const FULL = { wide: [1, 2, 3, 4, 5, 6, 9], upright: [1, 2, 3, 4, 6, 8] };
export function gridPages(n: number, max: number, w: number, h: number, caption = 10, gap = 5): Grid[] {
  const upright = h > w, sizes = FULL[upright ? 'upright' : 'wide'].filter((x) => x <= max), out: Grid[] = [];
  const best: number[][] = [[]]; // fewest pages, then the fullest last one
  for (let k = 1; k <= n; k++) best[k] = sizes.filter((x) => x <= k).map((x) => [...best[k - x], x].sort((a, b) => b - a)).reduce((a, b) => (b.length < a.length || (b.length === a.length && b[b.length - 1] > a[a.length - 1]) ? b : a));
  let from = 0;
  for (const count of best[n]) {
    const cols = upright ? (count > 2 ? 2 : 1) : Math.ceil(Math.sqrt(count)), rows = Math.ceil(count / cols), first = cols * rows - count + 1;
    const cw = (w - gap * (cols - 1)) / cols, ch = Math.max(10, (h - gap * (rows - 1)) / rows - caption);
    out.push({ from, count, cols, rows, first, aspect: cw / ch, firstAspect: (cw * first + gap * (first - 1)) / ch });
    from += count;
  }
  return out;
}
// Room for the contents of a Technical page, in mm as drawn.
export interface Page { w: number; h: number; up: boolean }
export const gridHtml = (g: Grid, figures: string[], cls = '') => `<div class="grid ${cls}" style="grid-template-columns:repeat(${g.cols},minmax(0,1fr));grid-template-rows:repeat(${g.rows},minmax(0,1fr))${g.first > 1 ? `;--first:${g.first}` : ''}">${figures.join('')}</div>`;
export const GRID_CSS = `.grid { flex: 1; min-height: 0; display: grid; gap: 4mm 5mm; } .grid > * { min-width: 0; min-height: 0; margin: 0; display: flex; flex-direction: column; } .grid > :first-child { grid-column: span var(--first, 1); } .grid > * > img, .grid > * > .shot { flex: 1; min-height: 0; width: 100%; height: auto; aspect-ratio: auto; object-fit: contain; } .grid figcaption { flex: none; overflow: hidden; }`;

// A view as it goes in a frame of this aspect: a frame narrower than the screen it was set up on takes the view from wider, so its sides are never cut off.
export const whole = <T extends { zoom: number }>(v: T, aspect: number): T => { const full = 'id' in v ? 16 / 9 : 1.4; return aspect < full ? { ...v, zoom: (v.zoom * aspect) / full } : v; };

// Colours of the page. Pictures of the stage keep their dark ground in both.
const LIGHT = '--ink: #1a1a1a; --soft: #5a5a5a; --edge: #a6a6a6; --line: #dadada; --panel: #f3f3f3; --acc: #0b74a6; --good: #1f7a33; --bad: #c62828; --desk: #d9d9d9; --num: #e4e4e6;';
const DARK_ = '--ink: #f2f2f2; --soft: #a8a8ae; --edge: #5c5c63; --line: #3a3a40; --panel: #2a2a2e; --acc: #47b4e6; --good: #6fce86; --bad: #ff8078; --desk: #000; --num: #2f2f34;';
export const themeCss = (dark: boolean, classic: boolean) => `:root { --hair: .25pt; --bg: ${dark ? (classic ? '#121214' : '#202022') : '#fff'}; ${dark ? DARK_ : LIGHT} color-scheme: ${dark ? 'dark' : 'light'}; } html { -webkit-print-color-adjust: exact; print-color-adjust: exact; } body { overflow-wrap: anywhere; }`;

// Runs in the report itself once its pictures and font are there, so it measures the real pages, whatever the project holds:
// 1. a list or table that goes past the bottom goes on on a next page, under its own heading;
// 2. what then still does not fit, or is only a little too large, is made smaller until it does.
// It is sent as text (see LAYOUT in report.ts): it can use nothing from outside itself.
export function layOut() {
  type El = HTMLElement;
  const PAGES = '.sheet, .pg', COLS = '.split, .two, .cols2, .points, .cover', ITEMS = 'tr, li, dt, .card, .nine, .words p, p, h2, h3, h4, [data-keep]', HEADS = 'H2 H3 H4';
  const all = (s: string, r: ParentNode) => [...r.querySelectorAll<El>(s)];
  const areaOf = (pg: El) => pg.querySelector<El>(':scope > .body, :scope > section');
  const room = (area: El) => { const r = area.getBoundingClientRect(), c = getComputedStyle(area), z = r.width / area.offsetWidth || 1, p = (k: string) => parseFloat(c.getPropertyValue(k)) * z || 0; return { l: r.left + p('padding-left'), t: r.top + p('padding-top'), r: r.right - p('padding-right'), b: r.bottom - p('padding-bottom') }; };
  type Room = ReturnType<typeof room>;
  const boxOf = (e: Element) => { const r = e.getBoundingClientRect(); return r.width || r.height ? r : null; };
  const isPicture = (e: El) => e.matches('.pic, .left:not(:has(.blk)), .cr') || (!!e.querySelector('img, svg') && !e.querySelector('table, li, p:not(.note), dt')); // with its caption; it comes again on every page that goes on
  // how far the contents of a part reach outside: 0 when all of it is in
  const outside = (part: El, lim: Room) => {
    const own = part.getBoundingClientRect(), right = Math.min(lim.r, own.right); let most = 0;
    for (const e of all('*', part)) {
      if (e.closest('svg') && e.tagName !== 'svg' || e.parentElement!.closest('.shot, .hero, .cr, .logo')) continue;
      const r = boxOf(e); if (r && getComputedStyle(e).position !== 'fixed') most = Math.max(most, r.bottom - lim.b, lim.t - r.top, r.right - right);
    }
    return most > 1 ? most : 0;
  };
  const smaller = (part: El, z: number) => { for (const e of /^(TABLE|UL|OL|DL)$/.test(part.tagName) ? [part] : [...part.children] as El[]) e.style.setProperty('zoom', z === 1 ? '' : String(z)); };
  const fit = (part: El, lim: Room) => {
    if (!outside(part, lim)) return 1;
    let lo = 0.2, hi = 1;
    for (let i = 0; i < 9; i++) { const mid = (lo + hi) / 2; smaller(part, mid); if (outside(part, lim)) hi = mid; else lo = mid; }
    smaller(part, lo); return lo;
  };
  const partsOf = (area: El) => { const cols = area.matches(COLS) ? area : area.querySelector<El>(COLS); return cols ? ([...cols.children] as El[]).filter((e) => !isPicture(e)) : [area]; };
  const headRow = (e: Element) => e.tagName === 'TR' && !e.querySelector('td');
  // the first thing of a part that has to go on the next page
  const cutAt = (part: El, lim: Room): El | null => {
    const items = all(ITEMS, part).filter((e) => !headRow(e) && !e.closest('.head') && !(e.closest('[data-keep]') && !e.matches('[data-keep]')) && !e.parentElement!.closest('.card, .nine, li, td, svg, .shot, .hero')), low = (e: El) => (e.tagName === 'DT' ? e.nextElementSibling! : e).getBoundingClientRect().bottom;
    let at = items.find((e) => low(e) > lim.b + 1); if (!at) return null;
    const peers = (e: Element) => [...e.parentElement!.children].filter((x) => x.tagName === e.tagName && !headRow(x)) as El[];
    const before = at.previousElementSibling as El | null;
    if (at.matches('.note') && before?.tagName === 'TABLE' && !before.matches('[data-keep]')) { const rows = all('tr', before).filter((x) => !headRow(x)); if (rows.length > 5) at = rows[rows.length - 2]; } // a note takes two rows with it
    const same = peers(at), i = same.indexOf(at);
    if (at.matches('tr, li') && i === same.length - 1 && i > 3) at = same[i - 1]; // no page for one last row
    if (i === 0 && at.matches('tr, li, dt, .card, [data-keep]')) { const list = at.closest<El>('table, ul, ol, dl, .cards') ?? at, h = list.previousElementSibling as El | null; at = h && HEADS.includes(h.tagName) ? h : list.contains(at) && list !== part ? list : at; }
    return at;
  };
  const goOn = (pg: El, area: El, lim: Room) => {
    const parts = partsOf(area), cuts = parts.map((x) => cutAt(x, lim)); if (!cuts.some(Boolean)) return null;
    const list = all('*', pg), next = pg.cloneNode(true) as El, twin = all('*', next), of = (e: El) => twin[list.indexOf(e)], keepsAny = (part: El, at: El) => all(ITEMS, part).some((e) => e !== at && !e.closest('.head') && !headRow(e) && !HEADS.includes(e.tagName) && !e.contains(at) && !!(e.compareDocumentPosition(at) & Node.DOCUMENT_POSITION_FOLLOWING));
    if (!cuts.some((at, i) => at && keepsAny(parts[i], at))) return null; // the first thing is already too tall: it can only be made smaller
    parts.forEach((part, i) => {
      const at = cuts[i], other = of(part) ?? next;
      if (!at || !keepsAny(part, at)) { if (at) return void 0; for (const e of [...other.children]) if (!e.matches('.head')) e.remove(); if (other !== next && !other.children.length && other.matches('.left')) other.remove(); return; }
      for (let n: Element = of(at); n !== other; n = n.parentElement!) {
        const h = n.previousElementSibling;
        for (let p = h; p;) { const q = p.previousElementSibling; if (p === h && n !== of(at) && HEADS.includes(p.tagName)) { if (!/\(continued\)$/.test(p.textContent!)) p.append(' (continued)'); } else if (!headRow(p) && !p.matches('.head, .drawings.one')) p.remove(); p = q; }
      }
      for (let n: Element = at; n !== part;) { const up: Element = n.parentElement!; while (n.nextElementSibling) n.nextElementSibling.remove(); if (n === at) n.remove(); n = up; }
    });
    pg.after(next); return next;
  };
  const one = (first: El) => {
    for (let pg: El | null = first, i = 0; pg && i < 400; i++) {
      const area = areaOf(pg); if (!area) return;
      const lim = room(area), parts = partsOf(area), need = Math.min(...parts.map((x) => fit(x, lim)));
      let next: El | null = null;
      if (need < 0.84) { parts.forEach((x) => smaller(x, 1)); next = goOn(pg, area, lim); parts.forEach((x) => fit(x, lim)); }
      fit(area, lim); pg = next;
    }
  };
  const run = () => {
    for (const pg of all(PAGES, document)) one(pg);
    const pages = all(PAGES, document);
    pages.forEach((pg, i) => { for (const [k, v] of [['.pno', i + 1], ['.pno2', String(i + 1).padStart(2, '0')], ['.pall', pages.length]] as const) for (const e of all(k, pg)) e.textContent = String(v); });
    document.documentElement.dataset.laidOut = 'yes';
  };
  addEventListener('load', () => { document.fonts.ready.then(run); });
}
