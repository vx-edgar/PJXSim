// Versions, for a project in the shared folder: where each person left off when they released it.
import { useEffect, useState } from 'preact/hooks';
import { app, overlay } from './app-parts';
import { progress, toast } from '../actions';
import type { DriveFile } from '../drive/api';
import { driveNote } from '../drive/config';
import { savedBy } from '../drive/list';
import { readSnapshot, savedAt, snapshotsOf, stamp } from '../drive/snapshots';
import { addSnapshotOption } from '../model/snapshot-option';

export function SnapshotList({ id }: { id: string }) {
  const [list, setList] = useState<DriveFile[] | null>(null), [trouble, setTrouble] = useState('');
  useEffect(() => { snapshotsOf(id).then(setList, (e) => setTrouble((e as Error).message || 'No internet')); }, [id]);
  const open = async (f: DriveFile) => {
    const bar = progress('Opening the snapshot…');
    try {
      const p = await readSnapshot(f, bar.step);
      await app.flushAutosave();
      app.store.load(p); overlay.value = null;
      await app.vp.sync.whenLoaded(); app.vp.frameAll();
    } catch (e) { toast(`Could not open the snapshot: ${(e as Error).message || 'no internet'}`, 8000); } finally { bar.close(); }
  };
  const add = async (f: DriveFile) => {
    const { store } = app, into = store.project.value.id, bar = progress('Adding the snapshot…');
    try {
      const p = await readSnapshot(f, bar.step), name = `${savedBy(f).split(' ')[0] || 'Snapshot'} ${stamp(f)}`;
      if (store.project.value.id !== into) return; // another project was opened meanwhile
      store.commit('Add snapshot as option', (d) => addSnapshotOption(d, p, name));
      overlay.value = null;
      toast(`Added as option “${name}”`, 4000);
    } catch (e) { toast(`Could not add the snapshot: ${(e as Error).message || 'no internet'}`, 8000); } finally { bar.close(); }
  };
  return <>
    <h3>Snapshots in the shared folder</h3>
    {trouble ? <p class="muted">Could not get them: {trouble}</p> : !list ? <p class="muted">Loading…</p> : !list.length ? <p class="muted">None yet. Release edit keeps one of where you left off.</p>
      : <ul class="versions">{list.map((f) => <li key={f.id}><span>{new Date(savedAt(f)).toLocaleString()}</span><span class="muted">{savedBy(f)}</span>
        <span class="snap-do"><button class="btn" data-help="snapshot.option" disabled={driveNote.value?.tone === 'look'} onClick={() => void add(f)}>Add as option</button>
          <button class="btn" data-help="snapshot.open" onClick={() => void open(f)}>Open</button></span></li>)}</ul>}
  </>;
}
