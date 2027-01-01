// The scene as a share preview shows it: a plain project with only what is on the stage now. No folders, live copies,
// hidden items, zones or design options that were not ticked, so nothing Edgar's client shouldn't see is in the file.
import { assetsOf } from '../model/picture';
import { resolveScene, ancestors, measureOffset, viewLayerOn } from '../model/scene';
import { eyesOf } from '../model/people';
import { videoKey } from '../core/video';
import { closeIn } from '../report/design';
import { clone } from '../store/store';
import type { Asset, Measurement, Project, SavedView, Vec3, VideoRef, ZoneData } from '../model/types';

export type OpeningView = Omit<SavedView, 'id' | 'name'>;

// The view a share preview opens on, and Reset view goes back to: the starred one as it was saved, else from the front.
export function openingView(p: Project, front: OpeningView): OpeningView {
  const v = p.views.find((x) => x.id === p.defaultViewId);
  if (!v) return front;
  const { id: _, name: __, ...rest } = v;
  return rest;
}

// 3D from the front (+Z, a little above the middle) with all the corners in sight, in the look of the view given. half: as in closeIn.
export function frontView(now: OpeningView, corners: Vec3[], half: number): OpeningView {
  if (!corners.length) return now;
  const { seatId: _, ...rest } = now;
  return closeIn({ ...rest, kind: 'persp', target: [0, 0, 0], position: [0, 1.5e5, 1e6], up: [0, 1, 0], zoom: 1 }, corners, half);
}

// The dimensions and guides on show, of the option on stage. The same id can be in several options, so a key names both.
export const linesOf = (p: Project): Measurement[] => {
  const shown = (x: { parentId?: string; visible?: boolean; viewLayerId?: string }) => x.visible !== false && viewLayerOn(p, x) && ancestors(p, x).every((n) => n.visible && viewLayerOn(p, n));
  return p.measurements.filter(shown);
};
export const lineKey = (option: string, id: string) => `${option}~${id}`;
// The project without the lines the person unticked, in every option and zone. One drawn later is in.
export function leaveOut(p: Project, hidden: string[] = []): Project {
  if (!hidden.length) return p;
  const without = <T extends { measurements: Measurement[] }>(x: T, option: string): T => ({ ...x, measurements: x.measurements.filter((m) => !hidden.includes(lineKey(option, m.id))) });
  const all = <T extends ZoneData>(x: T): T => ({ ...without(x, x.activeLayerId), layers: x.layers.map((l) => (l.stage ? { ...l, stage: without(l.stage, l.id) } : l)) });
  return { ...all(p), zones: p.zones?.map((z) => (z.data ? { ...z, data: all(z.data) } : z)) };
}

export const clientProject = (p: Project): Project => build(p).project;
// The videos on show, under the names the client project uses.
export const clientVideos = (p: Project): { name: string; ref: VideoRef }[] => build(p).videos;
type Named = Map<string, { name: string; ref: VideoRef }>;
// Several design options of one project: a video they share goes in once, under one name.
export function clientOptions(ps: Project[]): { projects: Project[]; videos: { name: string; ref: VideoRef }[] } {
  const videos: Named = new Map();
  return { projects: ps.map((p) => build(p, videos).project), videos: [...videos.values()] };
}

function build(p: Project, videos: Named = new Map()): { project: Project; videos: { name: string; ref: VideoRef }[] } {
  const r = clone(resolveScene(p));
  // no path from this computer in the file; two different files of one name get different names
  const named = (ref: VideoRef): VideoRef => {
    let v = videos.get(videoKey(ref));
    if (!v) {
      let name = ref.name;
      for (let n = 2; [...videos.values()].some((x) => x.name === name); n++) name = `${n}-${ref.name}`;
      videos.set(videoKey(ref), v = { name, ref });
    }
    return { name: v.name };
  };

  const projectors = r.projectors.map(({ parentId: _, viewLayerId: __, aimLock: ___, focus: ____, ...x }) => {
    const o = x.patternOptions;
    if (o) { o.video = x.pattern === 'video' && o.video && !o.video.ndi ? named(o.video) : null; if (x.pattern !== 'image') o.imageAssetId = null; }
    return x;
  });
  const content = projectors.some((x) => x.pattern === 'surface'); // content shows only in the light of such a projector
  const surfaces = r.surfaces.filter((s) => s.visible).map(({ parentId: _, viewLayerId: __, holes: ___, ...s }) => { // holes: cut again from the doors
    delete s.planFrom; // what was cropped off stays here
    if (s.planOff) delete s.plan;
    if (!content) { delete s.video; delete s.image; }
    if (s.video?.ndi) delete s.video; // a live picture stays on this network
    if (s.video) { s.video = named(s.video); delete s.image; }
    return s;
  });
  const measurements = linesOf(p).map((m) => {
    const { parentId: _, viewLayerId: __, aAt: ___, bAt: ____, cAt: _____, ...x } = clone(m);
    return m.offset ? { ...x, offset: measureOffset(p, m) } : x; // tied to nothing now, so the offset is in the world
  });
  const loose = <T extends { parentId?: string; viewLayerId?: string }>({ parentId: _, viewLayerId: __, ...x }: T) => x;

  const used = new Set([p.logoAssetId, ...surfaces.flatMap(assetsOf), ...projectors.map((x) => x.patternOptions?.imageAssetId)]);
  const { report: _, activeViewLayerId: __, shares: ___, zones: ____, activeZoneId: _____, ...rest } = p;
  return { videos: [...videos.values()], project: {
    ...rest, settings: clone(p.settings), layers: p.layers.filter((l) => l.id === p.activeLayerId), viewLayers: [], nodes: [], effectors: [], instances: [], sprinkles: {},
    surfaces, projectors, measurements, seats: r.seats.map(loose), cameras: r.cameras.map(loose), views: p.views.map((v) => fromSeat(p, clone(v))),
    assets: Object.fromEntries(Object.entries(p.assets).filter(([id]) => used.has(id))) as Record<string, Asset>,
  } };
}

// A seat view becomes a 3D camera at the same eyes, so the client can look round from there.
function fromSeat(p: Project, v: SavedView): SavedView {
  if (v.kind !== 'seat') return v;
  const { seatId, ...rest } = v, person = !p.seats.some((s) => s.id === seatId);
  const eye = (seatId && eyesOf(p, seatId)?.eye) || v.position, dir = v.target.map((t, i) => t - v.position[i]);
  const k = 1 / (Math.hypot(...dir) || 1), out = person ? 0.3 : 0; // a person's own figure is drawn: stand just in front of the face
  const at = (d: number) => eye.map((e, i) => e + dir[i] * k * d) as Vec3;
  return { ...rest, kind: 'persp', position: at(out), target: at(out + 1), zoom: 1 };
}
