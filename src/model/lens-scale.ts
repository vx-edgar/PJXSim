// The scale of the lens list: throw ratios on a logarithmic line, so 0.4 to 0.8 is as long as 4 to 8. Places in % of its width.
export function lensScale(lenses: { throwMin: number; throwMax: number }[], now?: number) {
  const all = [0.8, 2.2, ...(now ? [now] : []), ...lenses.flatMap((l) => [l.throwMin, l.throwMax])]; // at least 0.8 to 2.2, so one lens alone still reads as short or long
  const lo = Math.min(...all) / 1.1, hi = Math.max(...all) * 1.1;
  const at = (t: number) => (100 * Math.log(t / lo)) / Math.log(hi / lo);
  return { at, ticks: [0.2, 0.5, 1, 2, 5, 10, 20].filter((t) => t > lo && t < hi) };
}
