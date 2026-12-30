import { test, expect } from 'vitest';
import { trussPieces, snapLength, snapDiameter, circleParts, snapToList, snapHeight, parseLevels, ledgerLevels, pieceList, snapNote, LAYHER, isStructure, snapOuter, structureReport, snapBays } from '../src/model/structures';
import { createSurface, emptyProject } from '../src/model/project';
import { structuresCsv } from '../src/report/csv';

const sum = (a: number[]) => Math.round(a.reduce((s, x) => s + x, 0) * 100) / 100;

test('truss lengths are built from the fewest standard pieces, longest first', () => {
  expect(trussPieces(7.5)).toEqual([4, 3, 0.5]);
  expect(trussPieces(0.25)).toEqual([0.25]);
  expect(sum(trussPieces(60))).toBe(60);
  expect(trussPieces(60).every((p) => p === 4)).toBe(true);
});

test('lengths snap to 0.25 m steps, never below the minimum', () => {
  expect(snapLength(7.3)).toBe(7.25);
  expect(snapLength(7.4)).toBe(7.5);
  expect(snapLength(0.1)).toBe(0.5);
  expect(snapLength(NaN)).toBe(0.5);
});

test('circle diameters: typed text snaps to a stocked size, nonsense keeps the old one', () => {
  expect(snapDiameter('6', 4)).toBe(6);
  expect(snapDiameter('5.4 m', 4)).toBe(5);
  expect(snapDiameter('9', 4)).toBe(10);
  expect(snapDiameter('abc', 6)).toBe(6);
  expect(snapDiameter('', 6)).toBe(6);
  expect(snapDiameter('-3', 6)).toBe(6);
  expect(snapDiameter('25', 6)).toBe(10);
});

test('circle parts: only splits a size comes in', () => {
  expect(circleParts(6, 12)).toBe(12);
  expect(circleParts(6)).toBe(8);
  expect(circleParts(5, 12)).toBe(8);
  expect(circleParts(2)).toBe(2);
  expect(circleParts(10)).toBe(12);
});

test('Layher sizes snap to bays, 0.5 m heights', () => {
  expect(snapToList(2.2, LAYHER.bays)).toBe(2.07);
  expect(snapToList(0.1, LAYHER.bays)).toBe(0.73);
  expect(snapHeight(3.3)).toBe(3.5);
  expect(snapHeight(0.2)).toBe(1);
});

test('platform levels: on rosettes, with room for the guardrail', () => {
  expect(parseLevels('2, 4, 9, x', 6)).toEqual({ levels: [2, 4], dropped: [9] });
  expect(parseLevels('2.2; 2', 6)).toEqual({ levels: [2], dropped: [] });
  expect(parseLevels('0, 5.5', 6)).toEqual({ levels: [], dropped: [0, 5.5] });
  expect(parseLevels('', 6)).toEqual({ levels: [], dropped: [] });
  expect(parseLevels('abc', 6).unreadable).toBe(true); // nothing usable: the field keeps its old levels
  expect(parseLevels('', 6).unreadable).toBeFalsy(); // blank on purpose: no platforms
});

test('ledger rings: base, each platform with its guardrails, at least every 2 m', () => {
  expect(ledgerLevels(3, [2])).toEqual([0.5, 2, 2.5, 3]);
  expect(ledgerLevels(6, [])).toEqual([0.5, 2.5, 4.5, 6]);
});

test('piece lists', () => {
  const sc = createSurface('scaffold-tower');
  const list = pieceList(sc);
  expect(list).toContainEqual({ name: 'Layher standard 3.0 m', count: 4 });
  expect(list).toContainEqual({ name: 'Base jack', count: 4 });
  expect(list).toContainEqual({ name: 'Deck 2.07 m × 0.61 m', count: 3 });
  expect(pieceList(createSurface('truss-circle', { params: { diameter: 10, parts: 12 } }))).toEqual([{ name: 'Circle part 30° (Ø 10 m)', count: 12 }]);
  expect(pieceList(createSurface('truss-line', { params: { length: 7.5 } }))).toEqual([
    { name: 'Truss 4.0 m', count: 1 }, { name: 'Truss 3.0 m', count: 1 }, { name: 'Truss 0.5 m', count: 1 }]);
  const gp = pieceList(createSurface('goal-post'));
  expect(gp).toContainEqual({ name: 'Corner block 2-way', count: 2 });
  expect(gp).toContainEqual({ name: 'Base plate square 0.8 m', count: 2 });
  expect(isStructure('wall')).toBe(false);
  expect(isStructure('goal-post')).toBe(true);
});

test('corner block: one block plus a truss arm in each used direction', () => {
  const c = createSurface('truss-corner', { params: { right: 3, front: 2.5, left: 0, back: 0 } });
  expect(pieceList(c)).toEqual([{ name: 'Corner block 2-way', count: 1 }, { name: 'Truss 3.0 m', count: 1 }, { name: 'Truss 2.5 m', count: 1 }]);
  const x = createSurface('truss-corner', { params: { right: 2, front: 2, left: 2, back: 2 } });
  expect(pieceList(x)[0]).toEqual({ name: 'Corner block 4-way', count: 1 });
  expect(pieceList(x)).toContainEqual({ name: 'Truss 2.0 m', count: 4 });
  expect(isStructure('truss-corner')).toBe(true);
});

test('snap note says what a typed value became', () => {
  expect(snapNote(7.3, 7.25, [4, 3, 0.25])).toBe('7.3 m → 7.25 m (4 + 3 + 0.25)');
  expect(snapNote(6, 6)).toBeNull();
});

test('square truss: outside size = 2 corner blocks + a stocked run, nearest buildable', () => {
  expect(snapOuter(6)).toBe(6.08);
  expect(snapOuter(3.1)).toBe(3.08);
  expect(snapOuter(0.1)).toBe(0.83); // shortest: 0.25 m run
  const s = createSurface('truss-square', { params: { width: 6.08, depth: 3.08 } });
  expect(pieceList(s)).toEqual([{ name: 'Corner block 2-way', count: 4 }, { name: 'Truss 4.0 m', count: 2 }, { name: 'Truss 1.5 m', count: 2 }, { name: 'Truss 2.5 m', count: 2 }]);
});

test('structure report: totals over structures, projection surfaces left out; CSV', () => {
  const a = createSurface('goal-post', { name: 'GP', params: { span: 8, height: 4, plate: 0, plateSize: 0.8 } });
  const b = createSurface('truss-line', { name: 'L', params: { length: 4 } });
  const r = structureReport([a, b, createSurface('wall')]);
  expect(r.rows.map((x) => x.name)).toEqual(['GP', 'L']);
  expect(r.totals.find((x) => x.name === 'Truss 4.0 m')!.count).toBe(5); // 2 uprights + 4 m of beam (2 pieces) + line
  const tower = (height: number) => createSurface('scaffold-tower', { params: { width: 2.07, depth: 1.09, height, deck: 0.61 } });
  expect(structureReport([tower(4), a, tower(4), tower(6), b, createSurface('truss-corner')]).summary).toEqual([
    { name: 'Corner block 2.0 + 2.0 m', count: 1 }, { name: 'Goal post 8.58 × 0.29 × 4.29 m', count: 1 },
    { name: 'Layher tower 2.07 × 1.09 × 4.0 m', count: 2 }, { name: 'Layher tower 2.07 × 1.09 × 6.0 m', count: 1 }, { name: 'Truss line 4.0 m', count: 1 }]);
  const p = emptyProject(); p.surfaces = [a, b];
  const csv = structuresCsv(p, p.activeLayerId);
  expect(csv).toContain('Truss 4.0 m,5');
  expect(csv).toContain('GP,Corner block 2-way,2');
});

test('Layher wall: bays side by side, typed width snaps to whole bays', () => {
  expect(snapBays(7, 2.07)).toBe(3);
  expect(snapBays(0.5, 2.07)).toBe(1);
  const s = createSurface('scaffold-tower', { params: { width: 2.07, depth: 1.09, height: 3, deck: 0.32, bays: 3 }, levels: [2] });
  const pcs = Object.fromEntries(pieceList(s).map((x) => [x.name, x.count]));
  expect(pcs['Base jack']).toBe(8);
  expect(pcs['Deck 2.07 m × 0.32 m']).toBe(9); // 3 bays × 3 decks
});
