import { expect, it, vi } from 'vitest';
import { emptyProject } from '../src/model/project';
import type { Share } from '../src/model/types';
import { lockPage, unlockPage } from '../src/share/lock';
import { nextName, versionsOf } from '../src/share/versions';

it('every version is offered once, also one its own link no longer shows', () => {
  const p = emptyProject(), s = (id: string, name: string, at: number, x: Partial<Share> = {}): Share => ({ id, project: p.id, name, kind: 'snapshot', options: [], at, fileId: `f-${id}`, ...x });
  const two = { id: 'b', name: 'Version 2', at: 2, options: [] };
  p.shares = [s('a', 'Version 1', 1, { shows: two, kept: [{ id: 'a', name: 'Version 1', at: 1, options: [], fileId: 'f-kept' }] }), s('b', 'Version 2', 2), s('c', 'Live', 3, { kind: 'live' }), s('d', 'Other', 4, { project: 'copy' })];
  expect(versionsOf(p).map((x) => [x.version.name, x.fileId])).toEqual([['Version 2', 'f-a'], ['Version 1', 'f-kept']]);
  expect(nextName(p)).toBe('Version 4');
});
vi.stubGlobal('FileReader', class { onload = () => {}; result = ''; readAsDataURL(b: Blob) { void b.arrayBuffer().then((x) => { this.result = `data:;base64,${Buffer.from(x).toString('base64')}`; this.onload(); }); } }); // the browser's own, as much as base64() uses
it('a locked page opens again with its PIN only', async () => {
  const html = '<!DOCTYPE html><p>Stage é 舞台</p>', locked = await lockPage(new Blob([html]), '4821');
  expect(await locked.text()).not.toContain('Stage');
  expect(await (await unlockPage(locked, '4821')).text()).toBe(html);
  await expect(unlockPage(locked, '0000')).rejects.toThrow();
}, 30_000);
