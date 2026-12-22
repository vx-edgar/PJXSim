import { test, expect } from 'vitest';
import { createProjector } from '../src/model/projector';
import { caseOffset } from '../src/model/hardware';
import { minGap, mirrorStack, stackGap, stackOffsets, unitShifts } from '../src/model/stack';
import { folded, DEFAULT_MIRROR } from '../src/model/fold';
import { caseBox, checkClearance } from '../src/model/clearance';
import type { Hardware, ProjectorStack } from '../src/model/types';

const hw: Hardware = { body: { width: 0.6, height: 0.4, depth: 1, feet: 0.05, mountX: 0, mountY: 0.2 }, fit: { protrusion: 0, nodal: 0 } };
const pj = (stack?: ProjectorStack, more = {}) => createProjector({ position: [0, 1, 0], lumens: 10000, hardware: hw, body: caseOffset(hw), stack, ...more });

test('units stand a case, the feet and the gap apart; sideways the feet do not count', () => {
  const up = stackOffsets(pj({ units: 3, side: 'top', gap: 0.1 }));
  expect(up.map((o) => o[1])).toEqual([0, expect.closeTo(0.55, 9), expect.closeTo(1.1, 9)]);
  expect(stackOffsets(pj({ units: 2, side: 'left', gap: 0.1 }))[1][0]).toBeCloseTo(-0.7, 9);
  expect(stackOffsets(pj())).toEqual([[0, 0, 0]]);
});

test('the light of a stack is the sum of its units, also off a fold mirror', () => {
  const p = pj({ units: 3, side: 'top', gap: 0 });
  expect(folded(p).lumens).toBe(30000);
  expect(p.lumens).toBe(10000);
  expect(folded({ ...p, mirror: { ...DEFAULT_MIRROR, reflect: 0.9 } }).lumens).toBeCloseTo(27000, 6);
});

test('a unit above shifts its image down onto the first one, and is marked past the lens range', () => {
  const p = pj({ units: 3, side: 'top', gap: 0.05 }, { shiftV: 10, limits: { throwMin: 1, throwMax: 2, shiftHMin: 0, shiftHMax: 0, shiftVMin: -20, shiftVMax: 20 } });
  const s = unitShifts(p, { width: 4, height: 2.5 }); // 0.5 m a unit = 20 % of the height
  expect(s.map((u) => Math.round(u.v))).toEqual([10, -10, -30]);
  expect(s.map((u) => u.ok)).toEqual([true, true, false]);
});

test('clearance sees a stack as one case, and its gap as free space between the units', () => {
  const p = pj({ units: 2, side: 'right', gap: 0.2 }), b = caseBox(p)!;
  expect(b.c[0]).toBeCloseTo(0.4, 9); expect(b.h[0]).toBeCloseTo(0.7, 9); expect(b.h[1]).toBeCloseTo(0.2, 9);
  const r = checkClearance([p], () => null, () => ({ left: 0.5, right: 0.1, top: 0.5 }));
  expect(r.issues.map((i) => [i.side, i.free])).toEqual([['left', 0.2]]); // clearance from elsewhere (an older file)
});

test('a mirrored stack grows to the other side', () => {
  const p = pj({ units: 2, side: 'right', gap: 0 });
  mirrorStack(p, 1); expect(p.stack!.side).toBe('right');
  mirrorStack(p, 0); expect(p.stack!.side).toBe('left');
});

test('the gap follows the clearance of the facing sides and never goes below it', () => {
  const clearance = { left: 0.5, right: 0.3, top: 0.2 }, stack = (side: ProjectorStack['side'], gap?: number) => pj({ units: 2, side, gap }, { clearance });
  expect(stackGap(stack('right'))).toBe(0.5); // the neighbour's left side needs the most
  expect(stackGap(stack('left', 0.1))).toBe(0.5);
  expect(stackGap(stack('top'))).toBe(0.2);
  expect(stackGap(stack('bottom', 0.35))).toBe(0.35);
  for (const side of ['top', 'bottom', 'left', 'right'] as const) expect(checkClearance([stack(side)], () => null, (p) => p.clearance).issues).toEqual([]);
  const none = pj({ units: 2, side: 'top' });
  expect([minGap(none), stackGap(none)]).toEqual([null, 0.1]);
});
