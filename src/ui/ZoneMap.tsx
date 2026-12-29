// The project map: a row for each zone, with its options side by side, each a plan of its stage. A click opens one.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { app, overlay, reportOpen } from './app-parts';
import { IconReport } from './icons';
import { rem } from '../core/view-prefs';
import { resolveScene } from '../model/scene';
import { isStructure } from '../model/structures';
import { beams, holds, mapOf, type Flat, type MapOption, type MapZone } from '../model/zone-map';
import type { Project } from '../model/types';
import { footprints } from '../scene/footprint';

const W = 272, H = 136; // px: a plan
const TILE = 272, GAP = 16, SIDE = 94; // px, as in style.css; SIDE: the room left and right of the tiles
const path = (l: Flat[]) => `M${l.map((q) => q.map((v) => v.toFixed(1)).join(' ')).join('L')}`;

type Stage = Awaited<ReturnType<typeof seen>>;
let turn: Promise<unknown> = Promise.resolve(); // one stage after the other, so that models are read one at a time
const read = (stage: Project) => { const job = turn.then(() => seen(stage)); turn = job.catch(() => {}); return job; };
async function seen(stage: Project) {
  const { list, missing } = await footprints(stage, resolveScene(stage).surfaces.filter((s) => s.visible), app.vp.sync.modelOf);
  const flat = (k: string) => k === 'floor', walls = list.filter((x) => !flat(x.surface.kind) && !isStructure(x.surface.kind) && x.surface.kind !== 'door').map((x) => x.line);
  const lit = beams(stage, walls), pts = [...walls.flat(), ...lit.flatMap((b) => b.beam)];
  return { missing, lit, pts: pts.length ? pts : list.flatMap((x) => x.line), // a big floor does not make the rest small
    shapes: list.filter((s) => !walls.length || !flat(s.surface.kind)).map((s) => ({ cls: flat(s.surface.kind) ? 'ground' : 'wall', line: s.line })) };
}
// All options of a zone in one frame, so that what differs between them is the only thing that differs in their plans.
function frame(stages: Stage[]) {
  const all = stages.flatMap((s) => s.pts);
  const span = (i: 0 | 1) => { let lo = Infinity, hi = -Infinity; for (const q of all) { lo = Math.min(lo, q[i]); hi = Math.max(hi, q[i]); } return all.length ? [(lo + hi) / 2, Math.max(hi - lo, 1)] : [0, 10]; };
  const [x, w] = span(0), [z, h] = span(1), k = Math.min((W - 32) / w, (H - 28) / h), step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find((m) => m * k >= 15) ?? 5000;
  const lines = (mid: number, size: number) => { const out: number[] = []; for (let m = Math.ceil((mid - size / 2 / k) / step) * step; m < mid + size / 2 / k; m += step) out.push(size / 2 + (m - mid) * k); return out; };
  return { at: (q: Flat): Flat => [W / 2 + (q[0] - x) * k, H / 2 + (q[1] - z) * k], grid: [...lines(x, W).map((v) => path([[v, 0], [v, H]])), ...lines(z, H).map((v) => path([[0, v], [W, v]]))].join('') };
}
function Plan({ stage, frame: f }: { stage?: Stage; frame?: ReturnType<typeof frame> }) {
  return <span class="plan"><svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true">{stage && f && <>
    <path class="grid" d={f.grid} />
    {stage.lit.map((b) => <path key={b.id} class="beam" d={`${path(b.beam.map(f.at))}Z`} />)}
    {stage.shapes.map((s, i) => <path key={i} class={s.cls} d={`${path(s.line.map(f.at))}Z`} />)}
    {stage.lit.map((b) => { const [cx, cy] = f.at(b.at); return <circle key={b.id} cx={cx} cy={cy} r="3" />; })}
  </>}</svg>{!!stage?.missing && <small>Open to see the model</small>}</span>;
}
function usePlans(options: MapOption[]) {
  const [stages, set] = useState<Stage[]>([]);
  useEffect(() => { let on = true; void Promise.all(options.map((o) => read(o.stage))).then((l) => { if (on) set(l); }); return () => { on = false; }; }, [options]);
  return { stages, frame: useMemo(() => (stages.length ? frame(stages) : undefined), [stages]) };
}

function Tiles({ zone: z, go }: { zone: MapZone; go: (o: MapOption) => void }) {
  const plans = usePlans(z.options);
  return <div class="map-tiles">{z.options.map((o, i) => { const name = z.name ? `${z.name}, ${o.name}` : o.name; return <div key={o.id} class="map-tile">
    <button class={`map-option${o.open ? ' on' : ''}`} data-help="map.option" aria-label={name} aria-current={o.open} onClick={() => go(o)}>
      <Plan stage={plans.stages[i]} frame={plans.frame} /><b>{o.name}{o.open && <em>Open now</em>}</b><span class="muted">{holds(o.stage).map((t) => t.replace(' ', '\u00a0')).join(', ') || 'Empty'}</span></button>
    <button class="btn icon ghost map-report" data-help="map.report" aria-label={`Report of ${name}`} onClick={() => { go(o); reportOpen.value = true; }}><IconReport /></button>
  </div>; })}</div>;
}

export function ZoneMap() {
  const { store, actions } = app, p = store.project.value, box = useRef<HTMLDivElement>(null);
  const zones = useMemo(() => mapOf(p), [p]), most = Math.max(...zones.map((z) => z.options.length)), cols = Math.min(4, Math.max(2, most));
  const openAt = zones.findIndex((z) => z.open), count = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`;
  const close = () => { overlay.value = null; };
  const go = (o: MapOption) => { close(); if (!o.open) actions.setLayer(o.id); }; // also an option of another zone: that zone opens with it
  useEffect(() => { const el = box.current!.querySelector<HTMLElement>('.map-option.on'); el?.focus({ preventScroll: true }); el?.scrollIntoView({ block: 'nearest' }); }, []);
  return (
    <div class="overlay" role="dialog" aria-modal="true" aria-label="Project map" onClick={(e) => e.target === e.currentTarget && close()} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') close(); }}>
      <div class="dialog zone-map" style={{ width: rem(SIDE + cols * TILE + (cols - 1) * GAP) }}>
        <header><h2>{p.name}</h2><span class="muted">{p.zones && `${count(zones.length, 'zone')}, `}{count(zones.reduce((n, z) => n + z.options.length, 0), 'option')}</span><button class="btn icon ghost" aria-label="Close the map" onClick={close}>✕</button></header>
        <div class={`map-rows${p.zones ? '' : ' plain'}`} ref={box}>
          {zones.map((z, i) => <section key={z.id} class={i < openAt ? 'via' : z.open ? 'on' : ''}>
            {z.id && <button class="map-zone" data-help="map.zone" aria-label={`Zone ${z.name}`} aria-current={z.open} onClick={() => { close(); if (!z.open) actions.setZone(z.id!); }}><b>{z.name}</b><span class="muted">{count(z.options.length, 'option')}</span></button>}
            <Tiles zone={z} go={go} />
          </section>)}
        </div>
      </div>
    </div>
  );
}
