// Writes a PowerPoint file (.pptx: a zip of XML) from slides described in CSS pixels. Texts, tables and shapes are PowerPoint's own, so they can be edited there.
// Nothing here reads the page: that is slides.ts.
export interface Run { text: string; size: number; color: string; bold?: boolean; italic?: boolean; caps?: boolean; spacing?: number } // size, spacing: px; '\n' is a line break
export interface Para { runs: Run[]; align?: 'l' | 'ctr' | 'r'; bullet?: number; after?: number; lead?: number } // bullet: its indent; lead: height of a line
export interface Fill { color?: string; stops?: [number, string][]; angle?: number; stripes?: [string, string] } // stops: 0 to 1 and a colour; angle as in CSS
interface Box { x: number; y: number; w: number; h: number }
export interface Cell { paras: Para[]; pad: [number, number, number, number]; under?: string } // pad: top, right, bottom, left; under: colour of the line below it
export type Item =
  | (Box & { kind: 'picture'; data: Uint8Array; type: 'png' | 'jpeg' | 'gif'; alt: string; round?: number })
  | (Box & { kind: 'box'; fill?: Fill; line?: string; round?: number })
  | (Box & { kind: 'text'; paras: Para[]; wrap: boolean; title?: boolean; columns?: number; gap?: number })
  | (Box & { kind: 'table'; cols: number[]; rows: { h: number; cells: Cell[] }[] });
export interface Slide { background: string; items: Item[] }

const FONT = 'Arial', HAIR = 3175; // a quarter of a point, as the report's own lines
const emu = (px: number) => Math.round(px * 9525);
const esc = (s: string) => s.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const rgb = (c: string) => `<a:srgbClr val="${c.slice(0, 6)}">${c.length > 6 ? `<a:alpha val="${Math.round((parseInt(c.slice(6), 16) / 255) * 100000)}"/>` : ''}</a:srgbClr>`; // RRGGBB or RRGGBBAA
const solid = (c: string) => `<a:solidFill>${rgb(c)}</a:solidFill>`;
const fillXml = (f?: Fill) => !f ? '<a:noFill/>'
  : f.stripes ? `<a:pattFill prst="wdUpDiag"><a:fgClr>${rgb(f.stripes[0])}</a:fgClr><a:bgClr>${rgb(f.stripes[1])}</a:bgClr></a:pattFill>`
  : f.stops ? `<a:gradFill rotWithShape="1"><a:gsLst>${f.stops.map(([at, c]) => `<a:gs pos="${Math.round(at * 100000)}">${rgb(c)}</a:gs>`).join('')}</a:gsLst><a:lin ang="${(((f.angle ?? 180) + 270) % 360) * 60000}" scaled="0"/></a:gradFill>`
  : f.color ? solid(f.color) : '<a:noFill/>';
const xfrm = (b: Box, tag = 'a') => `<${tag}:xfrm><a:off x="${emu(b.x)}" y="${emu(b.y)}"/><a:ext cx="${Math.max(0, emu(b.w))}" cy="${Math.max(0, emu(b.h))}"/></${tag}:xfrm>`;
const shape = (b: Box, round = 0) => { const side = Math.min(b.w, b.h), k = side > 0 ? Math.min(0.5, round / side) : 0;
  return `${xfrm(b)}${k < 0.01 ? '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>' : k >= 0.5 && Math.abs(b.w - b.h) < 1 ? '<a:prstGeom prst="ellipse"><a:avLst/></a:prstGeom>' : `<a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val ${Math.round(k * 100000)}"/></a:avLst></a:prstGeom>`}`; };

const props = (r: Run, tag = 'a:rPr') => `<${tag} lang="en-US" sz="${Math.max(100, Math.round(r.size * 75))}" b="${r.bold ? 1 : 0}" i="${r.italic ? 1 : 0}"${r.caps ? ' cap="all"' : ''}${r.spacing ? ` spc="${Math.round(r.spacing * 75)}"` : ''} dirty="0">${solid(r.color)}<a:latin typeface="${FONT}"/><a:cs typeface="${FONT}"/></${tag}>`;
const paraXml = (p: Para) => `<a:p><a:pPr${p.bullet ? ` marL="${emu(p.bullet)}" indent="${-emu(p.bullet * 0.7)}"` : ' marL="0" indent="0"'} algn="${p.align ?? 'l'}">${p.lead ? `<a:lnSpc><a:spcPts val="${Math.round(p.lead * 75)}"/></a:lnSpc>` : ''}<a:spcBef><a:spcPts val="0"/></a:spcBef><a:spcAft><a:spcPts val="${Math.round((p.after ?? 0) * 75)}"/></a:spcAft>${p.bullet ? '<a:buFont typeface="Arial"/><a:buChar char="•"/>' : '<a:buNone/>'}</a:pPr>${
  p.runs.map((r) => (r.text === '\n' ? `<a:br>${props(r)}</a:br>` : `<a:r>${props(r)}<a:t>${esc(r.text)}</a:t></a:r>`)).join('')}</a:p>`;
const body = (paras: Para[]) => paras.map(paraXml).join('') || '<a:p/>';

function itemXml(it: Item, id: number, picture: (it: Item & { kind: 'picture' }) => string): string {
  const name = (what: string, alt = '') => `<p:cNvPr id="${id}" name="${what} ${id}"${alt ? ` descr="${esc(alt)}"` : ''}/>`;
  if (it.kind === 'picture') return `<p:pic><p:nvPicPr>${name('Picture', it.alt)}<p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${picture(it)}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>${shape(it, it.round)}</p:spPr></p:pic>`;
  if (it.kind === 'box') return `<p:sp><p:nvSpPr>${name('Shape')}<p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>${shape(it, it.round)}${fillXml(it.fill)}<a:ln w="${HAIR}">${it.line ? solid(it.line) : '<a:noFill/>'}</a:ln></p:spPr></p:sp>`;
  if (it.kind === 'text') return `<p:sp><p:nvSpPr>${name(it.title ? 'Title' : 'Text')}<p:cNvSpPr${it.title ? '' : ' txBox="1"'}/><p:nvPr>${it.title ? '<p:ph type="title"/>' : ''}</p:nvPr></p:nvSpPr><p:spPr>${shape(it)}<a:noFill/></p:spPr><p:txBody><a:bodyPr wrap="${it.wrap ? 'square' : 'none'}" lIns="0" tIns="0" rIns="0" bIns="0"${it.columns ? ` numCol="${it.columns}" spcCol="${emu(it.gap ?? 0)}"` : ''} rtlCol="0" anchor="t"><a:noAutofit/></a:bodyPr><a:lstStyle/>${body(it.paras)}</p:txBody></p:sp>`;
  const line = (side: string, c?: string) => `<a:ln${side} w="${c ? HAIR : 0}">${c ? solid(c) : '<a:noFill/>'}</a:ln${side}>`;
  return `<p:graphicFrame><p:nvGraphicFramePr>${name('Table')}<p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr>${xfrm(it, 'p')}<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr><a:tableStyleId>{2D5ABB26-0587-4C30-8999-92F81FD0307C}</a:tableStyleId></a:tblPr><a:tblGrid>${it.cols.map((w) => `<a:gridCol w="${emu(w)}"/>`).join('')}</a:tblGrid>${
    it.rows.map((r) => `<a:tr h="${emu(r.h)}">${r.cells.map((c) => `<a:tc><a:txBody><a:bodyPr/><a:lstStyle/>${body(c.paras)}</a:txBody><a:tcPr marL="${emu(c.pad[3])}" marR="${emu(c.pad[1])}" marT="${emu(c.pad[0])}" marB="${emu(c.pad[2])}" anchor="t">${line('L')}${line('R')}${line('T')}${line('B', c.under)}<a:noFill/></a:tcPr></a:tc>`).join('')}</a:tr>`).join('')}</a:tbl></a:graphicData></a:graphic></p:graphicFrame>`;
}

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', GROUP = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
const rels = (list: [string, string][]) => `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map(([type, to], i) => `<Relationship Id="rId${i + 1}" Type="${type.includes(':') ? type : `${REL}/${type}`}" Target="${to}"/>`).join('')}</Relationships>`;
const TITLE = `<p:sp><p:nvSpPr><p:cNvPr id="2" name="Title 1"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="609600" y="365760"/><a:ext cx="10972800" cy="685800"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr anchor="t"/><a:lstStyle/><a:p><a:r><a:rPr lang="en-US"/><a:t>Title</a:t></a:r></a:p></p:txBody></p:sp>`;
const theme = () => { const c = (k: string, v: string) => `<a:${k}><a:srgbClr val="${v}"/></a:${k}>`, f = (k: string) => `<a:${k}><a:latin typeface="${FONT}"/><a:ea typeface=""/><a:cs typeface=""/></a:${k}>`, thrice = (x: string) => x + x + x;
  return `${HEAD}<a:theme ${NS.split(' ')[0]} name="PJxSim"><a:themeElements><a:clrScheme name="PJxSim">${c('dk1', '1A1A1A')}${c('lt1', 'FFFFFF')}${c('dk2', '202022')}${c('lt2', 'F2F2F2')}${['0B74A6', '47B4E6', 'F0B54A', '6FCE86', 'FF8078', 'A8A8AE'].map((v, i) => c(`accent${i + 1}`, v)).join('')}${c('hlink', '0B74A6')}${c('folHlink', '5A5A5A')}</a:clrScheme><a:fontScheme name="PJxSim">${f('majorFont')}${f('minorFont')}</a:fontScheme><a:fmtScheme name="PJxSim"><a:fillStyleLst>${thrice('<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>')}</a:fillStyleLst><a:lnStyleLst>${thrice('<a:ln w="6350"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln>')}</a:lnStyleLst><a:effectStyleLst>${thrice('<a:effectStyle><a:effectLst/></a:effectStyle>')}</a:effectStyleLst><a:bgFillStyleLst>${thrice('<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>')}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`; };

export function pptx(title: string, slides: Slide[], w = 1280, h = 720): Blob {
  const files: [string, string | Uint8Array][] = [], media = new Map<Uint8Array, string>(), text = (at: string, xml: string) => files.push([at, xml]), type = 'application/vnd.openxmlformats-officedocument.presentationml';
  text('[Content_Types].xml', `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${['png', 'jpeg', 'gif'].map((x) => `<Default Extension="${x}" ContentType="image/${x}"/>`).join('')}<Override PartName="/ppt/presentation.xml" ContentType="${type}.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="${type}.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="${type}.slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>${slides.map((_, i) => `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="${type}.slide+xml"/>`).join('')}</Types>`);
  text('_rels/.rels', rels([['officeDocument', 'ppt/presentation.xml'], ['http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties', 'docProps/core.xml']]));
  text('docProps/core.xml', `${HEAD}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${esc(title)}</dc:title></cp:coreProperties>`);
  text('ppt/presentation.xml', `${HEAD}<p:presentation ${NS}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 3}"/>`).join('')}</p:sldIdLst><p:sldSz cx="${emu(w)}" cy="${emu(h)}"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`);
  text('ppt/_rels/presentation.xml.rels', rels([['slideMaster', 'slideMasters/slideMaster1.xml'], ['theme', 'theme/theme1.xml'], ...slides.map((_, i): [string, string] => ['slide', `slides/slide${i + 1}.xml`])]));
  text('ppt/theme/theme1.xml', theme());
  text('ppt/slideMasters/slideMaster1.xml', `${HEAD}<p:sldMaster ${NS}><p:cSld><p:bg><p:bgPr>${solid(slides[0]?.background ?? 'FFFFFF')}<a:effectLst/></p:bgPr></p:bg><p:spTree>${GROUP}${TITLE}</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>`);
  text('ppt/slideMasters/_rels/slideMaster1.xml.rels', rels([['slideLayout', '../slideLayouts/slideLayout1.xml'], ['theme', '../theme/theme1.xml']]));
  text('ppt/slideLayouts/slideLayout1.xml', `${HEAD}<p:sldLayout ${NS} type="titleOnly" preserve="1"><p:cSld name="Report page"><p:spTree>${GROUP}${TITLE}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`);
  text('ppt/slideLayouts/_rels/slideLayout1.xml.rels', rels([['slideMaster', '../slideMasters/slideMaster1.xml']]));
  slides.forEach((s, i) => {
    const links: [string, string][] = [['slideLayout', '../slideLayouts/slideLayout1.xml']];
    const picture = ({ data, type: ext }: Item & { kind: 'picture' }) => { // the same picture on two slides is in the file once
      let at = media.get(data); if (!at) { media.set(data, at = `image${media.size + 1}.${ext}`); files.push([`ppt/media/${at}`, data]); }
      const to = `../media/${at}`; let n = links.findIndex((l) => l[1] === to); if (n < 0) n = links.push(['image', to]) - 1;
      return `rId${n + 1}`;
    };
    const items = s.items.map((it, k) => itemXml(it, k + 2, picture)).join('');
    text(`ppt/slides/slide${i + 1}.xml`, `${HEAD}<p:sld ${NS}><p:cSld><p:bg><p:bgPr>${solid(s.background)}<a:effectLst/></p:bgPr></p:bg><p:spTree>${GROUP}${items}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`);
    text(`ppt/slides/_rels/slide${i + 1}.xml.rels`, rels(links));
  });
  return new Blob(zip(files) as BlobPart[], { type: `${type}.presentation` });
}

// A zip without compression: nearly all of it is pictures, which are compressed already.
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
function zip(files: [string, string | Uint8Array][]): Uint8Array[] {
  const enc = new TextEncoder(), out: Uint8Array[] = [], index: Uint8Array[] = []; let at = 0;
  const put = (list: Uint8Array[], x: Uint8Array) => { list.push(x); return x.length; };
  const nums = (...n: [number, 2 | 4][]) => { const b = new Uint8Array(n.reduce((a, [, s]) => a + s, 0)), v = new DataView(b.buffer); let i = 0; for (const [x, s] of n) { if (s === 2) v.setUint16(i, x, true); else v.setUint32(i, x, true); i += s; } return b; };
  for (const [name, x] of files) {
    const data = typeof x === 'string' ? enc.encode(x) : x, path = enc.encode(name); let crc = -1; for (const b of data) crc = CRC[(crc ^ b) & 255] ^ (crc >>> 8);
    const about: [number, 2 | 4][] = [[20, 2], [0x800, 2], [0, 2], [0, 2], [0x21, 2], [~crc >>> 0, 4], [data.length, 4], [data.length, 4], [path.length, 2], [0, 2]], from = at; // 0x21: 1 January 1980
    at += put(out, nums([0x04034b50, 4], ...about)) + put(out, path) + put(out, data);
    put(index, nums([0x02014b50, 4], [20, 2], ...about, [0, 2], [0, 2], [0, 2], [0, 4], [from, 4])); put(index, path);
  }
  const size = index.reduce((a, x) => a + x.length, 0);
  return [...out, ...index, nums([0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [size, 4], [at, 4], [0, 2])];
}
