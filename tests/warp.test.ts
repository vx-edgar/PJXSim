import { expect, test } from 'vitest';
import { flatContent, gridSize } from '../src/model/warp';
import { createSurface } from '../src/model/project';

test('the flat picture is the content of the surface the projector aims at, else the first that has any', () => {
  const plain = createSurface('wall'), a = { ...createSurface('wall'), image: 'img' }, b = { ...createSurface('wall'), pattern: 'checker' as const }, off = { ...a, id: 'off', visible: false };
  expect(flatContent([plain, off], plain.id)).toBeNull();
  expect(flatContent([plain, a, b], b.id)?.pattern).toBe('checker');
  expect(flatContent([plain, a, b], plain.id)).toEqual({ pattern: 'image', patternOptions: { imageAssetId: 'img' } });
});
test('the grid has 5 to 14 squares across, in a round size', () => { for (const w of [0.6, 1, 3, 8, 15, 27, 60, 130]) { const n = w / gridSize(w); expect(n).toBeGreaterThan(5); expect(n).toBeLessThanOrEqual(14); } });
