// Snapshots of a project: made by hand with a name of their own, and by PJxSim when someone releases a shared project.
// A project in the shared folder has them there, for everyone; any other project has them in this browser.
import { get, set, update } from 'idb-keyval';
import { app } from '../ui/app-parts';
import { newId } from '../core/ids';
import { driveConfig } from '../drive/config';
import { parseProject } from '../model/file';
import type { Project } from '../model/types';
import { fillAssets, forgetSnapshot, keepAssets, snapsKey, snapKey, textOf, type SnapInfo } from './autosave';

export interface Snapshot { id: string; name: string; by: string; at: number; read(seen: (at: number) => void): Promise<Project>; remove?(): Promise<void> } // name: none = PJxSim kept it. read: the project as it was, its own id included. remove: for good; none = someone else's, and Google lets only its owner delete it
const sharedId = (p: Project) => (driveConfig.value ? app.actions.file.entry(p.id)?.drive?.id : undefined);

export async function listSnapshots(p: Project): Promise<{ list: Snapshot[]; trouble: string }> {
  const list: Snapshot[] = ((await get<SnapInfo[]>(snapsKey(p.id))) ?? []).map((x) => ({ ...x, by: '', read: async () => {
    const data = await get<string>(snapKey(p.id, x.id));
    if (!data) throw new Error('it is no longer in the browser');
    const old = parseProject(data); await fillAssets(old, p.assets); return old;
  }, remove: async () => {
    if (!await app.flushAutosave()) throw new Error('the project itself could not be saved first');
    await forgetSnapshot(p.id, x.id);
  } })), shared = sharedId(p);
  let trouble = '';
  if (shared) try {
    const d = await import('../drive/snapshots');
    list.push(...(await d.snapshotsOf(shared)).map((f) => ({ id: f.id, name: f.properties?.pjxName ?? '', by: d.savedBy(f), at: d.savedAt(f), read: (seen: (at: number) => void) => d.readSnapshot(f, seen), remove: f.ownedByMe ? () => d.dropSnapshot(f) : undefined })));
  } catch (e) { trouble = (e as Error).message || 'no internet'; }
  return { list: list.sort((a, b) => b.at - a.at), trouble };
}
export async function addSnapshot(p: Project, name: string, seen: (at: number) => void) {
  const shared = sharedId(p);
  if (shared) return (await import('../drive/snapshots')).nameSnapshot(shared, p, name, seen);
  const info: SnapInfo = { id: newId('snap'), name, at: Date.now() };
  await Promise.all([set(snapKey(p.id, info.id), textOf(p)), keepAssets(p)]);
  await update<SnapInfo[]>(snapsKey(p.id), (all) => [info, ...(all ?? [])]);
}
export const when = (at: number) => new Date(at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export const nameOf = (s: Snapshot) => s.name || `${s.by.split(' ')[0] || 'Snapshot'} ${when(s.at)}`;
