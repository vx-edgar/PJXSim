// Share preview: the stage as it is now, in one HTML page a client opens in a browser without PJxSim (built from src/viewer/).
import type { Box3 } from 'three';
import { app } from '../ui/app-parts';
import { litSamples, type LitSample } from '../analysis/lit-samples';
import { valueOf } from '../ui/Legend';
import { reportHtml } from '../report/report';
import { fitRange } from '../analysis/stats';
import { solo, measureColor, coverageLook, backdrop, gridCell, gridSize, mapRamp } from '../core/view-prefs';
import { lengthUnit } from '../core/length';
import { download, progress, toast, type Step } from '../core/platform';
import { videoBlob } from '../core/video';
import { packedMeshes } from '../library/meshes';
import { personFiles } from '../scene/people';
import { everyOption, inOption } from '../model/options';
import { activeProjectors } from '../model/project';
import { resolveScene } from '../model/scene';
import { takesLight } from '../model/structures';
import type { Asset, Project, Vec3, VideoRef } from '../model/types';
import { clientOptions, frontView, leaveOut, openingView, type OpeningView } from './client-project';
import { borrow, onStage } from './on-stage';
import { base64, clientHtml, pack, takePictures, thinLit, type ClientData, type ClientVideo } from './payload';
import { packModels } from './pack-model';
import { lockPage } from './lock';

const MAKING = 'Making the share preview…';
const LIMIT = 9_900_000; // under 10 MB (Edgar): small enough for email

const SLICE = 48 << 20; // a multiple of 3, so the slices' texts join up
const TYPES: Record<string, string> = { webm: 'video/webm', mkv: 'video/x-matroska' }; // the rest play as mp4, .mov included
// Its start, middle and end tell one file from another without reading it all.
async function mark(f: Blob): Promise<string> {
  const some = new Blob([0, f.size / 2 | 0, Math.max(0, f.size - 65536)].map((at) => f.slice(at, at + 65536)));
  return `${f.size}/${String(new Uint8Array(await crypto.subtle.digest('SHA-256', await some.arrayBuffer())))}`;
}
// shortcut: kept until the app closes, so the first Save of a live link after a restart makes them again; store them with the project's own files if that is too slow.
const small = new Map<string, Blob | null>();
async function packVideo({ name, ref }: { name: string; ref: VideoRef }, onProgress: (at: number) => void): Promise<ClientVideo> {
  const file = await videoBlob(ref), id = await mark(file), b64: string[] = [];
  if (!small.has(id)) try { small.set(id, await (await import('./small-video')).smallVideo(file, onProgress)); } catch (e) { console.warn(name, e); } // then the file itself travels
  const web = small.get(id) ?? file;
  for (let at = 0; at < web.size; at += SLICE) b64.push(await base64(web.slice(at, at + SLICE)));
  return { name, type: small.get(id)?.type ?? TYPES[name.split('.').pop()!.toLowerCase()] ?? 'video/mp4', b64 };
}

const asset = async (path: string) => { const r = await fetch(`${import.meta.env.BASE_URL}${path}`); if (!r.ok) throw new Error(`${path}: ${r.status}`); return r; };

// The client's scale is in lux or nits, and in mm, fitted to what is lit now, so it opens right without measuring anything there.
async function litNow(p: Project, blend: boolean): Promise<LitSample[]> {
  const roots = resolveScene(p).surfaces.filter((x) => x.visible && takesLight(x)).map((x) => app.vp.sync.objectFor(x.id)).filter((o) => !!o);
  return thinLit(await litSamples(app.vp.renderer, app.vp.scene, app.actions.litProjectors(), new Set(roots), p.settings.efficiency, 256, blend));
}
function fixedRanges(p: Project, lit: LitSample[], unit: 'lux' | 'nits' = 'lux'): Project['settings'] {
  const s = p.settings, out = { ...s, pixelUnit: 'mm' as const, brightnessUnit: unit, autoRange: false, ranges: { pixels: [0, 6] as [number, number], brightness: (unit === 'lux' ? [0, 1500] : [0, 500]) as [number, number] } };
  const keep = { pixels: s.pixelUnit === 'mm', brightness: s.brightnessUnit === unit }; // a range typed in another unit can't be carried over
  for (const key of ['pixels', 'brightness'] as const) {
    if (keep[key]) out.ranges[key] = s.ranges[key];
    if (s.autoRange === false && keep[key]) continue;
    out.ranges[key] = fitRange(lit.map((x) => ({ v: valueOf(out, key, x), area: x.area }))) ?? out.ranges[key];
  }
  return out;
}

// A picture at most `side` pixels wide or high, as WebP (JPEG where the browser can't write that). Never bigger than it was.
async function smaller(url: string, side: number, quality: number): Promise<string> {
  const im = new Image(); im.src = url;
  try { await im.decode(); } catch { return url; }
  const k = Math.min(1, side / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
  c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
  if (!c.width || !c.height) return url;
  const g = c.getContext('2d')!; g.drawImage(im, 0, 0, c.width, c.height);
  let out = c.toDataURL('image/webp', quality);
  if (!out.startsWith('data:image/webp')) {
    const dots = new Uint32Array(g.getImageData(0, 0, c.width, c.height).data.buffer), clear = dots.some((x) => x >>> 24 < 255);
    out = c.toDataURL(clear ? 'image/png' : 'image/jpeg', quality); // PNG keeps what is see-through
  }
  return out.length < url.length ? out : url;
}
// Good pictures first; coarser ones only when there are so many that they would take more than `room`.
async function shrink(urls: string[], room: number): Promise<string[]> {
  let out = urls;
  for (const [side, quality] of [[2048, 0.82], [1400, 0.7], [1000, 0.6], [700, 0.5]]) {
    out = []; for (const u of urls) out.push(await smaller(u, side, quality));
    if (out.reduce((n, u) => n + u.length, 0) <= room) break;
  }
  return out;
}

export interface ClientPage { html: Blob; open: Blob; pin: boolean; videos: boolean } // html: what the client gets; open: the same without the lock, for the owner's own look
export interface ShareWhat { pin?: string; options?: string[]; hidden?: string[]; live?: ClientData['live']; count?: ClientData['count'] } // options: the design options the client can pick from, first one first; none = the one on stage; hidden: the dimensions left out
interface Taken { name: string; zone?: string; view: OpeningView; project: Project; lit: { blend: LitSample[]; plain: LitSample[] }; report: string; poster: string }

// What the view from the front has to show: the corners of the box round the surfaces, and of one round each projector on show.
function corners(surfaces: Box3, p: Project): Vec3[] {
  if (surfaces.isEmpty()) return [];
  const boxes = [[surfaces.min.toArray(), surfaces.max.toArray()], ...activeProjectors(p).map((q) => [-0.7, 0.7].map((r) => q.position.map((x) => x + r)))]; // 0.7 m: half a big body
  return boxes.flatMap(([a, b]) => [a[0], b[0]].flatMap((x) => [a[1], b[1]].flatMap((y) => [a[2], b[2]].map((z): Vec3 => [x, y, z]))));
}

async function takeEach(options: string[], step: Step): Promise<Taken[]> {
  const { vp } = app, own = app.store.project.value, names = everyOption(own), out: Taken[] = [], only = solo.value;
  await onStage(options.map((id) => inOption(own, id)), async (p) => {
    const view = openingView(p, frontView({ ...vp.orbitView(), mode: p.settings.mode }, corners(vp.sceneBox(), p), vp.halfTan()));
    const lit = { blend: await litNow(p, true), plain: await litNow(p, false) }, poster = out.length ? '' : vp.snapshot(view, 1400, 900, 'lux', undefined, false, false);
    solo.value = null; // like Open report: the figures are for the whole show
    let report: string;
    try { report = await reportHtml(); } finally { solo.value = only; }
    out.push({ ...names.find((o) => o.id === p.activeLayerId)!, project: p, lit, report, poster, view });
    await step(0.05 + 0.65 * out.length / options.length);
  });
  return out;
}

async function makePage({ pin = '', options = [], hidden, live, count }: ShareWhat, step: Step): Promise<ClientPage | null> {
  const { store, vp } = app, p = leaveOut(store.project.value, hidden);
  let ids = options.filter((id) => everyOption(p).some((l) => l.id === id));
  if (options.length && !ids.length) throw new Error('its options are no longer in the project');
  if (!ids.length) ids = [p.activeLayerId];
  await vp.sync.whenDrawn();
  const { projects, videos: refs } = clientOptions(ids.map((id) => inOption(p, id)));
  const videos: ClientVideo[] = [], missing: string[] = [];
  for (const [i, v] of refs.entries()) await packVideo(v, (at) => void step((i + at) / refs.length, 'Making the videos smaller…')).then((x) => videos.push(x), () => missing.push(v.ref.name));
  if (missing.length) { toast(`Can’t make the share preview: pick ${missing.length > 1 ? 'these videos' : 'this video'} again first: ${missing.join(', ')}`, 8000); return null; }
  const page: string = await asset('client-page.json').then((r) => r.json()).catch(() => { throw new Error('The client page is missing from this build'); });

  await step(0.05, MAKING);
  const look = vp.orbitView().look!, only = solo.value, now = store.project.value;
  // the opening picture and the report go without them too
  const taken = await (hidden?.length ? borrow(leaveOut(now, hidden), () => { solo.value = only; return takeEach(ids, step); }) : takeEach(ids, step)), { view } = taken[0];
  const lit = taken.flatMap((x) => (p.settings.blend ? x.lit.blend : x.lit.plain)), ranges = fixedRanges(p, lit), nits = fixedRanges(p, lit, 'nits').ranges.brightness; // one scale for all options, so their colours compare
  const all: Project['assets'] = Object.assign({}, ...projects.map((x) => x.assets)), at = new Map<string, number>(), surfaces = projects.flatMap((x) => x.surfaces);
  const shows = taken.map((x, i) => ({ name: x.name, zone: x.zone, view: x.view, lit: x.lit, report: takePictures(x.report, at).report,
    project: { ...projects[i], assets: {}, settings: { ...ranges, blend: view.look?.blend ?? p.settings.blend, mode: view.mode } } }));

  const bodies = projects.flatMap((x) => x.projectors).flatMap((x) => [x.hardware?.body.mesh, x.hardware?.lens?.mesh]).filter((k) => k !== undefined);
  const files: Record<string, string> = {};
  await Promise.all([...new Set(surfaces.flatMap((s) => (s.person ? personFiles(s.person) : [])))].map(async (path) => {
    files[path] = `data:${path.endsWith('.glb') ? 'model/gltf-binary' : 'image/jpeg'};base64,${await base64(await (await asset(path)).blob())}`;
  }));
  const show: ClientData = { shows, nits, live, count, assets: {}, view, look, pictures: [], solo: only, units: lengthUnit.value, measureColor: measureColor.value, coverageLook: coverageLook.value, backdrop: backdrop.value, gridCell: gridCell.value, gridSize: gridSize.value, ramp: mapRamp.value, date: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }),
    meshes: await packedMeshes(new Set(bodies)), files };
  // What is left of the limit goes to the pictures (half of it at most) and then to the imported models.
  const models = new Set(surfaces.map((s) => s.model?.assetId)), images = Object.entries(all).filter(([id]) => !models.has(id)), reported = [...at.keys()];
  let room = LIMIT - page.length - (await pack(show)).length - videos.reduce((n, v) => n + v.b64.reduce((m, b) => m + b.length, 0), 0);
  const url = (x: Asset) => `data:${x.format};base64,${x.data}`, room1 = Math.max(room, 1e6) * (models.size > 1 || !models.has(undefined) ? 0.5 : 1);
  const [cover, ...small] = await shrink([taken[0].poster, ...reported, ...images.map(([, x]) => url(x))], room1);
  await step(0.8);
  show.pictures = small.slice(0, reported.length);
  images.forEach(([id, x], i) => { const u = small[reported.length + i]; show.assets[id] = { ...x, format: u.slice(5, u.indexOf(';')), data: u.slice(u.indexOf(',') + 1) }; });
  room -= [cover, ...small].reduce((n, u) => n + u.length, 0);
  Object.assign(show.assets, (await packModels({ ...projects[0], surfaces }, Math.max(room, 1e6), all)).assets);
  await step(0.9);
  const open = clientHtml(page, { title: p.name, poster: cover, data: await pack(show), videos });
  return { html: pin ? await lockPage(open, pin) : open, open, pin: !!pin, videos: videos.length > 0 };
}

// One at a time; a second one waits. null: a video is missing, and the person was told.
let last: Promise<unknown> = Promise.resolve();
export function clientPage(what: ShareWhat) {
  const next = last.then(async () => {
    const bar = progress(MAKING, 0);
    try { return await makePage(what, bar.step); } finally { bar.close(); }
  });
  last = next.catch(() => {});
  return next;
}

export const shareFileName = (name: string) => `${name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim() || 'project'}.pjxV.html`;
export async function saveClientFile(made: ClientPage): Promise<boolean> {
  const mb = made.html.size / 1e6, saved = await download(shareFileName(app.store.project.value.name), new Uint8Array(await made.html.arrayBuffer()), 'text/html');
  if (saved) toast(`Share preview ready: ${mb.toFixed(1)} MB. It opens in any computer browser${made.pin ? ' with the PIN' : ''}.${mb <= 10 ? '' : made.videos ? ' Its videos make it bigger than 10 MB: shorter ones help.' : ' It may be too big for email.'}`, 8000);
  return !!saved;
}
