import { test, expect, vi } from 'vitest';
import { fromBase64, toBase64 } from '../src/importers/load';

const bytes = (n: number) => Uint8Array.from({ length: n }, (_, i) => (i * 7919) >> 3 & 255);
const both = () => { for (const n of [0, 1, 2, 3, 100, 24575, 24576, 24577, 100_001]) { const b = bytes(n), t = toBase64(b); expect(t).toBe(Buffer.from(b).toString('base64')); expect(Buffer.from(fromBase64(t)).equals(Buffer.from(b))).toBe(true); } };

test('a model file comes back from the project byte for byte', both);
test('also in browsers that need it done in pieces', () => {
  const p = Uint8Array.prototype as any, c = Uint8Array as any, was = [p.toBase64, c.fromBase64];
  p.toBase64 = undefined; c.fromBase64 = undefined; vi.resetModules();
  try { both(); } finally { [p.toBase64, c.fromBase64] = was; }
});
