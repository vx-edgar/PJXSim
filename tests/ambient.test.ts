import { describe, it, expect } from 'vitest';
import { STOPS, luxAtStop, nearestStop, stopOfLux } from '../src/viewer/ambient';
import { AMBIENT_PRESETS } from '../src/model/photometry';

describe('ambient slider', () => {
  it('has one stop per light level, darkest first, and names every preset', () => {
    expect(STOPS.map((s) => s.lux)).toEqual([...STOPS.map((s) => s.lux)].sort((a, b) => a - b));
    expect(STOPS.flatMap((s) => s.names).sort()).toEqual(AMBIENT_PRESETS.map((x) => x.name).sort());
  });
  it('goes there and back', () => {
    STOPS.forEach((s, i) => { expect(luxAtStop(i)).toBe(s.lux); expect(stopOfLux(s.lux)).toBe(i); });
    for (const lux of [3, 80, 300, 600]) expect(luxAtStop(stopOfLux(lux))).toBeCloseTo(lux, 5);
  });
  it('stays at the end for more light than the last stop, and names the nearest place', () => {
    expect(stopOfLux(9999)).toBe(STOPS.length - 1); expect(nearestStop(14).lux).toBe(15); expect(nearestStop(0).lux).toBe(0);
  });
});
