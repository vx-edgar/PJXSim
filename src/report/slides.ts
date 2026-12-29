// The Presentation report as a PowerPoint file. The report itself is laid out out of sight, in the font the slides use, and each page is read into a slide:
// texts, lists, tables and shapes become PowerPoint's own, pictures of the stage and drawings go in as pictures. So a page is written once (presentation.ts),
// and both styles, light and dark, pages of the person's own and sprinkles come along.
import { app } from '../ui/app-parts';
import { download, progress, toast } from '../actions';
import { projectTitle } from '../model/options';
import { asOnPaper, laidOut } from './report';
import { presentationHtml } from './presentation';
import { pptx, type Cell, type Fill, type Item, type Para, type Run, type Slide } from './pptx';

const CSS = `<style>* { font-family: Arial, 'Liberation Sans', Helvetica, sans-serif !important; } .pg > footer { background: none !important; }</style>`;

export async function savePowerPoint() {
  const name = projectTitle(app.store.project.value), bar = progress('Making the PowerPoint…', 0);
  try {
    const html = await asOnPaper(() => presentationHtml(undefined, (at) => bar.step((at ?? 0) * 0.85)));
    const slides = await laidOut(html.replace('</head>', () => `${CSS}</head>`), async (doc) => {
      const all = [...doc.querySelectorAll<HTMLElement>('.pg')], out: Slide[] = [], read = reader(doc);
      for (const pg of all) { await bar.step(0.85 + (0.15 * out.length) / all.length); out.push(await read(pg)); }
      return out;
    });
    if (!slides.length) return void toast('No pages are ticked: tick one in the strip under the 3D view');
    bar.close();
    await download(`${name.replace(/[^\w-]+/g, '_') || 'project'}-presentation.pptx`, pptx(name, slides));
  } catch (e) { toast(`Could not make the PowerPoint: ${(e as Error).message ?? e}`, 8000); }
  finally { bar.close(); }
}

type El = HTMLElement;
const px = (s: string) => parseFloat(s) || 0;
const COLOUR = /(?:rgba?|color|color-mix|oklab|oklch|lab|lch|hsla?)\((?:[^()]|\([^()]*\))*\)|#[0-9a-f]{3,8}/gi;

function reader(doc: Document) {
  const win = doc.defaultView!, css = (e: Element) => win.getComputedStyle(e), pictures = new Map<string, Promise<{ data: Uint8Array; type: 'png' | 'jpeg' | 'gif' } | null>>();
  const dot = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!, known = new Map<string, string>();
  const hex = (c: string) => { // any CSS colour as RRGGBB, with AA when see-through; '' when nothing shows
    let v = known.get(c);
    if (v === undefined) { dot.clearRect(0, 0, 1, 1); dot.fillStyle = c; dot.fillRect(0, 0, 1, 1); const d = [...dot.getImageData(0, 0, 1, 1).data].map((n) => n.toString(16).padStart(2, '0')).join('').toUpperCase(); known.set(c, v = d.endsWith('00') ? '' : d.endsWith('FF') ? d.slice(0, 6) : d); }
    return v;
  };
  const gradient = (layers: string): Fill | undefined => { // of a look with a pattern over its colours, the colours
    const img = /(?<!-)linear-gradient\(.*/s.exec(layers)?.[0] ?? (layers.startsWith('repeating-linear') ? layers : ''); if (!img) return undefined;
    const colours = [...img.matchAll(COLOUR)], list = colours.map((m) => hex(m[0]) || '00000000'); if (list.length < 2) return { color: list[0] };
    if (img.startsWith('repeating')) return { stripes: [list[0], list.find((c) => c !== list[0]) ?? list[0]] };
    const stops = colours.flatMap((m, i): [number, string][] => { const at = [...img.slice(m.index! + m[0].length, colours[i + 1]?.index).matchAll(/([\d.]+)%/g)].map((x) => +x[1] / 100); return (at.length ? at : [i / (list.length - 1)]).map((a) => [Math.min(1, a), list[i]]); });
    return { stops, angle: img.includes('to right') ? 90 : +(/\(([\d.]+)deg/.exec(img)?.[1] ?? 180) };
  };
  const fetched = (src: string) => { if (!pictures.has(src)) pictures.set(src, bytes(src)); return pictures.get(src)!; };

  return async (pg: El): Promise<Slide> => {
    const at = pg.getBoundingClientRect(), k = 1280 / at.width, items: Item[] = [], title = pg.querySelector('h1, h2') ?? pg.querySelector('.kick');
    const place = (r: { left: number; top: number; width: number; height: number }) => ({ x: (r.left - at.left) * k, y: (r.top - at.top) * k, w: r.width * k, h: r.height * k });
    const inline = (e: Element) => css(e).display.startsWith('inline');
    const isDot = (e: Element) => e.matches('i.dot') && inline(e);
    // nothing in it but text: spans and bold words, no boxes of their own
    const plain = (e: Element): boolean => [...e.children].every((c) => c.tagName === 'BR' || (inline(c) && !/^(IMG|SVG)$/i.test(c.tagName) && !css(c).display.includes('flex') && !hex(css(c).backgroundColor) && css(c).backgroundImage === 'none' && plain(c)));

    const runs = (node: Node, z: number): Run[] => {
      const out: Run[] = [], take = (n: Node) => {
        if (n.nodeType === 3) { const c = css(n.parentElement!); out.push({ text: n.textContent!, size: px(c.fontSize) * z * k, color: hex(c.color) || '000000', bold: +c.fontWeight >= 600, italic: c.fontStyle === 'italic', caps: c.textTransform === 'uppercase', spacing: px(c.letterSpacing) * z * k }); }
        else if (n.nodeName === 'BR') out.push({ ...style(n.parentElement!), text: '\n' });
        else if (n.nodeType === 1 && css(n as El).display !== 'none') { if (isDot(n as El)) out.push({ ...style(n.parentElement!), text: '●\u00a0', color: hex(css(n as El).backgroundColor) || '000000' }); else { const from = out.length; n.childNodes.forEach(take); if (css(n as El).display === 'inline-block' && out.length > from) { for (const r of out.slice(from)) r.text = r.text.replaceAll(' ', '\u00a0'); out[out.length - 1].text += '\u00a0\u00a0'; } } } // words set side by side: kept whole, with room between them
      }, style = (e: Element): Run => { const c = css(e); return { text: '', size: px(c.fontSize) * z * k, color: hex(c.color) || '000000' }; };
      take(node);
      let open = true; // the spaces of the page's source, as the browser shows them
      for (const r of out) { if (r.text === '\n') { open = true; continue; } r.text = r.text.replace(/[ \t\r\n]+/g, ' '); if (open) r.text = r.text.replace(/^ /, ''); if (r.text) open = r.text.endsWith(' '); }
      for (let i = out.length - 1; i >= 0; i--) { out[i].text = out[i].text.replace(/ $/, ''); if (out[i].text) break; }
      return out.filter((r) => r.text);
    };
    const para = (e: Element, node: Node, z: number): Para => { const c = css(e), a = c.textAlign; return { runs: runs(node, z), align: a === 'right' || a === 'end' ? 'r' : a === 'center' ? 'ctr' : 'l', lead: c.lineHeight === 'normal' ? undefined : px(c.lineHeight) * z * k }; };
    // Text where it stands on the page. One line keeps to one line, whatever the width of the letters in PowerPoint.
    const write = (e: Element, node: Node, z: number) => {
      const p = para(e, node, z); if (!p.runs.length) return;
      const range = doc.createRange(); range.selectNodeContents(node);
      const box = place(range.getBoundingClientRect()), first = range.getClientRects()[0]; if (!first || !box.w) return;
      const tall = first.height * k, lead = p.lead ?? tall, lines = Math.max(1, Math.round((box.h - tall) / lead) + 1), wrap = lines > 1 && !p.runs.some((r) => r.text === '\n' && lines === 2);
      const own = node === e && !inline(e) ? place(e.getBoundingClientRect()) : box, c = css(e), l = own === box ? 0 : px(c.paddingLeft) * z * k, r = own === box ? 0 : px(c.paddingRight) * z * k;
      const room = e === title && !wrap && e.closest('.top, .head, .mid, .hb2, .thanks'); // PowerPoint wraps a title whatever is asked, so it gets all the room there is
      if (room) { const b = place(room.getBoundingClientRect()); box.w = Math.max(box.w + 3, b.x + b.w - box.x); }
      items.push({ kind: 'text', ...(wrap || p.align !== 'l' ? { x: own.x + l, w: own.w - l - r + (wrap ? 3 : 0) } : { x: box.x, w: box.w }), y: box.y + (tall - lead) / 2, h: lines * lead, paras: [p], wrap, title: e === title });
    };
    // The ground, frame and lines of a part. Four sides alike are a frame; else a thin box per side.
    const frame = (e: Element, c: CSSStyleDeclaration, z: number) => {
      const b = place(e.getBoundingClientRect()), sides = (['Top', 'Right', 'Bottom', 'Left'] as const).map((s) => (c[`border${s}Style`] !== 'none' && px(c[`border${s}Width`]) ? hex(c[`border${s}Color`]) : ''));
      const fill = gradient(c.backgroundImage) ?? (hex(c.backgroundColor) ? { color: hex(c.backgroundColor) } : undefined), whole = sides.every((s) => s && s === sides[0]);
      const r = c.borderTopLeftRadius, round = r.endsWith('%') ? (px(r) / 100) * Math.min(b.w, b.h) : px(r) * z * k;
      if (fill || whole) items.push({ kind: 'box', ...b, fill, line: whole ? sides[0] : undefined, round });
      if (!whole) sides.forEach((s, i) => { const wide = px([c.borderTopWidth, c.borderRightWidth, c.borderBottomWidth, c.borderLeftWidth][i]), t = e.matches('.mark') ? 1.9 * k : wide > 1.2 ? wide * z * k : 1 / 3; if (s) items.push({ kind: 'box', fill: { color: s }, x: i === 1 ? b.x + b.w - t : b.x, y: i === 2 ? b.y + b.h - t : b.y, w: i % 2 ? t : b.w, h: i % 2 ? b.h : t }); });
    };
    const image = async (e: HTMLImageElement, c: CSSStyleDeclaration, z: number) => {
      const got = e.naturalWidth ? await fetched(e.src) : null; if (!got) return;
      const o = place(e.getBoundingClientRect()), [t, r, b, l] = [c.paddingTop, c.paddingRight, c.paddingBottom, c.paddingLeft].map((x) => px(x) * z * k), inner = { x: o.x + l, y: o.y + t, w: o.w - l - r, h: o.h - t - b };
      if (c.objectFit === 'contain') { const s = Math.min(inner.w / e.naturalWidth, inner.h / e.naturalHeight), w = e.naturalWidth * s, h = e.naturalHeight * s, [fx, fy] = c.objectPosition.split(' ').map((x) => px(x) / 100); Object.assign(inner, { x: inner.x + (inner.w - w) * fx, y: inner.y + (inner.h - h) * fy, w, h }); }
      items.push({ kind: 'picture', ...inner, ...got, alt: e.alt, round: e.matches('.logo.round') ? px(c.borderTopLeftRadius) * z * k : 0 });
    };
    const drawing = async (e: SVGSVGElement) => {
      const b = place(e.getBoundingClientRect()), twin = e.cloneNode(true) as SVGSVGElement, from = [e, ...e.querySelectorAll('*')], to = [twin, ...twin.querySelectorAll<SVGElement>('*')]; if (!b.w || !b.h) return;
      from.forEach((x, i) => { const c = css(x); for (const p of ['color', 'fill', 'stroke', 'stroke-width', 'font-family', 'font-size', 'font-weight', 'paint-order', 'text-anchor']) (to[i] as SVGElement).style.setProperty(p, c.getPropertyValue(p)); });
      twin.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); twin.setAttribute('width', String(b.w * 2)); twin.setAttribute('height', String(b.h * 2)); twin.style.width = twin.style.height = '';
      const got = await asPng(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(twin))}`, b.w * 2, b.h * 2);
      if (got) items.push({ kind: 'picture', ...b, ...got, alt: '' });
    };
    const table = (e: HTMLTableElement, z: number) => {
      const rows = [...e.rows], widths = [...rows[0].cells].map((c) => c.getBoundingClientRect().width * k);
      items.push({ kind: 'table', ...place(e.getBoundingClientRect()), cols: widths, rows: rows.map((r) => ({ h: r.getBoundingClientRect().height * k, cells: [...r.cells].map((c): Cell => { const s = css(c), pad = (x: string) => px(x) * z * k;
        return { paras: [para(c, c, z)], pad: [pad(s.paddingTop), Math.max(0, pad(s.paddingRight) - 2), pad(s.paddingBottom), pad(s.paddingLeft)], under: s.borderBottomStyle !== 'none' && px(s.borderBottomWidth) ? hex(s.borderBottomColor) : '' }; }) })) });
    };
    const isTable = (e: Element): e is HTMLTableElement => { if (e.tagName !== 'TABLE') return false; const t = e as HTMLTableElement, n = t.rows[0]?.cells.length; return !t.caption && !!n && [...t.rows].every((r) => r.cells.length === n && [...r.cells].every((c) => c.colSpan === 1 && c.rowSpan === 1 && [...c.children].every((x) => isDot(x) || (inline(x) && plain(x) && !hex(css(x).backgroundColor))) )); };

    const walk = async (e: Element, zoom: number): Promise<void> => {
      const c = css(e); if (c.display === 'none' || c.visibility === 'hidden' || /^(STYLE|SCRIPT|BUTTON)$/.test(e.tagName)) return;
      const z = zoom * (parseFloat(c.zoom) || 1);
      if (e !== pg) frame(e, c, z);
      if (e.tagName === 'IMG') return image(e as HTMLImageElement, c, z);
      if (e.tagName.toLowerCase() === 'svg') return drawing(e as SVGSVGElement);
      if (isTable(e)) return table(e, z);
      const kids = [...e.children];
      if (e.matches('ul, .words') && kids.length && kids.every((x) => /^(LI|P)$/.test(x.tagName) && plain(x))) { // one text, so it stays one list to edit
        const b = place(e.getBoundingClientRect()), cols = +c.columnCount || 0;
        items.push({ kind: 'text', ...b, w: b.w + 3, wrap: true, columns: cols > 1 ? cols : undefined, gap: px(c.columnGap) * z * k, paras: kids.map((x) => { const s = css(x); return { ...para(x, x, z), after: px(s.marginBottom) * z * k, bullet: x.matches('li, .li') ? (px(c.paddingLeft) + px(s.paddingLeft)) * z * k : undefined }; }) });
        return;
      }
      if (e.textContent!.trim() && plain(e)) {
        if (c.textOverflow === 'ellipsis' && !kids.length) { const was = e.textContent!.trim(); for (let n = was.length - 1; e.scrollWidth > e.clientWidth && n > 0; n--) e.textContent = `${was.slice(0, n).trimEnd()}…`; }
        return write(e, e, z);
      }
      for (const n of [...e.childNodes]) { if (n.nodeType === 1) await walk(n as Element, z); else if (n.nodeType === 3 && n.textContent!.trim()) write(e, n, z); }
    };
    await walk(pg, 1);
    return { background: hex(css(pg).backgroundColor).slice(0, 6) || 'FFFFFF', items };
  };
}

// A picture as PowerPoint takes it: PNG, JPEG and GIF as they are, anything else (WebP, SVG) redrawn as PNG.
async function bytes(src: string) {
  const [, type, data] = /^data:image\/(png|jpe?g|gif);base64,(.*)$/s.exec(src) ?? [];
  return data ? { data: Uint8Array.from(atob(data), (c) => c.charCodeAt(0)), type: type.replace('jpg', 'jpeg') as 'png' | 'jpeg' | 'gif' } : asPng(src);
}
async function asPng(src: string, w?: number, h?: number) {
  const img = new Image(); img.src = src;
  try { await img.decode(); } catch { return null; }
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w ?? img.naturalWidth)); c.height = Math.max(1, Math.round(h ?? img.naturalHeight));
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  const b = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'));
  return b && { data: new Uint8Array(await b.arrayBuffer()), type: 'png' as const };
}
