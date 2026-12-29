// What a tablet has round the view cube, loaded only there: a rail of buttons under it, and the zoom slider half way down the right edge (ViewCube.tsx has the mouse's own).
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import * as THREE from 'three';
import { app } from './app-parts';
import { rem, uiScale } from '../core/view-prefs';
import { defaults } from '../store/defaults';
import { gizmoSpace } from '../scene/interact';
import { IconExtents, IconFitAll, IconFrame, IconSearch, IconSpeed } from './icons';
import { Menu } from './Menu';
import { fitAll, SpeedSlider } from './ViewCube';

const IconAxes = () => <svg width={rem(20)} height={rem(20)} viewBox="0 0 20 20" fill="none" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path stroke="#5b9dff" d="M9 11V3" /><path stroke="#ff6b5e" d="M9 11l8 3" /><path stroke="#5fd08a" d="M9 11l-6 5" /></svg>; // Z up blue, X red, Y green, as on the handles

// Zoom: how far the camera is from what it turns about, 0.5 m to 2 km, in even steps of "so many times closer". Up is closer.
// ISO and the flat views have no distance: theirs is the one that shows the same height in 3D (viewport.ts: 20 / zoom).
const FAR = 3.3, NEAR = -0.3; // powers of ten, metres
const away = () => { const { vp } = app, c = vp.camera as THREE.PerspectiveCamera | THREE.OrthographicCamera;
  return c instanceof THREE.PerspectiveCamera ? c.position.distanceTo(vp.orbit.target) : 10 / (c.zoom * vp.halfTan()); };
function ZoomSlider({ pane }: { pane?: { y: number; h: number } }) { // pane: in a split view
  const el = useRef<HTMLInputElement>(null), refit = useRef(() => {});
  const held = useRef<{ id: number; y: number; at: number; run: number } | null>(null); // the finger that slides: where it began, the value then, and how far the thumb can travel
  useEffect(() => { // follows the wheel, a pinch and the fit buttons
    const show = () => { const i = el.current, d = away(); if (!i) return;
      const v = -Math.log10(d); if (Math.abs(+i.value - v) > 0.006) i.value = String(v); // half a step
      i.style.setProperty('--at', `${(FAR + +i.value) / (FAR - NEAR) * 100}%`); i.setAttribute('aria-valuetext', `${d.toPrecision(2)} m away`); };
    show(); return app.vp.onFrame(show);
  }, []);
  // Half way down the right edge. A little lower or higher, or shorter, when the rail or the legend is there; when that is not enough it stands to the left of the rail.
  // In a low pane the rail lies down under the cube (`flat`), and with no room left at all there is no slider.
  useLayoutEffect(() => {
    const i = el.current!, box = i.parentElement!, cube = box.parentElement!, wrap = cube.parentElement!, rail = cube.querySelector<HTMLElement>('.cube-rail')!, ro = new ResizeObserver(() => fit());
    const legend = () => wrap.querySelector<HTMLElement>(':scope > .legend');
    const fit = () => {
      if (held.current) return;
      const w = wrap.getBoundingClientRect(), c = cube.getBoundingClientRect(), k = legend()?.getBoundingClientRect(), top = pane ? w.top + pane.y : w.top, end = pane ? top + pane.h : w.bottom;
      cube.classList.remove('beside'); cube.classList.toggle('flat', end - top < 420 * uiScale.value);
      const flat = cube.classList.contains('flat'), low = Math.min(end, k && k.right > c.right - box.offsetWidth && k.left < c.right && k.top > c.top ? k.top : end) - 8, ends = box.offsetHeight - i.offsetHeight, full = 180 * uiScale.value + ends;
      const place = (from: number) => { const tall = Math.min(full, low - from), y = Math.max(from, Math.min(low - tall, (top + end - tall) / 2)); return { tall, y, off: Math.abs(y + tall / 2 - (top + end) / 2) }; };
      let p = place(rail.getBoundingClientRect().bottom + 8);
      if (!flat && (p.off > 40 * uiScale.value || p.tall < full * 0.7)) { cube.classList.add('beside'); p = place(rail.getBoundingClientRect().top); }
      box.style.visibility = p.tall < ends + 60 ? 'hidden' : ''; box.style.top = `${p.y - c.top}px`; i.style.height = `${Math.max(0, p.tall - ends)}px`;
    };
    refit.current = fit;
    const watch = () => { ro.disconnect(); ro.observe(wrap); ro.observe(rail); const l = legend(); if (l) ro.observe(l); }; // observing measures at once
    watch(); const mo = new MutationObserver(watch); mo.observe(wrap, { childList: true });
    return () => { ro.disconnect(); mo.disconnect(); };
  }, [pane?.y, pane?.h, uiScale.value]);
  // Held, it grows to three quarters of the view about its thumb, so the thumb stays under the finger; let go, it goes back. The finger moves the thumb from where it was, so growing never changes the zoom.
  const hold = (e: PointerEvent) => {
    const i = el.current!, box = i.parentElement!, cube = box.parentElement!; if (held.current) return;
    const w = cube.parentElement!.getBoundingClientRect(), c = cube.getBoundingClientRect(), b = box.getBoundingClientRect(), r = i.getBoundingClientRect();
    const top = w.top + (pane?.y ?? 0), high = pane?.h ?? w.height, thumb = 16 * uiScale.value, tall = high * 0.75 - (b.height - r.height), up = (FAR + +i.value) / (FAR - NEAR);
    const y = b.top + (1 - up) * (r.height - tall); // the same share of the track above the thumb
    held.current = { id: e.pointerId, y: e.clientY, at: +i.value, run: tall - thumb }; box.setPointerCapture(e.pointerId);
    cube.classList.add('sliding'); i.style.height = `${tall}px`; box.style.top = `${Math.max(top + 8, Math.min(top + high * 0.25 - 8, y)) - c.top}px`;
  };
  const slide = (e: PointerEvent) => { const h = held.current; if (h?.id !== e.pointerId) return;
    const v = Math.max(-FAR, Math.min(-NEAR, h.at + (h.y - e.clientY) / h.run * (FAR - NEAR))); app.vp.orbit.dollyIn(10 ** -v / away()); app.vp.invalidate(); };
  const drop = (e: PointerEvent) => { if (held.current?.id !== e.pointerId) return; held.current = null; el.current?.closest('.viewcube')?.classList.remove('sliding'); refit.current(); };
  return <label class="zoom-slide" data-help="view.zoom" onPointerDown={hold} onPointerMove={slide} onLostPointerCapture={drop} onClick={(e) => e.preventDefault()}><IconSearch size={16} />
    <input ref={el} type="range" data-help="view.zoom" min={-FAR} max={-NEAR} step={0.01} aria-label="Zoom"
      onInput={(e) => { app.vp.orbit.dollyIn(10 ** -e.currentTarget.value / away()); app.vp.invalidate(); }} />
  </label>;
}

export function TabletControls() {
  const { vp } = app, v = vp.view.value, at = vp.layout.value === 'one' ? undefined : vp.paneRects().find((r) => r.i === vp.activePane.value);
  const pick = (on: boolean, name: string, title: string, run: () => void, close: () => void) =>
    <button class="menu-item" role="menuitemradio" aria-checked={on} title={title} onClick={() => { run(); close(); }}>{on ? '✓ ' : ''}{name}</button>;
  const seated = typeof v === 'object'; // through a lens or from a seat: nothing to zoom, turn faster or frame by hand
  return <>
    <div class="cube-rail">
      <Menu help="view.cube" name="View" align="side" label={v === 'iso' ? 'ISO' : '3D'}>
        {(close) => <>
          {pick(v === 'persp', '3D', 'Perspective view, from the last ISO angle or where you left it', () => vp.setView('persp'), close)}
          {pick(v === 'iso', 'ISO', 'Isometric, no perspective', () => vp.setView('iso'), close)}
        </>}
      </Menu>
      <Menu help="Handle axes" name="Handle axes" align="side" label={<IconAxes />}>
        {(close) => <>
          {pick(gizmoSpace.value === 'world', 'World', 'Handles follow the world X / Y / Z', () => { gizmoSpace.value = 'world'; }, close)}
          {pick(gizmoSpace.value === 'local', 'Object', "Handles follow the selected object's own axes", () => { gizmoSpace.value = 'local'; }, close)}
        </>}
      </Menu>
      <hr />
      <button class="btn" aria-label="Zoom extents" onClick={() => vp.frame()}><IconExtents size={18} /></button>
      <button class="btn" aria-label="Frame selection" disabled={!app.store.selection.value.length} onClick={app.actions.frameSelection}><IconFrame size={18} /></button>
      <button class="btn" aria-label="Fit all" onClick={fitAll}><IconFitAll size={18} /></button>
      {!seated && <><hr /><Menu help="view.speedMenu" name="Speed" align="side" cls="speed-pop" label={<span class="speed-now"><IconSpeed size={18} />{defaults.value.moveSpeed}×</span>}>{() => <SpeedSlider />}</Menu></>}
    </div>
    {!seated && <ZoomSlider pane={at} />}
  </>;
}
