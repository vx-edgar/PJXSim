import { expect, it } from 'vitest';
import { simplified } from '../src/scene/simplify';

it('thousands of small boxes on a wide site keep a light copy', async () => {
  const pos: number[] = [], idx: number[] = [];
  for (let i = 0; i < 4000; i++) { const b = pos.length / 3; for (let k = 0; k < 8; k++) pos.push((i % 64) * 8 + (k & 1), (k >> 1) & 1, Math.floor(i / 64) * 8 + (k >> 2)); idx.push(...[0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6, 0, 1, 4, 1, 5, 4, 2, 6, 3, 3, 6, 7, 0, 4, 2, 2, 4, 6, 1, 3, 5, 3, 7, 5].map((k) => k + b)); }
  const s = await simplified({ pos: new Float32Array(pos), idx: new Uint32Array(idx) });
  expect(s.pos.length).toBeGreaterThan(9 * 100); expect(s.pos.length).toBeLessThan(idx.length * 3);
});
