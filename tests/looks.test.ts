import { test, expect } from 'vitest';
import { LOOKS, LOOK_NAMES, lookCss, lookUniforms, type LookId } from '../src/analysis/looks';

test('ten looks plus the projector colours, Aurora first', () => {
  expect(LOOK_NAMES).toHaveLength(11);
  expect(LOOK_NAMES[0][0]).toBe('aurora'); expect(LOOK_NAMES[10][0]).toBe('projector');
});
test('lit, overlap and shadow stay apart in every look', () => {
  const lum = (c: { r: number; g: number; b: number }) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  for (const id of Object.keys(LOOKS) as LookId[]) {
    const { colours: c, overMix, pattern } = lookUniforms(id), lit = lum(c[1]), over = lum(c[1].clone().lerp(c[3], overMix));
    if (pattern !== 3) expect(over, `${id} overlap`).toBeGreaterThan(lit * 1.15); // Halftone: bigger dots instead
    expect(lum(c[5]), `${id} shadow`).toBeLessThan(lit * 0.5);
  }
});
test('a look this version does not know falls back to Aurora; projector colours have no look', () => {
  expect(lookUniforms('gone' as LookId)).toEqual(lookUniforms('aurora'));
  expect(lookUniforms('projector').pattern).toBe(-1); expect(lookCss('projector')).toBeNull();
});
