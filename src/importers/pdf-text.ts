// The text of a PDF as lines per page, read in the browser with pdf.js (bundled, works offline).
// pdf.js loads only when a PDF is read. Lines: text items on the same baseline, left to right, top to bottom.
export async function pdfLines(data: ArrayBuffer): Promise<string[][]> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  const task = pdfjs.getDocument({ data: new Uint8Array(data), verbosity: 0 }), doc = await task.promise;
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
  await task.destroy();
  return pages;
}
