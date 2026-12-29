// The project map: what it lists, and the small plans.
import { describe, expect, it } from 'vitest';
import { beams, holds, hull, mapOf, type Flat } from '../src/model/zone-map';
import { lookOnly } from '../src/store/look';
import { addOption, inOption } from '../src/model/options';
import { addZone } from '../src/model/zones';
import { createLayer, createSurface, emptyProject } from '../src/model/project';
import { createProjector } from '../src/model/projector';

const wall: Flat[] = [[-3, 0], [3, 0], [3, 0.1], [-3, 0.1]];
describe('project map', () => {
  it('a project without zones goes straight to its options', () => {
    const p = emptyProject(); p.projectors.push(createProjector({ stack: { units: 3, side: 'top' } }), createProjector({ visible: false }));
    addOption(p, createLayer('B'));
    const { zones } = mapOf(p);
    expect(zones.map((z) => [z.id, z.options.map((o) => [o.name, o.open, holds(o.stage)])])).toEqual([[undefined, [['Option A', false, ['3 projectors']], ['B', true, []]]]]);
  });
  it('lists the options of every zone with what each holds, and marks the open one only', () => {
    const p = emptyProject(); p.surfaces.push(createSurface('wall'), createSurface('person')); addOption(p, createLayer('B'), p);
    addZone(p, 'Lounge', 'empty');
    const { zones, height } = mapOf(p), all = zones.flatMap((z) => z.options);
    expect(all.map((o) => [o.name, o.open, holds(o.stage)])).toEqual([['Option A', false, ['1 surface', '1 person']], ['B', false, ['1 surface', '1 person']], ['Option A', true, []]]);
    expect(zones.map((z) => z.open)).toEqual([false, true]);
    expect(lookOnly(p, inOption(p, all[0].id))?.activeLayerId).toBe(all[0].id); // also allowed while someone else edits
    expect(zones[0].y).toBe((all[0].y + all[1].y) / 2); expect(all[2].y).toBeLessThan(height);
  });
  it('a beam ends on the wall it meets, as wide as its picture there', () => {
    const p = emptyProject(); p.projectors.push(createProjector({ position: [0, 1, 6], pan: 0, tilt: 0, throwRatio: 2, shiftH: 0, shiftV: 0 }));
    const [{ beam, at }] = beams(p, [wall]), z = beam.map((q) => q[1]), x = beam.map((q) => q[0]);
    expect(at).toEqual([0, 6]); expect(Math.min(...z)).toBeCloseTo(0.1); expect(Math.max(...x) - Math.min(...x)).toBeCloseTo(5.9 / 2);
  });
  it('the outline leaves out points inside', () => expect(hull([[0, 0], [2, 0], [1, 1], [2, 2], [0, 2], [1, 0]])).toHaveLength(4));
});
