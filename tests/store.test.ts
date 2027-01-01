import 'fake-indexeddb/auto';
import { test, expect } from 'vitest';
import { createStore } from '../src/store/store';
import { startAutosave, listRecent, openRecent, listHistory, restore, duplicateRecent, renameRecent, loadHistory, forgetRecent, forgetSnapshot, keepAssets, snapKey, snapsKey, textOf } from '../src/store/autosave';
import { emptyProject } from '../src/model/project';

const rename = (s: ReturnType<typeof createStore>, name: string, merge?: string) => s.commit('Rename', (d) => { d.name = name; }, merge ? { merge } : undefined);
// For steps back: the project's own name is not one of them.
const note = (s: ReturnType<typeof createStore>, text: string, merge?: string) => s.commit('Note', (d) => { d.sprinkles.note = text; }, merge ? { merge } : undefined);

test('commit then undo restores, redo re-applies', () => {
  const s = createStore(emptyProject());
  note(s, 'A');
  expect(s.project.value.sprinkles.note).toBe('A');
  s.undo(); expect(s.project.value.sprinkles.note).toBeUndefined();
  s.redo(); expect(s.project.value.sprinkles.note).toBe('A');
});

test('commits with the same merge key undo in one step', () => {
  const s = createStore(emptyProject());
  note(s, 'A', 'drag:x'); note(s, 'B', 'drag:x'); note(s, 'C', 'drag:x');
  s.undo(); expect(s.project.value.sprinkles.note).toBeUndefined();
});

test('a new name of the project is no undo step, and stays through Undo and Redo', () => {
  const s = createStore(emptyProject());
  note(s, 'one'); s.rename('Track');
  s.undo(); expect(s.project.value).toMatchObject({ name: 'Track', sprinkles: {} }); expect(s.canUndo.value).toBe(false);
  s.redo(); expect(s.project.value).toMatchObject({ name: 'Track', sprinkles: { note: 'one' } });
});

test('a new commit clears redo', () => {
  const s = createStore(emptyProject());
  note(s, 'A'); s.undo(); note(s, 'B');
  expect(s.canRedo.value).toBe(false);
});

test('undo history keeps 200 steps', () => {
  const s = createStore(emptyProject());
  for (let i = 0; i < 201; i++) note(s, `n${i}`);
  let steps = 0;
  while (s.canUndo.value) { s.undo(); steps++; }
  expect(steps).toBe(200);
  expect(s.project.value.sprinkles.note).toBe('n0');
});

test('committed projects are not mutated by later edits', () => {
  const s = createStore(emptyProject());
  const before = s.project.value;
  rename(s, 'A');
  expect(before.name).toBe('Untitled');
});

test('autosave lists the project in Recent and keeps 20 versions', async () => {
  const s = createStore(emptyProject());
  const saver = startAutosave(s);
  for (let i = 0; i < 25; i++) { rename(s, `v${i}`); await saver.flush(); }
  const recent = await listRecent();
  expect(recent[0].id).toBe(s.project.value.id);
  expect(recent[0].name).toBe('v24');
  expect((await openRecent(s.project.value.id)).name).toBe('v24');
  const history = await listHistory(s.project.value.id);
  expect(history).toHaveLength(20);
  const old = await restore(s.project.value.id, history[history.length - 1].at);
  expect(old.name).toBe('v5');
  saver.stop();
});

test('autosave keeps a model file once, not inside every version', async () => {
  const { get } = await import('idb-keyval');
  const p = emptyProject();
  p.assets.a1 = { format: 'obj', fileName: 'big.obj', data: 'X'.repeat(10_000) };
  const s = createStore(p);
  const saver = startAutosave(s);
  for (let i = 0; i < 3; i++) { rename(s, `m${i}`); await saver.flush(); }
  const history = await listHistory(p.id);
  for (const v of history) expect(JSON.stringify(await get(`ver:${p.id}:${v.at}`)).length).toBeLessThan(5_000);
  for (const back of [await restore(p.id, history[2].at), await openRecent(p.id)]) { // its own bytes, also from the text an older version kept
    const { data } = back.assets.a1; expect(data).toBeInstanceOf(Blob); expect((data as Blob).size).toBe(7_500);
  }
  saver.stop();
});

test('a duplicate is a project of its own, with its model files and picture', async () => {
  const p = emptyProject();
  p.assets.d1 = { format: 'obj', fileName: 'd.obj', data: new Blob(['model'], { type: 'application/octet-stream' }) };
  const s = createStore(p);
  const saver = startAutosave(s, () => 'picture');
  rename(s, 'Show'); await saver.flush(); await saver.flush();
  await duplicateRecent(p.id);
  await duplicateRecent(p.id);
  const [second, first, original] = await listRecent();
  expect([second.name, first.name, original.name]).toEqual(['Show copy 2', 'Show copy', 'Show']);
  expect(first.thumb).toBe('picture');
  const copy = await openRecent(first.id);
  expect(copy.id).not.toBe(p.id);
  expect(await (copy.assets.d1.data as Blob).text()).toBe('model');
  s.load(copy); rename(s, 'Changed'); await saver.flush();
  expect((await openRecent(p.id)).name).toBe('Show');
  saver.stop();
});

test('a rename from Home keeps its place and date, and Undo keeps the name', async () => {
  const p = emptyProject(), s = createStore(p), saver = startAutosave(s);
  s.rename('Old'); note(s, 'kept'); await saver.flush();
  s.load(emptyProject()); rename(s, 'Newer'); await saver.flush();
  const before = await listRecent();
  await renameRecent(p.id, 'Mall');
  expect(await listRecent()).toEqual(before.map((r) => (r.id === p.id ? { ...r, name: 'Mall' } : r)));
  const now = await openRecent(p.id);
  expect(now.name).toBe('Mall');
  s.load(now, await loadHistory(now)); s.undo();
  expect(s.project.value).toMatchObject({ name: 'Mall', sprinkles: {} }); expect(s.canUndo.value).toBe(false);
  saver.stop();
});

test('undo steps share one copy of a model the project no longer has', async () => {
  const p = emptyProject(), s = createStore(p), saver = startAutosave(s);
  s.commit('Import', (d) => { d.assets.gone = { format: 'glb', fileName: 'big.glb', data: 'model' }; }); await saver.flush();
  rename(s, 'A'); rename(s, 'B'); s.commit('Delete', (d) => { delete d.assets.gone; }); await saver.flush();
  const { past } = await loadHistory(await openRecent(p.id)), files = past.map((x) => x.assets.gone).filter(Boolean);
  expect(files).toHaveLength(3); expect(files[0].data).toBe('model'); expect(new Set(files).size).toBe(1);
  saver.stop();
});

test('deleting a project takes its model files along, but not one that another project has', async () => {
  const { get } = await import('idb-keyval'), model = (n: string) => ({ format: 'glb', fileName: n, data: new Blob([n], { type: 'application/octet-stream' }) });
  const a = emptyProject(), b = emptyProject(), s = createStore(a), saver = startAutosave(s);
  s.commit('Import', (d) => { d.assets.own = model('own'); d.assets.both = model('both'); d.assets.undone = model('undone'); }); await saver.flush();
  s.commit('Delete', (d) => { delete d.assets.undone; }); await saver.flush();
  s.load(b); s.commit('Import', (d) => { d.assets.both = model('both'); }); await saver.flush();
  await forgetRecent(a.id);
  expect(await get('asset:own')).toBeUndefined(); expect(await get('asset:undone')).toBeUndefined();
  expect(await ((await openRecent(b.id)).assets.both.data as Blob).text()).toBe('both');
  // opened again from its file: the model is written again
  s.load(a); s.commit('Import', (d) => { d.assets.own = model('own'); }); await saver.flush();
  expect(await ((await openRecent(a.id)).assets.own.data as Blob).text()).toBe('own');
  saver.stop();
});

test('deleting a snapshot takes along only the files nothing else has', async () => {
  const { get, set } = await import('idb-keyval'), model = (n: string) => ({ format: 'glb', fileName: n, data: new Blob([n], { type: 'application/octet-stream' }) });
  const p = emptyProject(), s = createStore(p), saver = startAutosave(s);
  s.commit('Import', (d) => { d.assets.used = model('used'); }); await saver.flush();
  const was = { ...s.project.value, assets: { used: model('used'), old: model('old'), two: model('two') } }, info = (id: string) => ({ id, name: id, at: 1 });
  await keepAssets(was); await set(snapKey(p.id, 'a'), textOf(was)); await set(snapKey(p.id, 'b'), textOf({ ...was, assets: { two: was.assets.two } })); await set(snapsKey(p.id), [info('a'), info('b')]);
  await forgetSnapshot(p.id, 'a');
  expect(await get(snapsKey(p.id))).toEqual([info('b')]); expect(await get(snapKey(p.id, 'a'))).toBeUndefined(); expect(await get('asset:old')).toBeUndefined();
  for (const k of ['asset:used', 'asset:two', snapKey(p.id, 'b')]) expect(await get(k)).toBeDefined();
  saver.stop();
});

test('opening another project right after an edit still saves the edit', async () => {
  const s = createStore(emptyProject());
  const saver = startAutosave(s);
  const firstId = s.project.value.id;
  rename(s, 'last edit');
  s.load(emptyProject()); // within the 800 ms debounce
  await saver.flush();
  expect((await openRecent(firstId)).name).toBe('last edit');
  saver.stop();
});

test('separate gestures with the same merge key undo separately', () => {
  const s = createStore(emptyProject());
  note(s, 'A', 'drag:x'); note(s, 'B', 'drag:x');
  s.endMerge();
  note(s, 'C', 'drag:x');
  s.undo();
  expect(s.project.value.sprinkles.note).toBe('B');
  s.undo();
  expect(s.project.value.sprinkles.note).toBeUndefined();
});

test('live typing in a field is one undo step (withMerge)', () => {
  const s = createStore(emptyProject());
  for (const n of ['1', '12', '123']) s.withMerge('num:a', () => note(s, n));
  s.endMerge();
  note(s, 'after');
  s.undo();
  expect(s.project.value.sprinkles.note).toBe('123');
  s.undo();
  expect(s.project.value.sprinkles.note).toBeUndefined();
});
