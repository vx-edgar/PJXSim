// The file each project was last saved to, so Save writes there without asking, and whether the project has changed since.
import { signal, computed } from '@preact/signals';
import type { Project } from '../model/types';
import type { Store } from './store';

export interface FileEntry { path?: string; time?: number; saved: boolean } // time: the file's own date after our last read or write
const KEY = 'pjx:files';
const read = (): Record<string, FileEntry> => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}; } catch { return {}; } };

export function createProjectFile(store: Store) {
  const files = read();
  const put = (id: string, e: FileEntry) => {
    // One project per file: a file taken over by another project is no longer the old one's, or its next Save would replace it.
    if (e.path) for (const [k, x] of Object.entries(files)) if (k !== id && x.path === e.path) files[k] = { saved: false };
    files[id] = e;
    try { localStorage.setItem(KEY, JSON.stringify(files)); } catch { /* storage full or blocked: Save asks again next time */ }
  };
  const inFile = signal<Project | null>(store.project.value); // the project exactly as its file has it (snapshots never change)
  store.subscribe((p, label) => {
    const e = files[p.id];
    if (label === 'load') inFile.value = e?.saved || !(p.surfaces.length + p.projectors.length) ? p : null;
    const saved = p === inFile.value;
    if (e && e.saved !== saved) put(p.id, { ...e, saved });
  });
  return {
    unsaved: computed(() => store.project.value !== inFile.value),
    entry: (id: string): FileEntry | undefined => files[id],
    // p is now in this file (saved or opened); no path: we can't write there again without asking.
    wrote(p: Project, path?: string, time?: number) {
      const now = store.project.value;
      if (now.id === p.id) inFile.value = p;
      put(p.id, { path, time, saved: now === p || now.id !== p.id });
    },
  };
}
