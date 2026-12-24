import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { slug } from '../src/ui/markdown';

const dir = 'public/guide/', read = (f: string) => readFileSync(dir + f, 'utf8');
const index: { part: string; file: string; title: string }[] = JSON.parse(read('index.json'));

test('the guide: every chapter is listed under its own title, and every link and picture exists', () => {
  expect(index.map((c) => c.file).sort()).toEqual(readdirSync(dir).filter((f) => f.endsWith('.md')).sort());
  const bad: string[] = [], pictures = new Set<string>();
  for (const { file, title } of index) {
    const text = read(file); if (!text.startsWith(`# ${title}\n`)) bad.push(`${file}: title`);
    for (const [, p] of text.matchAll(/!\[[^\]]*\]\(img\/([^)]+)\)/g)) { pictures.add(p); if (!existsSync(`${dir}img/${p}`)) bad.push(`${file}: no picture ${p}`); }
    for (const [, to, h] of text.matchAll(/\]\((\d\d-[^)#]+)(?:#([^)]+))?\)/g)) if (!existsSync(dir + to) || (h && ![...read(to).matchAll(/^#+ (.*)$/gm)].some((m) => slug(m[1]) === h))) bad.push(`${file}: ${to}#${h}`);
  }
  expect(bad).toEqual([]);
  expect(readdirSync(`${dir}img`).filter((p) => !pictures.has(p))).toEqual([]);
});

test('All features lists every part of the guide that says what it is for', () => {
  const all = read('02-all-features.md'), missing: string[] = [];
  for (const { file } of index) for (const s of read(file).split(/^## /m).slice(1)) { const h = s.split('\n')[0];
    if (s.includes('**What it is for:**') && !file.startsWith('01') && !all.includes(`(${file}#${slug(h)})`)) missing.push(`${file}: ${h}`); }
  expect(missing).toEqual([]);
});

test('the database rules in the guide are the ones that were checked', () => {
  expect(read('35-access-codes.md')).toContain(readFileSync('tools/firebase/rules.json', 'utf8').trim());
});
