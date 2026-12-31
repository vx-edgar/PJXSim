import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { cssRem } from './tools/css-rem.ts';
import { libraryFiles } from './tools/library-files.ts';
import { version } from './package.json' with { type: 'json' };
import { accessLine, lineTrouble, readAccessLine } from './src/access/line.ts';

// Access codes: with PJX_ACCESS set (a secret in GitHub's settings) the app opens only for people with a code. Without it, for everyone.
// The desktop's part stays out of the web page, which doesn't need it.
const line = process.env.PJX_ACCESS?.trim(), ids = line ? readAccessLine(line) : null;
if (line && !ids) throw new Error(`PJX_ACCESS is not a whole access line: ${lineTrouble(line)}. Copy it again from Settings → Access codes`);
// Without them nobody could sign in to the desktop app, and a published version can't be changed.
if (ids && process.env.TAURI_ENV_PLATFORM && !(ids.desktopId && ids.desktopSecret)) throw new Error('PJX_ACCESS has no Desktop client ID or secret. Fill both in under Settings → Shared folder, then copy the access line again');
const access = ids && accessLine(process.env.TAURI_ENV_PLATFORM ? ids : { ...ids, desktopId: '', desktopSecret: '' });

// The big shader is text, so its comments would go along in the app's first download (7 KB).
const shaderNotes = { name: 'shader-notes', enforce: 'pre' as const, apply: 'build' as const, transform: (code: string, id: string) => id.endsWith('/analysis/shader.ts') ? { code: code.replace(/(^|\s)\/\/.*$/gm, '$1'), map: null } : undefined };

// base './' so dist/ opens from any folder on a simple static server.
export default defineConfig({
  base: './',
  define: { __BUILD__: JSON.stringify({ version, at: Date.now() }) }, // Home shows it
  plugins: [preact(), cssRem(), libraryFiles(), shaderNotes, { name: 'access', transformIndexHtml: () => access ? [{ tag: 'meta', attrs: { name: 'pjx-access', content: access }, injectTo: 'head' }] : [] }],
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
} as any);
