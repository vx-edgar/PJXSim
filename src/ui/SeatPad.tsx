// On a tablet there is no keyboard: W A S D as buttons at the bottom left of a seat or person view. Holding one is the same as holding the key.
import { useEffect, useRef } from 'preact/hooks';
import { app } from './app-parts';
import { held } from '../scene/interact';

const KEYS = [['w', 'Look up'], ['a', 'Look left'], ['s', 'Look down'], ['d', 'Look right']] as const;

export function SeatPad() {
  const { vp } = app, v = vp.view.value;
  return document.documentElement.classList.contains('touch') && typeof v === 'object' && 'seat' in v ? <Pad /> : null;
}

function Pad() {
  const { vp } = app, ref = useRef<HTMLDivElement>(null), r = vp.paneRects().find((x) => x.i === vp.activePane.value);
  useEffect(() => vp.onFrame(() => { // above the legend or the clearance list where they would lie over it; both change size by themselves
    const el = ref.current; if (!el) return;
    const at = el.getBoundingClientRect(), up = parseFloat(el.style.marginTop) || 0, low = at.bottom - up;
    const tops = [...el.parentElement!.querySelectorAll(':scope > :is(.legend, .clearance-panel)')].map((x) => x.getBoundingClientRect())
      .filter((b) => b.width && b.left < at.right && b.right > at.left && b.top < low && b.bottom > low - at.height).map((b) => b.top - low);
    const next = Math.round(Math.min(0, ...tops)); if (Math.abs(next - up) >= 1) el.style.marginTop = `${next}px`;
  }), []);
  useEffect(() => () => held.clear(), []); // the view closed under the finger
  if (!r) return null;
  return <div class="seat-pad" role="group" aria-label="Look around" ref={ref} style={{ left: `${r.x}px`, top: `${r.y + r.h}px` }}>
    {KEYS.map(([k, name]) => <button key={k} class={`btn ${k}`} data-help={`seat.${k}`} aria-label={name} onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); held.add(k); }} onLostPointerCapture={() => held.delete(k)}>{k.toUpperCase()}</button>)}
  </div>;
}
