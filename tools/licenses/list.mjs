// What public/licenses.json is made from and checked against (tests/licenses.test.ts).
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const NODE_ONLY = /^@napi-rs\/canvas|^@rollup\//; // pdfjs uses the first in Node, turbores was built with the second: never in a browser
// The npm packages that end up in the app: [name, version]
export const npmParts = () => Object.entries(JSON.parse(readFileSync('package-lock.json', 'utf8')).packages)
  .filter(([path, p]) => path && !p.dev && !p.devOptional && !p.peer).map(([path, p]) => [path.split('node_modules/').pop(), p.version]).filter(([n]) => !NODE_ONLY.test(n));
// Changes when a Rust crate is added, removed or updated, not when our own version goes up.
export const cratesStamp = () => createHash('sha256').update(readFileSync('src-tauri/Cargo.lock', 'utf8').split('[[package]]')
  .map((b) => /name = "(.*)"\s+version = "(.*)"/.exec(b)).filter((m) => m && m[1] !== 'pjx-sim').map((m) => `${m[1]} ${m[2]}`).join('\n')).digest('hex').slice(0, 16);
