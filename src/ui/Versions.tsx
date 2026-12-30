import { useEffect, useState } from 'preact/hooks';
import { app, overlay } from './app-parts';
import { listHistory, restore } from '../store/autosave';
import { toast } from '../actions';
import { driveConfig } from '../drive/config';
import { SnapshotList } from './SnapshotList';

export function Versions() {
  const { store, flushAutosave } = app;
  const [list, setList] = useState<{ at: number; label: string }[] | null>(null);
  useEffect(() => { flushAutosave().then(() => listHistory(store.project.value.id)).then(setList); }, []);
  const shared = driveConfig.value && app.actions.file.entry(store.project.value.id)?.drive?.id;
  const close = () => { overlay.value = null; };
  return (
    <div class="overlay" role="dialog" aria-label="Earlier versions" onClick={(e) => e.target === e.currentTarget && close()}>
      <div class="dialog">
        <h2>Versions</h2>
        <SnapshotList shared={!!shared} />
        <h3>Automatic saves</h3>
        <p class="muted">The browser keeps the last 20 saves of this project. Restoring one is a normal edit, so you can undo it.</p>
        {list === null ? <p>Loading…</p> : list.length === 0 ? <p class="muted">No earlier versions yet.</p> : (
          <ul class="versions">
            {list.map((v, i) => (
              <li key={v.at}><span>{new Date(v.at).toLocaleString()}</span><span class="muted">{v.label}</span>
                <button class="btn" data-help="versions.restore" disabled={i === 0} onClick={async () => {
                  try {
                    const old = await restore(store.project.value.id, v.at);
                    store.commit('Restore earlier version', (d) => { Object.assign(d, old, { id: d.id, name: d.name, shares: d.shares }); });
                    toast('Earlier version restored'); close();
                  } catch (e) { toast((e as Error).message); }
                }}>{i === 0 ? 'Current' : 'Restore'}</button></li>
            ))}
          </ul>
        )}
        <div class="dialog-foot"><button class="btn" onClick={close}>Close</button></div>
      </div>
    </div>
  );
}
