// Autosave to IndexedDB: a moment after each change, and at once when the page is hidden or closed.
// Keeps the last 20 versions per project for "Earlier versions…". Model files are stored once (asset:<id>),
// versions hold the project without them, each under its own key, so a save never rewrites big data.
import { get, set, del, keys, update, createStore, promisifyRequest } from 'idb-keyval';
import type { Asset, Project } from '../model/types';
import { everyOption } from '../model/options';
import type { Store } from './store';
import { serializeProject, parseProject, lighten } from '../model/file';
import { newId } from '../core/ids';

const DELAY = 800, PICTURE = 10_000, KEEP = 20, RECENT = 'recent';
export interface RecentEntry { id: string; name: string; at: number; thumb?: string; projectors?: number; surfaces?: number; options?: number; }
interface VersionInfo { at: number; label: string; }

let lastAt = 0;
const stamp = () => (lastAt = Math.max(Date.now(), lastAt + 1));
const index = new Map<string, VersionInfo[]>(); // versions:<id>, at hand for a save while the page goes away
const storedAssets = new Set<string>();
const verKey = (id: string, at: number) => `ver:${id}:${at}`;

export const withoutAssetData = (p: Project): Project => ({ ...p, assets: Object.fromEntries(Object.entries(p.assets).map(([k, a]) => [k, { ...a, data: '' }])) });

// Undo / redo survive a reload: the last UNDO_KEEP steps each way, without model data (that is stored once).
const UNDO_KEEP = 50;
const serialized = new WeakMap<Project, string>(); // snapshots never change, so each is serialised once
const ser = (p: Project) => { let s = serialized.get(p); if (!s) { s = serializeProject(withoutAssetData(p)); serialized.set(p, s); } return s; };
// Model and picture files, each written once: a model as its own bytes. Chromium refuses a text over 127 MB in one value, so a big one is written as a Blob of text.
const BIG = 32e6;
const stays = (k: string) => quick()('readonly', (s) => promisifyRequest(s.count(`asset:${k}`))); // another window may have deleted the project that had it (forgetRecent)
export const keepAssets = (p: Project) => Promise.all(Object.entries(p.assets).filter(([, a]) => a.data).map(async ([k, a]) => (storedAssets.has(k) && await stays(k)) || set(`asset:${k}`, typeof a.data === 'string' && a.data.length > BIG ? { ...a, data: new Blob([a.data]) } : a).then(() => { storedAssets.add(k); })));
const readAsset = async (k: string): Promise<Asset | undefined> => {
  const a = await get<Asset>(`asset:${k}`);
  return a && lighten(a.data instanceof Blob && !a.data.type ? { ...a, data: await a.data.text() } : a); // no type: a Blob of text
};
// The other way: into a project kept without them. have: the ones in memory already.
export async function fillAssets(p: Project, have: Project['assets'] = {}) {
  for (const [k, a] of Object.entries(p.assets)) {
    if (a.data) continue;
    const stored = have[k] ?? await readAsset(k);
    if (!stored) throw new Error(`The model file ${a.fileName} is no longer in the browser`);
    p.assets[k] = stored;
    if (!have[k]) storedAssets.add(k);
  }
}
// Snapshots made by hand (snapshots.ts): a list, and each one's project without its models.
export interface SnapInfo { id: string; name: string; at: number }
export const snapsKey = (id: string) => `snaps:${id}`, snapKey = (id: string, snap: string) => `snap:${id}:${snap}`, textOf = (p: Project) => ser(p);
type History = { past: Project[]; future: Project[] };

// The page is going away: only what is asked for before it is gone gets done, so the version and the list go in one transaction, closed at once.
let db: ReturnType<typeof createStore> | undefined;
const quick = () => (db ??= createStore('keyval-store', 'keyval')); // the database idb-keyval uses by itself
const putNow = (entries: [string, unknown][]) => quick()('readwrite', (s) => {
  for (const [k, v] of entries) s.put(v, k);
  s.transaction.commit?.();
  return promisifyRequest(s.transaction);
});

// That transaction is dropped when it is still waiting for another one as the page ends, such as Home reading the list. So the project (not its
// models) is also written in localStorage, which is done at once, and the next start puts it back when the database never got it.
// shortcut: one place, so of two tabs closed together the last one has it, and up to about 5 MB; beyond that the transaction is on its own.
const LEFT = 'pjx:left';
const left = (): { id: string; at: number; label: string; data: string } | null => { try { return JSON.parse(localStorage.getItem(LEFT) ?? 'null'); } catch { return null; } };
export async function recoverLeft() {
  const x = left();
  if (!x) return;
  if (!(await listHistory(x.id)).some((v) => v.at >= x.at)) await save(parseProject(x.data), x.label);
  localStorage.removeItem(LEFT);
}

async function save(p: Project, label: string, h?: History, leaving = false) {
  const at = stamp(), key = verKey(p.id, at), data = ser(p), known = leaving && index.get(p.id);
  const next = [{ at, label }, ...(known || [])].slice(0, KEEP);
  const write = known ? putNow([[key, data], [`versions:${p.id}`, next]]) : set(key, data);
  if (known) index.set(p.id, next);
  const undo = h && set(`undo:${p.id}`, { past: h.past.slice(-UNDO_KEEP).map(ser), future: h.future.slice(0, UNDO_KEEP).map(ser) }).catch(() => del(`undo:${p.id}`)); // too much for the browser: the project itself must still be kept
  await Promise.all([write, undo, keepAssets(p)]);
  if (!known) {
    let old: VersionInfo[] = [];
    await update<VersionInfo[]>(`versions:${p.id}`, (list) => { const all = [{ at, label }, ...(list ?? [])]; old = all.slice(KEEP); index.set(p.id, all.slice(0, KEEP)); return all.slice(0, KEEP); }); // read again: another tab may have saved it too
    await Promise.all(old.map((v) => del(verKey(p.id, v.at))));
  }
  const recent: RecentEntry[] = (await get(RECENT)) ?? [];
  const old = recent.find((r) => r.id === p.id);
  await set(RECENT, [{ id: p.id, name: p.name, at, thumb: old?.thumb, projectors: p.projectors.length, surfaces: p.surfaces.length, options: everyOption(p).length }, ...recent.filter((r) => r.id !== p.id)].slice(0, 30));
}

// Browsers may clear what a page keeps: Safari after 7 days of use without a visit. Asked once, after the first save.
let asked = false;
const askToKeep = async () => { if (asked) return; asked = true; await navigator.storage?.persist?.().catch(() => false); };

// The picture on Home, on its own: drawing it costs a full-quality frame, so it waits for a quiet moment.
// wide: the one for Home's big card in the Modern look (vp.widePicture), apart from the list, which is read and written whole.
const wideKey = (id: string) => `wide:${id}`;
export const wideOf = async (id: string) => (await get<string>(wideKey(id))) ?? '';
async function saveThumb(id: string, thumb: string, wide = '') {
  await (wide ? set(wideKey(id), wide) : del(wideKey(id))); // an old one would show another state than the list
  await set(RECENT, (await listRecent()).map((r) => (r.id === id ? { ...r, thumb } : r)));
}

export function startAutosave(store: Store, thumbnail?: () => string | undefined, onError: (msg: string) => void = () => {}, wide?: () => string) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending: { p: Project; label: string } | null = null, writing: { p: Project; label: string } | null = null;
  let queue = Promise.resolve();
  let kept = true; // the last write worked
  let pictureTimer: ReturnType<typeof setTimeout> | undefined, pictureOf: string | null = null; // project with edits its picture doesn't show yet
  const picture = () => {
    clearTimeout(pictureTimer);
    const id = pictureOf, thumb = id && thumbnail?.(), big = thumb ? wide?.() : '';
    pictureOf = null;
    if (id && thumb) queue = queue.then(() => saveThumb(id, thumb, big)).catch(() => {}); // the project itself is saved: a missing picture is no news
  };
  const write = () => {
    clearTimeout(timer);
    if (pending) {
      const { p, label } = pending;
      pending = null;
      const h = store.history();
      // One save at a time, so two saves never race on the same project's index.
      queue = queue.then(() => { writing = { p, label }; return save(p, label, h); }).then(() => { kept = true; writing = null; void askToKeep(); }, (e) => {
        writing = null;
        kept = false;
        pending ??= { p, label }; // the next flush tries again
        onError(`Autosave failed: ${(e as Error)?.message ?? e}. Use Project → Save file to keep your work.`);
      });
    }
    return queue;
  };
  const flush = () => { void write(); picture(); return queue.then(() => kept); }; // false: the last changes are not kept
  const unsub = store.subscribe((p, label) => {
    if (label === 'look') return; // someone else's work, seen from here
    if (pending && pending.p.id !== p.id) void write(); // another project opened: keep the last edit of this one
    if (label === 'close') return; // nothing to keep yet
    if (!index.has(p.id)) void listHistory(p.id).catch(() => {}); // known by the time the page goes away
    pending = { p, label };
    clearTimeout(timer);
    timer = setTimeout(write, DELAY);
    pictureOf = p.id;
    clearTimeout(pictureTimer);
    pictureTimer = setTimeout(picture, PICTURE);
  });
  const stored = (p: Project) => Object.keys(p.assets).every((k) => storedAssets.has(k));
  // Gone for good, maybe: no time to wait in line behind a save that is still busy.
  const onHide = () => {
    const last = pending ?? writing;
    if (!last || !stored(last.p)) return; // without its new model the project could not open again: the version before stays the last one
    clearTimeout(timer); pending = null;
    try { localStorage.setItem(LEFT, JSON.stringify({ id: last.p.id, at: stamp(), label: last.label, data: ser(last.p) })); } catch { /* too big */ }
    void save(last.p, last.label, store.history(), true).catch(() => { pending ??= last; });
  };
  const onVisibility = () => { if (document.visibilityState === 'hidden') void flush(); };
  // A first save and a new model can't be written in a moment: the browser asks to leave or stay, and staying keeps them.
  const onLeave = (e: Event) => {
    const last = pending ?? writing;
    if (!last || (index.get(last.p.id)?.length && stored(last.p))) return;
    void flush(); e.preventDefault();
  };
  if (typeof window !== 'undefined') {
    void quick()('readonly', (s) => promisifyRequest(s.count())).catch(() => {}); // open already when it is needed
    window.addEventListener('beforeunload', onLeave);
    window.addEventListener('pagehide', onHide);
    document.addEventListener('visibilitychange', onVisibility);
  }
  return {
    flush,
    stop: () => {
      unsub(); clearTimeout(timer); clearTimeout(pictureTimer);
      if (typeof window !== 'undefined') { window.removeEventListener('beforeunload', onLeave); window.removeEventListener('pagehide', onHide); document.removeEventListener('visibilitychange', onVisibility); }
    },
  };
}

export const listRecent = async (): Promise<RecentEntry[]> => (await get(RECENT)) ?? [];
// Projects last saved before the list held their number of design options: counted once, from the latest save.
export async function countOptions(): Promise<RecentEntry[]> {
  const found = new Map<string, number>();
  for (const r of await listRecent()) if (r.options == null) try {
    const [latest] = await listHistory(r.id), data: string | undefined = latest && await get(verKey(r.id, latest.at));
    if (data) found.set(r.id, everyOption(parseProject(data)).length);
  } catch { /* an unreadable save: no number */ }
  if (found.size) await update<RecentEntry[]>(RECENT, (list) => (list ?? []).map((r) => (r.options == null && found.has(r.id) ? { ...r, options: found.get(r.id) } : r)));
  return listRecent();
}

export async function listHistory(id: string): Promise<VersionInfo[]> {
  const list = (await get<VersionInfo[]>(`versions:${id}`)) ?? [];
  index.set(id, list);
  return list;
}

export async function restore(id: string, at: number): Promise<Project> {
  const data: string | undefined = await get(verKey(id, at));
  if (!data) throw new Error('That version is no longer kept');
  const p = parseProject(data);
  await fillAssets(p);
  return p;
}

// The undo / redo steps saved with the project, with model data filled in from the project or the browser.
export async function loadHistory(current: Project): Promise<History> {
  const raw: { past: string[]; future: string[] } | undefined = await get(`undo:${current.id}`);
  if (!raw) return { past: [], future: [] };
  const read = new Map<string, Promise<Asset | undefined>>(); // a file the project no longer has is read once and shared by all its steps, not one copy for each
  const stored = (k: string) => { let a = read.get(k); if (!a) read.set(k, a = readAsset(k)); return a; };
  const fill = async (data: string) => {
    const p = parseProject(data);
    for (const k of Object.keys(p.assets)) p.assets[k] = current.assets[k] ?? (await stored(k)) ?? p.assets[k];
    return p;
  };
  try { return { past: await Promise.all(raw.past.map(fill)), future: await Promise.all(raw.future.map(fill)) }; }
  catch { return { past: [], future: [] }; } // an unreadable history must not block opening the project
}

export async function openRecent(id: string): Promise<Project> {
  const [latest] = await listHistory(id);
  if (!latest) throw new Error('This project is no longer in the browser');
  return restore(id, latest.at);
}

// A separate project with the same contents as the latest save, listed first. Undo steps and earlier versions stay with the original.
export async function duplicateRecent(id: string) {
  const p = await openRecent(id), recent = await listRecent();
  const base = p.name.replace(/ copy( \d+)?$/, ''), names = new Set(recent.map((r) => r.name));
  let name = `${base} copy`;
  for (let n = 2; names.has(name); n++) name = `${base} copy ${n}`;
  const copy: Project = { ...p, id: newId('prj'), name };
  await save(copy, 'Duplicate project');
  const thumb = recent.find((r) => r.id === id)?.thumb;
  if (thumb) await saveThumb(copy.id, thumb, await wideOf(id));
}

// A new name for a project that isn't open, written into its latest save: it keeps its place and date in the list. No undo step, as with any rename (store.rename).
export async function renameRecent(id: string, name: string) {
  const [latest] = await listHistory(id), data: string | undefined = latest && await get(verKey(id, latest.at));
  if (!data) throw new Error('This project is no longer in the browser');
  await set(verKey(id, latest.at), serializeProject({ ...parseProject(data), name }));
  await set(RECENT, (await listRecent()).map((r) => (r.id === id ? { ...r, name } : r)));
}

// The model and picture files a saved project, its undo steps or a waiting upload names.
const filesOf = (x: unknown): string[] => typeof x === 'string' ? Object.keys(JSON.parse(x).assets ?? {})
  : Array.isArray(x) ? x.flatMap((w) => filesOf(w.data)) : [...(x as { past: string[] }).past, ...(x as { future: string[] }).future].flatMap(filesOf);

// The files that only these keys name, so they can go with them. An unreadable save: they stay.
async function filesOnlyIn(own: (k: string) => boolean): Promise<string[]> {
  const names = (k: IDBValidKey): k is string => typeof k === 'string' && /^(ver:|snap:|undo:|drive:waiting$)/.test(k);
  const read = async (k: string) => { const x = await get(k); return x ? filesOf(x) : []; };
  try {
    const all = (await keys()).filter(names), files = new Set((await Promise.all(all.filter(own).map(read))).flat());
    for (const k of all) if (files.size && !own(k)) for (const f of await read(k)) files.delete(f);
    return [...files];
  } catch { return []; }
}
const dropFiles = (ids: string[]) => Promise.all(ids.map((k) => { storedAssets.delete(k); return del(`asset:${k}`); }));

// One snapshot of a project in this browser. Save the open project first (flushAutosave): a file it has just got may be named nowhere else yet.
export async function forgetSnapshot(id: string, snap: string) {
  const key = snapKey(id, snap), gone = await filesOnlyIn((k) => k === key);
  await update<SnapInfo[]>(snapsKey(id), (all) => (all ?? []).filter((x) => x.id !== snap));
  await del(key);
  await dropFiles(gone);
}

export async function forgetRecent(id: string) {
  if (left()?.id === id) localStorage.removeItem(LEFT);
  const gone = await filesOnlyIn((k) => k.startsWith(`ver:${id}:`) || k.startsWith(`snap:${id}:`) || k === `undo:${id}`); // unless another project here has them too
  await Promise.all((await listHistory(id)).map((v) => del(verKey(id, v.at))));
  await del(`versions:${id}`);
  await del(`undo:${id}`);
  await del(wideKey(id));
  await Promise.all([del(snapsKey(id)), ...((await get<SnapInfo[]>(snapsKey(id))) ?? []).map((x) => del(snapKey(id, x.id)))]);
  index.delete(id);
  await set(RECENT, (await listRecent()).filter((r) => r.id !== id));
  await dropFiles(gone);
}
