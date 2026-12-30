// On a tablet: three sliders under the rotate handles (Edgar). Sliding turns about that axis from where it stands and lights up
// its ring; the number on the right is the item's real angle, the one before it the turn so far. Letting go puts the slider back in the middle, ready for the next turn.
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { app } from './app-parts';
import { ringsAt } from '../scene/interact';
import { AXIS_COLOUR } from '../scene/axis-colour';

const AXES = [['x', 'X', AXIS_COLOUR.X], ['y', 'Y', AXIS_COLOUR.Z], ['z', 'Z', AXIS_COLOUR.Y]] as const; // the colours of the rings

export function RotateSliders() {
  const at = document.documentElement.classList.contains('touch') ? ringsAt.value : null, ref = useRef<HTMLDivElement>(null);
  const [now, setNow] = useState<{ axis: string; deg: number } | null>(null);
  useLayoutEffect(() => { // under the rings, and always whole inside its view
    const el = ref.current; if (!el || !at) return;
    const b = app.vp.pad.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight;
    el.style.left = `${Math.max(b.left + 6, Math.min(b.right - w - 6, at.x - w / 2))}px`;
    el.style.top = `${Math.max(b.top + 6, Math.min(b.bottom - h - 6, at.y))}px`;
  });
  if (!at) return null;
  const snap = app.store.project.value.settings.snap, end = () => { app.endTurn(); setNow(null); };
  return <div class="turn-sliders" role="group" aria-label="Rotate" ref={ref}>
    {AXES.map(([axis, name, color], i) => { const deg = now?.axis === axis ? now.deg : 0;
      return <label key={axis} class={now?.axis === axis ? 'on' : ''} style={{ '--axis': color }}><b>{name}</b>
        <input type="range" data-help="rotate.slider" aria-label={`Rotate ${name}`} min={-180} max={180} step={snap.on ? snap.rotateDeg : 1} value={deg}
          onInput={(e) => { const v = +e.currentTarget.value; setNow({ axis, deg: v }); app.turn(axis, v); }} onChange={end} onPointerUp={end} onPointerCancel={end} />
        <span class="turned">{deg ? `${deg > 0 ? '+' : ''}${deg}°` : ''}</span><output aria-label={`Angle ${name}`}>{at.deg[i]}°</output></label>; })}
  </div>;
}
