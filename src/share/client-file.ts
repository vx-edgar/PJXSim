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
import type { Project, VideoRef } from '../model/types';
import { clientProject, clientVideos, openingView } from './client-project';
import { base64, clientHtml, pack, thinLit, type ClientVideo } from './payload';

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
    const data = await pack({ project, view, look, lit, report, solo: only, units: lengthUnit.value, measureColor: measureColor.value, coverageLook: coverageLook.value, date: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }),
      meshes: packedMeshes(new Set(bodies)), files });
    const html = clientHtml(page, { title: p.name, poster, data, videos }), mb = html.size / 1e6;
    const saved = await download(`${p.name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim() || 'project'}.pjxV.html`, new Uint8Array(await html.arrayBuffer()), 'text/html');
    if (saved) toast(`Share preview ready: ${mb.toFixed(1)} MB. It opens in any computer browser.${mb > 25 ? ' It may be too big for email: send it with a file-transfer link.' : ''}`, 8000);
  } catch (e) { toast(`Could not make the share preview: ${(e as Error).message ?? e}`, 8000); } finally { close(); busy = false; }
}
