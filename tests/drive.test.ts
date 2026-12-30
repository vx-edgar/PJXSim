import { inOption } from '../src/model/options';
import { describe, expect, it } from 'vitest';
import { databaseUrl, folderId, readSetupCode, setupCode } from '../src/drive/config';
import { holderNote, readHolder, STALE } from '../src/drive/list';
import { clientOptions, clientProject } from '../src/share/client-project';
import { emptyProject } from '../src/model/project';
import { createStore } from '../src/store/store';
import { changes, hear, toItems, withItems } from '../src/share/live';
import { createProjector } from '../src/model/projector';
import { createSurface } from '../src/model/project';
import type { Share } from '../src/model/types';

describe('the shared folder', () => {
  it('finds the folder in a link, and nothing in other text', () => {
    expect(folderId('https://drive.google.com/drive/u/1/folders/1AbC_d-EfGhIj?usp=sharing')).toBe('1AbC_d-EfGhIj');
    expect(folderId(' 1AbC_d-EfGhIj ')).toBe('1AbC_d-EfGhIj'); expect(folderId('https://example.com')).toBe('');
  });
  it('a setup code comes back whole, and a broken one is refused', () => {
    const c = { folder: '1AbC_d-EfGhIj', webId: 'w', desktopId: 'd', desktopSecret: 's', apiKey: 'k', liveUrl: 'https://x-default-rtdb.firebaseio.com', liveKey: 'l' };
    expect(readSetupCode(`Here: ${setupCode(c)}\n`)).toEqual(c); expect(readSetupCode(setupCode({ ...c, webSecret: 'x' }))).toEqual({ ...c, webSecret: 'x' });
    for (const x of ['', 'PJXDRIVE-', 'PJXDRIVE-####', setupCode(c).slice(0, -8), setupCode({ ...c, folder: 'x y' })]) expect(readSetupCode(x)).toBeNull();
  });
  it('the note of who has it open fits what Drive allows, and lapses', () => {
    const h = { session: 'abcd1234', at: 1_800_000_000_000, device: 'Windows', name: 'Ñandú 🎭 '.repeat(20) }, text = holderNote(h), at = (t: number) => readHolder({ properties: { pjxOpen: text } }, h.at + t);
    expect(new TextEncoder().encode(`pjxOpen${text}`).length).toBeLessThanOrEqual(124);
    expect(at(STALE - 1000)).toMatchObject({ session: 'abcd1234', device: 'Windows' }); expect(h.name.startsWith(at(0)!.name)).toBe(true); expect(at(STALE + 1000)).toBeUndefined();
  });
});

describe('shares', () => {
  const share: Share = { id: 's1', project: 'p', name: 'V1', kind: 'snapshot', options: [], at: 1, pin: '4821', fileId: 'f' };
  it('never reach the client, and options that are not ticked stay out', () => {
    const p = emptyProject(); p.shares = [share]; p.layers.push({ id: 'B', name: 'Secret B' });
    expect(JSON.stringify(clientProject(p))).not.toMatch(/4821|Secret B/);
    expect(clientOptions([inOption(p, 'B')]).projects[0].layers.map((l) => l.id)).toEqual(['B']);
  });
  it('stay through Undo and Redo', () => {
    const s = createStore(emptyProject());
    s.commit('Edit', (d) => { d.sprinkles.a = 'A'; }); s.commit('Share preview', (d) => { d.shares = [share]; }, { amend: true });
    s.undo(); expect(s.project.value.sprinkles.a).toBeUndefined(); expect(s.project.value.shares).toEqual([share]);
    s.redo(); expect(s.project.value.sprinkles.a).toBe('A'); expect(s.project.value.shares).toEqual([share]);
  });
});

describe('the live link', () => {
  const none = { asset: () => false, video: () => false, person: () => false };
  it('takes only Google database addresses', () => {
    expect(databaseUrl(' https://pjx-default-rtdb.europe-west1.firebasedatabase.app/ ')).toBe('https://pjx-default-rtdb.europe-west1.firebasedatabase.app');
    for (const x of ['https://evil.com/firebaseio.com', 'http://x.firebaseio.com', 'https://x.firebaseio.com.evil.com', 'https://x.firebaseio.com/a']) expect(databaseUrl(x)).toBe('');
  });
  it('what the client puts together from the messages is what the editor has', () => {
    const a = emptyProject(), b = structuredClone(a), x = createProjector({ id: 'p/1.$#[]', name: 'One' }), y = createProjector({ id: 'p2', name: 'Two' });
    a.projectors = [x, y];
    const now = structuredClone(a); now.projectors[0].position = [1, 2, 3]; now.projectors.pop(); now.surfaces.push(createSurface('wall'), { ...createSurface('model'), model: { assetId: 'not here', units: 'm', upAxis: 'y' } } as any);
    const first = toItems([a, b]), diff = changes(first, toItems([now, b]));
    for (const k in first) expect(k).not.toMatch(/[.$#[\]/]/);
    expect(Object.keys(diff)).toHaveLength(4);
    let room = hear(null, 'put', '/', { by: 'Ana', items: first });
    room = hear(room, 'patch', '/', { at: 5, ...Object.fromEntries(Object.entries(diff).map(([k, v]) => [`items/${k}`, v])) }); // as sent
    const got = withItems(a, 0, room!.items!, none);
    expect(got.projectors).toEqual(now.projectors); expect(got.surfaces).toEqual([now.surfaces[0]]); // a model this page has no data for waits for the next Save
    expect(withItems(b, 1, room!.items!, none).projectors).toEqual([]); expect(room!.at).toBe(5);
    expect(hear(room, 'put', '/cursor', { option: 0, at: [1, 2, 3] })!.cursor!.at).toEqual([1, 2, 3]); expect(hear(room, 'put', '/', null)).toBeNull();
  });
});
