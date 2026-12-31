// What travels inside a share preview, squeezed into text a page can hold.
import type { LitSample } from '../analysis/lit-samples';
import type { Packed } from '../library/meshes';
import type { LookId, RampId } from '../analysis/looks';
import type { LengthUnit } from '../core/length';
import type { Project, ViewLook } from '../model/types';
import type { OpeningView } from './client-project';

// One design option. zone: options of one zone share their place, so the client's camera stays; view: where another zone opens. Its project has no assets: they are in ClientData, once for all options. lit: for the scale's histogram and the average contrast, with edge blending on and off.
export interface ClientShow { name: string; zone?: string; view: OpeningView; project: Project; lit: { blend: LitSample[]; plain: LitSample[] }; report: string }
export interface ClientData {
  shows: ClientShow[]; assets: Project['assets']; view: OpeningView; look: ViewLook; // the opening view, and the stage's own look for views saved without one
  nits: [number, number]; // the scale's range in nits; the one in lux is in the settings
  count?: { url: string; id: string }; // where the page says it was opened
  live?: { url: string; room: string; stamp: number }; // a live link: where the work in progress comes from, and when this page was made
  pictures: string[]; solo: string | null; units: LengthUnit; measureColor: string; coverageLook: LookId; backdrop: number; gridCell: number; gridSize: number; ramp: RampId; date: string;
  meshes: Record<string, Packed>; files: Record<string, string>; // files: people, as data: addresses by their path in the app
}

// Samples alike to half a percent put together: 16 projectors make a million of them, a histogram needs a few thousand.
export function thinLit(lit: LitSample[]): LitSample[] {
  const cells = new Map<string, LitSample>(), near = (v: number) => Math.round(Math.log(v) * 100);
  for (const x of lit) {
    const k = `${near(x.lux)}/${near(x.pix)}/${x.gain ?? 1}`, c = cells.get(k);
    if (c) c.area += x.area; else cells.set(k, { lux: +x.lux.toPrecision(4), ...((x.gain ?? 1) !== 1 && { gain: +x.gain!.toPrecision(4) }), pix: +x.pix.toPrecision(4), area: x.area });
  }
  return [...cells.values()].map((c) => ({ ...c, area: +c.area.toPrecision(4) }));
}

// The report's pictures, each once (it shows some of them twice), with numbered marks in their place.
const PICTURE = /data:image\/jpeg;base64,[A-Za-z0-9+/=]+/g, mark = (i: number) => `pjx-picture-${i}-`;
export function takePictures(html: string, at = new Map<string, number>()): { report: string; pictures: string[] } { // at: shared by the reports of several options
  const report = html.replace(PICTURE, (u) => { if (!at.has(u)) at.set(u, at.size); return mark(at.get(u)!); });
  return { report, pictures: [...at.keys()] };
}
export const putPictures = (html: string, pictures: string[]) => html.replace(/pjx-picture-(\d+)-/g, (m, i) => pictures[+i] ?? m);

export function base64(b: Blob): Promise<string> {
  return new Promise((done, fail) => {
    const r = new FileReader();
    r.onload = () => { const s = String(r.result); done(s.slice(s.indexOf(',') + 1)); };
    r.onerror = () => fail(r.error);
    r.readAsDataURL(b);
  });
}
export function bytes(b64: string): Uint8Array<ArrayBuffer> {
  const s = atob(b64.trim()), out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}
export const pack = async (d: ClientData) => base64(await new Response(new Blob([JSON.stringify(d)]).stream().pipeThrough(new CompressionStream('gzip'))).blob());
export const unpack = async (b64: string): Promise<ClientData> => JSON.parse(await new Response(new Blob([bytes(b64)]).stream().pipeThrough(new DecompressionStream('gzip'))).text());

const DATA = '<script type="application/octet-stream" id="pjx-data">';
// The same page, its views counted for another share.
export async function countFor(html: Blob, count: ClientData['count']): Promise<Blob> {
  const s = await html.text(), at = s.indexOf(DATA) + DATA.length, end = s.indexOf('</script>', at);
  if (at < DATA.length || end < 0) throw new Error('This page can’t be read');
  return new Blob([s.slice(0, at), await pack({ ...await unpack(s.slice(at, end)), count }), s.slice(end)], { type: html.type });
}

const MARK = '<!--pjx-client-data-->', TITLE = '<title>PJxSim</title>';
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
export interface ClientVideo { name: string; type: string; b64: string[] } // b64: one text per slice, so a big video never hits the browser's limit on one text

// The share preview: the viewer page with the show's data in it. Data stays inert text until the viewer reads it.
export function clientHtml(page: string, x: { title: string; poster: string; data: string; videos: ClientVideo[] }): Blob {
  if (page.split(MARK).length !== 2 || !page.includes(TITLE)) throw new Error('The client page is missing from this build');
  const [head, tail] = page.replace(TITLE, () => `<title>${esc(x.title)}</title>`).split(MARK), end = '</script>\n';
  return new Blob([head, `<img src="${esc(x.poster)}" alt="${esc(x.title)}">\n`,
    ...x.videos.flatMap((v) => v.b64.flatMap((b) => [`<script type="application/octet-stream" data-video="${esc(v.name)}" data-type="${esc(v.type)}">`, b, end])),
    DATA, x.data, end, tail], { type: 'text/html' });
}
