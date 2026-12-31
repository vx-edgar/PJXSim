// What the app must know of public/library/<brand>-meshes.json without reading them: which brands are a download (all but
// Panasonic), how big each is, and the size of every shape, for the box that stands in for it. Worked out at each build, so
// nothing has to be run after a mesh file changes. The desktop build leaves the downloads out of the installer.
import type { Plugin } from 'vite';
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';
import { readFileSync, readdirSync, rmSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
// @ts-expect-error a plain script, without types
import { unpack } from './library/mesh-pack.mjs';

const DIR = fileURLToPath(new URL('../public/library/', import.meta.url)), END = '-meshes.json', SHIPPED = 'panasonic', NAME = 'virtual:library-files', SIZES = 'virtual:library-sizes'; // the sizes are a part of their own: many, and not needed for the first picture
const desktop = !!process.env.TAURI_ENV_PLATFORM;
let made: Record<string, string> | undefined;

function facts() {
  const files: Record<string, { hash: string; bytes: number; gz: number }> = {}, sizes: Record<string, number[]> = {};
  for (const f of readdirSync(DIR).filter((x) => x.endsWith(END))) {
    const raw = readFileSync(DIR + f), brand = f.slice(0, -END.length);
    if (brand !== SHIPPED) files[brand] = { hash: createHash('sha256').update(raw).digest('hex').slice(0, 12), bytes: raw.length, gz: gzipSync(raw).length };
    for (const [key, m] of Object.entries<{ q: number; p: string }>(JSON.parse(raw.toString()).meshes)) {
      const b = Buffer.from(unpack(m).p, 'base64'), box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
      for (let i = 0; i < b.length / 2; i++) { const v = b.readInt16LE(i * 2), a = i % 3; box[a] = Math.min(box[a], v); box[a + 3] = Math.max(box[a + 3], v); }
      sizes[key] = box.map((v) => +(v * m.q).toFixed(4));
    }
  }
  // The desktop app takes them from this repo at the very commit it was built from, so an older app never gets a newer file.
  const from = desktop ? `https://raw.githubusercontent.com/vx-edgar/PJXSim/${process.env.GITHUB_SHA ?? execSync('git rev-parse HEAD').toString().trim()}/public/library/` : '';
  return { [NAME]: `export default ${JSON.stringify({ from, files })}`, [SIZES]: `export default ${JSON.stringify(sizes)}` };
}

export const libraryFiles = (): Plugin => {
  let out = '';
  return {
    name: 'library-files',
    configResolved(c) { out = c.build.outDir; },
    resolveId: (id) => (id === NAME || id === SIZES ? `\0${id}` : undefined),
    load: (id) => (id === `\0${NAME}` || id === `\0${SIZES}` ? (made ??= facts())[id.slice(1)] : undefined),
    closeBundle() { if (desktop) for (const f of readdirSync(DIR)) if (f.endsWith(END) && f !== SHIPPED + END) rmSync(`${out}/library/${f}`, { force: true }); },
  };
};
