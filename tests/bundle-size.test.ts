// The app's first download: the WebGPU renderer, model loaders, PDF reader and SketchUp parser load only when used.
// Runs against the last `npm run build`; skipped when there is none.
import { describe, it, expect } from 'vitest';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';

const dir = 'dist/assets';
describe.skipIf(!existsSync(dir))('bundle size', () => {
  it('main chunk under 1.5 MB (it was 2.08 MB)', () => {
    const main = readdirSync(dir).filter((f) => /^index-.*\.js$/.test(f)).map((f) => statSync(`${dir}/${f}`).size);
    expect(main.length).toBe(1);
    expect(main[0]).toBeLessThan(1_500_000);
  });
  it('the WebGPU parts are their own chunk', () => {
    expect(readdirSync(dir).some((f) => f.startsWith('node-parts-'))).toBe(true);
  });
});
describe.skipIf(!existsSync('dist/client-page.json'))('client page', () => {
  it('is one page under 900 KB that loads nothing else', () => {
    const page: string = JSON.parse(readFileSync('dist/client-page.json', 'utf8'));
    expect(page.length).toBeLessThan(900_000);
    expect(page).toContain('<!--pjx-client-data-->'); expect(page).not.toMatch(/<script[^>]*\ssrc=|<link rel="stylesheet"/);
  });
});
