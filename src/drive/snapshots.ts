// A snapshot: a full copy of a shared project's file, made when someone releases it, of where they left off, or by hand (src/store/snapshots.ts). It lives in the _pjxsim subfolder.
// Its properties: pjxName its name when made by hand, pjxSnap the project's file, pjxRev the version copied, pjxBy / pjxWho / pjxAt whose save it is and when.
import { projectBlob, readProject } from '../model/file';
import type { Project } from '../model/types';
import * as api from './api';
import { byMe, pictureFolder, savedBy } from './list';

export const snapshotsOf = async (id: string): Promise<api.DriveFile[]> => {
  const at = await pictureFolder(false);
  return at ? (await api.find(api.inFolder(at))).filter((f) => f.properties?.pjxSnap === id).sort((a, b) => savedAt(b) - savedAt(a)) : [];
};
export const savedAt = (f: api.DriveFile) => parseInt(f.properties?.pjxAt ?? '', 36) || Date.parse(f.modifiedTime);

export async function keepSnapshot(f: api.DriveFile) {
  const at = (await pictureFolder(true))!, rev = f.headRevisionId ?? '';
  if ((await snapshotsOf(f.id)).some((x) => x.properties!.pjxRev === rev)) return; // released again with nothing changed
  await api.copy(f.id, { name: f.name, parents: [at], properties: { pjxSnap: f.id, pjxRev: rev, pjxBy: f.properties?.pjxBy ?? '', pjxWho: f.properties?.pjxWho ?? '', pjxAt: savedAt(f).toString(36), pjxOpen: '', pjxAsk: '' } });
}

// One made by hand, of the project as it is now, saved or not. The name is at most 38 letters: Drive keeps 124 bytes.
export async function nameSnapshot(id: string, p: Project, name: string, seen: (at: number) => void) {
  await api.upload(undefined, { name: `${p.name}.pjx`, parents: [(await pictureFolder(true))!], properties: { pjxSnap: id, pjxName: name, ...byMe(), pjxAt: Date.now().toString(36) } }, projectBlob(p), seen);
}
export async function dropSnapshot(f: api.DriveFile) {
  try { await api.remove(f.id); } catch (e) { if (!(e instanceof api.Gone)) throw e; } // gone already: deleted on another device
}
export { savedBy };
export const readSnapshot = async (f: api.DriveFile, seen: (at: number) => void): Promise<Project> => readProject(await api.read(f, seen));
