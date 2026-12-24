// Share preview: the stage as it is now, in one HTML page a client opens in a browser without PJX Sim (built from src/viewer/).
import { app } from '../ui/app-parts';
import { litSamples, type LitSample } from '../analysis/lit-samples';
import { valueOf } from '../ui/Legend';
import { reportHtml } from '../report/report';
import { fitRange } from '../analysis/stats';
import { solo, measureColor, coverageLook } from '../core/view-prefs';
import { lengthUnit } from '../core/length';
import { download, toast } from '../core/platform';
import { videoBlob } from '../core/video';
import { packedMeshes } from '../library/meshes';
import { personFiles } from '../scene/people';
import { resolveScene } from '../model/scene';
import { takesLight } from '../model/structures';
import type { Asset, Project, VideoRef } from '../model/types';
import { clientProject, clientVideos, openingView } from './client-project';
import { base64, clientHtml, pack, takePictures, thinLit, type ClientData, type ClientVideo } from './payload';
import { packModels } from './pack-model';

const LIMIT = 9_900_000; // under 10 MB (Edgar): small enough for email

const SLICE = 48 << 20; // a multiple of 3, so the slices' texts join up
const TYPES: Record<string, string> = { webm: 'video/webm', mkv: 'video/x-matroska' }; // the rest play as mp4, .mov included
async function packVideo({ name, ref }: { name: string; ref: VideoRef }): Promise<ClientVideo> {
  const file = await videoBlob(ref), b64: string[] = [];
  for (let at = 0; at < file.size; at += SLICE) b64.push(await base64(file.slice(at, at + SLICE)));
  return { name, type: TYPES[name.split('.').pop()!.toLowerCase()] ?? 'video/mp4', b64 };
}

const asset = async (path: string) => { const r = await fetch(`${import.meta.env.BASE_URL}${path}`); if (!r.ok) throw new Error(`${path}: ${r.status}`); return r; };

// The client's scale is in lux and mm, fitted to what is lit now, so it opens right without measuring anything there.
async function litNow(p: Project, blend: boolean): Promise<LitSample[]> {
  const roots = resolveScene(p).surfaces.filter((x) => x.visible && takesLight(x)).map((x) => app.vp.sync.objectFor(x.id)).filter((o) => !!o);
  return thinLit(await litSamples(app.vp.renderer, app.vp.scene, app.actions.litProjectors(), new Set(roots), p.settings.efficiency, 256, blend));
}
function fixedRanges(p: Project, lit: LitSample[]): Project['settings'] {
  const s = p.settings, out = { ...s, pixelUnit: 'mm' as const, brightnessUnit: 'lux' as const, autoRange: false, ranges: { pixels: [0, 6] as [number, number], brightness: [0, 1500] as [number, number] } };
  const keep = { pixels: s.pixelUnit === 'mm', brightness: s.brightnessUnit === 'lux' }; // a range typed in another unit can't be carried over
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

let busy = false;
export async function saveClientFile(): Promise<void> {
  if (busy) return;
  busy = true;
  const close = toast('Making the share preview…', 0);
  try {
    const { store, vp } = app, p = store.project.value;
    await vp.sync.whenLoaded();
    const videos: ClientVideo[] = [], missing: string[] = [];
    for (const v of clientVideos(p)) await packVideo(v).then((x) => videos.push(x), () => missing.push(v.ref.name));
    if (missing.length) { toast(`Can’t make the share preview: pick ${missing.length > 1 ? 'these videos' : 'this video'} again first: ${missing.join(', ')}`, 8000); return; }
    const page: string = await asset('client-page.json').then((r) => r.json()).catch(() => { throw new Error('The client page is missing from this build'); });

    const project = clientProject(p), look = vp.orbitView().look!;
    const view = openingView(project, { ...vp.orbitView(), mode: p.settings.mode });
    const lit = { blend: await litNow(p, true), plain: await litNow(p, false) };
    project.settings = { ...fixedRanges(p, p.settings.blend ? lit.blend : lit.plain), blend: view.look?.blend ?? p.settings.blend, mode: view.mode };
    const poster = vp.snapshot(view, 1400, 900, 'lux'), only = solo.value;
    let report: string;
    solo.value = null; // like Open report: the figures are for the whole show
    try { report = await reportHtml(); } finally { solo.value = only; }

    const bodies = project.projectors.flatMap((x) => [x.hardware?.body.mesh, x.hardware?.lens?.mesh]).filter((k) => k !== undefined);
    const files: Record<string, string> = {};
    await Promise.all([...new Set(project.surfaces.flatMap((s) => (s.person ? personFiles(s.person) : [])))].map(async (path) => {
      files[path] = `data:${path.endsWith('.glb') ? 'model/gltf-binary' : 'image/jpeg'};base64,${await base64(await (await asset(path)).blob())}`;
    }));
    const show: ClientData = { project, view, look, lit, report: '', pictures: [], solo: only, units: lengthUnit.value, measureColor: measureColor.value, coverageLook: coverageLook.value, date: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }),
      meshes: packedMeshes(new Set(bodies)), files };
    // What is left of the limit goes to the pictures (half of it at most) and then to the imported models.
    const models = new Set(project.surfaces.map((s) => s.model?.assetId)), images = Object.entries(project.assets).filter(([id]) => !models.has(id)), all = project.assets;
    const taken = takePictures(report);
    project.assets = {}; show.report = taken.report;
    let room = LIMIT - page.length - (await pack(show)).length - videos.reduce((n, v) => n + v.b64.reduce((m, b) => m + b.length, 0), 0);
    const url = (x: Asset) => `data:${x.format};base64,${x.data}`, room1 = Math.max(room, 1e6) * (models.size > 1 || !models.has(undefined) ? 0.5 : 1);
    const [cover, ...small] = await shrink([poster, ...taken.pictures, ...images.map(([, x]) => url(x))], room1);
    show.pictures = small.slice(0, taken.pictures.length);
    images.forEach(([id, x], i) => { const u = small[taken.pictures.length + i]; project.assets[id] = { ...x, format: u.slice(5, u.indexOf(';')), data: u.slice(u.indexOf(',') + 1) }; });
    room -= [cover, ...small].reduce((n, u) => n + u.length, 0);
    const packed = await packModels(project, Math.max(room, 1e6), all);
    Object.assign(project.assets, packed.assets);
    const html = clientHtml(page, { title: p.name, poster: cover, data: await pack(show), videos }), mb = html.size / 1e6;
    const saved = await download(`${p.name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim() || 'project'}.pjxV.html`, new Uint8Array(await html.arrayBuffer()), 'text/html');
    if (saved) toast(`Share preview ready: ${mb.toFixed(1)} MB. It opens in any computer browser.${mb <= 10 ? '' : videos.length ? ' Its videos make it bigger than 10 MB: shorter or smaller ones help.' : ' It may be too big for email.'}`, 8000);
  } catch (e) { toast(`Could not make the share preview: ${(e as Error).message ?? e}`, 8000); } finally { close(); busy = false; }
}
