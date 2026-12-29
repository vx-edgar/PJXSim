// What a tablet has round the view cube, loaded only there: one short bar under it and the zoom slider at the right edge (ViewCube.tsx has the mouse's own).
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import * as THREE from 'three';
import { app } from './app-parts';
import { uiScale } from '../core/view-prefs';
import { gizmoSpace } from '../scene/interact';
import { IconExtents, IconFitAll, IconSearch, IconSpeed } from './icons';
import { Menu } from './Menu';
import { fitAll, SpeedSlider } from './ViewCube';

// Zoom: how far the camera is from what it turns about, 0.5 m to 2 km, in even steps of "so many times closer". Up is closer.
// ISO and the flat views have no distance: theirs is the one that shows the same height in 3D (viewport.ts: 20 / zoom).
const FAR = 3.3, NEAR = -0.3; // powers of ten, metres
const away = () => { const { vp } = app, c = vp.camera as THREE.PerspectiveCamera | THREE.OrthographicCamera;
  return c instanceof THREE.PerspectiveCamera ? c.position.distanceTo(vp.orbit.target) : 10 / (c.zoom * vp.halfTan()); };
function ZoomSlider({ bottom }: { bottom?: number }) { // bottom: of the pane in a split view
  const el = useRef<HTMLInputElement>(null);
  useEffect(() => { // follows the wheel, a pinch and the fit buttons
    const show = () => { const i = el.current, d = away(); if (!i) return;
      const v = -Math.log10(d); if (Math.abs(+i.value - v) > 0.011) i.value = String(v); // half a step: the thumb stays under the finger
      i.style.setProperty('--at', `${(FAR + +i.value) / (FAR - NEAR) * 100}%`); i.setAttribute('aria-valuetext', `${d.toPrecision(2)} m away`); };
    show(); return app.vp.onFrame(show);
  }, []);
  // At the right edge under the cube, as long as the room above the legend lets it be; with no room left it stands beside the cube.
  useLayoutEffect(() => {
    const i = el.current!, box = i.parentElement!, cube = box.parentElement!, wrap = cube.parentElement!, ro = new ResizeObserver(() => fit());
    const legend = () => wrap.querySelector<HTMLElement>(':scope > .legend');
    const fit = () => { const c = cube.getBoundingClientRect(), k = legend()?.getBoundingClientRect();
      const under = k && k.right > c.right - box.offsetWidth && k.left < c.right && k.top > c.top ? k.top : Infinity;
      const long = Math.min(180 * uiScale.value, Math.min(under, bottom ? wrap.getBoundingClientRect().top + bottom : wrap.getBoundingClientRect().bottom) - c.bottom - 16 - (box.offsetHeight - i.offsetHeight));
      box.classList.toggle('beside', long < 60); i.style.height = long < 60 ? '' : `${long}px`; };
    const watch = () => { ro.disconnect(); ro.observe(wrap); ro.observe(cube); const l = legend(); if (l) ro.observe(l); }; // observing measures at once
    watch(); const mo = new MutationObserver(watch); mo.observe(wrap, { childList: true });
    return () => { ro.disconnect(); mo.disconnect(); };
  }, [bottom, uiScale.value]);
  return <label class="zoom-slide"><IconSearch size={16} />
    <input ref={el} type="range" data-help="view.zoom" min={-FAR} max={-NEAR} step={0.02} aria-label="Zoom"
      onInput={(e) => { app.vp.orbit.dollyIn(10 ** -e.currentTarget.value / away()); app.vp.invalidate(); }} onPointerUp={(e) => e.currentTarget.blur()} />
  </label>;
}

export function TabletControls() {
  const { vp } = app, v = vp.view.value, at = vp.layout.value === 'one' ? undefined : vp.paneRects().find((r) => r.i === vp.activePane.value);
  const pick = (on: boolean, name: string, title: string, run: () => void, close: () => void) =>
    <button class="menu-item" role="menuitemradio" aria-checked={on} title={title} onClick={() => { run(); close(); }}>{on ? '✓ ' : ''}{name}</button>;
  return <>
    <div class="cube-bar">
      <Menu help="view.cube" name="View and handles" align="right" label={v === 'iso' ? 'ISO' : '3D'}>
        {(close) => <>
          {pick(v === 'persp', '3D', 'Perspective view, from the last ISO angle or where you left it', () => vp.setView('persp'), close)}
          {pick(v === 'iso', 'ISO', 'Isometric, no perspective', () => vp.setView('iso'), close)}
          <hr /><p class="menu-head">Handles follow</p>
          {pick(gizmoSpace.value === 'world', 'World', 'Handles follow the world X / Y / Z', () => { gizmoSpace.value = 'world'; }, close)}
          {pick(gizmoSpace.value === 'local', 'Object', "Handles follow the selected object's own axes", () => { gizmoSpace.value = 'local'; }, close)}
        </>}
      </Menu>
      <button class="btn" aria-label="Zoom extents" onClick={() => vp.frame()}><IconExtents size={14} /></button>
      <button class="btn" aria-label="Fit all" onClick={fitAll}><IconFitAll size={14} /></button>
      {typeof v !== 'object' && <Menu help="view.speedMenu" name="Speed" align="right" label={<IconSpeed size={16} />}>{() => <SpeedSlider row />}</Menu>}
    </div>
    {typeof v !== 'object' && <ZoomSlider bottom={at && at.y + at.h} />}
  </>;
}
