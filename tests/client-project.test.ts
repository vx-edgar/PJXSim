import { describe, it, expect } from 'vitest';
import { clientProject, clientVideos, frontView, leaveOut, lineKey, openingView } from '../src/share/client-project';
import { resolveScene, measureOffset } from '../src/model/scene';
import { createSeat, createSurface, emptyProject } from '../src/model/project';
import { inOption, stageOf } from '../src/model/options';
import { createProjector } from '../src/model/projector';
import { NO_EDIT } from '../src/model/picture';
import type { Asset, Effector, Instance, Project, SavedView, SceneNode } from '../src/model/types';

const node = (id: string, f: Partial<SceneNode> = {}): SceneNode => ({ id, name: id, type: 'anchor', position: [0, 0, 0], rotation: [0, 0, 0], visible: true, ...f });
const view = (id: string, name: string, f: Partial<SavedView> = {}): SavedView => ({ id, name, kind: 'persp', position: [1, 2, 9], target: [0, 1, 0], up: [0, 1, 0], zoom: 1, mode: 'coverage', ...f });
const asset = (n: string): Asset => ({ format: 'image/png', fileName: n, data: 'AA' });

// A line array, a mirrored component copy and a room wall with a door; content on a surface and through projectors.
function scene(): Project {
  const p = emptyProject();
  p.nodes.push(node('comp', { component: true, position: [4, 0, 0] }), node('room'));
  p.surfaces.push(
    createSurface('wall', { id: 'w', name: 'Wall', parentId: 'line', position: [0, 0, -3], image: 'content' }),
    createSurface('box', { id: 'b', name: 'Box', parentId: 'comp', position: [4.5, 0, 0], rotation: [0, 0.4, 0] }),
    createSurface('model', { id: 'm', name: 'Model', model: { assetId: 'model', units: 'm', upAxis: 'y' } }),
    createSurface('wall', { id: 'rw', name: 'Room wall', parentId: 'room', position: [0, 0, 8] }), createSurface('door', { id: 'd', name: 'Door', parentId: 'room', position: [0, 0, 8] }));
  p.effectors.push({ id: 'line', name: 'Line', effect: 'line', sourceIds: ['w'], visible: true, position: [0, 0, 0], count: 3, step: [7, 0, 0], angleDeg: 360, axis: 'x' } as Effector);
  p.instances.push({ id: 'inst', name: 'Copy', componentId: 'comp', position: [-4, 0, 1], rotation: [0, 0, 0], visible: true, scale: [-1, 1, 1] } as Instance);
  p.projectors.push(createProjector({ id: 'p1', position: [0, 2, 5], pattern: 'surface' }), createProjector({ id: 'p2', position: [3, 2, 5], pattern: 'image', patternOptions: { imageAssetId: 'pattern' } }));
  p.assets = { content: asset('c'), logo: asset('l'), model: asset('m'), pattern: asset('p'), unused: asset('u') };
  p.logoAssetId = 'logo';
  p.views.push(view('v1', 'Front'), view('v2', 'Top', { kind: 'top', position: [0, 100, 0] }));
  p.report = { layout: 'presentation' }; p.sprinkles = { x: 1 };
  return p;
}

describe('client project', () => {
  it('leaves out hidden items and other options', () => {
    for (const f of [{ visible: false }, { viewLayerId: 'vl' }, { parentId: 'gone' }, null]) { // null: on another option
      const p = scene(); p.viewLayers = [{ id: 'vl', name: 'Secret layer', color: '#fff', visible: false, locked: false }];
      p.nodes.push(node('gone', { visible: false, name: 'Secret group' }));
      const wall = createSurface('wall', { name: 'Secret wall', image: 'unused', ...f });
      if (f) p.surfaces.push(wall); else p.layers.push({ id: 'off', name: 'Secret option', stage: { ...stageOf(), surfaces: [wall] } });
      const text = JSON.stringify(clientProject(p));
      expect(text).toContain('Room wall'); expect(text).not.toContain('Secret'); expect(Object.keys(clientProject(p).assets)).not.toContain('unused');
      if (!f) { const there = JSON.stringify(clientProject(inOption(p, 'off'))); expect(there).toContain('Secret wall'); expect(there).not.toContain('Room wall'); }
    }
  });
  it('flattens live copies', () => {
    const p = scene(), c = clientProject(p);
    expect([c.effectors, c.nodes, c.instances]).toEqual([[], [], []]);
    expect(c.surfaces.length).toBe(resolveScene(p).surfaces.filter((s) => s.visible).length); expect(c.surfaces.length).toBe(8);
  });
  it('looks the same when resolved again', () => {
    const p = scene(), pose = (x: any) => [x.id, x.position, x.rotation, x.scale, x.flip, x.holes, x.params];
    const was = resolveScene(p), now = resolveScene(clientProject(p));
    expect(now.surfaces.map(pose)).toEqual(was.surfaces.map(pose));
    expect(now.surfaces.find((s) => s.id === 'rw')!.holes!.length).toBe(1); expect(now.surfaces.some((s) => s.flip)).toBe(true);
    expect(now.projectors.map((x) => [x.id, x.position, x.pan])).toEqual(was.projectors.map((x) => [x.id, x.position, x.pan]));
  });
  it('keeps only the assets it uses', () => { expect(Object.keys(clientProject(scene()).assets).sort()).toEqual(['content', 'logo', 'model', 'pattern']); });
  it('takes a floor plan along, but not a hidden one', () => {
    const p = scene(); p.surfaces.push(createSurface('floor', { id: 'f', plan: 'unused' })); expect(clientProject(p).assets.unused).toBeDefined();
    p.surfaces.at(-1)!.planFrom = { asset: 'original', edit: NO_EDIT }; p.assets.original = asset('o'); expect(JSON.stringify(clientProject(p))).not.toContain('original');
    p.surfaces.at(-1)!.planOff = true; expect(JSON.stringify(clientProject(p))).not.toContain('unused');
  });
  it('leaves content out when no projector shows it', () => { const p = scene(); p.projectors[0].pattern = 'grid'; expect(clientProject(p).assets.content).toBeUndefined(); });
  it('keeps saved views, drops report settings and sprinkles', () => { const c = clientProject(scene()); expect(c.views.map((v) => v.name)).toEqual(['Front', 'Top']); expect([c.report, c.sprinkles]).toEqual([undefined, {}]); });
  it('turns a seat view into a 3D camera at the same eyes', () => {
    const p = scene(); p.seats.push(createSeat({ id: 's', position: [1, 0, 6], eyeHeight: 1.2 })); p.surfaces.push(createSurface('person', { id: 'who', position: [0, 0, 4] }));
    p.views = [view('a', 'Seat', { kind: 'seat', seatId: 's', position: [1, 1.2, 6], target: [1, 1.2, 5] }), view('b', 'Gone', { kind: 'seat', seatId: 'gone', position: [2, 1, 3], target: [2, 1, 2] }), view('c', 'Person', { kind: 'seat', seatId: 'who', position: [0, 1.68, 4.15], target: [0, 1.68, 5.15] })];
    const [a, , c] = clientProject(p).views;
    expect([a.kind, a.seatId, a.position, a.target]).toEqual(['persp', undefined, [1, 1.2, 6], [1, 1.2, 5]]);
    expect(c.position[2]).toBeCloseTo(4.45); expect(clientProject(p).views[1].kind).toBe('persp');
  });
  it('opens on the starred view, else the one from the front', () => {
    const p = scene(), now = { ...view('', ''), position: [5, 5, 5] as [number, number, number] };
    expect(openingView({ ...p, defaultViewId: 'v2' }, now)).toMatchObject({ kind: 'top', position: p.views[1].position }); expect(openingView({ ...p, defaultViewId: 'gone' }, now)).toEqual(now); expect(openingView(p, now)).toEqual(now);
  });
  it('the view from the front is 3D, keeps the look and has every corner in sight', () => {
    const now = { ...view('', '', { kind: 'iso', zoom: 3, position: [5, 5, 5] }), look: { beams: false } as never }, half = Math.tan(Math.PI / 8);
    const corners = [-10, 14].flatMap((x) => [0, 5].flatMap((y) => [-2, 3].map((z): [number, number, number] => [x, y, z]))), f = frontView(now, corners, half);
    expect(f).toMatchObject({ kind: 'persp', up: [0, 1, 0], zoom: 1, target: [2, 2.5, 0.5], look: { beams: false } }); expect(f.position[0]).toBeCloseTo(2);
    const back = f.position[2]; for (const c of corners) expect(Math.abs(c[0] - 2) / (back - c[2])).toBeLessThan(half * 1.4);
    expect(back).toBeGreaterThan(3); expect(back).toBeLessThan(40); expect(frontView(now, [], half)).toBe(now);
  });
  it('a live NDI source stays out: the client is not on this network', () => {
    const p = scene(); p.projectors[1] = { ...p.projectors[1], pattern: 'video', patternOptions: { video: { name: 'SERVER (Out)', ndi: true } } }; p.surfaces[2].video = { name: 'SERVER (Out)', ndi: true };
    expect(JSON.stringify(clientProject(p))).not.toContain('SERVER'); expect(clientVideos(p)).toEqual([]);
  });
  it('videos: no path from this computer, and two files of one name stay two', () => {
    const p = scene(); p.projectors[1] = { ...p.projectors[1], pattern: 'video', patternOptions: { video: { name: 'a.mp4', path: 'C:\\two\\a.mp4' } } };
    p.projectors.push(createProjector({ pattern: 'grid', patternOptions: { video: { name: 'unused.mp4' } } }));
    p.surfaces[2].video = { name: 'a.mp4', path: 'C:\\one\\a.mp4' };
    const c = clientProject(p);
    expect(JSON.stringify(c)).not.toContain('C:'); expect(clientVideos(p).map((v) => [v.name, v.ref.path])).toEqual([['a.mp4', 'C:\\two\\a.mp4'], ['2-a.mp4', 'C:\\one\\a.mp4']]);
    expect([c.projectors[1].patternOptions!.video, c.surfaces.find((s) => s.id === 'm')!.video]).toEqual([{ name: 'a.mp4' }, { name: '2-a.mp4' }]);
  });
  it('a dimension moved off its surface stays where it is drawn', () => {
    const p = scene(); p.measurements.push({ id: 'q', a: [0, 0, 0], b: [1, 0, 0], aAt: { id: 'b', f: [0, 0, 0] }, offset: [0, 0, 1] });
    const c = clientProject(p); expect(measureOffset(c, c.measurements[0])).toEqual(measureOffset(p, p.measurements[0])); expect(c.measurements[0].aAt).toBeUndefined();
  });
  it('leaves an unticked dimension out of its own option only, and keeps the rest', () => {
    const line = (id: string) => ({ id, a: [0, 0, 0] as [number, number, number], b: [1, 0, 0] as [number, number, number] }), p = scene(), A = p.activeLayerId;
    p.measurements.push(line('q'), line('r')); p.layers.push({ id: 'B', name: 'B', stage: stageOf({ measurements: [line('q'), line('r')] }) }); // a duplicated option has the same ids
    const ids = (x: Project, o: string) => clientProject(inOption(x, o)).measurements.map((m) => m.id), before = JSON.stringify(p);
    const one = leaveOut(p, [lineKey('B', 'q')]); expect([ids(one, A), ids(one, 'B')]).toEqual([['q', 'r'], ['r']]);
    const there = leaveOut(inOption(p, 'B'), [lineKey(A, 'r'), lineKey('B', 'q')]); expect([ids(there, A), ids(there, 'B')]).toEqual([['q'], ['r']]); // whichever option is on stage
    const zoned = { ...p, activeZoneId: 'z1', zones: [{ id: 'z1', name: 'One' }, { id: 'z2', name: 'Two', data: { ...scene(), layers: [{ id: 'C', name: 'C' }], activeLayerId: 'C', measurements: [line('q')] } }] } as Project;
    expect(ids(leaveOut(zoned, [lineKey('C', 'q')]), 'C')).toEqual([]);
    expect(JSON.stringify(p)).toBe(before); expect(leaveOut(p, [])).toBe(p);
  });
  it('does not change the project it is given', () => { const p = scene(), before = JSON.stringify(p); clientProject(p); expect(JSON.stringify(p)).toBe(before); });
});
