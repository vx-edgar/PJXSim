// Pages of the person's own in the Presentation report: six templates filled with views of the stage, pictures and text.
// Pure (no DOM, no scene) so it is unit-tested; presentation.ts takes the pictures, PageEditor.tsx edits the pages.
import type { CustomPage, PagePicture, Project, ReportDesign } from '../model/types';
import { TECH_PAGES, type PresPage, type TextKey } from './design';
import { newId } from '../core/ids';
import { resolveScene } from '../model/scene';
import { glassIn } from './glass-text';
import { metalIn } from './metal-text';
import { isStructure, takesLight } from '../model/structures';

// Why the report leaves a page out of this project: in short for the list, in full for its preview. Undefined when it has something to show.
export function emptyPage(p: Project, id: string): [string, string] | undefined {
  const parts = TECH_PAGES.find((x) => x[0] === id)?.[2] ?? [];
  if (parts.length > 1) { const why = parts.map(([k]) => (k === id ? emptyPart(p, k) : emptyPage(p, k))); return why.every(Boolean) ? why[0] : undefined; }
  return emptyPart(p, id);
}
function emptyPart(p: Project, id: string): [string, string] | undefined {
  const s = resolveScene(p);
  if (id === 'contrast' && !p.settings.ambient) return ['needs ambient light', 'Contrast compares the projection with the ambient light, and this project has none. Set it on the stage: choose Brightness, then Ambient light in the legend.'];
  if (id === 'surfaces' && !s.surfaces.some((x) => x.visible && takesLight(x))) return ['no surfaces', 'There is no visible surface in this project that takes light.'];
  if (id === 'structures' && !s.surfaces.some((x) => x.visible && isStructure(x.kind))) return ['no structures', 'There is no truss or scaffold in this project to list.'];
  if (id === 'glass' && !glassIn(p).length) return ['no glass', 'No surface in this project is glass. Select one and choose Material, then Glass.'];
  if (id === 'metal' && !metalIn(p).length) return ['no metal', 'No surface in this project is metal. Select one and choose Material, then Metal.'];
  if (id === 'cameras' && !s.cameras.length) return ['no cameras', 'There are no calibration cameras in this project. Add them from the library in the Add tab.'];
  if (['schedule', 'lenses', 'lensRoom', 'power', 'lensViews'].includes(id) && !s.projectors.length) return ['no projectors', 'There are no visible projectors in this project.'];
}

// What the editor of a standard page offers: the texts it prints, its picture (a mode: the page is about that map, so only the view can change), its bullets.
// Every one but the cover has a title, and those with a heading a note beside it.
export const PAGE_PARTS: Record<PresPage, { texts?: TextKey[]; picture?: true | NonNullable<PagePicture['mode']>; points?: true; views?: true; note?: false }> = {
  cover: { texts: ['kicker', 'title', 'location', 'client', 'preparedBy', 'docNo', 'revision', 'date'], picture: true, note: false },
  overview: { texts: ['overview', 'objectives', 'scope'], picture: true }, system: { picture: true }, equipment: {}, positioning: {}, mounting: { picture: true },
  coverage: { picture: 'coverage', points: true }, illuminance: { picture: 'brightness' }, contrast: { picture: 'contrast' }, uniformity: { picture: 'brightness', points: true },
  pixels: { picture: 'pixels' }, glass: {}, metal: {}, views: { views: true }, audience: { picture: true, note: false }, summary: {},
  conclusion: { texts: ['assessment', 'outstanding', 'disclaimer'] }, thanks: { texts: ['location', 'preparedBy'], note: false },
};
export const STD_VIEWS = [['std:3d', '3D view'], ['std:plan', 'Plan'], ['std:front', 'Elevation'], ['std:light', '3D view, brightness']] as const; // on the Views pages, before the saved ones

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

// For "my default": the layout and the words stay, this job's saved views, uploaded pictures and notes on standard pages go.
export const withoutJob = (d: ReportDesign): ReportDesign => ({ ...d, pages: d.pages?.map(({ edit, ...x }) => (edit?.title ? { ...x, edit: { title: edit.title } } : x)).map((x) => (x.own ? { ...x, own: { ...x.own, pictures: x.own.pictures.map((v): PagePicture => (v.asset || !v.view?.startsWith('std:') ? { view: 'std:3d', mode: v.mode } : v)) } } : x)) });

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
