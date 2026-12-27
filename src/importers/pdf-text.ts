// PDFs read in the browser with pdf.js (bundled, works offline): the text as lines per page, and a page as a picture.
// pdf.js loads only when a PDF is read; its legacy build, for the older webviews of the desktop app and iPads.
import type { PDFDocumentProxy } from 'pdfjs-dist';
import jbig2 from 'pdfjs-dist/wasm/jbig2.wasm?url';
import openjpeg from 'pdfjs-dist/wasm/openjpeg.wasm?url';

// The decoders of scanned pages. shortcut: no character maps or fallback fonts, so Chinese or Japanese text that isn't embedded stays out; add pdfjs-dist/cmaps when someone needs it.
const DECODERS: Record<string, string> = { 'jbig2.wasm': jbig2, 'openjpeg.wasm': openjpeg };
class Decoders {
  async fetch({ filename }: { filename: string }) {
    if (!DECODERS[filename]) throw new Error(`${filename} is not in the app`);
    return new Uint8Array(await (await fetch(DECODERS[filename])).arrayBuffer());
  }
}

// Close it with doc.loadingTask.destroy().
export async function openPdf(data: ArrayBuffer): Promise<PDFDocumentProxy> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')).default;
  return pdfjs.getDocument({ data: new Uint8Array(data), verbosity: 0, BinaryDataFactory: Decoders, disableWorkerRendering: true }).promise;
}

// A page drawn with its longest side at most `longest` pixels, and the width of its paper in metres.
export async function pageCanvas(doc: PDFDocumentProxy, n: number, longest: number) {
  const page = await doc.getPage(n), paper = page.getViewport({ scale: 1 }), viewport = page.getViewport({ scale: longest / Math.max(paper.width, paper.height) });
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(viewport.width)), height: Math.max(1, Math.round(viewport.height)) });
  await page.render({ canvas, viewport }).promise;
  page.cleanup();
  return { canvas, paper: paper.width / 72 * 0.0254 }; // 72 points to the inch
}

// Lines: text items on the same baseline, left to right, top to bottom.
export async function pdfLines(data: ArrayBuffer): Promise<string[][]> {
  const doc = await openPdf(data);
  const pages: string[][] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const rows = new Map<number, [number, string][]>();
    for (const it of (await (await doc.getPage(i)).getTextContent()).items) {
      if (!('str' in it) || !it.str.trim()) continue;
      const y = Math.round(it.transform[5]), k = [...rows.keys()].find((r) => Math.abs(r - y) <= 2) ?? y;
      if (!rows.has(k)) rows.set(k, []);
      rows.get(k)!.push([it.transform[4], it.str]);
    }
    pages.push([...rows.entries()].sort((a, b) => b[0] - a[0]).map(([, r]) => r.sort((a, b) => a[0] - b[0]).map((x) => x[1]).join(' ').replace(/\s+/g, ' ').trim()));
  }
  await doc.loadingTask.destroy();
  return pages;
}
