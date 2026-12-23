import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { detailFor, eyesOf, PEOPLE } from '../src/model/people';
import { createSeat, createSurface, emptyProject } from '../src/model/project';

describe('people', () => {
  it('more detail the taller they are drawn', () => expect([400, 200, 50].map(detailFor)).toEqual(['near', 'mid', 'far']));
  it('eyes follow position, turn and height', () => {
    const p = emptyProject(), s = createSurface('person', { person: 'man-seated', position: [1, 0, 2], rotation: [0, Math.PI / 2, 0], scale: [2, 2, 2] }), seat = createSeat({ position: [0, 1, 0], eyeHeight: 1.2 });
    p.surfaces.push(s); p.seats.push(seat);
    const e = eyesOf(p, s.id)!;
    [1.28, 2.48, 2].forEach((v, i) => expect(e.eye[i]).toBeCloseTo(v)); [1, 0, 0].forEach((v, i) => expect(e.dir![i]).toBeCloseTo(v));
    expect(eyesOf(p, seat.id)).toEqual({ eye: [0, 2.2, 0] });
    expect(eyesOf(p, 'gone')).toBeUndefined();
  });
  it('every figure has its files', () => { for (const id of Object.keys(PEOPLE)) for (const f of ['near', 'mid', 'far'].flatMap((d) => [`${d}/${id}.glb`, `${d}/${id}.${d === 'near' ? 'webp' : 'jpg'}`]).concat(`${id}.webp`)) expect(existsSync(`public/library/people/${f}`), f).toBe(true); });
});
