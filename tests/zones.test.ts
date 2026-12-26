// Zones: projects inside the project. What each keeps for itself, what they share, and what a client or an older version sees.
import { describe, expect, it } from 'vitest';
import { addOption, everyOption, everyStage, inOption, projectTitle } from '../src/model/options';
import { addZone, deleteZone, switchZone } from '../src/model/zones';
import { createLayer, createSurface, emptyProject } from '../src/model/project';
import { createProjector } from '../src/model/projector';
import { parseProject, serializeProject } from '../src/model/file';
import { clientProject } from '../src/share/client-project';
import { followLook, lookOnly } from '../src/store/look';
import { fromPieces, toPieces } from '../src/drive/stage';
import { clone } from '../src/store/store';
import { dropUnused } from '../src/actions';
import type { Project } from '../src/model/types';

function hall(): Project {
  const p = emptyProject(); p.name = 'Museum';
  p.assets.hall = { format: 'glb', fileName: 'hall.glb', data: 'AAAA' };
  p.surfaces.push(createSurface('model', { id: 'hall', name: 'Hall', model: { assetId: 'hall', units: 'm', upAxis: 'y' } }));
  p.projectors.push(createProjector({ id: 'pj', name: 'PJ' }));
  p.views.push({ id: 'v', name: 'Front', kind: 'persp', position: [0, 0, 5], target: [0, 0, 0], up: [0, 1, 0], zoom: 1, mode: 'coverage' }); p.defaultViewId = 'v';
  p.settings.ambient = 40; p.report = { layout: 'presentation', text: { title: 'Only here', client: 'ACME' } };
  return p;
}
const edit = (p: Project, fn: (d: Project) => void) => { const d = clone(p); fn(d); return d; };

describe('zones', () => {
  it('each has its own scene, options, views and settings, and comes back as it was', () => {
    const p = hall(), was = clone(p);
    addZone(p, 'Lounge', 'empty'); const [one, two] = p.zones!.map((z) => z.id);
    expect([p.surfaces, p.projectors, p.views, p.defaultViewId]).toEqual([[], [], [], undefined]); expect(p.activeZoneId).toBe(two); expect(projectTitle(p)).toBe('Museum · Lounge');
    expect(p.report).toEqual({ layout: 'presentation', text: { client: 'ACME' } }); // the house text comes along, this zone's own title doesn't
    p.settings.ambient = 5; addOption(p, createLayer('B')); p.surfaces.push(createSurface('box'));
    switchZone(p, one);
    const { zones: _, activeZoneId: __, schemaVersion: ___, ...rest } = p, { schemaVersion: ____, ...before } = was; expect(rest).toEqual(before);
    switchZone(p, two); expect(p.layers).toHaveLength(2); expect(p.surfaces).toHaveLength(1); expect(p.settings.ambient).toBe(5);
  });
  it('the same model in two zones is stored once and kept while one of them uses it', () => {
    const p = hall(); addZone(p, 'Stage', 'model');
    expect(p.surfaces.map((s) => s.name)).toEqual(['Hall']); expect(p.projectors).toEqual([]); expect(Object.keys(p.assets)).toEqual(['hall']);
    p.surfaces[0].position = [9, 0, 0]; p.surfaces = []; dropUnused(p); expect(Object.keys(p.assets)).toEqual(['hall']); // the other zone still has it
    switchZone(p, p.zones![0].id); expect(p.surfaces[0].position).toEqual([0, 0, 0]);
    p.surfaces = []; dropUnused(p); expect(p.assets).toEqual({});
  });
  it('a copy has everything, under option ids of its own', () => {
    const p = hall(); addOption(p, createLayer('B'), p); addZone(p, 'Copy', 'copy');
    const ids = everyOption(p).map((o) => o.id); expect(new Set(ids).size).toBe(4); expect(p.layers.some((l) => l.id === p.activeLayerId)).toBe(true);
    expect(everyOption(p).map((o) => o.name)).toEqual(['Zone 1 · Option A', 'Zone 1 · B', 'Copy · Option A', 'Copy · B']);
    p.projectors[0].name = 'New'; const there = inOption(p, ids[0]); // an option in another zone is found, and nothing here changes
    expect(there.activeZoneId).toBe(p.zones![0].id); expect(there.projectors[0].name).toBe('PJ'); expect(p.projectors[0].name).toBe('New'); expect(everyStage(p)).toHaveLength(4);
  });
  it('deleting the open one opens its neighbour; the last one stays', () => {
    const p = hall(); addZone(p, 'Lounge', 'empty'); deleteZone(p, p.activeZoneId!);
    expect(p.surfaces).toHaveLength(1); expect(p.zones).toHaveLength(1); deleteZone(p, p.activeZoneId!); expect(p.zones).toHaveLength(1);
  });
  it('the file keeps them, and only a file with zones is closed to older versions', () => {
    const p = hall(); expect(p.schemaVersion).toBe(3); addZone(p, 'Lounge', 'empty'); expect(p.schemaVersion).toBe(4);
    expect(parseProject(serializeProject(p))).toEqual(JSON.parse(JSON.stringify(p)));
    expect(() => parseProject(JSON.stringify({ ...p, schemaVersion: 5 }))).toThrow(/newer version/);
  });
  it('a client gets nothing of the other zones', () => {
    const p = hall(); p.projectors[0].name = 'Secret'; addZone(p, 'Lounge', 'empty'); p.surfaces.push(createSurface('box', { name: 'Bar' }));
    const text = JSON.stringify(clientProject(p)); expect(text).toContain('Bar'); expect(text).not.toMatch(/Secret|Hall|Lounge|AAAA/);
  });
  it('who only looks may open another zone, and follows the editor to theirs', () => {
    const was = hall(); addZone(was, 'Lounge', 'empty'); const [one, two] = was.zones!.map((z) => z.id);
    const mine = lookOnly(was, edit(was, (d) => { switchZone(d, one); d.settings.mode = 'pixels'; }))!;
    expect(mine.projectors).toHaveLength(1); expect(lookOnly(was, edit(was, (d) => addZone(d, 'C', 'empty')))).toBeNull(); expect(lookOnly(was, edit(was, (d) => { switchZone(d, one); d.projectors = []; }))).toBeNull();
    const next = edit(was, (d) => { d.surfaces.push(createSurface('box')); }), seen = followLook(was, next, mine);
    expect([seen.activeZoneId, seen.settings.mode, seen.settings.ambient]).toEqual([one, 'pixels', 40]); expect(seen.zones![1].data!.surfaces).toHaveLength(1);
    expect(followLook(next, edit(next, (d) => switchZone(d, one)), next).activeZoneId).toBe(one); expect(followLook(was, edit(next, (d) => deleteZone(d, one)), mine).activeZoneId).toBe(two);
  });
  it('travels in pieces, also when the first zone is made after the last save', () => {
    const base = hall(), p = edit(base, (d) => addZone(d, 'Lounge', 'empty'));
    expect(fromPieces(toPieces(p), base)).toEqual(JSON.parse(JSON.stringify(p))); expect(fromPieces(toPieces(base), p)).toEqual(JSON.parse(JSON.stringify(base)));
  });
});
