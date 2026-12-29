// The project map: its zones and options as a tree, each option with a small plan of its stage. A click opens one.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { app, overlay, reportOpen } from './app-parts';
import { IconReport } from './icons';
import { rem } from '../core/view-prefs';
import { resolveScene } from '../model/scene';
import { isStructure } from '../model/structures';
import { beams, CARD, holds, mapOf, type Flat, type MapOption } from '../model/zone-map';
import type { Project } from '../model/types';
import { footprints } from '../scene/footprint';

const ROOT = 150, ZONE = 140, OPTION = 300, STEP = 48, LEFT = 20, REPORT = 36, W = 104, H = 74; // px; W × H: a small plan
const path = (l: Flat[]) => `M${l.map((q) => q.map((v) => v.toFixed(1)).join(' ')).join('L')}Z`;

function Plan({ stage }: { stage: Project }) {
  const [pic, setPic] = useState<Awaited<ReturnType<typeof draw>> | null>(null);
  useEffect(() => { let on = true; void draw(stage).then((x) => { if (on) setPic(x); }); return () => { on = false; }; }, [stage]);
  return <span class="plan"><svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
    {pic?.shapes.map((s, i) => <path key={i} class={s.cls} d={path(s.line)} fill={s.color} />)}
    {pic?.dots.map((d, i) => <circle key={i} cx={d.at[0]} cy={d.at[1]} r="2.4" fill={d.color} />)}
  </svg>{!!pic?.missing && <small>Open to see the model</small>}</span>;
}
let turn: Promise<unknown> = Promise.resolve(); // one plan after the other, so that models are read one at a time
const draw = (stage: Project) => { const job = turn.then(() => plan(stage)); turn = job.catch(() => {}); return job; };
async function plan(stage: Project) {
  const { list, missing } = await footprints(stage, resolveScene(stage).surfaces.filter((s) => s.visible), app.vp.sync.modelOf);
  const flat = (k: string) => k === 'floor', walls = list.filter((x) => !flat(x.surface.kind) && !isStructure(x.surface.kind) && x.surface.kind !== 'door').map((x) => x.line);
  const lit = beams(stage, walls), pts = [...walls.flat(), ...lit.flatMap((b) => b.beam)], all = pts.length ? pts : list.flatMap((x) => x.line); // a big floor does not make the rest small
  const span = (i: 0 | 1) => { let lo = Infinity, hi = -Infinity; for (const q of all) { lo = Math.min(lo, q[i]); hi = Math.max(hi, q[i]); } return [(lo + hi) / 2, Math.max(hi - lo, 1)]; };
  const [x, w] = span(0), [z, h] = span(1), k = Math.min((W - 14) / w, (H - 12) / h), at = (q: Flat): Flat => [W / 2 + (q[0] - x) * k, H / 2 + (q[1] - z) * k];
  return { missing, dots: lit.map((b) => ({ at: at(b.at), color: b.color })), shapes: [
    ...list.sort((a, b) => +flat(b.surface.kind) - +flat(a.surface.kind)).map((s) => ({ cls: flat(s.surface.kind) ? 'ground' : 'wall', line: s.line.map(at), color: undefined })),
    ...lit.map((b) => ({ cls: 'beam', line: b.beam.map(at), color: b.color }))] };
}

export function ZoneMap() {
  const { store, actions } = app, p = store.project.value, box = useRef<HTMLDivElement>(null);
  const { zones, height } = useMemo(() => mapOf(p), [p]), split = !!p.zones, mid = height / 2;
  const zoneX = LEFT + ROOT + STEP, optionX = split ? zoneX + ZONE + STEP : zoneX, reportX = optionX + OPTION + 8, width = reportX + REPORT + LEFT;
  const close = () => { overlay.value = null; };
  const go = (o: MapOption) => { close(); if (!o.open) actions.setLayer(o.id); }; // also an option of another zone: that zone opens with it
  useEffect(() => { const el = box.current!.querySelector<HTMLElement>('.map-option.on'); el?.focus({ preventScroll: true }); el?.scrollIntoView({ block: 'center' }); }, []);
  const place = (x: number, y: number, w: number, h: number) => ({ left: rem(x), top: rem(y - h / 2), width: rem(w), height: rem(h) });
  const link = (x1: number, y1: number, x2: number, y2: number, on: boolean) => <path class={on ? 'on' : ''} d={`M${x1} ${y1}C${(x1 + x2) / 2} ${y1} ${(x1 + x2) / 2} ${y2} ${x2} ${y2}`} />;
  const count = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`;
  return (
    <div class="overlay" role="dialog" aria-modal="true" aria-label="Project map" onClick={(e) => e.target === e.currentTarget && close()} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') close(); }}>
      <div class="dialog zone-map">
        <header><h2>Project map</h2><span class="muted">Click an option to open it</span><button class="btn icon ghost" aria-label="Close the map" onClick={close}>✕</button></header>
        <div class="map-scroll" ref={box}><div class="map" style={{ width: rem(width), height: rem(height) }}>
          <svg viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
            {/* the way to the open option last, on top of the others */}
            {[...zones].sort((a, b) => +a.open - +b.open).map((z) => <g key={z.id}>
              {split && link(LEFT + ROOT, mid, zoneX, z.y, z.open)}
              {[...z.options].sort((a, b) => +a.open - +b.open).map((o) => link(split ? zoneX + ZONE : LEFT + ROOT, split ? z.y : mid, optionX, o.y, o.open))}
            </g>)}
          </svg>
          <div class="map-node root" style={place(LEFT, mid, ROOT, 54)}><b>{p.name}</b><small>{split ? count(zones.length, 'zone') : count(p.layers.length, 'option')}</small></div>
          {zones.map((z) => <>
            {split && <button key={z.id} class={`map-node${z.open ? ' on' : ''}`} data-help="map.zone" aria-label={`Zone ${z.name}`} aria-current={z.open} style={place(zoneX, z.y, ZONE, 46)} onClick={() => { close(); if (!z.open) actions.setZone(z.id!); }}><b>{z.name}</b><small>{count(z.options.length, 'option')}</small></button>}
            {z.options.map((o) => { const has = holds(o.stage), name = z.name ? `${z.name}, ${o.name}` : o.name; return <><button key={o.id} class={`map-node map-option${o.open ? ' on' : ''}`} data-help="map.option" aria-label={name} aria-current={o.open} style={place(optionX, o.y, OPTION, CARD)} onClick={() => go(o)}>
              <Plan stage={o.stage} /><span class="map-what"><b>{o.name}{o.open && <em>Open now</em>}</b><small>{has.length ? has.map((t) => <i key={t}>{t}</i>) : <i>Empty</i>}</small></span></button>
              <button class="map-node map-report" data-help="map.report" aria-label={`Report of ${name}`} style={place(reportX, o.y, REPORT, REPORT)} onClick={() => { go(o); reportOpen.value = true; }}><IconReport /></button></>; })}
          </>)}
        </div></div>
      </div>
    </div>
  );
}
