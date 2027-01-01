import { describe, expect, it } from 'vitest';
import { createPacer, stillRatio } from '../src/scene/pacer';

const move = (p: ReturnType<typeof createPacer>, cost: (scale: number) => number, n = 60) => { p.start(); for (let i = 0; i < n; i++) p.frame(cost(p.scale)); };

describe('pacer: sharpness while moving', () => {
  it('stays sharp at 60 a second when frames are quick', () => {
    const p = createPacer(); move(p, () => 16.7);
    expect(p.scale).toBe(1); expect(p.gap).toBeLessThan(16);
  });
  it('drops the ratio until frames are quick again when pixels are the limit', () => {
    const p = createPacer(); move(p, (s) => 45 * s * s);
    expect(p.scale).toBeLessThan(0.8); expect(p.scale).toBeGreaterThanOrEqual(0.5); expect(p.gap).toBeLessThan(16);
  });
  it('goes back to sharp and draws less often when fewer pixels do not help', () => {
    const p = createPacer(); move(p, () => 60, 120);
    expect(p.scale).toBe(1); expect(p.gap).toBe(30);
    move(p, () => 60); expect(p.scale).toBe(1); // and does not try again at once
  });
  it('wins sharpness back after easy movements', () => {
    const p = createPacer(); move(p, (s) => 45 * s * s); const low = p.scale;
    for (let i = 0; i < 12; i++) move(p, () => 10);
    expect(p.scale).toBeGreaterThan(low);
  });
  it('one hitch changes nothing', () => {
    const p = createPacer(); p.start(); for (let i = 0; i < 60; i++) p.frame(i === 30 ? 60 : 12);
    expect(p.scale).toBe(1);
  });
  it('a long hitch now and then changes nothing, at any point of a movement (Chrome at 120 Hz)', () => {
    for (let at = 0; at < 40; at++) {
      const p = createPacer(); p.start();
      for (let i = 0; i < 90; i++) { p.frame(i % 40 === at ? 150 : 18); expect(p.scale).toBe(1); expect(p.gap).toBeLessThan(16); }
    }
  });
});

it('a still view is as sharp as the screen, up to the pixels of a 4K picture', () => {
  expect(stillRatio(1440, 900, 2)).toBe(2); expect(stillRatio(1440, 900, 1)).toBe(1); expect(stillRatio(390, 800, 3)).toBe(2);
  const r = stillRatio(3240, 2000, 2); // most of an 8K display
  expect(r).toBeGreaterThan(1.1); expect(3240 * r * 2000 * r).toBeLessThanOrEqual(3840 * 2160 + 1);
  const huge = stillRatio(5120, 2880, 1); expect(5120 * huge * 2880 * huge).toBeLessThanOrEqual(3840 * 2160 + 1); // 4K is the most, on any screen
  const pad = stillRatio(1600, 1162, 2, true); expect(1600 * pad * 1162 * pad).toBeLessThanOrEqual(2560 * 1440 + 1); expect(pad).toBeGreaterThan(1.3); // an iPad: less, or Safari ends the page
});
