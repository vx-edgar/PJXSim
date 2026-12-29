import { expect, test } from 'vitest';
import { niceStep, readAt, ticks } from '../src/core/ruler';

test('steps are 1, 2 or 5 times a power of ten', () => {
  expect([0.3, 1, 1.1, 2.1, 5.1, 730].map(niceStep)).toEqual([0.5, 1, 2, 5, 10, 1000]);
});
test('numbers stand where they read, also where they grow the other way', () => {
  for (const s of [{ zero: 100, px: 0.1 }, { zero: 900, px: -0.1 }, { zero: -5000, px: 37 }]) {
    const all = ticks(s, 800, 70), named = all.filter((t) => t.text !== undefined);
    expect(named.length).toBeGreaterThan(2);
    for (const t of named) expect(+t.text!).toBeCloseTo(readAt(s, t.at), 6);
    expect(Math.abs(named[1].at - named[0].at)).toBeGreaterThanOrEqual(70);
    expect(all.every((t) => t.at >= -1e-6 && t.at <= 800 + 1e-6)).toBe(true);
    expect(all.length).toBeLessThan(130);
  }
  expect(ticks({ zero: 0, px: 200 }, 400, 70).filter((t) => t.text).map((t) => t.text)).toEqual(['0.0', '0.5', '1.0', '1.5', '2.0']);
});
