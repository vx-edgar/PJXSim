import { test, expect } from 'vitest';
import { bandCss, rampCss } from '../src/analysis/shader';

const rgb = (s: string) => s.match(/\d+/g)!.map(Number);
test('legend bands are clearly different from their neighbours and span the whole ramp', () => {
  for (const [steps, min] of [[4, 150], [6, 100], [8, 70]]) {
    const c = Array.from({ length: steps }, (_, i) => rgb(bandCss(i, steps)));
    for (let i = 1; i < steps; i++) expect(Math.hypot(...c[i].map((v, k) => v - c[i - 1][k])), `${steps} steps, band ${i}`).toBeGreaterThan(min);
  }
  expect(bandCss(0, 8)).toBe(rampCss(0));
  expect(bandCss(7, 8)).toBe('rgb(232,32,42)'); // high end red
  expect(rampCss(0)).toBe('rgb(58,47,191)'); // low end deep blue
});
