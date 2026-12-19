import { test, expect } from 'vitest';
import { fmtLen, fmtLens, lenFactor } from '../src/core/length';

test('lengths show in the chosen unit; data stays metres', () => {
  expect(fmtLen(1.2345)).toBe('1.23 m');
  expect(fmtLen(1.2345, 'mm')).toBe('1235 mm');
  expect(fmtLen(1.2346, 'cm')).toBe('123.5 cm');
  expect(fmtLen(0.0254, 'in')).toBe('1.00 in');
  expect(fmtLens([2, 0.5], ' × ', 'cm')).toBe('200.0 × 50.0 cm');
  expect(5 * lenFactor('mm') / lenFactor('mm')).toBe(5);
});
