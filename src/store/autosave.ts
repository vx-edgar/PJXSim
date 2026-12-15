// Autosave to IndexedDB: a moment after each change, and at once when the page is hidden or closed.
// Keeps the last 20 versions per project for "Earlier versions…".
import { get, set, del } from 'idb-keyval';
import type { Project } from '../model/types';
import type { Store } from './store';
import { serializeProject, parseProject } from '../model/file';

const DELAY = 800, KEEP = 20, RECENT = 'recent';
export interface RecentEntry { id: string; name: string; at: number; thumb?: string; }
interface Version { at: number; label: string; data: string; }

let lastAt = 0;
const stamp = () => (lastAt = Math.max(Date.now(), lastAt + 1));

async function save(p: Project, label: string, thumb?: string) {
  const at = stamp();
  const key = `history:${p.id}`;
  const history: Version[] = (await get(key)) ?? [];
  await set(key, [{ at, label, data: serializeProject(p) }, ...history].slice(0, KEEP));
  const recent: RecentEntry[] = (await get(RECENT)) ?? [];
  const old = recent.find((r) => r.id === p.id);
  await set(RECENT, [{ id: p.id, name: p.name, at, thumb: thumb ?? old?.thumb }, ...recent.filter((r) => r.id !== p.id)].slice(0, 30));
}

export function startAutosave(store: Store, thumbnail?: () => string | undefined) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending: { p: Project; label: string } | null = null;
  const flush = async () => {
    clearTimeout(timer);
    if (!pending) return;
    const { p, label } = pending;
    pending = null;
    await save(p, label, thumbnail?.());
  };
  const unsub = store.subscribe((p, label) => {
    pending = { p, label };
    clearTimeout(timer);
    timer = setTimeout(flush, DELAY);
  });
  const onHide = () => { void flush(); };
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', onHide);
    document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && onHide());
  }
  return { flush, stop: () => { unsub(); clearTimeout(timer); if (typeof window !== 'undefined') window.removeEventListener('pagehide', onHide); } };
}

export const listRecent = async (): Promise<RecentEntry[]> => (await get(RECENT)) ?? [];

export async function openRecent(id: string): Promise<Project> {
  const history: Version[] = (await get(`history:${id}`)) ?? [];
  if (!history.length) throw new Error('This project is no longer in the browser');
  return parseProject(history[0].data);
}

export async function listHistory(id: string) {
  const history: Version[] = (await get(`history:${id}`)) ?? [];
  return history.map(({ at, label }) => ({ at, label }));
}

export async function restore(id: string, at: number): Promise<Project> {
  const v = ((await get(`history:${id}`)) as Version[] ?? []).find((x) => x.at === at);
  if (!v) throw new Error('That version is no longer kept');
  return parseProject(v.data);
}

export async function forgetRecent(id: string) {
  await del(`history:${id}`);
  await set(RECENT, (await listRecent()).filter((r) => r.id !== id));
}
