// Pages of the person's own in the Presentation report: six templates filled with views of the stage, pictures and text.
// Pure (no DOM, no scene) so it is unit-tested; presentation.ts takes the pictures, PageEditor.tsx edits the pages.
import type { CustomPage, PagePicture, Project, ReportDesign } from '../model/types';
import { newId } from '../core/ids';

// id, name, how many pictures, has text
export const TEMPLATES = [
  ['picture', 'Full picture', 1, false], ['mixed', 'Picture and text', 1, true], ['two', 'Compare two', 2, false],
  ['four', 'Four pictures', 4, false], ['text', 'Text', 0, true], ['table', 'Table', 0, true],
] as const;
export const templateOf = (kind: CustomPage['kind']) => TEMPLATES.find((t) => t[0] === kind) ?? TEMPLATES[4]; // a kind from a newer version: its text at least

// What a picture's colours show: an analysis mode, or one of the maps that are a unit of theirs.
export const PICTURE_MODES = [
  ['coverage', 'Coverage'], ['overlap', 'Overlap'], ['pixels', 'Pixel size'], ['stretch', 'Pixel stretch'], ['sharp', 'Sharpness (estimate)'], ['acuity', 'Acuity from seat'],
  ['brightness', 'Brightness (estimate)'], ['contrast', 'Contrast in ambient light (estimate)'], ['cameras', 'What the cameras see'],
] as const;
export const STANDARD = [['std:3d', '3D view'], ['std:plan', 'Plan'], ['std:front', 'Elevation'], ['std:iso', 'Isometric']] as const;

export function newPage(kind: CustomPage['kind']): { id: string; on: boolean; own: CustomPage } {
  const [, name, pictures] = templateOf(kind);
  const own: CustomPage = { kind, title: name, pictures: Array.from({ length: pictures }, (_, i) => ({ view: STANDARD[i][0] })), text: '' };
  if (kind === 'two') own.pictures = [{ view: 'std:3d', mode: 'coverage' }, { view: 'std:3d', mode: 'brightness' }];
  return { id: newId('page'), on: true, own };
}
export const copyPage = (own: CustomPage) => ({ id: newId('page'), on: true, own: { ...structuredClone(own), title: `${own.title} copy` } });

// For "my default": the layout and the words stay, this job's saved views and uploaded pictures go.
export const withoutJob = (d: ReportDesign): ReportDesign => ({ ...d, pages: d.pages?.map((x) => (x.own ? { ...x, own: { ...x.own, pictures: x.own.pictures.map((v): PagePicture => (v.asset || !v.view?.startsWith('std:') ? { view: 'std:3d', mode: v.mode } : v)) } } : x)) });

// The uploaded pictures of every zone's report.
export const pageAssets = (p: Project) => [p.report, ...(p.zones ?? []).map((z) => z.data?.report)].flatMap((r) => r?.pages ?? []).flatMap((x) => x.own?.pictures ?? []).flatMap((v) => v.asset ?? []);

// One row per line; cells parted by tabs (as copied from a spreadsheet) or by |. Short rows are filled up.
export function tableRows(text: string): string[][] {
  const rows = text.split('\n').filter((l) => l.trim()).map((l) => (l.includes('\t') ? l.split('\t') : l.replace(/^\s*\||\|\s*$/g, '').split('|')).map((c) => c.trim())).filter((r) => !r.every((c) => /^:?-{3,}:?$/.test(c)));
  const w = Math.max(0, ...rows.map((r) => r.length));
  return rows.map((r) => [...r, ...new Array(w - r.length).fill('')]);
}

// Paragraphs and bullets ("- "), parted into pages that fit: `room` characters each, a line counting for at least `line`.
export type Piece = { bullet: boolean; text: string };
export function textPages(text: string, room: number, line: number): Piece[][] {
  const pages: Piece[][] = [[]]; let used = 0;
  for (const l of text.split('\n').map((x) => x.trim()).filter(Boolean)) {
    const bullet = /^[-•*]\s+/.test(l); let rest = bullet ? l.replace(/^[-•*]\s+/, '') : l;
    while (rest) { // a paragraph longer than what is left of the page is cut at a space
      const left = room - used;
      if (left < 2 * line && pages.at(-1)!.length) { pages.push([]); used = 0; continue; }
      let cut = rest.length;
      if (cut > left) { cut = rest.lastIndexOf(' ', left); if (cut <= 0) cut = left; }
      pages.at(-1)!.push({ bullet, text: rest.slice(0, cut).trim() });
      used += (Math.ceil(cut / line) + 0.6) * line; rest = rest.slice(cut).trim();
    }
  }
  return pages;
}
