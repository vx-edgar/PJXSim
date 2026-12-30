// Coverage, blend, shadow, brightness and pixel size for the selected surfaces (or all of them).
import { useEffect, useState } from 'preact/hooks';
import * as THREE from 'three';
import { app, fmt } from './app-parts';
import { IconChevron } from './icons';
import { sampleSurface, sharpSpan, surfaceStats, surfaceStatsSliced, type Sample, type SurfaceStats } from '../analysis/stats';
import { blendWeight, contrastRatio, luxAt, nitsFromLux, seenGain, towards } from '../model/photometry';
import { shineOf } from '../library/data/shine';
import { resolveScene } from '../model/scene';
import { rayDirection } from '../model/frustum';
import { beamStart } from '../model/fold';
import { add, scale } from '../core/vec';
import type { Projector, Vec3 } from '../model/types';
import { held, solo } from '../core/view-prefs';
import { takesLight } from '../model/structures';
import { createSlicer } from '../core/slice';
import { createOcclusionTester } from '../analysis/shadowmaps';
import { litSamples, type LitSample } from '../analysis/lit-samples';
import { averageInView } from '../analysis/view-light';

// Samples depend only on the mesh and where it stands, so they are kept until either changes
// (moving a projector, the usual edit, then costs no resampling). About 60k samples in all, shared between the meshes.
const sampleCache = new WeakMap<THREE.Mesh, { key: string; samples: Sample[] }>();
async function samplesFor(ids: string[], keep = true): Promise<Sample[]> {
  const meshes: { m: THREE.Mesh; id: string }[] = [];
  for (const id of ids) {
    const root = app.vp.sync.objectFor(id);
    root?.updateMatrixWorld(true);
    root?.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.visible && !m.userData.structure) meshes.push({ m, id }); });
  }
  const max = Math.max(20, Math.round(60000 / meshes.length)), slice = createSlicer(), out: Sample[][] = [];
  for (const { m, id } of meshes) {
    if (slice.due()) await slice.rest();
    const key = `${m.geometry.uuid}:${max}:${m.matrixWorld.elements.join(',')}`;
    let c = sampleCache.get(m);
    if (c?.key !== key) { c = { key, samples: sampleSurface(m.geometry, m.matrixWorld, 0.1, max).map((s) => { s.surface = id; return s; }) }; if (keep) sampleCache.set(m, c); }
    out.push(c.samples);
  }
  return out.flat();
}

// Same project and same surfaces: the answer can't have changed (a click that only selects a projector costs nothing).
// The panel's and legend's answer (no ids) and the report's (ids) are kept apart, so neither ends the other's run.
const last: Partial<Record<'live' | 'asked', { p: unknown; ids: string; res: ReturnType<typeof compute> }>> = {};
export function computeStats(ids?: string[]) {
  const p = app.store.project.value, sel = new Set(app.store.selection.value);
  const chosen = ids ?? (resolveScene(p).surfaces.some((s) => s.visible && sel.has(s.id)) ? [...sel].sort() : ['*']);
  const key = chosen.join() + '|' + app.vp.sync.modelsLoaded() + '|' + solo.value; // a model that finished loading changes the answer too
  const slot = ids ? 'asked' : 'live';
  let run = last[slot];
  if (run?.p !== p || run.ids !== key) {
    const mine = last[slot] = run = { p, ids: key } as NonNullable<typeof run>;
    run.res = compute(ids, ids ? undefined : () => last.live !== mine || app.store.project.value !== p);
  }
  return run.res;
}

// For the report: gives the average lux and nits on the lit surfaces a picture shows, from its camera (vp.shotCamera); null where none is seen. through: as an X-ray picture shows them. counts: only the points it says yes to.
export async function lightMeter(ids: string[]): Promise<(camera: THREE.Camera, through?: boolean, counts?: (x: { point: Vec3; normal: Vec3 }) => boolean) => ReturnType<typeof averageInView>> {
  const s = app.store.project.value.settings, roots = new Set(ids.map((id) => app.vp.sync.objectFor(id)).filter((o): o is THREE.Object3D => !!o));
  const list = app.actions.litProjectors(), lit = await litSamples(app.vp.renderer, app.vp.scene, list, roots, s.efficiency, 128, !!s.blend, undefined, true);
  const surfaces = resolveScene(app.store.project.value).surfaces, shines = new Map(surfaces.map((x) => [x.id, { shine: shineOf(x), rear: x.rear }]));
  return (camera, through, counts) => averageInView(camera, counts ? lit.filter((x) => counts({ point: x.point!, normal: x.normal! })) : lit, (o, d) => app.vp.probe(o, d, true), new Set(surfaces.filter((s) => s.rear).map((s) => s.id)), undefined, through, camera.userData.eyesOf && ((id, x) => { // a seat's picture shows the shine: its figure too
    const { shine, rear } = shines.get(id ?? '') ?? {};
    if (!shine) return null;
    let light = 0, seen = 0;
    for (const i of x.by!) {
      const p = list[i], l = luxAt(p, x.point!, rear ? towards(p, x.point!, x.normal!) : x.normal!, s.efficiency) * (s.blend ? blendWeight(p, x.point!) : 1);
      light += l; seen += l * seenGain(shine, p.position, x.point!, x.normal!, camera.position.toArray() as Vec3, rear);
    }
    return light ? nitsFromLux(x.lux, seen / light) : null;
  }));
}

// Is a shadowed point shut off from a projector's light altogether (inside a building), not just behind something in the beam?
// It is when a surface stands between it and every one of 18 places in that beam.
function shutOff() {
  const places = new Map<Projector, Vec3[]>(), probe = app.vp.probe, between = app.vp.sync.between(), at = [0.1, 0.5, 0.9];
  return (p: Projector, point: Vec3) => {
    if (!places.has(p)) places.set(p, at.flatMap((u) => at.flatMap((v) => {
      const dir = rayDirection(p, u, v), { from } = beamStart(p, dir), far = probe(from, dir)?.distance ?? 20;
      return [0.5, 0.9].map((k) => add(from, scale(dir, k * far)));
    })));
    const all = places.get(p)!, sees = all.findIndex((q) => !between(q, point, 0.02));
    if (sees > 0) all.unshift(...all.splice(sees, 1)); // the next point asked about is near this one: most likely seen from the same place
    return sees < 0;
  };
}

// What stands in the light, for the report: the same for every surface it asks about, so worked out once for a project as it stands.
let blocks: { p: unknown; key: string; res: Promise<[Awaited<ReturnType<typeof createOcclusionTester>>, ReturnType<typeof shutOff>]> } | undefined;
function blocking(projectors: Projector[]) {
  const p = app.store.project.value, key = app.vp.sync.modelsLoaded() + '|' + solo.value;
  if (blocks?.p !== p || blocks.key !== key) blocks = { p, key, res: createOcclusionTester(app.vp.renderer, app.vp.scene, projectors).then((x) => [x, shutOff()]) };
  blocks.res.catch(() => { blocks = undefined; }); // tried again next time
  return blocks.res;
}

// For the report's pages by face: every lit point with the projectors that light it, and the shares lit, in blend and in shadow of any set of points on the stage.
export async function faceLight(ids: string[]) {
  const s = app.store.project.value.settings, projectors = app.actions.litProjectors(), roots = new Set(ids.map((id) => app.vp.sync.objectFor(id)).filter((o): o is THREE.Object3D => !!o));
  const hits = await litSamples(app.vp.renderer, app.vp.scene, projectors, roots, s.efficiency, 128, !!s.blend, undefined, true);
  const [occluded, hidden] = await blocking(projectors);
  return { projectors, hits, occluded, samples: await samplesFor(ids), shares: (samples: Sample[]) => surfaceStats(samples, projectors, occluded, s.efficiency, !!s.blend, hidden) };
}

// null: nothing to measure; undefined: a newer edit made this run pointless, so it stopped.
async function compute(ids?: string[], stale: () => boolean = () => false): Promise<{ stats: SurfaceStats; scope: string } | null | undefined> {
  const p = app.store.project.value;
  const sel = new Set(app.store.selection.value);
  const surfaces = resolveScene(p).surfaces.filter((s) => s.visible && takesLight(s)); // not truss, scaffold or surfaces set to take no light
  const targets = new Set(surfaces.map((s) => s.id));
  const chosen = (ids ?? (surfaces.some((s) => sel.has(s.id)) ? surfaces.filter((s) => sel.has(s.id)) : surfaces).map((s) => s.id)).filter((id) => targets.has(id));
  if (!chosen.length) return null;
  const projectors = app.actions.litProjectors();
  // the panel's own run draws one lens at a time and waits while something is being dragged; the report's draws them all at once
  const pause = ids ? undefined : async () => { do await new Promise((r) => setTimeout(r, held.value ? 100 : 0)); while (held.value && !stale()); };
  const [occluded, hidden] = ids ? await blocking(projectors) : [await createOcclusionTester(app.vp.renderer, app.vp.scene, projectors, 256, pause), shutOff()] as const;
  if (stale()) return undefined;
  const shares = await surfaceStatsSliced(stale, await samplesFor(chosen), projectors, occluded, p.settings.efficiency, !!p.settings.blend, hidden, true);
  if (!shares) return undefined;
  // lux, pixel size and the legend's shares from what each lens actually lights (see lit-samples.ts)
  const roots = new Set(chosen.map((id) => app.vp.sync.objectFor(id)).filter((o): o is THREE.Object3D => !!o));
  const lit = await litSamples(app.vp.renderer, app.vp.scene, projectors, roots, p.settings.efficiency, litSize(projectors.length), !!p.settings.blend, stale, false, pause);
  if (stale()) return undefined;
  const scope = chosen.length === surfaces.length ? 'All visible surfaces' : chosen.length === 1 ? surfaces.find((s) => s.id === chosen[0])!.name : `${chosen.length} surfaces`;
  return { stats: figures(shares, lit), scope };
}

// Points each way for one lens. About 65,000 for all lenses together: each point is checked against every lens, so with 256 x 256 for each the work grew with their number squared.
const litSize = (lenses: number) => Math.max(32, Math.round(256 / Math.sqrt(lenses)));
function figures(shares: Omit<SurfaceStats, 'nits'>, lit: LitSample[]): SurfaceStats {
  const area = lit.reduce((a, x) => a + x.area, 0), span = (of: (x: LitSample) => number) => area
    ? { min: lit.reduce((a, x) => Math.min(a, of(x)), Infinity), avg: lit.reduce((a, x) => a + of(x) * x.area, 0) / area, max: lit.reduce((a, x) => Math.max(a, of(x)), 0) }
    : { min: 0, avg: 0, max: 0 };
  return { ...shares, lit, lux: span((x) => x.lux), nits: span((x) => nitsFromLux(x.lux, x.gain)), pixelMm: span((x) => x.pix), stretch: span((x) => x.stretch ?? 1) };
}

// For the report's table: the figures of each of these surfaces by itself, as computeStats([id]) gives them. The light is drawn once for all of them:
// a model in 250 parts kept a report waiting for minutes when every part had it drawn again. `step` comes after each surface.
export async function eachSurface(ids: string[], step: () => Promise<unknown>): Promise<Map<string, SurfaceStats>> {
  const s = app.store.project.value.settings, projectors = app.actions.litProjectors(), out = new Map<string, SurfaceStats>();
  // shortcut: past 2,000 surfaces a number no longer fits where a browser draws in half floats (some iPads); draw them in lots then
  const roots = new Map(ids.flatMap((id) => { const o = app.vp.sync.objectFor(id); return o ? [[o, id] as const] : []; })), names = [...roots.values()], lit = new Map(names.map((id) => [id, [] as LitSample[]]));
  const [occluded, hidden] = await blocking(projectors);
  for (const x of await litSamples(app.vp.renderer, app.vp.scene, projectors, new Set(roots.keys()), s.efficiency, litSize(projectors.length), !!s.blend, undefined, false, undefined, true)) lit.get(names[x.of!])?.push(x);
  for (const id of names) {
    const shares = await surfaceStatsSliced(() => false, await samplesFor([id], false), projectors, occluded, s.efficiency, !!s.blend, hidden, true);
    out.set(id, figures(shares!, lit.get(id)!)); await step();
  }
  return out;
}

export function StatsPanel() {
  const { store } = app;
  const p = store.project.value, sel = store.selection.value;
  const [res, setRes] = useState<Awaited<ReturnType<typeof computeStats>> | undefined>(undefined), [busy, setBusy] = useState(false), [more, setMore] = useState(false);
  useEffect(() => {
    if (held.value) return;
    let live = true; // a later edit wins over a slow earlier answer
    const t = setTimeout(() => { setBusy(true); void computeStats().then((r) => { if (live && r !== undefined) { setRes(r); setBusy(false); } }); }, 300); // let drags settle first
    return () => { live = false; clearTimeout(t); };
  }, [p, sel, solo.value, held.value]);
  const nits = p.settings.brightnessUnit === 'nits';
  const A = p.settings.ambient ?? 0;
  if (!res) return <section class="panel stats" aria-label="Surface stats"><h3>Surface stats</h3><p class="empty">{p.surfaces.length && (busy || res === undefined) ? 'Working out the numbers…' : 'Add a surface to see how much of it is lit.'}</p></section>;
  const { stats: s, scope } = res, sharp = sharpSpan(s.lit), b = nits ? s.nits : s.lux; // projector light only, as the map shows it
  const c = (v: number) => `${contrastRatio(v, A).toFixed(1)}:1`;
  return (
    <section class={`panel stats${more ? ' more' : ''}`} aria-label="Surface stats">
      <h3>Surface stats <span class="muted small">{scope}</span>{busy && <span class="muted small updating"> · updating…</span>}
        <button class="btn icon ghost stats-more" data-help="stats.more" aria-label="All figures" aria-expanded={more} onClick={() => setMore(!more)}><IconChevron size={14} /></button></h3>{/* the arrow and the average are for Modern (modern.css) */}
      <div class="meters">
        <Meter label="Lit" pct={s.coveredPct} />
        <Meter label="Blend" pct={s.blendPct} help="stats.blend" />
        {s.blendPct > 0 && <p class="muted small" data-help="stats.blend">{p.settings.blend ? 'Lit by two or more projectors; Blend is on, so the overlap is as bright as the rest.' : 'Lit by two or more projectors, so brighter there. Turn on Blend to see it blended.'}</p>}
        <Meter label="In shadow" pct={s.shadowPct} tone="bad" />
        <div class="meter avg"><span class="meter-label">avg, estimate</span><span class="meter-value">{fmt(b.avg, 0)} {nits ? 'nits' : 'lx'}</span></div>
      </div>
      <table class="mma">
        <thead><tr><th /><th>min</th><th>avg</th><th>max</th></tr></thead>
        <tbody>
          <tr><th>{nits ? 'Nits' : 'Lux'} <span class="est">estimate</span></th><td>{fmt(b.min, 0)}</td><td>{fmt(b.avg, 0)}</td><td>{fmt(b.max, 0)}</td></tr>
          {A > 0 && <tr data-help="stats.contrast"><th>Contrast</th><td>{c(s.lux.min)}</td><td>{c(s.lux.avg)}</td><td>{c(s.lux.max)}</td></tr>}
          <tr><th>Pixel mm</th><td>{fmt(s.pixelMm.min, 1)}</td><td>{fmt(s.pixelMm.avg, 1)}</td><td>{fmt(s.pixelMm.max, 1)}</td></tr>
          <tr><th>Pixel stretch</th><td>{fmt(s.stretch.min, 1)}</td><td>{fmt(s.stretch.avg, 1)}</td><td>{fmt(s.stretch.max, 1)}</td></tr>
          {sharp && <tr data-help="stats.sharp"><th>Sharpness % <span class="est">est.</span></th><td>{fmt(100 * sharp.min, 0)}</td><td>{fmt(100 * sharp.avg, 0)}</td><td>{fmt(100 * sharp.max, 0)}</td></tr>}
        </tbody>
      </table>
    </section>
  );
}

const Meter = ({ label, pct, tone, help }: { label: string; pct: number; tone?: 'bad'; help?: string }) => (
  <div class={`meter ${tone ?? ''}`} data-help={help}>
    <span class="meter-label">{label}</span><span class="meter-value">{pct.toFixed(0)}%</span>
    <span class="meter-track"><span style={{ width: `${Math.min(100, pct)}%` }} /></span>
  </div>
);
