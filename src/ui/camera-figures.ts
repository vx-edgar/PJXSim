// How much of each projector's image the calibration cameras see. Worked out in small steps, so the app stays smooth.
import { app } from './app-parts';
import { createOcclusionTester } from '../analysis/shadowmaps';
import { cameraLens, cameraView, type CameraView, type Spot } from '../model/camera';
import { pixelSizeAt, optics } from '../model/photometry';
import { rayDirection } from '../model/frustum';
import { litProjectors } from '../model/project';
import { resolveScene } from '../model/scene';
import { takesLight } from '../model/structures';
import { scale } from '../core/vec';
import { createSlicer } from '../core/slice';
import type { CalCamera, Project, Projector } from '../model/types';

export interface CameraFigure { projector: Projector; each: Map<string, CameraView>; all: CameraView; }
export interface CameraFigures { cameras: CalCamera[]; rows: CameraFigure[]; }
const NX = 32, NY = 20;

let last: { p: Project; key: number; res: Promise<CameraFigures | undefined> } | undefined;
// undefined: a newer edit made this run pointless, so it stopped.
export function cameraFigures(): Promise<CameraFigures | undefined> {
  const p = app.store.project.value, key = app.vp.sync.modelsLoaded();
  if (last?.p !== p || last.key !== key) last = { p, key, res: compute(p) };
  return last.res;
}

async function compute(p: Project): Promise<CameraFigures | undefined> {
  const r = resolveScene(p), projectors = litProjectors(p), rows: CameraFigure[] = [];
  if (!r.cameras.length) return { cameras: [], rows };
  const rear = new Set(r.surfaces.filter((s) => s.rear).map((s) => s.id)); // a camera sees their image from the far side
  const lit = new Set(r.surfaces.filter((s) => s.visible && takesLight(s)).map((s) => s.id)), slice = createSlicer();
  const blocked = await createOcclusionTester(app.vp.renderer, app.vp.scene, r.cameras.map(cameraLens), 512);
  for (const x of projectors) {
    const spots: Spot[] = [], o = optics(x);
    for (let i = 0; i < NX * NY; i++) {
      const hit = app.vp.sync.probeLight(x, rayDirection(x, ((i % NX) + 0.5) / NX, (Math.floor(i / NX) + 0.5) / NY, o.b, o.f));
      const mm = hit && lit.has(hit.surfaceId ?? '') ? pixelSizeAt(x, hit.point, hit.normal, o) : null;
      if (mm) spots.push({ point: hit!.point, normal: rear.has(hit!.surfaceId ?? '') ? scale(hit!.normal, -1) : hit!.normal, mm });
      if (slice.due()) { await slice.rest(); if (app.store.project.value !== p) return undefined; }
    }
    if (spots.length) rows.push({ projector: x, each: new Map(r.cameras.map((c) => [c.id, cameraView(spots, [c], blocked)])), all: cameraView(spots, r.cameras, blocked) });
  }
  return { cameras: r.cameras, rows };
}
