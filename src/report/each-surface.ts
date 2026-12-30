// The figures of every surface by itself, for the Surfaces page of the Technical report. Loaded with the report.
import { app } from '../ui/app-parts';
import { blocking, figures, litSize, samplesFor } from '../ui/StatsPanel';
import { surfaceStatsSliced, type SurfaceStats } from '../analysis/stats';
import { litSamples, type LitSample } from '../analysis/lit-samples';

// How long the report's table takes for so many surfaces, in words. Until this device has done some (the page's picture does the first 40): as measured in a slow browser. Half as much again for laying it out.
let pace = 45; // ms for one
export const surfacesTime = (n: number) => { const s = (n * pace * 1.5) / 1000; return s < 5 ? 'a few seconds' : s < 55 ? `about ${Math.ceil(s / 5) * 5} seconds` : s < 90 ? 'about a minute' : `about ${Math.round(s / 60)} minutes`; };

// For the report's table: the figures of each of these surfaces by itself, as computeStats([id]) gives them. The light is drawn once for all of them:
// a model in 250 parts kept a report waiting for minutes when every part had it drawn again. `step` comes after each surface.
export async function eachSurface(ids: string[], step: () => Promise<unknown>): Promise<Map<string, SurfaceStats>> {
  const s = app.store.project.value.settings, projectors = app.actions.litProjectors(), out = new Map<string, SurfaceStats>();
  // shortcut: past 2,000 surfaces a number no longer fits where a browser draws in half floats (some iPads); draw them in lots then
  const roots = new Map(ids.flatMap((id) => { const o = app.vp.sync.objectFor(id); return o ? [[o, id] as const] : []; })), names = [...roots.values()], lit = new Map(names.map((id) => [id, [] as LitSample[]]));
  const [occluded, hidden] = await blocking(projectors);
  for (const x of await litSamples(app.vp.renderer, app.vp.scene, projectors, new Set(roots.keys()), s.efficiency, litSize(projectors.length), !!s.blend, undefined, false, undefined, true)) lit.get(names[x.of!])?.push(x);
  let ms = 0;
  for (const id of names) {
    const from = performance.now(), shares = await surfaceStatsSliced(() => false, await samplesFor([id], false), projectors, occluded, s.efficiency, !!s.blend, hidden, true);
    out.set(id, figures(shares!, lit.get(id)!)); ms += performance.now() - from; await step();
  }
  if (names.length) pace = ms / names.length;
  return out;
}
