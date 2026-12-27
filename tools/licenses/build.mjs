// Writes public/licenses.json: the open source parts we ship, with their license texts (Settings › Open source licenses, share previews).
// Run it after changing package.json or Cargo.toml: node tools/licenses/build.mjs (needs cargo and node_modules).
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { cratesStamp, npmParts } from './list.mjs';

const texts = [], parts = [], missing = [], extra = (n) => readFileSync(`tools/licenses/extra/${n}.txt`, 'utf8');
const textId = (t) => { t = t.replace(/\r/g, '').replace(/[ \t]+$/gm, '').trim(); const i = texts.indexOf(t); return i < 0 ? texts.push(t) - 1 : i; };
// The license files in a folder. Where we may choose, MIT.
function files(dir, license) {
  const all = readdirSync(dir).filter((f) => /^(licen[cs]e|copying|notice|unlicense)/i.test(f) && !/\.spdx$/i.test(f));
  const mit = / AND /.test(license) ? [] : all.filter((f) => /mit(?!0)/i.test(f) || /third-party/i.test(f));
  return (mit.some((f) => /mit/i.test(f)) ? mit : all).map((f) => readFileSync(`${dir}/${f}`, 'utf8'));
}
function add(where, name, version, license, url, found) {
  if (!found.length) missing.push(`${name} ${version} (${license})`);
  parts.push({ where, name, version, license, url, texts: found.map(textId) });
}

const tauri = readFileSync('node_modules/@tauri-apps/api/LICENSE-MIT', 'utf8'); // its plugins only name the license
for (const [name, version] of npmParts()) {
  const dir = `node_modules/${name}`, { license } = JSON.parse(readFileSync(`${dir}/package.json`, 'utf8')), found = files(dir, license);
  if (name === 'pdfjs-dist') for (const n of ['JBIG2', 'OPENJPEG', 'PDFJS_JBIG2', 'PDFJS_OPENJPEG']) found.push(readFileSync(`${dir}/wasm/LICENSE_${n}`, 'utf8')); // the two decoders we ship
  add('app', name, version, license, `https://www.npmjs.com/package/${name}`, found.length || !name.startsWith('@tauri-apps/') ? found : [tauri]);
}

add('app', 'Hairline (icon style)', '', 'MIT', 'https://github.com/lucasmarkes/hairline', [extra('hairline')]);

const crates = new Map(), byName = new Map();
for (const target of ['x86_64-pc-windows-msvc', 'aarch64-apple-darwin', 'x86_64-apple-darwin']) {
  const meta = JSON.parse(execFileSync('cargo', ['metadata', '--format-version', '1', '--locked', '--filter-platform', target], { cwd: 'src-tauri', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'inherit'] }));
  const pkg = new Map(meta.packages.map((p) => [p.id, p])), node = new Map(meta.resolve.nodes.map((n) => [n.id, n])), left = [meta.resolve.root], seen = new Set();
  for (const p of meta.packages) byName.set(p.name, p);
  while (left.length) { // only what is linked into the app: no build tools, tests or macros
    const id = left.pop(); if (seen.has(id)) continue; seen.add(id);
    for (const d of node.get(id).deps) if (d.dep_kinds.some((k) => !k.kind) && !pkg.get(d.pkg).targets.some((t) => t.kind.includes('proc-macro'))) left.push(d.pkg);
  }
  seen.delete(meta.resolve.root);
  for (const id of seen) crates.set(`${pkg.get(id).name} ${pkg.get(id).version}`, pkg.get(id));
}
// Crates that come without their license file: the text from their project.
const from = (crate) => files(dirname(byName.get(crate).manifest_path), byName.get(crate).license);
const WITHOUT = [[/^(objc2|block2|dispatch2)/, () => [extra('objc2')]], [/^webview2-com/, () => [extra('webview2-com')]], [/^selectors$/, () => from('cssparser')], [/^alloc-stdlib$/, () => from('alloc-no-stdlib')], [/^tauri-/, () => [tauri]]];
for (const p of [...crates.values()].sort((a, b) => a.name.localeCompare(b.name, 'en'))) {
  let found = files(dirname(p.manifest_path), p.license);
  if (!found.length) found = WITHOUT.find(([re]) => re.test(p.name))?.[1]() ?? [];
  add('desktop', p.name, p.version, p.license, `https://crates.io/crates/${p.name}/${p.version}`, found);
}
add('desktop', 'Rust standard library', '', 'MIT OR Apache-2.0', 'https://github.com/rust-lang/rust', [extra('rust')]);
add('desktop', 'Microsoft WebView2 loader (Windows)', '', 'BSD-3-Clause', 'https://www.nuget.org/packages/Microsoft.Web.WebView2', [extra('webview2-loader')]);
if (missing.length) throw new Error(`No license text for: ${missing.join(', ')}. Add it to tools/licenses/extra and WITHOUT`);
const strict = parts.filter((p) => /GPL/.test(p.license) && !/ OR /.test(p.license));
if (strict.length) throw new Error(`GPL parts can't go in the app as it is: ${strict.map((p) => p.name).join(', ')}`);
writeFileSync('public/licenses.json', JSON.stringify({ crates: cratesStamp(), parts, texts }));
console.log(`${parts.length} parts, ${texts.length} texts`);
