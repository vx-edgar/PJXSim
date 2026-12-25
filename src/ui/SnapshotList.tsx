// Versions, for a project in the shared folder: where each person left off when they released it.
import { useEffect, useState } from 'preact/hooks';
import { app, overlay } from './app-parts';
import { toast } from '../actions';
import type { DriveFile } from '../drive/api';
import { readSnapshot, savedAt, snapshotsOf } from '../drive/snapshots';

export function SnapshotList({ id }: { id: string }) {
  const [list, setList] = useState<DriveFile[] | null>(null), [trouble, setTrouble] = useState('');
  useEffect(() => { snapshotsOf(id).then(setList, (e) => setTrouble((e as Error).message || 'No internet')); }, [id]);
  const open = async (f: DriveFile) => {
    const busy = toast('Opening the snapshot…', 0);
    try {
      const p = await readSnapshot(f);
      await app.flushAutosave();
      app.store.load(p); overlay.value = null;
      await app.vp.sync.whenLoaded(); app.vp.frameAll();
    } catch (e) { toast(`Could not open the snapshot: ${(e as Error).message || 'no internet'}`, 8000); } finally { busy(); }
  };
  return <>
    <h3>Snapshots in the shared folder</h3>
    {trouble ? <p class="muted">Could not get them: {trouble}</p> : !list ? <p class="muted">Loading…</p> : !list.length ? <p class="muted">None yet. Release edit keeps one of where you left off.</p>
      : <ul class="versions">{list.map((f) => <li key={f.id}><span>{new Date(savedAt(f)).toLocaleString()}</span><span class="muted">{f.properties?.pjxBy}</span>
        <button class="btn" data-help="snapshot.open" onClick={() => void open(f)}>Open</button></li>)}</ul>}
  </>;
}
