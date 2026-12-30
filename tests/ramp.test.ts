import { test, expect } from 'vitest';
import { bandCss, rampCss } from '../src/analysis/shader';
import { mapRamp } from '../src/core/view-prefs';
import { RAMPS, rampHex, type RampId } from '../src/analysis/looks';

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

test('Ember gets lighter with every step, and every scale has the seven stops the shaders take', () => {
  mapRamp.value = 'ember';
  const light = Array.from({ length: 12 }, (_, i) => { const [r, g, b] = rgb(bandCss(i, 12)); return 0.21 * r + 0.72 * g + 0.07 * b; });
  mapRamp.value = 'rainbow';
  for (let i = 1; i < 12; i++) expect(light[i], `band ${i}`).toBeGreaterThan(light[i - 1] + 5);
  for (const r of Object.values(RAMPS)) expect(r.hex).toHaveLength(7);
  expect(rampHex('gone' as RampId)).toBe(RAMPS.rainbow.hex);
});
