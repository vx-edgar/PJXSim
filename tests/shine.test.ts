import { describe, expect, it } from 'vitest';
import { seenGain, type Shine } from '../src/model/photometry';
import { MATERIALS } from '../src/library/data/materials';
import { halfOf, mirrorOf, shineOf } from '../src/library/data/shine';
import type { Vec3 } from '../src/model/types';

const rad = Math.PI / 180, silver = shineOf({ gain: 2.4, fabric: 'Silver cinema screen' })!;
const eye = (deg: number): Vec3 => [10 * Math.sin(deg * rad), 0, 10 * Math.cos(deg * rad)], n: Vec3 = [0, 0, 1], o: Vec3 = [0, 0, 0];

describe('gain of a shiny surface from a seat', () => {
  it('is the full gain in the mirror direction and half of it at the half-gain angle', () => {
    expect(seenGain(silver, eye(0), o, n, eye(0))).toBeCloseTo(2.4, 6);
    expect(seenGain(silver, eye(0), o, n, eye(24))).toBeCloseTo(1.2, 6);
    expect(seenGain(silver, eye(-30), o, n, eye(30))).toBeCloseTo(2.4, 6); // a projector on the left is brightest from the right
    expect(seenGain(silver, eye(-30), o, n, eye(-30))).toBeLessThan(0.5);
  });
  it('goes straight on through a rear screen, and mirrors on the projector side', () => {
    const behind: Vec3 = [-3, 0, -5];
    expect(seenGain(silver, behind, o, n, [3, 0, 5], true)).toBeCloseTo(2.4, 6);
    expect(seenGain(silver, behind, o, n, [3, 0, -5], true)).toBeCloseTo(2.4, 6);
  });
  it('comes from the material, the maker\'s fabric or a typed angle; matte has none', () => {
    expect(shineOf({ gain: 1, fabric: 'Matte white screen' })).toBeNull(); expect(shineOf({})).toBeNull();
    expect(halfOf({ screen: 'Projecta Elpro Concept 200x129', fabric: 'Datalux', gain: 1.5 })).toBe(35);
    expect(halfOf({ screen: 'Projecta Elpro Concept 200x129' })).toBe(0);
    expect(shineOf({ gain: 1.8, halfGain: 30 })).toEqual({ rest: 0, extra: 1.8, half: 30 * rad });
    expect(shineOf({ gain: 2.4, fabric: 'Silver cinema screen', halfGain: 0 })).toBeNull();
  });
  it('frosted glass: the narrower it spreads, the brighter in line with the lens, never more light than its gain', () => {
    const lit = (halfGain?: number) => shineOf({ gain: 0.75, through: 0.09, fabric: 'Frosted glass', halfGain })!;
    expect(halfOf({ gain: 0.75, through: 0.09, fabric: 'Frosted glass' })).toBe(8); expect(halfOf({ gain: 0.05, through: 0.87, fabric: 'Clear glass' })).toBe(0);
    expect(shineOf({ gain: 0.6, through: 0.12 })!.half).toBeCloseTo(8 * rad, 6); // typed figures: still frosted
    expect(lit().extra).toBeGreaterThan(5); expect(lit(38).extra).toBeLessThan(2); expect(lit(60).extra).toBeLessThan(lit(38).extra); expect(lit(0)).toBeNull();
    for (const h of [3, 8, 38, 60]) { let sum = 0; for (let i = 0.5; i < 2000; i++) { const t = i / 2000 * Math.PI / 2; sum += Math.sin(2 * t) * lit(h).extra / (1 + (t / lit(h).half) ** 2) * Math.PI / 4000; } expect(sum).toBeCloseTo(0.75, 1); }
  });
  it('only a metal mirrors what is around it: its hot spot\'s share of the light, less than it reflects', () => {
    expect(mirrorOf({ gain: 2.4, fabric: 'Silver cinema screen' })).toBe(0); expect(mirrorOf({ gain: 0.08, through: 0.09, fabric: 'Frosted glass' })).toBe(0); expect(mirrorOf({ gain: 1 })).toBe(0);
    expect(mirrorOf({ gain: 0.7, fabric: 'Matt aluminium' })).toBeCloseTo(0.35, 1); expect(mirrorOf({ gain: 0.15, fabric: 'Glossy metal' })).toBeGreaterThan(0.3);
    expect(mirrorOf({ gain: 0.15, fabric: 'Glossy metal', halfGain: 0 })).toBe(0); expect(mirrorOf({ gain: 0.15, fabric: 'Glossy metal', halfGain: 90 })).toBeLessThanOrEqual(0.9);
  });
  it('no material sends back more light than it gets, and a dull metal as much as its average gain', () => {
    const total = (s: Shine) => { let sum = 0; for (let i = 0.5; i < 900; i++) { const t = i / 900 * Math.PI / 2; sum += 2 * Math.sin(t) * Math.cos(t) * (s.rest + s.extra / (1 + (t / s.half) ** 2)) * Math.PI / 1800; } return sum; };
    for (const m of MATERIALS.flatMap((g) => g.items)) { const s = shineOf({ gain: m.gain, fabric: m.name }); if (s) expect(total(s), m.name).toBeLessThan(0.8); }
    for (const name of ['Galvanised steel', 'Matt aluminium']) { const gain = MATERIALS.flatMap((g) => g.items).find((x) => x.name === name)!.gain; expect(total(shineOf({ gain, fabric: name })!)).toBeCloseTo(gain, 1); }
  });
});
