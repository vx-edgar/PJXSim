// The app's first download: the WebGPU renderer, model loaders, PDF reader and SketchUp parser load only when used.
// Runs against the last `npm run build`; skipped when there is none.
import { describe, it, expect } from 'vitest';
import { existsSync, readdirSync, statSync } from 'node:fs';

const dir = 'dist/assets';
describe.skipIf(!existsSync(dir))('bundle size', () => {
  it('main chunk under 1.45 MB (it was 2.08 MB)', () => {
    const main = readdirSync(dir).filter((f) => /^index-.*\.js$/.test(f)).map((f) => statSync(`${dir}/${f}`).size);
    expect(main.length).toBe(1);
    expect(main[0]).toBeLessThan(1_450_000);
  });
  it('the WebGPU parts are their own chunk', () => {
    expect(readdirSync(dir).some((f) => f.startsWith('node-parts-'))).toBe(true);
  });
});
