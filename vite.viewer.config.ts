// Builds the share preview's page (viewer.html) into dist/client-page.json: one HTML text with its code and style inside.
// JSON, not .html, so no server rewrites it on the way. src/share/client-file.ts adds the show's data.
import { defineConfig, type Plugin } from 'vite';
import preact from '@preact/preset-vite';
import { cssRem } from './tools/css-rem.ts';
import { libraryFiles } from './tools/library-files.ts';
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const here = (f: string) => fileURLToPath(new URL(f, import.meta.url));

// A module can't be loaded by address from a file on disk, so the code travels squeezed and is unpacked into the page.
const START = (code: string) => `<script type="application/octet-stream" id="pjx-engine">${code}</script>
  <script>
    (function () {
      var says = document.querySelector('#poster p');
      window.pjxFailed = function () { var p = document.getElementById('poster'); if (p) says.textContent = 'This browser can\\'t show the 3D view. ' + first; else document.body.append('This browser can\\'t show the 3D view.'); };
      var first = says.textContent;
      if (!window.DecompressionStream || !document.createElement('canvas').getContext('webgl2')) return pjxFailed();
      says.textContent = 'Opening\\u2026';
      var s = atob(document.getElementById('pjx-engine').textContent), b = new Uint8Array(s.length);
      for (var i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
      new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).text().then(function (code) {
        var e = document.createElement('script'); e.type = 'module'; e.textContent = code; document.body.append(e);
      }).catch(pjxFailed);
    })();
  </script>`;

// The licenses of the open source parts that are in this page, from the list Settings shows.
function licenses(modules: string[]) {
  const used = new Set(modules.map((m) => /.*\/node_modules\/((?:@[^/]+\/)?[^/]+)\//.exec(m)?.[1])), { parts, texts } = JSON.parse(readFileSync(here('public/licenses.json'), 'utf8'));
  const mine = parts.filter((p: any) => p.where === 'app' && used.has(p.name)), gone = [...used].filter((n) => n && !mine.some((p: any) => p.name === n));
  if (!mine.length || gone.length) throw new Error(`client page: no license for ${gone.join(', ') || 'anything'}. Run node tools/licenses/build.mjs`);
  return [...mine.map((p: any) => `${p.name} ${p.version} (${p.license})\n${p.url}\n\n${p.texts.map((t: number) => texts[t]).join('\n\n')}`),
    'People figures: made with the MakeHuman project\'s assets, released under CC0 1.0\nhttps://github.com/makehumancommunity/makehuman/blob/master/LICENSE.md'].join(`\n\n${'-'.repeat(60)}\n\n`).replace(/<\//g, '<\\/'); // it sits in a script element
}

// In writeBundle, not generateBundle: earlier the code still holds Vite's __VITE_PRELOAD__ mark and models fail to load.
const oneFile = (): Plugin => ({
  name: 'client-page',
  writeBundle(o, bundle) {
    const read = (f: string) => readFileSync(`${o.dir}/${f}`, 'utf8'), files = Object.values(bundle);
    const js = files.filter((f) => f.type === 'chunk'), css = files.filter((f) => f.fileName.endsWith('.css'));
    if (js.length !== 1) throw new Error(`client page: expected one script, got ${js.map((f) => f.fileName)}`);
    const icon = Buffer.from(readFileSync(here('src-tauri/icons/icon.svg'))).toString('base64');
    const html = read('viewer.html').replace(/\s*<script type="module"[^>]*><\/script>/, '').replace(/\s*<link rel="stylesheet"[^>]*>/g, '')
      .replace('<!--pjx-icon-->', () => `<link rel="icon" href="data:image/svg+xml;base64,${icon}">\n  <style>${css.map((f) => read(f.fileName)).join('\n')}</style>`)
      .replace('</body>', () => `  <script type="text/plain" id="pjx-licenses">${licenses(js.flatMap((f) => Object.keys(f.modules)))}</script>\n  ${START(gzipSync(read(js[0].fileName), { level: 9 }).toString('base64'))}\n</body>`);
    writeFileSync(here('dist/client-page.json'), JSON.stringify(html));
  },
});

export default defineConfig({
  base: './', publicDir: false,
  plugins: [preact(), cssRem(), libraryFiles(), oneFile()],
  resolve: { alias: [
    { find: /^.*\/node-parts$/, replacement: here('src/viewer/no-webgpu.ts') }, // a share preview always uses the classic renderer
    { find: /^.*\/importers\/load$/, replacement: here('src/viewer/load.ts') }, // its models are packed (src/share/pack-model.ts), so no file readers
  ] },
  build: { outDir: 'node_modules/.pjx-viewer', emptyOutDir: true, modulePreload: false, chunkSizeWarningLimit: 2000, rollupOptions: { input: here('viewer.html'), output: { codeSplitting: false } } },
} as any);
