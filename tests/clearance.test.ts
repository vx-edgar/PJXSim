import { describe, it, expect } from 'vitest';
import { createProjector } from '../src/model/projector';
import { caseOffset } from '../src/model/hardware';
import { caseBox, checkClearance, rayBox } from '../src/model/clearance';
import type { Hardware, Projector, Vec3 } from '../src/model/types';

const hw: Hardware = { body: { width: 0.6, height: 0.4, depth: 1, mountX: 0, mountY: 0.2 }, fit: { protrusion: 0, nodal: 0 } };
const pj = (pos: Vec3, pan = 0): Projector => createProjector({ position: pos, pan, hardware: hw, body: caseOffset(hw) });
// a wall at x = 1 (only rays going +x hit it)
const wallX = (x: number) => (o: Vec3, d: Vec3) => (d[0] > 1e-9 && o[0] < x ? { distance: (x - o[0]) / d[0] } : null);
const cl = { left: 0.5, right: 0.5, back: 0.5, top: 0.1 };

describe('clearance', () => {
  it('places the case behind the lens', () => {
    const b = caseBox(pj([0, 1, 0]))!;
    expect(b.c[2]).toBeCloseTo(0.5); // lens looks along -Z, the case runs back from it
    expect(b.c[1]).toBeCloseTo(1); // lens axis at mid height
  });
  it('ray against a box', () => {
    const b = caseBox(pj([0, 1, 0]))!;
    expect(rayBox([-2, 1, 0.5], [1, 0, 0], b)).toBeCloseTo(1.7);
    expect(rayBox([-2, 3, 0.5], [1, 0, 0], b)).toBeNull();
  });
  it('flags the side facing a near wall, with the free space', () => {
    // right side of the case at x = 0.3, wall at x = 0.5: 0.2 m free, 0.5 m needed
    const r = checkClearance([pj([0, 1, 0])], wallX(0.5), () => cl);
    expect(r.issues).toHaveLength(1);
    expect(r.issues[0].side).toBe('right');
    expect(r.issues[0].free).toBeCloseTo(0.2, 3);
    expect(checkClearance([pj([0, 1, 0])], wallX(1), () => cl).issues).toHaveLength(0);
  });
  it('left / right follow the projector: turned 180°, the wall is on its left', () => {
    const r = checkClearance([pj([0, 1, 0], Math.PI)], wallX(0.5), () => cl);
    expect(r.issues.map((i) => i.side)).toEqual(['left']);
  });
  it('another projector beside it counts; no data is reported, not guessed', () => {
    const a = pj([0, 1, 0]), b = pj([0.8, 1, 0]);
    const r = checkClearance([a, b], () => null, (p) => (p.id === a.id ? cl : undefined));
    expect(r.issues).toEqual([{ id: a.id, side: 'right', need: 0.5, free: expect.closeTo(0.2, 3) }]);
    expect(r.noData).toEqual([b.id]);
  });
});
