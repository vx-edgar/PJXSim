// Projector spec lists from CSV. Header-driven and case-insensitive, so exports from other planning tools
// (column names like Manufacturer / Brightness / Resolution / Throw Ratio) load too.
import type { LensSpec, ProjectorModel } from './types';

const ALIASES: Record<string, string[]> = {
  brand: ['brand', 'manufacturer', 'make', 'vendor'],
  model: ['model', 'projector', 'projectormodel', 'name'],
  lumens: ['lumens', 'brightness', 'lm', 'ansilumens'],
  resx: ['resx', 'width', 'horizontalresolution'],
  resy: ['resy', 'height', 'verticalresolution'],
  resolution: ['resolution', 'nativeresolution'],
  lens: ['lens', 'lensmodel', 'lensname'],
  throw: ['throwratio', 'throw'],
  throwmin: ['throwmin', 'minthrow', 'throwratiomin', 'minthrowratio'],
  throwmax: ['throwmax', 'maxthrow', 'throwratiomax', 'maxthrowratio'],
  shifthmin: ['shifthmin', 'hshiftmin'], shifthmax: ['shifthmax', 'hshiftmax'],
  shiftvmin: ['shiftvmin', 'vshiftmin'], shiftvmax: ['shiftvmax', 'vshiftmax'],
  shiftcuth: ['shiftcuth', 'cornercuth', 'hcut'], shiftcutv: ['shiftcutv', 'cornercutv', 'vcut'],
};

export function splitLine(line: string, sep = ','): string[] {
  const out: string[] = []; let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
    else if (c === '"') q = true; else if (c === sep) { out.push(cur); cur = ''; } else cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function parseSpecCsv(text: string) {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/);
  const header = splitLine(lines[0] ?? '').map((h) => h.toLowerCase().replace(/[^a-z]/g, ''));
  const col: Record<string, number> = {};
  for (const [key, names] of Object.entries(ALIASES)) { const i = header.findIndex((h) => names.includes(h)); if (i >= 0) col[key] = i; }
  const byKey = new Map<string, ProjectorModel>();
  const skipped: { line: number; reason: string }[] = [];
  for (let i = 1; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    const cells = splitLine(lines[i]);
    const cell = (k: string) => (col[k] === undefined ? '' : cells[col[k]] ?? '');
    const num = (k: string, fallback?: number) => { const s = cell(k); if (s === '') return fallback; const n = parseFloat(s.replace(/,/g, '')); return Number.isFinite(n) ? n : NaN; };
    const res = cell('resolution').match(/(\d+)\s*[x×*]\s*(\d+)/i);
    const thr = cell('throw').match(/([\d.]+)\s*(?:[-–:~]|to)\s*([\d.]+)/) ?? cell('throw').match(/^([\d.]+)$/);
    const m = {
      brand: cell('brand'), model: cell('model'), lumens: num('lumens'),
      resX: res ? +res[1] : num('resx'), resY: res ? +res[2] : num('resy'),
      throwMin: thr ? +thr[1] : num('throwmin'), throwMax: thr ? +(thr[2] ?? thr[1]) : num('throwmax'),
    };
    const bad = Object.entries(m).find(([, v]) => v === '' || v === undefined || (typeof v === 'number' && !(v > 0)));
    if (bad) { skipped.push({ line: i + 1, reason: `${bad[0]} is missing or not a number` }); continue; }
    const lens: LensSpec = {
      id: slug(cell('lens') || 'lens'), name: cell('lens') || 'Lens', throwMin: Math.min(m.throwMin!, m.throwMax!), throwMax: Math.max(m.throwMin!, m.throwMax!),
      shiftHMin: num('shifthmin', 0)!, shiftHMax: num('shifthmax', 0)!, shiftVMin: num('shiftvmin', 0)!, shiftVMax: num('shiftvmax', 0)!,
    };
    const cutH = num('shiftcuth', 0)!, cutV = num('shiftcutv', 0)!;
    if (cutH > 0 && cutV > 0) Object.assign(lens, { shiftCutH: cutH, shiftCutV: cutV });
    if ([lens.shiftHMin, lens.shiftHMax, lens.shiftVMin, lens.shiftVMax, cutH, cutV].some(Number.isNaN)) { skipped.push({ line: i + 1, reason: 'lens shift is not a number' }); continue; }
    const key = `${m.brand}|${m.model}`;
    const model = byKey.get(key) ?? { id: `csv-${slug(m.brand as string)}-${slug(m.model as string)}`, brand: m.brand as string, model: m.model as string,
      lumens: m.lumens!, resX: m.resX!, resY: m.resY!, lenses: [], source: 'csv import', custom: true };
    if (!model.lenses.some((l) => l.id === lens.id)) model.lenses.push(lens);
    byKey.set(key, model);
  }
  return { models: [...byKey.values()], skipped };
}
