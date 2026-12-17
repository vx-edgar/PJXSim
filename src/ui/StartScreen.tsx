// Home: the page the app opens on. Recent projects (kept in this browser) and the ways to start one.
import { useEffect, useState } from 'preact/hooks';
import { app, overlay } from './app-parts';
import { listRecent, openRecent, forgetRecent, loadHistory, type RecentEntry } from '../store/autosave';
import { pickFiles, IMPORT_ACCEPT, OPEN_ACCEPT, toast } from '../actions';
import { newProject } from '../store/defaults';
import { openGuide } from './Guide';
import { IconBook, IconClose, IconCube, IconOpen, IconPlus, IconPreset, IconSearch } from './icons';

const ago = (t: number) => {
  const m = (Date.now() - t) / 60000;
  if (m < 1) return 'Just now';
  if (m < 60) return `${Math.round(m)} min ago`;
  if (m < 60 * 24 && new Date(t).getDate() === new Date().getDate()) return `${Math.round(m / 60)} h ago`;
  if (m < 60 * 48) return 'Yesterday';
  return new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: new Date(t).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
};
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
const contents = (r: RecentEntry) => r.projectors == null ? '' : ` · ${plural(r.projectors, 'projector')} · ${plural(r.surfaces ?? 0, 'surface')}`;

export function StartScreen() {
  const { store, actions, vp } = app;
  const [recent, setRecent] = useState<RecentEntry[] | null>(null);
  const [q, setQ] = useState('');
  useEffect(() => { listRecent().then(setRecent); }, []);
  const close = () => { overlay.value = null; };
  const cur = store.project.value, hasWork = cur.surfaces.length + cur.projectors.length > 0;
  const shown = recent?.filter((r) => r.name.toLowerCase().includes(q.trim().toLowerCase()));
  const open = async (r: RecentEntry) => {
    if (r.id === cur.id && hasWork) return close();
    try { const p = await openRecent(r.id); store.load(p, await loadHistory(p)); close(); vp.sync.whenLoaded().then(() => vp.frame()); } catch (e) { toast((e as Error).message); }
  };
  return (
    <div class="page home" role="dialog" aria-label="Home">
      <aside class="home-side">
        <span class="brand home-brand"><svg width="20" height="16" viewBox="0 0 20 16" aria-hidden="true"><path d="M8 8 19 2v12z" fill="var(--lamp)" opacity=".5" /><rect x="1" y="4.5" width="8" height="7" rx="2" fill="none" stroke="var(--lamp)" stroke-width="1.6" /></svg>PJX Sim</span>
        <button class="btn primary home-act" data-help="home.new" onClick={() => { store.load(newProject()); close(); }}><IconPlus size={15} />New project</button>
        <button class="btn ghost home-act" data-help="home.preset" onClick={() => { overlay.value = 'wizard'; }}><IconPreset size={15} />From a preset</button>
        <button class="btn ghost home-act" data-help="home.import" onClick={async () => { const fs = await pickFiles(IMPORT_ACCEPT, true); if (fs.length) { store.load(newProject()); close(); await actions.importFiles(fs); } }}><IconCube size={15} />Import model</button>
        <button class="btn ghost home-act" data-help="home.open" onClick={async () => { const [f] = await pickFiles(OPEN_ACCEPT); if (f) { await actions.openProjectFile(f); close(); } }}><IconOpen size={15} />Open file</button>
        <p class="muted small home-hint">Or drop a model or a .pjx.json file anywhere on the window.</p>
        <div class="spacer" />
        <button class="btn ghost home-act" data-help="home.guide" onClick={() => openGuide()}><IconBook size={15} />User guide<kbd>F1</kbd></button>
      </aside>
      <main class="home-main">
        <div class="home-head">
          <h2>Recent projects</h2>
          {hasWork && <button class="btn ghost" data-help="home.back" onClick={close}>Back to {cur.name}</button>}
          <div class="spacer" />
          <label class="home-search"><IconSearch size={14} /><input type="search" data-help="home.search" aria-label="Search projects" placeholder="Search projects" value={q} onInput={(e) => setQ(e.currentTarget.value)} /></label>
        </div>
        {shown === undefined ? <p class="muted">Loading…</p> : !recent!.length ? <p class="muted home-empty">Projects you work on are kept in this browser and listed here.</p>
          : !shown.length ? <p class="muted home-empty">No project matches “{q}”.</p> : (
          <ul class="recent">
            {shown.map((r) => (
              <li key={r.id}>
                <button class="recent-open" data-help="start.recent" onClick={() => open(r)}>
                  {r.thumb ? <img src={r.thumb} alt="" /> : <span class="thumb-empty" />}
                  <span class="recent-name">{r.name}</span>
                  <span class="muted small">{ago(r.at)}{contents(r)}</span>
                </button>
                <button class="btn icon ghost forget" data-help="start.forget" aria-label={`Remove ${r.name} from recent`} onClick={async () => { await forgetRecent(r.id); setRecent(await listRecent()); }}><IconClose size={12} /></button>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
