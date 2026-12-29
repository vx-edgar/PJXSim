// The project map: a row for each zone, with its options side by side, each a plan of its stage. A click opens one.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { app, overlay, reportOpen } from './app-parts';
import { IconReport } from './icons';
import { rem } from '../core/view-prefs';
import { resolveScene } from '../model/scene';
import { isStructure } from '../model/structures';
import { beams, holds, mapOf, type Flat, type MapOption } from '../model/zone-map';
import type { Project } from '../model/types';
import { footprints } from '../scene/footprint';

const W = 236, H = 118; // px: a plan
const TILE = 252, GAP = 16, SIDE = 94; // px, as in style.css; SIDE: the room left and right of the tiles
const path = (l: Flat[]) => `M${l.map((q) => q.map((v) => v.toFixed(1)).join(' ')).join('L')}Z`;

function Plan({ stage }: { stage: Project }) {
  const [pic, setPic] = useState<Awaited<ReturnType<typeof draw>> | null>(null);
  useEffect(() => { let on = true; void draw(stage).then((x) => { if (on) setPic(x); }); return () => { on = false; }; }, [stage]);
  return <span class="plan"><svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
    {pic?.shapes.map((s, i) => <path key={i} class={s.cls} d={path(s.line)} fill={s.color} />)}
    {pic?.dots.map((d, i) => <circle key={i} cx={d.at[0]} cy={d.at[1]} r="3.6" fill={d.color} />)}
  </svg>{!!pic?.missing && <small>Open to see the model</small>}</span>;
}
let turn: Promise<unknown> = Promise.resolve(); // one plan after the other, so that models are read one at a time
const draw = (stage: Project) => { const job = turn.then(() => plan(stage)); turn = job.catch(() => {}); return job; };
async function plan(stage: Project) {
  const { list, missing } = await footprints(stage, resolveScene(stage).surfaces.filter((s) => s.visible), app.vp.sync.modelOf);
  const flat = (k: string) => k === 'floor', walls = list.filter((x) => !flat(x.surface.kind) && !isStructure(x.surface.kind) && x.surface.kind !== 'door').map((x) => x.line);
  const lit = beams(stage, walls), pts = [...walls.flat(), ...lit.flatMap((b) => b.beam)], all = pts.length ? pts : list.flatMap((x) => x.line); // a big floor does not make the rest small
  const span = (i: 0 | 1) => { let lo = Infinity, hi = -Infinity; for (const q of all) { lo = Math.min(lo, q[i]); hi = Math.max(hi, q[i]); } return [(lo + hi) / 2, Math.max(hi - lo, 1)]; };
  const [x, w] = span(0), [z, h] = span(1), k = Math.min((W - 20) / w, (H - 14) / h), at = (q: Flat): Flat => [W / 2 + (q[0] - x) * k, H / 2 + (q[1] - z) * k];
  return { missing, dots: lit.map((b) => ({ at: at(b.at), color: b.color })), shapes: [
    ...list.filter((s) => !walls.length || !flat(s.surface.kind)).map((s) => ({ cls: flat(s.surface.kind) ? 'ground' : 'wall', line: s.line.map(at), color: undefined })),
    ...lit.map((b) => ({ cls: 'beam', line: b.beam.map(at), color: b.color }))] };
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
            <div class="map-tiles">{z.options.map((o) => { const name = z.name ? `${z.name}, ${o.name}` : o.name; return <div key={o.id} class="map-tile">
              <button class={`map-option${o.open ? ' on' : ''}`} data-help="map.option" aria-label={name} aria-current={o.open} onClick={() => go(o)}>
                <Plan stage={o.stage} />{o.open && <em>Open now</em>}<b>{o.name}</b><span class="muted">{holds(o.stage).map((t) => t.replace(' ', '\u00a0')).join(', ') || 'Empty'}</span></button>
              <button class="btn icon ghost map-report" data-help="map.report" aria-label={`Report of ${name}`} onClick={() => { go(o); reportOpen.value = true; }}><IconReport /></button>
            </div>; })}</div>
          </section>)}
        </div>
      </div>
    </div>
  );
}
