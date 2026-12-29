// Orientation cube over the top right of the 3D view: it turns with the camera. Click a face for that flat view,
// drag it to orbit. The short bar under it: 3D / ISO and the axes the handles follow in one list, two buttons that fit the stage, and the orbit speed. Below it the zoom slider.
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import * as THREE from 'three';
import { app } from './app-parts';
import { resolveScene } from '../model/scene';
import type { FlatView } from '../scene/viewport';
import { gizmoSpace } from '../scene/interact';
import { uiScale } from '../core/view-prefs';
import { defaults, SPEEDS } from '../store/defaults';
import { IconSpeed, IconExtents, IconFitAll, IconSearch } from './icons';
import { Menu } from './Menu';

const FACES: [FlatView, string, string][] = [
  ['front', 'Front', 'translateZ(var(--h))'],
  ['back', 'Back', 'rotateY(180deg) translateZ(var(--h))'],
  ['side', 'Right', 'rotateY(90deg) translateZ(var(--h))'],
  ['left', 'Left', 'rotateY(-90deg) translateZ(var(--h))'],
  ['top', 'Top', 'rotateX(90deg) translateZ(var(--h))'],
  ['bottom', 'Bottom', 'rotateX(-90deg) translateZ(var(--h))'],
];

// Camera rotation as a CSS matrix: three.js has y up, CSS has y down, so flip y on both sides.
export function cubeTransform(cam: THREE.Camera): string {
  const m = new THREE.Matrix4().extractRotation(cam.matrixWorldInverse).elements;
  const e = [...m];
  for (const i of [1, 4, 6, 9]) e[i] = -e[i];
  return `matrix3d(${e.map((x) => x.toFixed(5)).join(',')})`;
}

// every visible surface, projector and seat (live copies too), seen from the current angle
export const fitAll = () => { const r = resolveScene(app.store.project.value); app.vp.frame([...r.surfaces.filter((s) => s.visible), ...r.projectors, ...r.seats, ...r.cameras].map((x) => x.id), true); };
export const zoomBy = (k: number) => { app.vp.keepReach(); app.vp.orbit.dollyIn(k); app.vp.invalidate(); }; // OrbitControls: a scale under 1 moves in

// Orbit and pan speed. A right-click brings 1x back.
const setSpeed = (moveSpeed: number) => { defaults.value = { ...defaults.value, moveSpeed }; };
function SpeedSlider() {
  const v = defaults.value.moveSpeed, [min, max] = SPEEDS, text = `${v}×`;
  return <label class="move-speed" onContextMenu={(e) => { e.preventDefault(); setSpeed(1); }}>
    <input type="range" data-help="view.speed" min={min} max={max} step={0.1} value={v} style={{ '--at': `${(v - min) / (max - min) * 100}%` }} aria-label="Orbit and pan speed" aria-valuetext={text}
      onInput={(e) => setSpeed(+e.currentTarget.value)} onPointerUp={(e) => e.currentTarget.blur()} />
    <output>{text}</output>
  </label>;
}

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

export function ViewCube() {
  const { vp } = app;
  const cube = useRef<HTMLDivElement>(null);
  useEffect(() => vp.onFrame(() => {
    if (cube.current) cube.current.style.transform = cubeTransform(vp.camera);
  }), []);

  const at = vp.layout.value === 'one' ? undefined : vp.paneRects().find((r) => r.i === vp.activePane.value); // split view: over the active pane
  const h = at?.h ?? vp.paneRects()[0].h;
  const v = vp.view.value;
  const drag = (e: PointerEvent) => {
    if (e.button !== 0) return;
    const el = e.currentTarget as HTMLElement;
    let lx = e.clientX, ly = e.clientY, moved = 0;
    el.setPointerCapture(e.pointerId);
    const move = (m: PointerEvent) => {
      const dx = m.clientX - lx, dy = m.clientY - ly;
      lx = m.clientX; ly = m.clientY; moved += Math.abs(dx) + Math.abs(dy);
      if (moved < 4) return;
      const cur = vp.view.value;
      if (cur !== 'persp' && cur !== 'iso') vp.setView('persp');
      const o = vp.orbit as any;
      const k = 0.012 * defaults.value.moveSpeed; o._rotateLeft(dx * k); o._rotateUp(dy * k); vp.orbit.update(); vp.invalidate();
    };
    const up = (u: PointerEvent) => {
      el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up);
      if (moved < 4) {
        const face = (document.elementFromPoint(u.clientX, u.clientY) as HTMLElement | null)?.closest<HTMLElement>('[data-face]')?.dataset.face as FlatView | undefined;
        if (face) vp.setView(face);
      }
    };
    el.addEventListener('pointermove', move); el.addEventListener('pointerup', up);
  };

  const pick = (on: boolean, name: string, title: string, run: () => void, close: () => void) =>
    <button class="menu-item" role="menuitemradio" aria-checked={on} title={title} onClick={() => { run(); close(); }}>{on ? '✓ ' : ''}{name}</button>;
  return (
    <div class={`viewcube${h < 260 ? ' low' : ''}`} role="group" aria-label="View cube" style={at && { top: `${at.y + 12}px`, right: `calc(100% - ${at.x + at.w - 12}px)` }}>
      <div class="cube-stage" onPointerDown={drag} title="Click a face for that view · drag to turn">
        <div class="cube" ref={cube}>
          {FACES.map(([k, n, t]) => <button key={k} data-face={k} class={v === k ? 'face on' : 'face'} style={{ transform: t }}
            aria-label={`${n} view`} tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') vp.setView(k); }}>{n}</button>)}
        </div>
      </div>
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
        {typeof v !== 'object' && <Menu help="view.speedMenu" name="Speed" align="right" label={<IconSpeed size={16} />}>{() => <SpeedSlider />}</Menu>}
      </div>
      {typeof v !== 'object' && <ZoomSlider bottom={at && at.y + at.h} />}
    </div>
  );
}
