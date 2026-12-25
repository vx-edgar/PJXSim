import { describe, expect, it } from 'vitest';
import { GLOBE_PATTERNS, TRIANGLES, direction, globeAxes, globeIndex } from '../src/analysis/globe-patterns';
import { buildSurfaceGeometry } from '../src/scene/primitives';
import { createSurface } from '../src/model/project';
import { writeProjectorRows, ROW } from '../src/analysis/shader';
import { createProjector } from '../src/model/projector';

describe('dome and globe patterns', () => {
  it('reads the direction from the normals: a globe from outside, a dome from inside', () => {
    for (const kind of ['sphere', 'dome'] as const) {
      const s = createSurface(kind), g = buildSurfaceGeometry(s), p = g.getAttribute('position'), n = g.getAttribute('normal'), axes = globeAxes(s), r = s.params.radius;
      for (let i = 0; i < p.count; i += 37) {
        const d = [n.getX(i) * axes[0], n.getY(i) * axes[1], n.getZ(i) * axes[2]];
        const want = [p.getX(i) / r, (p.getY(i) - (kind === 'sphere' ? r : 0)) / r, (p.getZ(i) / r) * (kind === 'dome' ? -1 : 1)]; // a dome's front is its far side
        d.forEach((v, k) => expect(v).toBeCloseTo(want[k], 5));
      }
    }
  });
  it('undoes a mirrored copy', () => { expect(globeAxes({ kind: 'sphere', flip: [-1, 1, 1] })).toEqual([-1, 1, 1]); expect(globeAxes({ kind: 'dome', flip: [-1, 1, 1] })).toEqual([1, -1, 1]); });
  it('covers the ball with 20 equal triangles', () => {
    expect(TRIANGLES).toHaveLength(20);
    for (const t of TRIANGLES) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) expect(Math.acos(t[a].reduce((q, v, k) => q + v * t[b][k], 0)) * 180 / Math.PI).toBeCloseTo(63.435, 2);
    expect(direction(90, 0)[0]).toBeCloseTo(1);
  });
  it('gives each one its own number in the projector data', () => {
    const a = new Float32Array(ROW * 4);
    GLOBE_PATTERNS.forEach((pattern, i) => { writeProjectorRows(a, [createProjector({ pattern })], new Map()); expect(a[6 * 4]).toBe(3 + i); });
    expect(GLOBE_PATTERNS).toHaveLength(6); expect(globeIndex('grid')).toBe(-1); expect(globeIndex(undefined)).toBe(-1);
  });
});
