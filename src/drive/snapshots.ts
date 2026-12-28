// A snapshot: a full copy of a shared project's file, made when someone releases it, of where they left off. It lives in the _pjxsim subfolder.
// Its properties: pjxSnap the project's file, pjxRev the version copied, pjxBy / pjxWho / pjxAt whose save it is and when.
import { readProject } from '../model/file';
import { newId } from '../core/ids';
import type { Project } from '../model/types';
import * as api from './api';
import { pictureFolder, savedBy, stem } from './list';

export const snapshotsOf = async (id: string): Promise<api.DriveFile[]> => {
  const at = await pictureFolder(false);
  return at ? (await api.find(api.inFolder(at))).filter((f) => f.properties?.pjxSnap === id).sort((a, b) => savedAt(b) - savedAt(a)) : [];
};
export const savedAt = (f: api.DriveFile) => parseInt(f.properties?.pjxAt ?? '', 36) || Date.parse(f.modifiedTime);

export const stamp = (f: api.DriveFile) => new Date(savedAt(f)).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export async function keepSnapshot(f: api.DriveFile) {
  const at = (await pictureFolder(true))!, rev = f.headRevisionId ?? '';
  if ((await snapshotsOf(f.id)).some((x) => x.properties!.pjxRev === rev)) return; // released again with nothing changed
  await api.copy(f.id, { name: f.name, parents: [at], properties: { pjxSnap: f.id, pjxRev: rev, pjxBy: f.properties?.pjxBy ?? '', pjxWho: f.properties?.pjxWho ?? '', pjxAt: savedAt(f).toString(36), pjxOpen: '', pjxAsk: '' } });
}

// As a project of its own, so nothing done with it reaches the shared one.
export async function readSnapshot(f: api.DriveFile, seen: (at: number) => void): Promise<Project> {
  const p = await readProject(await api.read(f, seen));
  return { ...p, id: newId('prj'), name: `${stem(f.name)} (${savedBy(f) || 'snapshot'}, ${stamp(f)})` };
}
