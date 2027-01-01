// What a tablet has round the view cube, loaded only there: one rail of buttons under it (ViewCube.tsx has the mouse's own).
// 3D / ISO and World / Object are switches that show what is on; zoom and speed are pressed and slid, and a big slider pops out beside the rail.
import type { ComponentChild } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import * as THREE from 'three';
import { app } from './app-parts';
import { rem, uiScale } from '../core/view-prefs';
import { defaults, SPEEDS } from '../store/defaults';
import { gizmoSpace } from '../scene/interact';
import { IconExtents, IconFitAll, IconFrame, IconSearch, IconSpeed } from './icons';
import { fitAll, setSpeed } from './ViewCube';

const I = (d: string, extra?: ComponentChild) => <svg width={rem(20)} height={rem(20)} viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={d} />{extra}</svg>;
const PERSP = () => I('M2.5 4.5 11 2.5v15l-8.5-2zM11 2.5l6.5 3v9l-6.5 3'); // near edge tall, far edges short
const ISO = () => I('M10 2l7 4v8l-7 4-7-4V6zM3 6l7 4 7-4M10 10v8'); // all edges alike
const WORLD = () => I('M10 2.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15M2.5 10h15M10 2.5c-4 4-4 11 0 15 4-4 4-11 0-15');
const OBJECT = () => I('M4 9.5l6.5-3 5.5 4-6.5 3.5zM4 9.5v4.5l5.5 4 6.5-3.5v-4', <path stroke="var(--accent)" d="M10.3 9.8V2M8.3 3.8l2-2 2 2" />); // a turned box with its own axis

// Zoom: how far the camera is from what it turns about, 0.5 m to 2 km, in even steps of "so many times closer". Up is closer.
// ISO and the flat views have no distance: theirs is the one that shows the same height in 3D (viewport.ts: 20 / zoom).
const FAR = 3.3, NEAR = -0.3; // powers of ten, metres
const away = () => { const { vp } = app, c = vp.orbit.object as THREE.PerspectiveCamera | THREE.OrthographicCamera; // not vp.camera, which can still be on its way to a saved view
  return c instanceof THREE.PerspectiveCamera ? c.position.distanceTo(vp.orbit.target) : 10 / (c.zoom * vp.halfTan()); };

// A slider kept as a button of the rail, its level beside the icon. Pressed, a slider of three quarters of the view's height pops out beside it, its thumb level with the finger;
// the finger moves the value from where it was, so pressing alone changes nothing. A keyboard and VoiceOver use the range input under it.
function Slide({ name, help, icon, min, max, step, read, set, text, pane }: { name: string; help: string; icon: ComponentChild; min: number; max: number; step: number; read: () => number; set: (v: number) => void; text: (v: number) => string; pane?: { y: number; h: number } }) {
  const el = useRef<HTMLInputElement>(null), item = useRef<HTMLLabelElement>(null), held = useRef<{ id: number; y: number; at: number; run: number } | null>(null), [big, setBig] = useState<{ top: number; right: number; height: number } | null>(null);
  const show = () => { const i = el.current, v = read(); if (!i) return;
    if (Math.abs(+i.value - v) > step * 0.6) i.value = String(v);
    item.current!.style.setProperty('--at', String(Math.max(0, Math.min(1, (v - min) / (max - min))))); i.setAttribute('aria-valuetext', text(v)); item.current!.querySelectorAll('output').forEach((o) => { o.textContent = text(v); }); };
  useLayoutEffect(show); useEffect(() => app.vp.onFrame(show), []); // follows the wheel, a pinch and the fit buttons
  const hold = (e: PointerEvent) => {
    if (held.current) return;
    const cube = item.current!.closest('.viewcube')!, w = cube.parentElement!.getBoundingClientRect(), c = cube.getBoundingClientRect(), r = item.current!.getBoundingClientRect();
    const top = w.top + (pane?.y ?? 0), high = pane?.h ?? w.height, k = uiScale.value, height = high * 0.75, run = height - 62 * k, at = read(); // 62: the number over the track, and the thumb (style.css)
    const y = e.clientY - 46 * k - (1 - (at - min) / (max - min)) * run;
    held.current = { id: e.pointerId, y: e.clientY, at, run }; item.current!.setPointerCapture(e.pointerId);
    setBig({ top: Math.max(top + 8, Math.min(top + high * 0.25 - 8, y)) - r.top, right: Math.min(r.right - r.left, r.right - c.left) + 14 * k, height });
  };
  const slide = (e: PointerEvent) => { const h = held.current; if (h?.id === e.pointerId) { set(Math.max(min, Math.min(max, h.at + (h.y - e.clientY) / h.run * (max - min)))); show(); } };
  const drop = (e: PointerEvent) => { if (held.current?.id === e.pointerId) { held.current = null; setBig(null); } };
  return <label ref={item} class={`rail-slide${big ? ' held' : ''}`} data-help={help} onPointerDown={hold} onPointerMove={slide} onLostPointerCapture={drop} onClick={(e) => e.preventDefault()}>
    {icon}<i class="level" /><output aria-hidden="true" />
    <input ref={el} type="range" data-help={help} min={min} max={max} step={step} aria-label={name} onInput={(e) => { set(+e.currentTarget.value); show(); }} />
    {big && <span class="slide-big" aria-hidden="true" style={{ top: `${big.top}px`, right: `${big.right}px`, height: `${big.height}px` }}><output /><i /></span>}
  </label>;
}

export function TabletControls() {
  const { vp } = app, v = vp.view.value, at = vp.layout.value === 'one' ? undefined : vp.paneRects().find((r) => r.i === vp.activePane.value), rail = useRef<HTMLDivElement>(null);
  const seated = typeof v === 'object', iso = v === 'iso', own = gizmoSpace.value === 'local'; // seated: through a lens or from a seat, nothing to zoom or turn faster
  // Little room over the legend or in a pane: a small cube and smaller buttons (`tight`); in a low pane the rail lies down (`flat`).
  useLayoutEffect(() => {
    const cube = rail.current!.parentElement!, wrap = cube.parentElement!, legend = () => wrap.querySelector<HTMLElement>(':scope > .legend'), ro = new ResizeObserver(() => fit());
    const fit = () => { const w = wrap.getBoundingClientRect(), c = cube.getBoundingClientRect(), k = legend()?.getBoundingClientRect(), top = at ? w.top + at.y : w.top, end = at ? top + at.h : w.bottom;
      const room = (Math.min(end, k && k.right > c.right - 60 && k.left < c.right && k.top > c.top ? k.top : end) - top) / uiScale.value;
      cube.classList.toggle('tight', room < 500); cube.classList.toggle('flat', room < 404); };
    const watch = () => { ro.disconnect(); ro.observe(wrap); const l = legend(); if (l) ro.observe(l); }; // observing measures at once
    watch(); const mo = new MutationObserver(watch); mo.observe(wrap, { childList: true });
    return () => { ro.disconnect(); mo.disconnect(); };
  }, [at?.y, at?.h, uiScale.value]);
  return <div class="cube-rail" ref={rail}>
    <button class="btn" role="switch" aria-label="ISO view" aria-checked={iso} data-help="view.cube" onClick={() => vp.setView(iso ? 'persp' : 'iso')}>{iso ? <ISO /> : <PERSP />}<small>{iso ? 'ISO' : '3D'}</small></button>
    <button class="btn" role="switch" aria-label="Object handles" aria-checked={own} data-help="Handle axes" onClick={() => { gizmoSpace.value = own ? 'world' : 'local'; }}>{own ? <OBJECT /> : <WORLD />}<small>{own ? 'Object' : 'World'}</small></button>
    <hr />
    <button class="btn" aria-label="Zoom extents" onClick={() => vp.frame()}><IconExtents size={18} /></button>
    <button class="btn" aria-label="Frame selection" disabled={!app.store.selection.value.length} onClick={app.actions.frameSelection}><IconFrame size={18} /></button>
    <button class="btn" aria-label="Fit all" onClick={fitAll}><IconFitAll size={18} /></button>
    {!seated && <><hr />
      <Slide name="Zoom" help="view.zoom" icon={<IconSearch size={18} />} min={-FAR} max={-NEAR} step={0.01} pane={at} read={() => -Math.log10(away())} text={(v) => { const d = 10 ** -v; return `${d < 10 ? d.toFixed(1) : Math.round(d)} m`; }}
        set={(v) => { vp.orbit.dollyIn(10 ** -v / away()); vp.invalidate(); }} />
      <Slide name="Orbit and pan speed" help="view.speed" icon={<IconSpeed size={18} />} min={SPEEDS[0]} max={SPEEDS[1]} step={0.1} pane={at} read={() => defaults.value.moveSpeed} text={(v) => `${v}×`} set={(v) => setSpeed(Math.round(v * 10) / 10)} />
    </>}
  </div>;
}
