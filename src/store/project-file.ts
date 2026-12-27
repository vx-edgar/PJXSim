// The file each project was last saved to, so Save writes there without asking, and whether the project has changed since.
import { signal, computed } from '@preact/signals';
import type { Project } from '../model/types';
import { hasWork } from '../model/options';
import type { Store } from './store';
import type { DriveRef } from '../drive/config';

export interface FileEntry { path?: string; time?: number; saved: boolean; drive?: DriveRef } // time: the file's own date after our last read or write
const KEY = 'pjx:files';
const read = (): Record<string, FileEntry> => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}; } catch { return {}; } };

export function createProjectFile(store: Store) {
  const files = read();
  const put = (id: string, e: FileEntry) => {
    // One project per file: a file taken over by another project is no longer the old one's, or its next Save would replace it.
    if (e.path) for (const [k, x] of Object.entries(files)) if (k !== id && x.path === e.path) files[k] = { saved: false };
    if (e.drive?.id) for (const [k, x] of Object.entries(files)) if (k !== id && x.drive?.id === e.drive.id) files[k] = { saved: false };
    files[id] = e;
    try { localStorage.setItem(KEY, JSON.stringify(files)); } catch { /* storage full or blocked: Save asks again next time */ }
  };
  const inFile = signal<Project | null>(store.project.value); // the project exactly as its file has it (snapshots never change)
  let last = store.project.value;
  store.subscribe((p, label) => {
    const e = files[p.id];
    if (label === 'look' && inFile.value === last) inFile.value = p; // only looking: nothing more to save than before
    last = p;
    if (label === 'load' || label === 'close') inFile.value = e?.saved || !hasWork(p) ? p : null;
    const saved = p === inFile.value;
    if (e && e.saved !== saved) put(p.id, { ...e, saved });
  });
  return {
    saving: signal(0), // Saves under way: the Save button turns meanwhile
    unsaved: computed(() => store.project.value !== inFile.value),
    entry: (id: string): FileEntry | undefined => files[id],
    // p is now in this file (saved or opened); no path: we can't write there again without asking.
    wrote(p: Project, path?: string, time?: number, drive?: DriveRef) {
      const now = store.project.value;
      if (now.id === p.id) inFile.value = p;
      put(p.id, { path, time, drive, saved: now === p || now.id !== p.id });
    },
    // The shared folder took an earlier save of this project; whether it changed since stays as it was.
    link(id: string, drive: DriveRef) { put(id, { ...(files[id] ?? { saved: false }), drive }); },
    // A project that isn't open was changed on Home: its next Save has something to write.
    touched(id: string) { if (files[id]?.saved) put(id, { ...files[id], saved: false }); },
    // The open project's file in the shared folder was renamed: the project follows, with no more to save than before.
    follow(name: string) {
      const saved = store.project.value === inFile.value;
      if (store.guard?.on()) store.look({ ...store.project.value, name });
      else if (name !== store.project.value.name) store.commit('Rename project', (d) => { d.name = name; });
      const p = store.project.value, e = files[p.id], drive = { ...e.drive!, name };
      if (saved) inFile.value = p;
      put(p.id, { ...e, saved, drive });
    },
    ofDrive: (driveId: string) => Object.keys(files).find((id) => files[id].drive?.id === driveId),
  };
}
