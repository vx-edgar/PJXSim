// On a tablet there is no keyboard for W A S D: a joystick at the bottom left of a seat or person view turns the head, faster the further it is pushed.
import { useEffect, useRef } from 'preact/hooks';
import { app } from './app-parts';
import { stick } from '../scene/interact';

export function SeatStick() {
  const { vp } = app, v = vp.view.value;
  return document.documentElement.classList.contains('touch') && typeof v === 'object' && 'seat' in v ? <Stick /> : null;
}

function Stick() {
  const { vp } = app, ref = useRef<HTMLButtonElement>(null), knob = useRef<HTMLElement>(null), r = vp.paneRects().find((x) => x.i === vp.activePane.value);
  useEffect(() => vp.onFrame(() => { // above the legend or the clearance list where they would lie over it; both change size by themselves
    const el = ref.current; if (!el) return;
    const at = el.getBoundingClientRect(), up = parseFloat(el.style.marginTop) || 0, low = at.bottom - up;
    const tops = [...el.parentElement!.querySelectorAll(':scope > :is(.legend, .clearance-panel, .lens-ring)')].map((x) => x.getBoundingClientRect())
      .filter((b) => b.width && b.left < at.right && b.right > at.left && b.top < low && b.bottom > low - at.height).map((b) => b.top - 8 - low);
    const next = Math.round(Math.min(0, ...tops)); if (Math.abs(next - up) >= 1) el.style.marginTop = `${next}px`;
  }), []);
  const push = (x: number, y: number) => { stick.x = x; stick.y = y; };
  useEffect(() => () => push(0, 0), []); // the view closed under the finger
  if (!r) return null;
  const move = (e: PointerEvent) => {
    const el = ref.current!; if (!el.hasPointerCapture(e.pointerId)) return;
    const b = el.getBoundingClientRect(), reach = (b.width - knob.current!.offsetWidth) / 2, x = e.clientX - b.left - b.width / 2, y = e.clientY - b.top - b.height / 2;
    const k = 1 / Math.max(reach, Math.hypot(x, y)); // the knob stays inside the ring
    push(x * k, -y * k); knob.current!.style.transform = `translate(${x * k * reach}px, ${y * k * reach}px)`;
  };
  return <button ref={ref} class="seat-stick" data-help="seat.stick" aria-label="Look around" style={{ left: `${r.x}px`, top: `${r.y + r.h}px` }} onContextMenu={(e) => e.preventDefault()}
    onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); move(e); }} onPointerMove={move} onLostPointerCapture={() => { push(0, 0); knob.current!.style.transform = ''; }}><i ref={knob} /></button>;
}
