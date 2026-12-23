// Histogram: share of the lit area per value as a smooth curve over a range, so peaks and dips show (Edgar).
// Used by the legend and both reports. Values outside the range pile into the end bins, like the colour steps.
import { bandShares } from './stats';
import { rampCss } from './shader';

const BINS = 60;
export function histogramCurve(values: { v: number; area: number }[], lo: number, hi: number): number[] {
  const raw = bandShares(values, lo, hi, BINS), k = [1, 2, 3, 2, 1];
  const sm = raw.map((_, i) => k.reduce((a, w, j) => a + w * raw[Math.min(BINS - 1, Math.max(0, i + j - 2))], 0) / 9);
  const top = Math.max(...sm);
  return top > 0 ? sm.map((x) => x / top) : sm;
}

let uid = 0;
// The curve as an SVG string, filled with the analysis ramp, stretched to its box (width 100 %, height from CSS).
export function histogramSvg(values: { v: number; area: number }[], lo: number, hi: number, stroke = '#fff'): string {
  const h = histogramCurve(values, lo, hi), W = 200, H = 46, id = `hist-ramp-${++uid}`;
  const pts = h.map((y, i) => `${((i + 0.5) / BINS * W).toFixed(1)},${(H - y * (H - 2)).toFixed(1)}`).join(' L');
  const stops = [0, 0.25, 0.5, 0.75, 1].map((t) => `<stop offset="${t}" stop-color="${rampCss(t)}"/>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="display:block;width:100%;height:100%"><defs><linearGradient id="${id}">${stops}</linearGradient></defs>`
    + `<path d="M0,${H} L${pts} L${W},${H} Z" fill="url(#${id})" fill-opacity="0.85"/>`
    + `<path d="M${pts}" fill="none" stroke="${stroke}" stroke-opacity="0.8" stroke-width="1" vector-effect="non-scaling-stroke"/></svg>`;
}
