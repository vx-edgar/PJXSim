// Lens shift pad: the lens's allowed shift range drawn as its outline, with a dot for the current shift.
// Drag the dot (or use the arrow keys) to move the image; it stops on the outline.
import { useRef } from 'preact/hooks';
import type { LensLimits } from '../model/types';
import { shiftOutline, clampShift, atShiftEdge } from '../model/shift';
import { fmtLen } from '../core/length';

const W = 220, H = 120, PAD = 14;

export function ShiftPad({ limits: L, h, v, image, onInput: put, onDone }: {
  limits: LensLimits; h: number; v: number; image: { width: number; height: number } | null;
  onInput: (h: number, v: number) => void; onDone: () => void;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const onInput = (a: number, b: number) => { if (!ref.current!.closest(':disabled')) put(a, b); }; // a drawing is not switched off with the fields round it
  // Scale each axis to fit, always showing 0 (the lens axis); the pad is a map of %, not to scale between H and V.
  const h0 = Math.min(L.shiftHMin, 0), h1 = Math.max(L.shiftHMax, 0), v0 = Math.min(L.shiftVMin, 0), v1 = Math.max(L.shiftVMax, 0);
  const sx = (W - 2 * PAD) / Math.max(h1 - h0, 1), sy = (H - 2 * PAD) / Math.max(v1 - v0, 1);
  const X = (x: number) => PAD + (x - h0) * sx + (h1 - h0 < 1 ? (W - 2 * PAD) / 2 : 0);
  const Y = (y: number) => H - PAD - (y - v0) * sy - (v1 - v0 < 1 ? (H - 2 * PAD) / 2 : 0);
  const outline = shiftOutline(L).map(([a, b]) => `${X(a)},${Y(b)}`).join(' ');
  const edge = atShiftEdge(L, h, v);
  const fromEvent = (e: PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W, py = ((e.clientY - r.top) / r.height) * H;
    const [a, b] = clampShift(L, h0 + (px - PAD) / sx, v0 + (H - PAD - py) / sy);
    onInput(Math.round(a * 2) / 2, Math.round(b * 2) / 2);
  };
  const key = (e: KeyboardEvent) => {
    const d = e.shiftKey ? 5 : 1, m = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, d], ArrowDown: [0, -d] }[e.key];
    if (!m) return;
    e.preventDefault();
    const [a, b] = clampShift(L, h + m[0], v + m[1]);
    onInput(a, b); onDone();
  };
  const side = (x: number, pos: string, neg: string, size?: number) =>
    `${Math.abs(x).toFixed(0)} % ${x >= 0 ? pos : neg}${size ? ` (${fmtLen(Math.abs(x) / 100 * size)})` : ''}`;
  return (
    <div class="shift-pad" data-help="Shift pad">
      <svg ref={ref} viewBox={`0 0 ${W} ${H}`} role="slider" tabIndex={0} aria-label="Shift pad"
        onContextMenu={(e) => { e.preventDefault(); onInput(0, 0); onDone?.(); }}
        aria-valuetext={`Horizontal ${h.toFixed(0)} %, vertical ${v.toFixed(0)} %`} onKeyDown={key}
        onPointerDown={(e) => { (e.currentTarget as Element).setPointerCapture(e.pointerId); fromEvent(e); }}
        onPointerMove={(e) => { if ((e.currentTarget as Element).hasPointerCapture(e.pointerId)) fromEvent(e); }}
        onPointerUp={onDone}>
        <line class="axis" x1={PAD / 2} x2={W - PAD / 2} y1={Y(0)} y2={Y(0)} />
        <line class="axis" x1={X(0)} x2={X(0)} y1={PAD / 2} y2={H - PAD / 2} />
        <polygon class="range" points={outline} />
        <circle class={edge ? 'dot edge' : 'dot'} cx={X(h)} cy={Y(v)} r="6" />
      </svg>
      <p class="muted small">{side(v, 'up', 'down', image?.height)} · {side(h, 'right', 'left', image?.width)}</p>
    </div>
  );
}
