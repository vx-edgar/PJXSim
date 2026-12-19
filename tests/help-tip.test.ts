import { describe, it, expect } from 'vitest';
import { placeTip } from '../src/ui/tip-place';

const win = { w: 1366, h: 700 };
const overlaps = (t: { x: number; y: number }, s: { w: number; h: number }, r: { left: number; top: number; right: number; bottom: number }) =>
  t.x < r.right && t.x + s.w > r.left && t.y < r.bottom && t.y + s.h > r.top;
const rect = (left: number, top: number, w: number, h: number) => ({ left, top, right: left + w, bottom: top + h });

describe('placeTip', () => {
  it('goes below the button with a gap', () => {
    const r = rect(100, 100, 30, 28), t = placeTip(r, { w: 120, h: 40 }, win);
    expect(t.y).toBe(134);
    expect(overlaps(t, { w: 120, h: 40 }, r)).toBe(false);
  });
  it('goes above a button at the bottom edge', () => {
    const r = rect(400, 670, 30, 28), t = placeTip(r, { w: 120, h: 40 }, win);
    expect(t.y + 40).toBeLessThanOrEqual(664);
  });
  it('stays inside the window at the right edge', () => {
    const t = placeTip(rect(1340, 100, 26, 28), { w: 120, h: 40 }, win);
    expect(t.x + 120).toBeLessThanOrEqual(1362);
  });
  it('never covers a tall control with no room above or below: goes beside it', () => {
    const r = rect(300, 10, 200, 680), s = { w: 120, h: 40 }, t = placeTip(r, s, win);
    expect(overlaps(t, s, r)).toBe(false);
  });
});
