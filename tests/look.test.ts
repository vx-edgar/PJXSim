// Looking only: what passes, how the look is kept, and the project in pieces for a colleague who looks on.
import { describe, it, expect } from 'vitest';
import { emptyProject, createLayer, createSurface } from '../src/model/project';
import { addOption, switchOption } from '../src/model/options';
import { createStore, clone } from '../src/store/store';
import { followLook, lookOnly } from '../src/store/look';
import { fromPieces, toPieces } from '../src/drive/stage';
import { changes } from '../src/share/live';
import type { Project } from '../src/model/types';

const make = (): Project => { const p = emptyProject(); p.surfaces.push(createSurface('wall')); addOption(p, createLayer('Option B')); p.surfaces.push(createSurface('box'), createSurface('floor')); return p; };
const edit = (p: Project, fn: (d: Project) => void) => { const d = clone(p); fn(d); return d; };

describe('looking only', () => {
  it('another analysis or option passes; anything else does not', () => {
    const p = make();
    expect(lookOnly(p, edit(p, (d) => { d.settings.mode = 'pixels'; d.settings.ambient = 50; d.settings.blend = true; }))?.settings).toMatchObject({ mode: 'pixels', ambient: 50 });
    expect(lookOnly(p, edit(p, (d) => switchOption(d, d.layers[0].id)))?.surfaces).toHaveLength(1);
    expect(lookOnly(p, edit(p, (d) => { d.surfaces[0].name = 'x'; }))).toBeNull();
    expect(lookOnly(p, edit(p, (d) => { d.settings.efficiency = 0.5; }))).toBeNull();
    expect(lookOnly(p, edit(p, (d) => { d.settings.mode = 'pixels'; d.surfaces.pop(); }))).toBeNull();
    expect(lookOnly(p, edit(p, (d) => addOption(d, createLayer('C'))))).toBeNull();
  });
  it('the store refuses edits, undo and redo, and a look is no undo step', async () => {
    const store = createStore(make()); let refused = 0, on = false;
    store.guard = { on: () => on, refused: () => { refused++; } };
    store.commit('Name', (d) => { d.name = 'Mine'; }); on = true;
    store.commit('Name', (d) => { d.name = 'No'; }); store.undo(); store.redo();
    expect(refused).toBe(3); expect(store.project.value.name).toBe('Mine');
    store.commit('Mode', (d) => { d.settings.mode = 'brightness'; });
    expect(store.project.value.settings.mode).toBe('brightness'); expect(refused).toBe(3); expect(store.history().past).toHaveLength(1);
  });
  it('what the editor switches comes along; what the person looking chose stays', () => {
    const was = make(), [a, b] = was.layers.map((l) => l.id), mine = lookOnly(was, edit(was, (d) => { d.settings.mode = 'pixels'; switchOption(d, a); }))!;
    const moved = edit(was, (d) => { d.surfaces[0].position = [5, 0, 0]; });
    const p = followLook(was, moved, mine);
    expect(p.activeLayerId).toBe(a); expect(p.settings.mode).toBe('pixels'); expect(p.layers.find((l) => l.id === b)!.stage!.surfaces[0].position).toEqual([5, 0, 0]);
    const back = edit(moved, (d) => { switchOption(d, a); }), on = edit(back, (d) => { switchOption(d, b); d.settings.mode = 'brightness'; });
    expect(followLook(back, on, p).activeLayerId).toBe(b); expect(followLook(back, on, p).settings.mode).toBe('brightness');
  });
});

describe('the project in pieces', () => {
  it('comes back the same, and one change is one piece', () => {
    const p = make(), items = toPieces(p);
    expect(fromPieces(items, p)).toEqual(JSON.parse(JSON.stringify(p)));
    const q = edit(p, (d) => { d.surfaces[1].name = 'Moved'; });
    expect(Object.keys(changes(items, toPieces(q)))).toHaveLength(1);
    expect(fromPieces(toPieces(edit(p, (d) => { d.surfaces.reverse(); })), p)!.surfaces.map((s) => s.id)).toEqual(p.surfaces.map((s) => s.id).reverse());
  });
  it('keeps share links and models out, and never shows half a project or another one', () => {
    const p = make(); p.shares = [{ pin: 'secret' } as any]; p.assets.m = { data: 'BIG' } as any; Object.assign(p.surfaces[1], { plan: 'm', planFrom: { asset: 'm', edit: {} } });
    const items = toPieces(p); expect(JSON.stringify(items)).not.toMatch(/secret|BIG/); expect(fromPieces(items, p)!.shares).toBe(p.shares); expect(fromPieces(items, p)!.surfaces).toEqual(p.surfaces);
    const { settings: _, ...half } = items; expect(fromPieces(half, p)).toBeNull(); expect(fromPieces(items, { ...p, id: 'other' })).toBeNull(); expect(fromPieces({ ...items, name: '{' }, p)).toBeNull();
    const q = edit(p, (d) => { d.surfaces[0].model = { assetId: 'new' } as any; }); expect(fromPieces(toPieces(q), p)!.surfaces).toHaveLength(p.surfaces.length - 1);
  });
});
