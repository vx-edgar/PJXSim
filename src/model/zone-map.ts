// The map of a project (ui/ZoneMap.tsx): its zones, their options and what each holds, and where each one is drawn.
import type { Project, Surface, Vec3 } from './types';
import { inOption } from './options';
import { resolveScene } from './scene';
import { isStructure } from './structures';
import { countUnits } from './stack';
import { rayDirection, cornersAt } from './frustum';
import { basis } from './projector';
import { folded } from './fold';
import { dot } from '../core/vec';

export interface MapOption { id: string; name: string; open: boolean; stage: Project; y: number }
export interface MapZone { id?: string; name?: string; open: boolean; y: number; options: MapOption[] } // no id: a project without zones
export const CARD = 92, GAP = 12, ZONE_GAP = 26, EDGE = 20;

// Every option under its zone, one below the other; y: the middle of its box.
export function mapOf(p: Project): { zones: MapZone[]; height: number } {
  let y = EDGE;
  const zones = (p.zones ?? [undefined]).map((z): MapZone => {
    const open = !z || z.id === p.activeZoneId, { layers, activeLayerId } = z?.data ?? p, top = y;
    const options = layers.map(({ id, name }) => { const at = y + CARD / 2; y += CARD + GAP; return { id, name, open: open && id === activeLayerId, stage: inOption(p, id), y: at }; });
    const mid = (top + y - GAP) / 2;
    y += ZONE_GAP - GAP;
    return { id: z?.id, name: z?.name, open, y: mid, options };
  });
  return { zones, height: y - ZONE_GAP + EDGE };
}

// What an option holds, live copies and the units of a stack counted; what is hidden or switched off is not.
export function holds(p: Project): string[] {
  const { surfaces, projectors, seats, cameras } = resolveScene(p), on = surfaces.filter((s) => s.visible);
  const of = (test: (s: Surface) => boolean) => on.filter(test).length, person = (s: Surface) => s.kind === 'person', model = (s: Surface) => s.kind === 'model', frame = (s: Surface) => isStructure(s.kind);
  const list: [number, string, string][] = [[countUnits(projectors), 'projector', 'projectors'], [of((s) => !person(s) && !model(s) && !frame(s)), 'surface', 'surfaces'], [of(model), 'model', 'models'], [of(frame), 'structure', 'structures'],
    [of(person), 'person', 'people'], [seats.length, 'seat', 'seats'], [cameras.length, 'camera', 'cameras'], [p.measurements.length, 'measurement', 'measurements']];
  return list.filter(([n]) => n).map(([n, one, many]) => `${n} ${n === 1 ? one : many}`);
}

// ---- the small plan: the stage from above, points as [x, z] ----
export type Flat = [number, number];
// The outline round some points.
export function hull(pts: Flat[]): Flat[] {
  const s = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (l: Flat[]) => {
    const out: Flat[] = [];
    for (const q of l) { while (out.length > 1 && turn(out[out.length - 2], out[out.length - 1], q) <= 0) out.pop(); out.push(q); }
    return out.slice(0, -1);
  };
  return s.length < 3 ? s : [...half(s), ...half(s.reverse())];
}
const turn = (a: Flat, b: Flat, c: Flat) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);

// How far along a ray the first outline is, from above; null when it meets none.
export function reach([x, , z]: Vec3, [dx, , dz]: Vec3, walls: Flat[][]): number | null {
  let best = Infinity;
  for (const w of walls) w.forEach(([ax, az], i) => {
    const [bx, bz] = w[(i + 1) % w.length], ex = bx - ax, ez = bz - az, den = dx * ez - dz * ex;
    if (Math.abs(den) < 1e-9) return;
    const t = ((ax - x) * ez - (az - z) * ex) / den, u = ((ax - x) * dz - (az - z) * dx) / den;
    if (t > 0.05 && u >= 0 && u <= 1) best = Math.min(best, t);
  });
  return best < Infinity ? best : null;
}
// Each beam as an outline from the lens to where its middle meets a wall or the floor.
// shortcut: heights are not looked at, so a beam over a low wall stops at it; ray cast each option's scene if that ever misleads.
export const beams = (p: Project, walls: Flat[][]) => resolveScene(p).projectors.map((real) => {
  const x = folded(real), d = rayDirection(x), down = d[1] < -1e-6 && x.position[1] > 0 ? x.position[1] / -d[1] : null, wall = reach(x.position, d, walls);
  const t = Math.min(wall ?? Infinity, down ?? Infinity), far = cornersAt(x, (t < Infinity ? t : 8) * dot(d, basis(x).forward));
  const at: Flat = [real.position[0], real.position[2]];
  return { id: real.id, color: real.color, at, beam: hull([at, ...far.map((c): Flat => [c[0], c[2]])]) };
});
