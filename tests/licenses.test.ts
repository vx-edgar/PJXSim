import { expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
// @ts-ignore: plain JS, shared with the tool that writes the list
import { cratesStamp, npmParts } from '../tools/licenses/list.mjs';

const { crates, parts, texts } = JSON.parse(readFileSync('public/licenses.json', 'utf8')) as { crates: string; parts: { where: string; name: string; version: string; texts: number[] }[]; texts: string[] };

test('the license list has every npm package and Rust crate we ship: after a change run node tools/licenses/build.mjs', () => {
  expect(parts.filter((p) => p.where === 'app').map((p) => `${p.name} ${p.version}`).sort()).toEqual([...(npmParts() as string[][]).map((p) => p.join(' ')), 'Hairline (icon style) '].sort());
  expect(crates).toBe(cratesStamp());
});

test('every part has its license text', () => {
  expect(parts.filter((p) => !p.texts.length || p.texts.some((t) => !texts[t]?.trim())).map((p) => p.name)).toEqual([]);
});
