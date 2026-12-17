// Projector table (CSV / .txt) as exported by Mapping Matter and read by disguise ("Import projectors from table").
// One row per projector: name, resolution, lumens, throw ratio, lens shift, lens position, pitch / yaw / roll, target.
// Pure: rows in, projector fields out (positions already in metres, Y up).
import { splitLine } from '../library/csv';
import { fromUp } from '../core/axes';
import { aimAt } from '../model/projector';
import type { Projector, Vec3 } from '../model/types';

// Normalised header (lower case, letters and digits only) -> our key. A header matches when it starts with the name.
const COLS: [string, string[]][] = [
  ['name', ['projectorname', 'name']], ['qty', ['projectorqte', 'projectorqty']],
  ['resx', ['projectornativerezx', 'projectornativeresx']], ['resy', ['projectornativerezy', 'projectornativeresy']],
  ['total', ['projectortotallumens']], ['lumens', ['projectorlumens']], ['bright', ['projectorbrightness']],
  ['throw', ['projectortrowratio', 'projectorthrowratio', 'throwratio']],
  ['shiftH', ['lensshifth']], ['shiftV', ['lensshiftv']],
  ['x', ['lensx']], ['y', ['lensy']], ['z', ['lensz']], ['pitch', ['pitch']], ['yaw', ['yaw']], ['roll', ['roll']],
  ['tx', ['targetx']], ['ty', ['targety']], ['tz', ['targetz']], ['unit', ['unitdim']],
];
const UNIT: Record<string, number> = { mm: 0.001, millimeter: 0.001, millimetre: 0.001, cm: 0.01, centimeter: 0.01, centimetre: 0.01,
  m: 1, meter: 1, metre: 1, in: 0.0254, inch: 0.0254, ft: 0.3048, foot: 0.3048, feet: 0.3048 };
const unitOf = (s: string) => UNIT[s.toLowerCase().replace(/[^a-z]/g, '').replace(/s$/, '')] ?? 1;
const RAD = Math.PI / 180;

export type TableProjector = Pick<Projector, 'name' | 'position' | 'pan' | 'tilt' | 'roll' | 'throwRatio' | 'shiftH' | 'shiftV' | 'lumens' | 'resX' | 'resY'>;

export function isProjectorTable(text: string) {
  const h = header(text);
  return h.some((x) => x.startsWith('lensx')) && h.some((x) => /^(projectort[h]?rowratio|throwratio)/.test(x));
}

function header(text: string) {
  const first = text.replace(/^\uFEFF/, '').split(/\r?\n/)[0] ?? '';
  return splitLine(first, sepOf(first)).map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
}
// Comma, semicolon or tab: whichever the header uses most.
const sepOf = (line: string) => [',', ';', '\t'].map((c) => [c, line.split(c).length] as const).sort((a, b) => b[1] - a[1])[0][0];

// shortcut: Mapping Matter is Z up, so positions are read as Z up; a Y-up table (made for disguise) would come in lying down. Add an up-axis choice once a real file shows one.
export function parseProjectorTable(text: string) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  const sep = sepOf(lines[0] ?? ''), head = header(text);
  const col: Record<string, number> = {};
  for (const [key, names] of COLS) { const i = head.findIndex((h, j) => !Object.values(col).includes(j) && names.some((n) => h.startsWith(n))); if (i >= 0) col[key] = i; }
  const projectors: TableProjector[] = [], skipped: { line: number; reason: string }[] = [];
  for (let i = 1; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    const cells = splitLine(lines[i], sep);
    const cell = (k: string) => (col[k] === undefined ? '' : cells[col[k]] ?? '');
    const num = (k: string) => { const s = cell(k).replace(',', '.'); return s === '' ? NaN : Number(s); };
    const or = (v: number, d: number) => (Number.isFinite(v) ? v : d);
    const k = unitOf(cell('unit'));
    const lens = [num('x'), num('y'), num('z')];
    const throwRatio = num('throw');
    if (lens.some((v) => !Number.isFinite(v))) { skipped.push({ line: i + 1, reason: 'lens position is missing' }); continue; }
    if (!(throwRatio > 0)) { skipped.push({ line: i + 1, reason: 'throw ratio is missing' }); continue; }
    const position = fromUp(lens.map((v) => v * k) as Vec3);
    const target = [num('tx'), num('ty'), num('tz')];
    const t = target.every(Number.isFinite) ? fromUp(target.map((v) => v * k) as Vec3) : null;
    // aim at the target when there is one (no doubt about angle signs), else pitch / yaw
    const aim = t && Math.hypot(t[0] - position[0], t[1] - position[1], t[2] - position[2]) > 1e-6 ? aimAt({ position }, t) : { pan: or(num('yaw'), 0) * RAD, tilt: or(num('pitch'), 0) * RAD };
    const total = num('total'), stack = Math.max(1, or(num('qty'), 1));
    const lumens = total > 0 ? total : or(num('lumens'), 10000) * stack * or(num('bright'), 100) / 100;
    projectors.push({ name: cell('name') || `PJ ${projectors.length + 1}`, position, ...aim, roll: or(num('roll'), 0) * RAD, throwRatio,
      shiftH: or(num('shiftH'), 0), shiftV: or(num('shiftV'), 0), lumens, resX: or(num('resx'), 1920), resY: or(num('resy'), 1080) });
  }
  return { projectors, skipped };
}
