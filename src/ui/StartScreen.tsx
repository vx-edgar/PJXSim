import { useEffect, useState } from 'preact/hooks';
import { app, overlay } from './app-parts';
import { listRecent, openRecent, forgetRecent, loadHistory, type RecentEntry } from '../store/autosave';
import { pickFiles, IMPORT_ACCEPT, OPEN_ACCEPT, toast } from '../actions';
import { newProject } from '../store/defaults';
import { IconClose } from './icons';

const when = (t: number) => new Date(t).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function StartScreen() {
  const { store, actions, vp } = app;
  const [recent, setRecent] = useState<RecentEntry[] | null>(null);
  useEffect(() => { listRecent().then(setRecent); }, []);
  const close = () => { overlay.value = null; };
  const fresh = () => { store.load(newProject()); close(); };
  return (
    <div class="overlay" role="dialog" aria-label="Start">
      <div class="start">
        <div class="start-head">
          <h1>Plan a projection</h1>
          <p>Put projectors around a 3D scene and see where the light lands before you go on site.</p>
        </div>
        <div class="start-actions">
          <button class="btn primary big" onClick={() => { overlay.value = 'wizard'; }}>New from a preset…</button>
          <button class="btn big" onClick={async () => { const fs = await pickFiles(IMPORT_ACCEPT, true); if (fs.length) { store.load(newProject()); close(); await actions.importFiles(fs); } }}>Import a 3D model…</button>
          <button class="btn big" onClick={async () => { const [f] = await pickFiles(OPEN_ACCEPT); if (f) { await actions.openProjectFile(f); close(); } }}>Open a project file…</button>
          <button class="btn big ghost" onClick={fresh}>Empty project</button>
        </div>
        <p class="hint">You can also drop a model or a .pjx.json file anywhere on the window.</p>
        <h2>Recent projects</h2>
        {recent === null ? <p class="muted">Loading…</p> : recent.length === 0 ? <p class="muted">Projects you work on are kept in this browser and listed here.</p> : (
          <ul class="recent">
            {recent.map((r) => (
              <li key={r.id}>
                <button class="recent-open" onClick={async () => {
                  try { const p = await openRecent(r.id); store.load(p, await loadHistory(p)); close(); vp.sync.whenLoaded().then(() => vp.frame()); } catch (e) { toast((e as Error).message); }
                }}>
                  {r.thumb ? <img src={r.thumb} alt="" /> : <span class="thumb-empty" />}
                  <span class="recent-name">{r.name}</span>
                  <span class="muted small">{when(r.at)}</span>
                </button>
                <button class="btn icon ghost forget" title="Remove from this list" aria-label={`Remove ${r.name} from recent`} onClick={async () => { await forgetRecent(r.id); setRecent(await listRecent()); }}><IconClose size={12} /></button>
              </li>
            ))}
          </ul>
        )}
        {store.project.value.surfaces.length + store.project.value.projectors.length > 0 && <button class="btn ghost back" onClick={close}>Back to {store.project.value.name}</button>}
      </div>
    </div>
  );
}
