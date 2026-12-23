import { test, expect } from 'vitest';
import { fmtLen, fmtLens, lenFactor, parseLen } from '../src/core/length';

test('lengths show in the chosen unit; data stays metres', () => {
  expect(fmtLen(1.2345)).toBe('1.23 m');
  expect(fmtLen(1.2345, 'mm')).toBe('1235 mm');
  expect(fmtLen(1.2346, 'cm')).toBe('123.5 cm');
  expect(fmtLen(0.0254, 'in')).toBe('1.00 in');
  expect(fmtLens([2, 0.5], ' × ', 'cm')).toBe('200.0 × 50.0 cm');
  expect(5 * lenFactor('mm') / lenFactor('mm')).toBe(5);
});

test('typed lengths: the unit shown, or the one written', () => {
  expect(parseLen('2.5')).toBe(2.5);
  expect(parseLen('2,5 m', 'mm')).toBe(2.5);
  expect(parseLen('2500', 'mm')).toBe(2.5);
  expect(parseLen('-250cm')).toBe(-2.5);
  expect(parseLen('10"')).toBeCloseTo(0.254, 9);
  expect(parseLen('abc')).toBeNull(); expect(parseLen('')).toBeNull(); expect(parseLen('3 parsecs')).toBeNull();
});
