// Reads the printed numbers in a Panasonic projector or lens PDF (spec sheet or operating instructions): model, size,
// barrel diameters, throw formula (-> throw ratio and nodal point), lens shift per projector and lens protrusion (L1).
// Plain text in, facts out: the PDF itself is read by pdf-text.ts. Panasonic drawings are "not drawn to scale",
// so the numbers are what count. Everything found is shown to the person to check before it is used.

export interface ShiftRow { bodies: string[]; v: [number, number]; h: [number, number] } // % of image height / width
export interface PdfFacts {
  kind: 'lens' | 'body' | null;
  model?: string;
  width?: number; height?: number; depth?: number; feet?: number; // body case (a lens: its height), metres
  length?: number; diameter?: number; // lens, metres
  diameters: number[]; // every Ø on the drawings, largest first, metres
  throwMin?: number; throwMax?: number; nodal?: number; // from the throw formula, for a 16:10 image
  shifts: ShiftRow[];
  protrusions: { bodies: string[]; l1: number }[]; // lens front ahead of the case, metres
  mirror?: boolean; // an ultra-short lens that throws back over the body with a mirror
}

const num = (s: string) => parseFloat(s.replace(',', '.'));
const RATIO_16_10 = 16 / Math.hypot(16, 10); // image width / diagonal
// "PT-RQ45K/RZ44K" or "PT-REQ15 / PT-REQ12" -> ["PT-RQ45K", "PT-RZ44K"]: shared prefix, slashes between models
export const modelList = (s: string) => [...s.matchAll(/(?:PT-\s?)?([A-Z]{1,3}\d{1,3}[A-Z0-9]*)/g)].map((m) => `PT-${m[1]}`);

export function parsePanasonicText(pages: string[][]): PdfFacts {
  const lines = pages.flat(), all = lines.join('\n');
  const f: PdfFacts = { kind: null, diameters: [], shifts: [], protrusions: [] };
  const id = all.match(/\b(ET|PT)-\s?([A-Z0-9]{3,}[A-Z0-9-]*)/);
  if (id) { f.kind = id[1] === 'ET' ? 'lens' : 'body'; f.model = `${id[1]}-${id[2]}`; }

  if (f.kind === 'lens' && /uses a mirror|mirror lens|reverse lens/i.test(all)) f.mirror = true;

  // sizes
  const dim = all.match(/Dimensions\s*\(W\s*[×x]\s*H\s*[×x]\s*D\)\s*([^\n]+)/i)?.[1] ?? '';
  const lensDim = dim.match(/([\d.]+)\s*mm\s*[×x]\s*[øØΦφ]\s*([\d.]+)/);
  if (lensDim) { f.length = num(lensDim[1]) / 1000; f.diameter = num(lensDim[2]) / 1000; }
  else {
    const box = dim.match(/([\d.]+)\s*(?:mm)?\s*[×x]\s*([\d.]+)\s*(?:mm)?\s*[×x]\s*([\d.]+)\s*mm/)
      ?? all.match(/\b(\d{3}(?:\.\d)?)\s*[×x]\s*(\d{2,3}(?:\.\d)?)\s*[×x]\s*(\d{3}(?:\.\d)?)\s*mm/);
    if (box) [f.width, f.height, f.depth] = [box[1], box[2], box[3]].map((s) => num(s) / 1000);
  }
  const w = all.match(/\bWidth\s+([\d.]+)\s*mm/)?.[1], d = all.match(/\bDepth\s+([\d.]+)\s*mm/)?.[1];
  const hLine = all.match(/\bHeight\s+([^\n]+)/)?.[1] ?? '';
  if (w) f.width = num(w) / 1000;
  if (d) f.depth = num(d) / 1000;
  const hs = [...hLine.matchAll(/([\d.]+)\s*mm\s*(\([^)]*\))?/g)];
  if (hs.length) {
    const bare = hs.find((m) => /exclud|without/i.test(m[2] ?? '')) ?? hs[0];
    f.height = num(bare[1]) / 1000;
    const withFeet = hs.find((m) => m !== bare);
    if (withFeet && f.kind !== 'lens') f.feet = Math.max(0, num(withFeet[1]) - num(bare[1])) / 1000;
  }
  if (f.kind === 'lens' && !f.length && d) { f.length = num(d) / 1000; delete f.depth; delete f.width; }

  // every Ø on the drawings
  f.diameters = [...new Set([...all.matchAll(/[øØΦφ]\s*([\d.]+)/g)].map((m) => num(m[1]) / 1000))].filter((v) => v > 0.01).sort((a, b) => b - a);

  // throw formula: prefer the 16:10 row. L (m) = a × SD (m) + b, or a × diagonal (inches) + b
  const formulaLines = lines.filter((l) => /=\s*[\d.]+\s*[×x]\s*(SD|Diagonal)/i.test(l));
  const pick = formulaLines.find((l) => /16\s*:\s*10/.test(l)) ?? formulaLines[0];
  if (pick) {
    const fs = [...pick.matchAll(/=\s*([\d.]+)\s*[×x]\s*(SD|Diagonal[^+\-−]*)\s*([+\-−])\s*([\d.]+)/gi)];
    if (fs.length) {
      const k = (m: RegExpMatchArray) => (/^SD/i.test(m[2]) ? RATIO_16_10 : RATIO_16_10 * 0.0254);
      const ratios = fs.map((m) => num(m[1]) / k(m)), bs = fs.map((m) => (m[3] === '+' ? 1 : -1) * num(m[4]));
      f.throwMin = +Math.min(...ratios).toFixed(2); f.throwMax = +Math.max(...ratios).toFixed(2);
      f.nodal = +(-bs.reduce((s, b) => s + b, 0) / bs.length).toFixed(4); // the beam starts -b from where L is measured
    }
  }

  // lens shift per projector: "PT-RQ32K/RQ22K up:10% down:5% left:21% right:21%" (a long model list may wrap round the numbers)
  for (let i = 0; i < lines.length; i++) {
    let l = lines[i];
    if (/^up\s*:/i.test(l) && /\/$/.test(lines[i - 1] ?? '')) continue; // taken with the line before
    if (/^PT-/.test(l) && /\/$/.test(l) && /^up\s*:/i.test(lines[i + 1] ?? '')) l = `${l}${lines[i + 2] ?? ''} ${lines[i + 1]}`;
    const m = l.match(/^(PT-[^:]*?)\s*up\s*:\s*([\d.]+)\s*%\s*down\s*:\s*([\d.]+)\s*%\s*left\s*:\s*([\d.]+)\s*%\s*right\s*:\s*([\d.]+)\s*%/i);
    if (m) f.shifts.push({ bodies: modelList(m[1]), v: [-num(m[3]), num(m[2])], h: [-num(m[4]), num(m[5])] });
  }

  // lens protrusion table (operating instructions): model names, then the L1 value in metres
  const at = lines.findIndex((l) => /Dimension for L1/i.test(l));
  if (at >= 0) {
    let models: string[] = [];
    for (const l of lines.slice(at + 1, at + 30)) {
      if (/^Note|^Attention/i.test(l)) break;
      const v = l.match(/^(\d\.\d{2,3})$/);
      if (v) { f.protrusions.push({ bodies: models, l1: num(v[1]) }); models = []; continue; }
      if (/PT-/.test(l)) models.push(...modelList(l.slice(l.indexOf('PT-'))));
    }
    if (models.length && f.protrusions.length) f.protrusions[f.protrusions.length - 1].bodies.push(...models);
  }
  return f;
}
