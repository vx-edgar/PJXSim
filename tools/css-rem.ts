// Settings › Interface size: every length in the app's CSS is written in px as drawn at Tight, and built in rem, so one font size on <html> scales it all
// (src/store/defaults.ts sets it). Places measured from the mouse or the window stay real pixels, which CSS zoom would shift.
// Not scaled: lines of 1 px and less, and a length written PX. Sizes set in code go through rem() in src/core/view-prefs.ts.
import type { Plugin } from 'vite';
import { ROOT_PX } from '../src/core/root-px';

export const pxToRem = (css: string) => css.replace(/url\([^)]*\)|(?<![\w#.-])(-?)(\d*\.?\d+)px\b/g, (all, sign, n) => (n === undefined || +n <= 1 ? all : `${sign}${+(n / ROOT_PX).toFixed(5)}rem`));
export const cssRem = (): Plugin => ({ name: 'css-rem', enforce: 'pre', transform: (code, id) => (/\/src\/.*\.css$/.test(id.split('?')[0]) ? { code: pxToRem(code), map: null } : null) });
