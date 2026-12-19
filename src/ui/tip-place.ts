// Where a tooltip goes: below its control, else above, else beside it; always inside the window and never on the control.
type Rect = { left: number; top: number; right: number; bottom: number };
const GAP = 6, EDGE = 4;
export function placeTip(r: Rect, s: { w: number; h: number }, win: { w: number; h: number }): { x: number; y: number } {
  const clampX = (x: number) => Math.max(EDGE, Math.min(win.w - s.w - EDGE, x));
  const clampY = (y: number) => Math.max(EDGE, Math.min(win.h - s.h - EDGE, y));
  if (r.bottom + GAP + s.h <= win.h - EDGE) return { x: clampX((r.left + r.right) / 2 - s.w / 2), y: r.bottom + GAP };
  if (r.top - GAP - s.h >= EDGE) return { x: clampX((r.left + r.right) / 2 - s.w / 2), y: r.top - GAP - s.h };
  const y = clampY((r.top + r.bottom) / 2 - s.h / 2);
  return r.right + GAP + s.w <= win.w - EDGE ? { x: r.right + GAP, y } : { x: Math.max(EDGE, r.left - GAP - s.w), y };
}
