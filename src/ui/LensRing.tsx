// The lens ring: zoom, lens shift and aim of the one selected projector on a dial. Under the thumb on an iPad (Pad.tsx), over the foot of the stage on a computer (App.tsx).
import { useRef, useState } from 'preact/hooks';
import { app, deg, rad } from './app-parts';
import { increment } from './fields';
import { clampToLens, startThrow } from '../model/projector';
import { findPosed, isLocked, turnAboutPivot } from '../model/scene';
import { toast } from '../core/platform';
import { IconLock, IconUnlock } from './icons';
import type { Projector } from '../model/types';
import './lens-ring.css';

// One value of the lens on a ring: a tick is `step`, ten ticks are numbered.
interface Turn { id: string; name: string; at: (p: Projector) => number; put: (v: number) => Partial<Projector>; step: number; text: (v: number, fine: boolean) => string; mark: (v: number) => string; range: (p: Projector) => [number, number] }
const fixedTo = (v: number, digits: number) => v.toFixed(digits).replace(/^-(?=[0.]+$)/, ''); // never -0.0
const pct = (v: number, fine: boolean) => `${fixedTo(v, fine ? 1 : 0)}%`, turned = (v: number, fine: boolean) => `${fixedTo(v, fine ? 2 : 1)}°`;
const TURNS: Turn[] = [
  { id: 'throw', name: 'Zoom', at: (p) => p.throwRatio, put: (throwRatio) => ({ throwRatio }), step: 0.01, text: (v, fine) => `${v.toFixed(fine ? 3 : 2)}:1`, mark: (v) => v.toFixed(1), range: (p) => [p.limits.throwMin, p.limits.throwMax] },
  { id: 'h', name: 'Shift H', at: (p) => p.shiftH, put: (shiftH) => ({ shiftH }), step: 1, text: pct, mark: (v) => v.toFixed(0), range: (p) => [p.limits.shiftHMin, p.limits.shiftHMax] },
  { id: 'v', name: 'Shift V', at: (p) => p.shiftV, put: (shiftV) => ({ shiftV }), step: 1, text: pct, mark: (v) => v.toFixed(0), range: (p) => [p.limits.shiftVMin, p.limits.shiftVMax] },
  { id: 'pan', name: 'Pan', at: (p) => deg(p.pan), put: (v) => ({ pan: rad(v) }), step: 0.5, text: turned, mark: (v) => `${v.toFixed(0)}°`, range: () => [-180, 180] },
  { id: 'tilt', name: 'Tilt', at: (p) => deg(p.tilt), put: (v) => ({ tilt: rad(v) }), step: 0.5, text: turned, mark: (v) => `${v.toFixed(0)}°`, range: () => [-90, 90] },
];
const GAP = 9; // px between two ticks
export function LensRing() {
  const ids = app.store.selection.value, p = ids.length === 1 ? app.store.project.value.projectors.find((x) => x.id === ids[0]) : undefined, [on, setOn] = useState('throw'), held = useRef<{ x: number; v: number } | null>(null);
  const [fine, setFine] = useState(false), wheel = useRef({ at: 0, sum: 0, rest: 0 }), tap = useRef({ id: '', at: 0, x: 0, y: 0, down: 0 });
  if (!p) return null;
  const named = (id: string) => TURNS.find((x) => x.id === id)!, t = named(on), v = t.at(p), [min, max] = t.range(p), n = v / t.step, ticks = [];
  for (let i = Math.ceil(n - 34); i <= n + 34; i++) if (i * t.step >= min - 1e-6 && i * t.step <= max + 1e-6) ticks.push(i);
  const isAim = (x: Turn) => x.id === 'pan' || x.id === 'tilt', fixed = isLocked(app.store.project.value, p.id), stuck = (x: Turn) => fixed || isAim(x) && !!p.aimLock, locked = stuck(t);
  const put = (to: number, u = t) => { if (!stuck(u)) app.store.commit(u.name, (d) => {
    const x = d.projectors.find((q) => q.id === p.id)!, y = structuredClone(x), [min, max] = u.range(p), turned = u.put(Math.max(min, Math.min(max, to)));
    if (isAim(u)) turnAboutPivot(y, (z) => Object.assign(z, turned)); else Object.assign(y, turned); // about its anchor point, as in the inspector
    Object.assign(x, clampToLens(y).projector);
  }, { merge: `ring:${u.id}:${p.id}` }); };
  // Back to the default, the same as in the inspector: a right-click, or two taps with a finger or Pencil (Edgar), on a value or on the dial
  const under = (e: Event) => (e.target as Element).closest<HTMLElement>('[role=tab]')?.dataset.help!.slice(5) ?? ((e.target as Element).closest('.ring') ? on : '');
  const reset = (id: string) => {
    const x = named(id), now = app.store.project.value.projectors.find((q) => q.id === p.id)!, to = id === 'throw' ? startThrow(p.limits) : 0;
    if (stuck(x)) return;
    held.current = null; setOn(id); setFine(false); app.store.endMerge();
    if (x.at(now) !== to) put(to, x);
    app.store.endMerge();
  };
  const tapped = (e: PointerEvent) => {
    const k = tap.current, id = under(e), still = e.timeStamp - k.down < 300 && Math.hypot(e.clientX - k.x, e.clientY - k.y) < 10; // two quick slides are no double tap
    if (e.pointerType === 'mouse' || !id || !still) { k.id = ''; return; }
    if (k.id === id && e.timeStamp - k.at < 400) { k.id = ''; reset(id); } else { k.id = id; k.at = e.timeStamp; }
  };
  // Shift is coarse, Ctrl fine, as in the number fields (Edgar)
  const by = (ticks: number, e: MouseEvent | KeyboardEvent) => { const from = t.at(app.store.project.value.projectors.find((x) => x.id === p.id)!), k = increment(e), grid = t.step * Math.min(1, k); setFine(k < 1); put(Math.round((from + ticks * k * t.step) / grid) * grid); };
  // One notch is one tick. A trackpad, and a Mac mouse turned fast, send many small moves: 30 px of them are a tick.
  const scroll = (e: WheelEvent) => {
    e.preventDefault(); e.stopPropagation();
    const w = wheel.current, side = !e.shiftKey && Math.abs(e.deltaX) > Math.abs(e.deltaY), px = (side ? e.deltaX : -(e.deltaY || e.deltaX)) * (e.deltaMode ? 30 : 1); // Shift turns the wheel sideways
    if (!px) return;
    w.sum = e.timeStamp - w.at > 150 || px * w.sum < 0 ? Math.sign(px) : w.sum + Math.max(-1, Math.min(1, px / 30)); w.at = e.timeStamp;
    const ticks = Math.trunc(w.sum + Math.sign(px) * 1e-6); w.sum -= ticks; if (!w.sum) w.sum = Math.sign(px) * 1e-9; // keeps the way it turns
    if (ticks) by(ticks, e);
    clearTimeout(w.rest); w.rest = window.setTimeout(() => app.store.endMerge(), 500); // one turn of the wheel is one step for Undo
  };
  const turnLock = () => {
    const d = app.store.project.value, { setLocked, editViewLayer, select } = app.actions;
    if (!fixed) { setLocked(true, [p.id]); select([p.id]); return; } // locking drops the selection, and the ring with it
    const ids: string[] = [], by: string[] = [], layers = new Set<string>();
    for (let x = findPosed(d, p.id); x; x = x.parentId ? findPosed(d, x.parentId) : undefined) {
      if ((x as { locked?: boolean }).locked) { ids.push(x.id); if (x.id !== p.id) by.push('name' in x ? x.name : 'its folder'); }
      const l = d.viewLayers?.find((q) => q.id === x!.viewLayerId); if (l?.locked && !layers.has(l.id)) { layers.add(l.id); by.push(l.name); }
    }
    app.store.withMerge('ring:lock', () => { if (ids.length) setLocked(false, ids); for (const l of layers) editViewLayer(l, { locked: false }); }); app.store.endMerge();
    if (by.length) toast(`Unlocked ${by.join(' and ')} too: ${p.name} was locked with it`);
  };
  return <section class={`lens-ring${fixed ? ' locked' : ''}`} aria-label="Lens ring" onWheel={scroll} onPointerDown={(e) => { Object.assign(tap.current, { x: e.clientX, y: e.clientY, down: e.timeStamp }); }} onPointerUp={tapped}
    onContextMenu={(e) => { e.preventDefault(); const id = under(e); if (id && (e as unknown as PointerEvent).pointerType !== 'touch') reset(id); /* a long press is not a right-click */ }}>
    <div class="ring-top"><div class="ring-tabs" role="tablist">{TURNS.map((x) => <button key={x.id} role="tab" aria-label={x.name} data-help={`ring.${x.id}`} aria-selected={x.id === on} disabled={!!p.aimLock && isAim(x)} onClick={() => { setOn(x.id); setFine(false); }}><b>{x.text(x.at(p), fine && x.id === on)}</b>{x.name}</button>)}</div>
      <button class="ring-lock" data-help="ring.lock" aria-label={fixed ? 'Unlock projector' : 'Lock projector'} aria-pressed={fixed} onClick={turnLock}>{fixed ? <IconLock /> : <IconUnlock />}</button></div>
    <div class="ring" role="slider" tabIndex={0} data-help={`ring.${t.id}`} aria-disabled={locked} aria-label={t.name} aria-valuemin={min} aria-valuemax={max} aria-valuenow={v} aria-valuetext={t.text(v, fine)}
      onKeyDown={(e) => { const way = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (way) { e.preventDefault(); e.stopPropagation(); by(way, e); app.store.endMerge(); } }}
      onPointerDown={(e) => { if (e.button) return; held.current = { x: e.clientX, v }; e.currentTarget.setPointerCapture(e.pointerId); }}
      onPointerMove={(e) => { const h = held.current; if (!h || h.x === e.clientX) return; const k = increment(e); setFine(k < 1); h.v = Math.max(min, Math.min(max, h.v + (h.x - e.clientX) / GAP * t.step * k)); h.x = e.clientX; put(h.v); }}
      onLostPointerCapture={() => { held.current = null; app.store.endMerge(); }}>
      {ticks.map((i) => <i key={i} class={i % 10 ? i % 5 ? '' : 'five' : 'ten'} style={{ transform: `translateX(${(i - n) * GAP}px)` }}>{i % 10 === 0 && <span>{t.mark(i * t.step)}</span>}</i>)}
    </div></section>;
}
