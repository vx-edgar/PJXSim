import { expect, test } from 'vitest';
import { PICKED, POINTED, useAccent } from '../src/scene/outline';

test('selected takes the accent, hover its opposite on the colour wheel, both light enough to see', () => {
  const of = (accent: string) => { useAccent(accent); return [PICKED.getHexString(), POINTED.getHexString()]; };
  expect(of('#ff4040')).toEqual(['ff4040', '40ffff']);
  expect(of('#4f8bff')).toEqual(['4f8bff', 'ffc34f']);
  expect(of('#b0b0b0')).toEqual(['b0b0b0', '00ffff']); // a grey has no opposite
  const light = () => [PICKED, POINTED].map((c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b);
  of('#ffd60a'); expect(light()[1]).toBeCloseTo(0.3); expect(POINTED.b).toBeGreaterThan(POINTED.r * 2); // yellow: a light blue, not a dark one
  of('#000010'); expect(light()[0]).toBeCloseTo(0.12);
});
