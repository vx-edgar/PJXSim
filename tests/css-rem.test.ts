import { expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { pxToRem } from '../tools/css-rem';

test('lengths follow the interface size; hairlines, PX and pictures do not', () => {
  expect(pxToRem('a { margin: -25px 1px .5px 12.5px; font: 12.5PX/1.4 x; border: 1px solid; }')).toBe('a { margin: -2rem 1px .5px 1rem; font: 12.5PX/1.4 x; border: 1px solid; }');
  expect(pxToRem('b { width: calc(100% - 125px); --l: url("data:x 26px"); height: min(var(--hw, 50px), 2.5px) }')).toBe('b { width: calc(100% - 10rem); --l: url("data:x 26px"); height: min(var(--hw, 4rem), 0.2rem) }');
});
// rem in @media ignores <html>'s font size, so a width there would be wrong at every interface size: "@container page" counts right.
test('no window widths in @media', () => {
  for (const f of ['src/ui/style.css', 'src/viewer/viewer.css']) expect(readFileSync(f, 'utf8')).not.toMatch(/@media[^{]*\d(px|rem)/);
});
