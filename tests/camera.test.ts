import { describe, it, expect } from 'vitest';
import { CAMERA_KITS } from '../src/library/data/cameras';
import { aimCamera, cameraAspect, cameraLens, cameraPicture, cameraPixelAt, cameraView, createCamera, fitLens, fovMismatch, squarePixelFovV, type Spot } from '../src/model/camera';
import { cornersAt, projectPoint } from '../src/model/frustum';
import { createProjector } from '../src/model/projector';
import { emptyProject } from '../src/model/project';
import { parseProject, serializeProject } from '../src/model/file';
import { collectClip, pasteClip } from '../src/model/clipboard';
import { bakeEffector, resolveScene } from '../src/model/scene';
import { kindOf } from '../src/model/pick';
import { camerasCsv } from '../src/report/csv';
import type { CalCamera, Vec3 } from '../src/model/types';

const kit = (m: string) => CAMERA_KITS.find((k) => k.model === m)!;
const cam = (m: string, f: Partial<CalCamera> = {}) => createCamera(kit(m), kit(m).lenses[0], 1, { position: [0, 0, 0], ...f });

describe('calibration cameras', () => {
  it('has the nine kits, the QXX with its six lenses', () => {
    expect(CAMERA_KITS.map((k) => k.model)).toEqual(['CK_W56-4', 'CK_W76-4', 'CK_W89-4', 'CK_QXX-4', 'CK_WQ95-4', 'CK_WU120-4', 'CK_WU135-4', 'CK_T29-4', 'CK_T44-4']);
    expect(kit('CK_QXX-4').lenses).toHaveLength(6);
  });
  it('sees exactly the published angles, whatever the kit', () => {
    for (const k of CAMERA_KITS) for (const l of k.lenses) {
      const c = createCamera(k, l, 1, { position: [0, 0, 0] }), [bl, br, tr] = cornersAt(cameraLens(c), 1);
      expect((2 * Math.atan(br[0]) * 180) / Math.PI).toBeCloseTo(l.fovH, 6);
      expect((2 * Math.atan(tr[1]) * 180) / Math.PI).toBeCloseTo(l.fovV, 6);
      expect(bl[0]).toBeCloseTo(-br[0], 9);
    }
  });
  it('pixel size on a wall is the picture divided by the real pixel count', () => {
    const c = cam('CK_W56-4'), pic = cameraPicture(c, 10);
    expect(cameraPixelAt(c, [0, 0, -10], [0, 0, 1])).toBeCloseTo(1000 * Math.sqrt((pic.width / 3088) * (pic.height / 2048)), 6);
    expect(cameraPixelAt(c, [6, 0, -10], [0, 0, 1])).toBeNull(); // half the picture is 5.4 m wide there
  });
  it('notices where the published angles and pixels disagree', () => {
    expect(CAMERA_KITS.filter((k) => fovMismatch({ ...k, ...k.lenses[0] })).map((k) => k.model)).toEqual(['CK_W56-4', 'CK_W76-4', 'CK_W89-4', 'CK_T29-4', 'CK_T44-4']);
    expect(squarePixelFovV({ ...kit('CK_W56-4'), ...kit('CK_W56-4').lenses[0] })).toBeCloseTo(39.46, 1);
  });
  it('aims at a point, and fits its whole picture in any view', () => {
    const c = cam('CK_T44-4', { position: [3, 5, 2] }), at: Vec3 = [-4, 1, -7];
    aimCamera(c, at);
    const hit = projectPoint(cameraLens(c), at)!;
    expect([hit.u, hit.v].map((v) => +v.toFixed(6))).toEqual([0.5, 0.5]);
    const lens = cameraLens(c), own = cameraAspect(c), size = (a: number) => { const f = fitLens(lens, a), w = 1 / f.throwRatio; return [w, w / (f.resX / f.resY)]; };
    const [w, h] = size(own);
    expect(size(3)[1]).toBeCloseTo(h, 9); expect(size(3)[0]).toBeCloseTo(3 * h, 9);
    expect(size(0.5)[0]).toBeCloseTo(w, 9); expect(size(0.5)[1]).toBeCloseTo(w / 0.5, 9);
  });
  it('fits a shifted projector picture in the middle of any view', () => {
    const p = createProjector({ throwRatio: 2.4, shiftH: 12, shiftV: 40, resX: 3840, resY: 2400 }), own = 1.6;
    for (const a of [0.7, 1.13, own, 3]) {
      const x = Math.min(1, own / a) / 2, y = Math.min(1, a / own) / 2; // half of the picture, in parts of the view
      const at = cornersAt(p, 10).map((q) => projectPoint(fitLens(p, a), q)!).flatMap((h) => [Math.abs(h.u - 0.5), Math.abs(h.v - 0.5)]);
      at.forEach((v, i) => expect(v).toBeCloseTo(i % 2 ? y : x, 6));
    }
  });
  it('counts what it sees, what is hidden, and what lies behind', () => {
    const c = cam('CK_W56-4'), spot = (x: number, n: Vec3 = [0, 0, 1]): Spot => ({ point: [x, 0, -10], normal: n, mm: 10 });
    const spots = [spot(0), spot(1), spot(20), spot(0, [0, 0, -1])]; // in, in but blocked, outside, lit from behind
    const v = cameraView(spots, [c], (_l, q) => q[0] === 1);
    expect(v.seen).toBe(25); expect(v.hidden).toBe(25);
    expect(v.ratio!.min).toBeCloseTo(10 / cameraPixelAt(c, [0, 0, -10], [0, 0, 1])!, 9);
    const second = { ...c, id: 'two', position: [20, 0, 0] as Vec3 };
    expect(cameraView(spots, [c, second], (l, q) => l.id !== 'two' && q[0] === 1).seen).toBe(50);
  });
  it('lives in the project like any item: files, copies, arrays, CSV', () => {
    const p = emptyProject(), c = cam('CK_WU135-4', { position: [1, 2, 3] });
    p.cameras.push(c);
    expect(kindOf(c)).toBe('camera');
    expect(parseProject(serializeProject(p)).cameras).toEqual([c]);
    const { cameras: _gone, ...old } = p;
    expect(parseProject(JSON.stringify(old)).cameras).toEqual([]);
    pasteClip(p, collectClip(p, [c.id]), [1, 0, 0]);
    expect(p.cameras.map((x) => x.position[0])).toEqual([1, 2]);
    p.effectors.push({ id: 'e', name: 'Row', effect: 'line', sourceIds: [c.id], visible: true, position: [0, 0, 0], count: 3, step: [0, 0, 1], angleDeg: 360, axis: 'x' });
    expect(resolveScene(structuredClone(p)).cameras).toHaveLength(4);
    let n = 0; bakeEffector(p, 'e', (k) => `${k}${n++}`);
    expect(p.cameras).toHaveLength(4); expect(p.seats).toHaveLength(0);
    const lines = camerasCsv(p).split('\n');
    expect(lines[1]).toContain('Camera 1,CK_WU135-4,135,119,"1/2.5""",2592,1944,23,no,1.000,-3.000,2.000'); // Z up
  });
});
