// Rulers along the top and left of the active view, and the crosshair as wide as the view that replaces the mouse pointer (as in CAD programs).
// Flat views read the project's own X, Y and Z. In the others one scale can't fit the whole picture: there 0 is at the selected item (else at what you orbit) and sizes are true at its distance.
import { useEffect, useRef } from 'preact/hooks';
import * as THREE from 'three';
import { app } from './app-parts';
import { defaults } from '../store/defaults';
import { toUp } from '../core/axes';
import { fmtLen, lenDigits, lenFactor, lenLabel } from '../core/length';
import { readAt, ticks, type Scale } from '../core/ruler';
import { uiScale } from '../core/view-prefs';
import { AXIS_COLOUR } from '../scene/handle-look';
import { crossSnap, measuring } from '../scene/interact';
import type { Vec3 } from '../model/types';

const LETTERS = ['X', 'Y', 'Z'], COLOURS = [AXIS_COLOUR.X, AXIS_COLOUR.Z, AXIS_COLOUR.Y].map((c) => new THREE.Color(c).getStyle());
interface Read { h: Scale; v: Scale; axes?: [number, number]; note?: string }
type Spot = { at: THREE.Vector3; name?: string } | null;

function spots() {
  let was: unknown[] = [], spot: Spot = null, eye = '', ahead: Spot = null;
  const selected = (): Spot => {
    const { vp, store } = app, ids = store.selection.value, key = [store.project.value, ids];
    if (spot && key.every((k, i) => k === was[i])) return spot;
    was = key; spot = null;
    const box = new THREE.Box3(), roots = vp.sync.surfaceRoots() as THREE.Object3D[];
    for (const id of ids) { const o = vp.sync.objectFor(id); if (o) roots.includes(o) ? box.expandByObject(o) : box.expandByPoint(o.getWorldPosition(new THREE.Vector3())); }
    if (box.isEmpty()) return null;
    const p = store.project.value, one = ids.length === 1 && [...p.surfaces, ...p.projectors, ...p.seats].find((x) => x.id === ids[0]);
    return spot = { at: box.getCenter(new THREE.Vector3()), name: one ? one.name : 'the selection' };
  };
  return (cam: THREE.Camera, forward: THREE.Vector3): Spot => {
    const s = selected();
    if (s && s.at.clone().sub(cam.position).dot(forward) > 0.05) return s;
    if (typeof app.vp.view.value !== 'object') return { at: app.vp.orbit.target };
    const now = cam.matrixWorld.elements.join(); // through a lens or from a seat: what is straight ahead, else 5 m away; looked up only when the eye moves
    if (now !== eye) { eye = now; const hit = app.vp.probe(cam.position.toArray() as Vec3, forward.toArray() as Vec3); ahead = { at: hit && hit.distance > 0.05 ? new THREE.Vector3(...hit.point) : cam.position.clone().addScaledVector(forward, 5) }; }
    return ahead;
  };
}

function read(spotOf: ReturnType<typeof spots>, w: number, h: number): Read | null {
  const cam = app.vp.camera;
  cam.updateMatrixWorld();
  const col = (i: number) => new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, i), right = col(0), up = col(1), forward = col(2).negate();
  const main = (d: THREE.Vector3) => { const u = toUp(d.toArray() as Vec3), i = u.findIndex((x) => Math.abs(x) > 0.99999); return i < 0 ? null : { i, sign: Math.sign(u[i]) }; };
  const flatCam = (cam as THREE.OrthographicCamera).isOrthographicCamera, a = flatCam ? main(right) : null, b = flatCam ? main(up) : null;
  const spot = a && b ? { at: new THREE.Vector3() } as Spot : spotOf(cam, forward);
  if (!spot) return null;
  const on = (p: THREE.Vector3) => { p.project(cam); return [(p.x + 1) / 2 * w, (1 - p.y) / 2 * h]; };
  const [x, y] = on(spot.at.clone()), px = (on(spot.at.clone().add(right))[0] - x) / lenFactor(), py = (on(spot.at.clone().add(up))[1] - y) / lenFactor();
  if (![x, y, px, py].every(Number.isFinite) || !px || !py) return null;
  return { h: { zero: x, px: px * (a?.sign ?? 1) }, v: { zero: y, px: py * (b?.sign ?? 1) },
    ...(a && b ? { axes: [a.i, b.i] as [number, number] } : { note: flatCam ? 'Sizes true facing you' : `Sizes true at ${spot.name ?? fmtLen(spot.at.clone().sub(cam.position).dot(forward))}` }) };
}

const THICK = 22; // as --ruler in style.css
function draw(c: HTMLCanvasElement, s: Scale | undefined, length: number, upright: boolean, axis?: number) {
  const k = uiScale.value, t = THICK * k, dpr = window.devicePixelRatio || 1, w = upright ? t : length, h = upright ? length : t;
  c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); c.style.width = `${w}px`; c.style.height = `${h}px`;
  if (!s) return;
  const g = c.getContext('2d')!;
  g.scale(dpr, dpr);
  if (upright) { g.translate(0, length); g.rotate(-Math.PI / 2); } // drawn lying down: along is x, the view is at the bottom
  const along = (at: number) => (upright ? length - at : at);
  g.font = `${10 * k}px system-ui, sans-serif`; g.textBaseline = 'top';
  for (const { at, text, mid } of ticks(s, length, 80 * k)) {
    const x = along(at), tall = text !== undefined ? t : (mid ? 7 : 4) * k;
    g.fillStyle = text !== undefined ? '#7a7a7a' : '#5c5c5c'; g.fillRect(Math.round(x * dpr) / dpr, t - tall, 1, tall);
    if (text !== undefined) { g.fillStyle = '#c4c4c4'; g.fillText(text, x + 4 * k, 3 * k); }
  }
  if (axis !== undefined) { const x = length - 16 * k; g.fillStyle = '#1d1d1d'; g.fillRect(x - 4 * k, 0, 20 * k, t); g.fillStyle = COLOURS[axis]; g.font = `600 ${11 * k}px system-ui, sans-serif`; g.fillText(LETTERS[axis], x + 2 * k, 5 * k); }
}

export function Ruler() {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!defaults.value.ruler) return;
    const { vp } = app, was = vp.view.value, pane = vp.activePane.value, turned = was === 'persp' || typeof was === 'object';
    if (turned) vp.setView('iso'); // no perspective, so one scale fits the whole picture (Edgar); 3D can still be picked
    const el = box.current!, $ = <T extends HTMLElement>(q: string) => el.querySelector<T>(q)!;
    const top = $<HTMLCanvasElement>('.ruler-x canvas'), left = $<HTMLCanvasElement>('.ruler-y canvas'), cross = $('.big-cross'), lineX = $('.big-cross .x'), lineY = $('.big-cross .y'), pick = $('.big-cross b');
    const tagX = $('.ruler-x output'), tagY = $('.ruler-y output'), note = $('.ruler-note'), unit = $('.ruler-unit'), spotOf = spots();
    let mouse: [number, number] | null = null, drawn = '', crossed = '';
    const move = (e: PointerEvent) => { mouse = [e.clientX, e.clientY]; };
    const leave = (e: PointerEvent) => { if (e.pointerType === 'mouse') mouse = null; }; // a finger leaves the crosshair where it last was
    vp.pad.addEventListener('pointermove', move); vp.pad.addEventListener('pointerdown', move); vp.pad.addEventListener('pointerleave', leave);
    const off = vp.onFrame(() => {
      const r = vp.paneRects().find((x) => x.i === vp.activePane.value) ?? vp.paneRects()[0], now = read(spotOf, r.w, r.h);
      const key = JSON.stringify([r, now, lenLabel(), uiScale.value, window.devicePixelRatio]);
      if (key !== drawn) {
        drawn = key; crossed = '';
        top.style.left = cross.style.left = note.style.left = `${r.x}px`; left.style.top = cross.style.top = note.style.top = `${r.y}px`;
        cross.style.setProperty('--hair', `${1 / (window.devicePixelRatio || 1)}px`);
        cross.style.width = `${r.w}px`; cross.style.height = `${r.h}px`;
        draw(top, now?.h, r.w, false, now?.axes?.[0]); draw(left, now?.v, r.h, true, now?.axes?.[1]);
        unit.textContent = lenLabel(); note.textContent = now?.note ?? ''; note.hidden = !now?.note;
      }
      const b = vp.pad.getBoundingClientRect(), at = measuring() && crossSnap.value || mouse, x = at ? at[0] - b.left : -1, y = at ? at[1] - b.top : -1, own = measuring();
      if (`${x},${y},${own}` === crossed) return;
      crossed = `${x},${y},${own}`;
      const seen = x >= 0 && y >= 0 && x <= r.w && y <= r.h;
      cross.hidden = !seen; tagX.hidden = tagY.hidden = !seen || !now; pick.hidden = own; // Measure and Tape have a small cross of their own in the middle
      if (!seen) return;
      const dpr = window.devicePixelRatio || 1, whole = (v: number, from: number) => Math.floor((v + from) * dpr) / dpr - from, lx = whole(x, b.left), ly = whole(y, b.top); // on whole pixels, or a hairline blurs over two
      lineX.style.transform = `translateY(${ly}px)`; lineY.style.transform = `translateX(${lx}px)`; pick.style.transform = `translate(${lx}px, ${ly}px)`;
      if (now) {
        tagX.textContent = readAt(now.h, x).toFixed(lenDigits()).replace(/^-(0\.?0*)$/, '$1'); tagY.textContent = readAt(now.v, y).toFixed(lenDigits()).replace(/^-(0\.?0*)$/, '$1');
        tagX.style.left = `${r.x + x}px`; tagY.style.top = `${r.y + y}px`;
      }
    });
    return () => { if (turned && vp.activePane.value === pane && vp.view.value === 'iso') vp.setView(was);
      off(); vp.pad.removeEventListener('pointermove', move); vp.pad.removeEventListener('pointerdown', move); vp.pad.removeEventListener('pointerleave', leave); };
  }, [defaults.value.ruler]);
  if (!defaults.value.ruler) return null;
  return <div class="rulers" ref={box} aria-hidden="true">
    <div class="big-cross" hidden><i class="x" /><i class="y" /><b /></div>
    <span class="ruler-note" hidden />
    <div class="ruler-x"><canvas /><output hidden /></div><div class="ruler-y"><canvas /><output hidden /></div><span class="ruler-unit" />
  </div>;
}
