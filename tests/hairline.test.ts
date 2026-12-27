import { describe, expect, it } from 'vitest';
import { ICONS, drawIcon } from '../src/ui/hairline';

describe('icons', () => {
  it.each(Object.keys(ICONS))('%s draws inside its box, at rest and moving', (id) => {
    for (const t of [0, 0.5, 1]) {
      const d = [...drawIcon(id, t).matchAll(/ d="([^"]+)"/g)].map((m) => m[1]).join(' '), n = d.match(/-?[\d.]+/g)!.map(Number);
      expect(d).not.toMatch(/NaN|undefined/);
      expect(n.length).toBeGreaterThan(8); expect(Math.min(...n)).toBeGreaterThan(1); expect(Math.max(...n)).toBeLessThan(47);
    }
  });
});
