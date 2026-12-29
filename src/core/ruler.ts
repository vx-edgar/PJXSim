// The rulers along the 3D view (ui/Ruler.tsx): where the lines and numbers stand. No DOM, no scene.

// zero: the screen place that reads 0; px: how far one unit is on screen, negative where the numbers grow to the left or up.
export interface Scale { zero: number; px: number }
export const readAt = (s: Scale, at: number) => (at - s.zero) / s.px;

// The smallest 1, 2 or 5 × 10ⁿ that is not under `least`.
export function niceStep(least: number): number {
  const ten = 10 ** Math.floor(Math.log10(least));
  return (([1, 2, 5].find((k) => k * ten >= least * (1 - 1e-9)) ?? 10) * ten);
}

export interface Tick { at: number; text?: string; mid?: boolean } // text: a long line with its number; mid: the half-way line
export function ticks(s: Scale, length: number, gap: number): Tick[] {
  const step = niceStep(gap / Math.abs(s.px)), parts = Math.round(step / 10 ** Math.floor(Math.log10(step) + 1e-9)) === 2 ? 4 : 10, small = step / parts;
  const [from, to] = [readAt(s, 0), readAt(s, length)].sort((a, b) => a - b), digits = Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
  const out: Tick[] = [];
  for (let i = Math.ceil(from / small); i <= Math.floor(to / small); i++) {
    const at = s.zero + i * small * s.px;
    out.push(i % parts ? { at, mid: i % (parts / 2) === 0 } : { at, text: (i * small || 0).toFixed(digits) });
  }
  return out;
}
