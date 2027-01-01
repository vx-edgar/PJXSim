// Orientation cube over the top right of the 3D view: it turns with the camera. Click a face for that flat view,
// drag it to orbit. With a mouse: World / Object (the axes the handles follow) above it, ISO, 3D and the zoom buttons under it while the mouse is on it, and the speed slider.
// On a tablet instead: a rail of buttons and a zoom slider, CubeTablet.tsx (Edgar, 2026-12-29).
import type { ComponentChild } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import * as THREE from 'three';
import { app } from './app-parts';
import { resolveScene } from '../model/scene';
import type { FlatView } from '../scene/viewport';
import { gizmoSpace } from '../scene/interact';
import { uiScale } from '../core/view-prefs';
import { defaults, SPEEDS } from '../store/defaults';
import { IconSpeed, IconExtents, IconFitAll, IconFrame, IconMinus, IconPlus } from './icons';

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
export const setSpeed = (moveSpeed: number) => { defaults.value = { ...defaults.value, moveSpeed }; };
function SpeedSlider() {
  const v = defaults.value.moveSpeed, [min, max] = SPEEDS, text = `${v}×`;
  return <label class="move-speed" onContextMenu={(e) => { e.preventDefault(); setSpeed(1); }}>
    <IconSpeed size={16} />
    <input type="range" data-help="view.speed" min={min} max={max} step={0.1} value={v} style={{ '--at': `${(v - min) / (max - min) * 100}%` }} aria-label="Orbit and pan speed" aria-valuetext={text}
      onInput={(e) => setSpeed(+e.currentTarget.value)} onPointerUp={(e) => e.currentTarget.blur()} />
    <output>{text}</output>
  </label>;
}

export function ViewCube({ tablet }: { tablet?: ComponentChild }) { // tablet: what stands there instead of the mouse's buttons (CubeTablet.tsx)
  const { vp } = app;
  const cube = useRef<HTMLDivElement>(null);
  useEffect(() => vp.onFrame(() => {
    if (cube.current) cube.current.style.transform = cubeTransform(vp.camera);
  }), []);

  const at = vp.layout.value === 'one' ? undefined : vp.paneRects().find((r) => r.i === vp.activePane.value); // split view: over the active pane
  const h = at?.h ?? vp.paneRects()[0].h; // how much room the speed slider has under the cube (style.css)
  const v = vp.view.value, none = !app.store.selection.value.length;
  const drag = (e: PointerEvent) => {
    if (e.button !== 0) return;
    const el = e.currentTarget as HTMLElement;
    let lx = e.clientX, ly = e.clientY, turning = false;
    const slop = e.pointerType === 'mouse' ? 4 : 10; // the tip of a Pencil never stands still, so a tap is how far it got, not the way it made
    el.setPointerCapture(e.pointerId);
    const move = (m: PointerEvent) => {
      if (m.pointerId !== e.pointerId) return; // the hand that rests on the glass
      if (!turning && Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) < slop) return;
      turning = true;
      const dx = m.clientX - lx, dy = m.clientY - ly;
      lx = m.clientX; ly = m.clientY;
      const cur = vp.view.value;
      if (cur !== 'persp' && cur !== 'iso') vp.setView('persp');
      const o = vp.orbit as any;
      const k = 0.012 * defaults.value.moveSpeed; o._rotateLeft(dx * k); o._rotateUp(dy * k); vp.orbit.update(); vp.invalidate();
    };
    const up = (u: PointerEvent) => {
      if (u.pointerId !== e.pointerId) return;
      el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up);
      if (!turning && u.type === 'pointerup') {
        const face = (document.elementFromPoint(u.clientX, u.clientY) as HTMLElement | null)?.closest<HTMLElement>('[data-face]')?.dataset.face as FlatView | undefined;
        if (face) vp.setView(face);
      }
    };
    el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  };

  return (
    <div class={`viewcube${h < 260 ? ' low' : ''}${h < 344 * uiScale.value ? ' short' : h < 520 * uiScale.value ? ' lower' : h < 860 * uiScale.value ? ' mid' : ''}`} role="group" aria-label="View cube" style={{ '--h': `${h}px`, ...(at && { top: `${at.y + 12}px`, right: `calc(100% - ${at.x + at.w - 12}px)` }) }}>
      {!tablet && <>
        {typeof v !== 'object' && <SpeedSlider />}
        <div class="cube-modes axes" role="radiogroup" aria-label="Handle axes">
          {([['world', 'World'], ['local', 'Object']] as const).map(([k, n]) => <button key={k} role="radio" aria-checked={gizmoSpace.value === k} class={gizmoSpace.value === k ? 'on' : ''}
            title={k === 'world' ? 'Handles follow the world X / Y / Z' : "Handles follow the selected object's own axes"} onClick={() => { gizmoSpace.value = k; }}>{n}</button>)}
        </div>
      </>}
      <div class="cube-stage" onPointerDown={drag} title="Click a face for that view · drag to turn">
        <div class="cube" ref={cube}>
          {FACES.map(([k, n, t]) => <button key={k} data-face={k} class={v === k ? 'face on' : 'face'} style={{ transform: t }}
            aria-label={`${n} view`} tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') vp.setView(k); }}>{n}</button>)}
        </div>
      </div>
      {tablet || <>
        <div class="cube-modes">
          <button class={v === 'iso' ? 'on' : ''} aria-pressed={v === 'iso'} title="Isometric, no perspective" onClick={() => vp.setView('iso')}>ISO</button>
          <button class={v === 'persp' ? 'on' : ''} aria-pressed={v === 'persp'} title="Perspective view, from the last ISO angle or where you left it" onClick={() => vp.setView('persp')}>3D</button>
        </div>
        <div class="cube-modes zoom">
          <button aria-label="Zoom out" onClick={() => zoomBy(1.25)}><IconMinus size={14} /></button>
          <button aria-label="Zoom in" onClick={() => zoomBy(0.8)}><IconPlus size={14} /></button>
          <button aria-label="Zoom extents" onClick={() => vp.frame()}><IconExtents size={14} /></button>
          <button aria-label="Frame selection" disabled={none} onClick={app.actions.frameSelection}><IconFrame size={14} /></button>
          <button aria-label="Fit all" onClick={fitAll}><IconFitAll size={14} /></button>
        </div>
      </>}
    </div>
  );
}
