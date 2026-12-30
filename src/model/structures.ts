// Mounting structures at rental-stock sizes: 30 cm square truss and Layher Allround scaffold towers.
// Plain maths, no three.js. Fields only ever store a standard; these helpers snap typed values to one.
// Sources: docs/superpowers/specs/2026-12-20-truss-scaffold-design.md (Prolyte H30V / Global Truss F34 sheets, Layher Allround catalogue 04.2023).
import type { Surface, SurfaceKind } from './types';
import { LABEL } from './project';

export const STRUCTURE_KINDS = ['truss-line', 'truss-corner', 'truss-square', 'truss-circle', 'truss-tower', 'goal-post', 'scaffold-tower'] as const;
export type StructureKind = (typeof STRUCTURE_KINDS)[number];
export const isStructure = (kind: SurfaceKind): kind is StructureKind => (STRUCTURE_KINDS as readonly string[]).includes(kind);

// Surfaces whose light counts in the numbers: truss and scaffold never, nor one set to take no light.
export const takesLight = (s: Surface) => !isStructure(s.kind) && s.kind !== 'person' && !s.noLight;

export const TRUSS = { size: 0.29, chord: 0.048 }; // outer size, chord tube diameter (m)
// shortcut: 0.29 / 0.71 m pieces left out so lengths sit on a 0.25 m grid; add them if Edgar wants odd lengths.
export const TRUSS_PIECES = [4, 3, 2.5, 2, 1.5, 1, 0.5, 0.25];
export const CIRCLES: Record<number, number[]> = { 2: [2], 3: [4, 8], 4: [4], 5: [8], 6: [8, 12], 7: [8], 8: [8], 10: [12] }; // outer Ø → parts
export const DIAMETERS = Object.keys(CIRCLES).map(Number);
export const PLATES = { square: [0.6, 0.8, 1.0], round: [0.71] }; // params.plate: 0 = square, 1 = round
export const PLATE_THICK = 0.01;
export const LAYHER = { bays: [0.73, 1.09, 1.4, 1.57, 2.07, 2.57, 3.07], decks: [0.32, 0.61], tube: 0.0483, rosette: 0.5, standards: [4, 3, 2.5, 2, 1.5, 1, 0.5], jack: 0.2, guard: 1.0 };

const cm = (v: number) => Math.round(v * 100) / 100;
const fmtLen = (v: number) => (Number.isInteger(v) ? v.toFixed(1) : `${cm(v)}`);

// Fewest pieces that add up to len (on the 0.25 m grid), longest first.
export function trussPieces(len: number): number[] {
  const n = Math.max(0, Math.round(len / 0.25)), units = TRUSS_PIECES.map((p) => Math.round(p / 0.25));
  const best = new Array<number>(n + 1).fill(Infinity), last = new Array<number>(n + 1).fill(0);
  best[0] = 0;
  for (let i = 1; i <= n; i++) for (const u of units) if (u <= i && best[i - u] + 1 < best[i]) { best[i] = best[i - u] + 1; last[i] = u; }
  const out: number[] = [];
  for (let i = n; i > 0; i -= last[i]) out.push(last[i] * 0.25);
  return out.sort((a, b) => b - a);
}

// Corner block (box corner) arms: data +X right, -X left, +Z front, -Z back; 0 = no truss that way.
export const CORNER_ARMS = ['right', 'left', 'front', 'back'] as const;
export const snapArm = (v: number) => (v > 0 ? snapLength(v) : 0);
export const snapLength = (v: number, min = 0.5) => (Number.isFinite(v) ? Math.max(min, Math.round(v / 0.25) * 0.25) : min);
export const snapToList = (v: number, list: number[]) => list.reduce((b, x) => (Math.abs(x - v) < Math.abs(b - v) ? x : b), list[0]);
// Square truss: outer W or D = 2 corner blocks + a stocked straight run (0.25 m steps, at least 0.25 m), nearest to the typed size.
export const snapOuter = (v: number) => cm(2 * TRUSS.size + snapLength(v - 2 * TRUSS.size, 0.25));
// Layher wall: bays side by side along W (params.bays, default 1). A typed wall width snaps to whole bays.
export const wallBays = (p: Record<string, number>) => Math.max(1, Math.round(p.bays ?? 1));
export const snapBays = (total: number, bay: number) => (Number.isFinite(total) ? Math.max(1, Math.round(total / bay)) : 1);
export const snapHeight = (v: number) => (Number.isFinite(v) ? Math.max(1, Math.round(v / LAYHER.rosette) * LAYHER.rosette) : 1);

// A typed diameter ("5.4 m"): nearest stocked circle; nothing usable keeps prev. Ties go to the bigger circle.
export function snapDiameter(text: string, prev: number): number {
  const v = parseFloat(text.replace(',', '.'));
  if (!(v > 0)) return prev;
  return DIAMETERS.reduce((b, x) => (Math.abs(x - v) <= Math.abs(b - v) ? x : b), DIAMETERS[0]);
}
export const circleParts = (d: number, wanted?: number) => { const c = CIRCLES[d] ?? [8]; return wanted !== undefined && c.includes(wanted) ? wanted : c[0]; };

// "2, 4" → platforms on rosettes (0.5 m), at least 0.5 m up, with room for a 1 m guardrail below the top.
// unreadable: text typed but no number in it, so the caller keeps the old levels.
export function parseLevels(text: string, height: number): { levels: number[]; dropped: number[]; unreadable?: true } {
  const levels = new Set<number>(), dropped: number[] = [];
  let read = 0;
  for (const t of text.split(/[\s,;]+/)) {
    const v = parseFloat(t);
    if (!Number.isFinite(v)) continue;
    read++;
    const l = Math.round(v / LAYHER.rosette) * LAYHER.rosette;
    if (l >= 0.5 && l <= height - LAYHER.guard) levels.add(l); else dropped.push(v);
  }
  const out = { levels: [...levels].sort((a, b) => a - b), dropped };
  return !read && text.trim() ? { ...out, unreadable: true } : out;
}

// Heights of the ledger rings: just above the base, each platform and its two guardrails, the top, and no gap over 2 m.
export function ledgerLevels(h: number, levels: number[]): number[] {
  const set = new Set<number>([0.5, h]);
  for (const l of levels) for (const d of [0, 0.5, 1]) if (l + d <= h) set.add(l + d);
  const sorted = [...set].sort((a, b) => a - b), out: number[] = [];
  for (const v of sorted) { while (out.length && v - out[out.length - 1] > 2 + 1e-9) out.push(out[out.length - 1] + 2); out.push(v); }
  return out;
}

const plateName = (p: Record<string, number>) => (p.plate === 1 ? `Base plate round Ø ${fmtLen(p.plateSize)} m` : `Base plate square ${fmtLen(p.plateSize)} m`);

// What the structure is built from, for the Inspector.
export function pieceList(s: Surface): { name: string; count: number }[] {
  const p = s.params, out = new Map<string, number>();
  const add = (name: string, n = 1) => out.set(name, (out.get(name) ?? 0) + n);
  const truss = (len: number, times = 1) => { for (const x of trussPieces(len)) add(`Truss ${fmtLen(x)} m`, times); };
  switch (s.kind) {
    case 'truss-line': truss(p.length); break;
    case 'truss-corner': { const arms = CORNER_ARMS.filter((k) => p[k] > 0); add(`Corner block ${arms.length}-way`); for (const k of arms) truss(p[k]); break; }
    case 'truss-square': add('Corner block 2-way', 4); truss(p.width - 2 * TRUSS.size, 2); truss(p.depth - 2 * TRUSS.size, 2); break;
    case 'truss-circle': { const n = circleParts(p.diameter, p.parts); add(`Circle part ${360 / n}° (Ø ${p.diameter} m)`, n); break; }
    case 'truss-tower': truss(p.height); add(plateName(p)); break;
    case 'goal-post': truss(p.height, 2); truss(p.span); add('Corner block 2-way', 2); add(plateName(p), 2); break;
    case 'scaffold-tower': {
      const h = p.height, rings = ledgerLevels(h, s.levels ?? []);
      let left = h;
      const n = wallBays(p), ups = 2 * (n + 1);
      for (const st of LAYHER.standards) while (left >= st - 1e-9) { add(`Layher standard ${fmtLen(st)} m`, ups); left = cm(left - st); }
      add('Base jack', ups);
      add(`Ledger ${p.width} m`, 2 * n * rings.length); add(`Ledger ${p.depth} m`, (n + 1) * rings.length);
      const lifts = Math.ceil((h - 0.5) / 2);
      add(`Diagonal brace ${p.width} m`, 2 * n * lifts); add(`Diagonal brace ${p.depth} m`, 2 * lifts);
      const decks = n * Math.floor(p.depth / p.deck + 1e-9) * (s.levels ?? []).length;
      if (decks) add(`Deck ${p.width} m × ${p.deck} m`, decks);
      break;
    }
  }
  return [...out].map(([name, count]) => ({ name, count }));
}

// What it is and how big, as typed in the inspector: width × depth × height for what stands, the run for what hangs.
function structureSize(s: Surface): string {
  const p = s.params, by = (...v: number[]) => `${v.map(fmtLen).join(' × ')} m`;
  switch (s.kind) {
    case 'truss-line': return by(p.length);
    case 'truss-corner': return `${CORNER_ARMS.map((k) => p[k]).filter((v) => v > 0).sort((a, b) => b - a).map(fmtLen).join(' + ')} m`;
    case 'truss-square': return by(p.width, p.depth);
    case 'truss-circle': return `Ø ${by(p.diameter)}`;
    case 'truss-tower': return by(TRUSS.size, TRUSS.size, p.height);
    case 'goal-post': return by(p.span + 2 * TRUSS.size, TRUSS.size, p.height + TRUSS.size); // with its corner blocks
    default: return by(wallBays(p) * p.width, p.depth, p.height); // Layher
  }
}

// Structure report: how many of each kind and size, pieces per structure and totals over all of them (rental pull list).
export function structureReport(surfaces: Surface[]): { summary: { name: string; count: number }[]; rows: { name: string; pieces: { name: string; count: number }[] }[]; totals: { name: string; count: number }[] } {
  const list = surfaces.filter((s) => isStructure(s.kind)), rows = list.map((s) => ({ name: s.name, pieces: pieceList(s) })), sum = new Map<string, number>(), same = new Map<string, number>();
  for (const s of list) { const name = `${LABEL[s.kind]} ${structureSize(s)}`; same.set(name, (same.get(name) ?? 0) + 1); }
  for (const r of rows) for (const x of r.pieces) sum.set(x.name, (sum.get(x.name) ?? 0) + x.count);
  const sorted = (m: Map<string, number>) => [...m].map(([name, count]) => ({ name, count })).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  return { summary: sorted(same), rows, totals: sorted(sum) };
}

export function snapNote(before: number, after: number, pieces?: number[]): string | null {
  if (Math.abs(before - after) < 1e-9) return null;
  return `${cm(before)} m → ${cm(after)} m${pieces?.length ? ` (${pieces.join(' + ')})` : ''}`;
}
