// Home: the page the app opens on. Recent projects (kept in this browser) and the ways to start one.
import { useEffect, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { signal } from '@preact/signals';
import { app, overlay } from './app-parts';
import { driveConfig } from '../drive/config';
import { listRecent, openRecent, forgetRecent, duplicateRecent, loadHistory, type RecentEntry } from '../store/autosave';
import { pickFiles, IMPORT_ACCEPT, OPEN_ACCEPT, toast } from '../actions';
import { newProject } from '../store/defaults';
import { openGuide } from './Guide';
import { HomeFilters, NO_FILTER, filtering, passes, type HomeFilter } from './HomeFilter';
import { UpdateButton, updateState, version } from './update';
import { AppLogo } from './icons';
import { IconBook, IconClose, IconCopy, IconCube, IconGrid, IconList, IconOpen, IconPlus, IconPreset, IconSearch, IconSpark } from './icons';

export const ago = (t: number) => {
  const m = (Date.now() - t) / 60000;
  if (m < 1) return 'Just now';
  if (m < 60) return `${Math.round(m)} min ago`;
  if (m < 60 * 24 && new Date(t).getDate() === new Date().getDate()) return `${Math.round(m / 60)} h ago`;
  if (m < 60 * 48) return 'Yesterday';
  return new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: new Date(t).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
};
// The day and the hour, as this computer writes them.
export const when = (t: number) => new Date(t).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
// Thumbnails or a list, for both tabs; each device remembers its own.
const VIEW = 'pjx:home-view';
export const asList = signal(globalThis.localStorage?.getItem(VIEW) === 'list');
const setAsList = (on: boolean) => { asList.value = on; localStorage.setItem(VIEW, on ? 'list' : 'thumbs'); };
export const ListHead = ({ second }: { second: string }) => <div class="list-head muted small" aria-hidden="true"><span>Name</span><span>{second}</span><span>Last saved</span></div>;
// A floating window 60% of the screen's resolution (never larger than the app window).
const homeSize = () => ({ width: `min(${Math.round(screen.width * 0.6)}px, 100vw - 24px)`, height: `min(${Math.round(screen.height * 0.6)}px, 100vh - 24px)` });
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
const contents = (r: RecentEntry) => r.projectors == null ? '' : `${plural(r.projectors, 'projector')} · ${plural(r.surfaces ?? 0, 'surface')}`;

// What Home asks the app to do. On the desktop, Home is its own window and sends this to the main one (home-window.tsx).
export type HomePick = { kind: 'recent' | 'drive'; id: string } | { kind: 'new' | 'preset' | 'import' | 'open' };
export async function runPick(pick: HomePick) {
  const { store, actions, vp } = app, close = () => { overlay.value = null; };
  const cur = store.project.value, hasWork = cur.surfaces.length + cur.projectors.length > 0;
  const onDrive = driveConfig.value && 'id' in pick && (pick.kind === 'drive' ? pick.id : actions.file.entry(pick.id)?.drive?.id);
  if (onDrive) await (await import('../drive/drive')).openDrive(onDrive);
  else if (pick.kind === 'recent') {
    if (pick.id === cur.id && hasWork) return close();
    try { const p = await openRecent(pick.id); store.load(p, await loadHistory(p)); close(); vp.sync.whenLoaded().then(() => vp.frameAll()); } catch (e) { toast((e as Error).message); }
  } else if (pick.kind === 'new') { store.load(newProject()); close(); }
  else if (pick.kind === 'preset') overlay.value = 'wizard';
  else if (pick.kind === 'import') { const fs = await pickFiles(IMPORT_ACCEPT, true); if (fs.length) { store.load(newProject()); close(); await actions.importFiles(fs); } }
  else if (pick.kind === 'open') { const [f] = await pickFiles(OPEN_ACCEPT); if (f) { await actions.openProjectFile(f); close(); } }
}

export interface DriveListProps { q: string; f: HomeFilter; setF: (f: HomeFilter) => void; go: (p: HomePick) => void }
// standalone: Home fills its own desktop window, and a pick goes to `send` instead of running here.
export function StartScreen({ send }: { send?: (p: HomePick) => void }) {
  const [recent, setRecent] = useState<RecentEntry[] | null>(null);
  const [q, setQ] = useState(''), [f, setF] = useState<HomeFilter>(NO_FILTER);
  const [shared, setShared] = useState(!!driveConfig.value), [DriveList, setDriveList] = useState<null | ((p: DriveListProps) => ComponentChildren)>(null);
  useEffect(() => { if (driveConfig.value) void import('./DriveParts').then((m) => setDriveList(() => m.DriveList)); }, []);
  useEffect(() => { listRecent().then(setRecent); }, []);
  const close = () => { overlay.value = null; };
  const go = (p: HomePick) => (send ? send(p) : void runPick(p));
  const here = { ...f, author: '' }; // the author of a project on this device isn't known
  const shown = recent?.filter((r) => r.name.toLowerCase().includes(q.trim().toLowerCase()) && passes(here, r.at));
  const open = (r: RecentEntry) => go({ kind: 'recent', id: r.id });
  const forget = async (r: RecentEntry) => { await forgetRecent(r.id); setRecent(await listRecent()); };
  const duplicate = async (r: RecentEntry) => {
    try { await duplicateRecent(r.id); setRecent(await listRecent()); } catch (e) { toast((e as Error).message); }
  };
  const last = q ? undefined : recent?.[0];
  const rest = last && !asList.value && !filtering(here) ? shown!.slice(1) : shown; // the list is complete
  const starts: [string, ComponentChildren, string, string, () => void][] = [
    ['home.new', <IconPlus size={15} />, 'Empty project', 'A blank scene in metres', () => go({ kind: 'new' })],
    ['home.preset', <IconPreset size={15} />, 'From a preset', 'Wall, dome, room or building with projectors placed', () => go({ kind: 'preset' })],
    ['home.import', <IconCube size={15} />, 'Import a 3D model', 'OBJ, GLB, DAE, FBX or SKP', () => go({ kind: 'import' })],
    ['home.open', <IconOpen size={15} />, 'Open a project file', 'A .pjx saved from PJX Sim', () => go({ kind: 'open' })],
  ];
  const page = (
    <div class={`home${send ? ' standalone' : ''}${driveConfig.value && !last ? ' shared-first' : ''}`} role={send ? 'main' : 'dialog'} aria-label="Home" style={send ? undefined : homeSize()}>
      <header class="home-top">
        <span class="brand"><AppLogo />PJX Sim{version.value && <span class="muted small">Version {version.value}</span>}</span>
        <div class="spacer" />
        {updateState.value && <span class="muted small home-update">{updateState.value}</span>}
        <button class="btn ghost" data-help="home.whatsnew" onClick={() => openGuide(0)}><IconSpark size={15} />What's new</button>
        <UpdateButton class="ghost" />
        <button class="btn ghost" data-help="home.guide" onClick={() => openGuide()}><IconBook size={15} />User guide<kbd>F1</kbd></button>
      </header>
      <div class={`home-hero${last ? '' : ' solo'}`}>
        {last && <div class="continue" onClick={() => open(last)}>{/* anywhere on the card; its Open button does it through here too */}
          {last.thumb ? <img src={last.thumb} alt="" /> : <span class="thumb-empty" />}
          <div class="continue-foot">
            <div><div class="eyebrow">Continue</div><div class="continue-name">{last.name}</div><div class="muted small">{when(last.at)}{contents(last) && ` · ${contents(last)}`}</div></div>
            <button class="btn" data-help="start.duplicate" onClick={(e) => { e.stopPropagation(); void duplicate(last); }}><IconCopy size={14} />Duplicate</button>
            <button class="btn primary" data-help="home.continue">Open</button>
          </div>
        </div>}
        <div class="starts">
          <h1>Start something new</h1>
          {starts.map(([help, icon, name, note, go]) => <button key={help} class="start-tile" data-help={help} onClick={go}>
            <span class="start-icon">{icon}</span><span><b>{name}</b><span class="muted small">{note}</span></span></button>)}
          {!send && <p class="muted small">Or drop a model or a .pjx file anywhere on the window.</p>}
        </div>
      </div>
      <div class="home-head">
        {driveConfig.value ? <div class="seg home-tabs" role="tablist" aria-label="Projects">
          {([[true, 'Shared folder', 'home.shared'], [false, 'On this device', 'home.here']] as const).map(([k, n, help]) => <button key={n} role="tab" data-help={help} aria-selected={shared === k} class={shared === k ? 'on' : ''} onClick={() => setShared(k)}>{n}</button>)}
        </div> : <div class="eyebrow">Recent</div>}
        <div class="spacer" />
        <div class="seg home-view" role="radiogroup" aria-label="View">
          {([[false, 'Thumbnails', 'home.thumbs', <IconGrid size={14} />], [true, 'List', 'home.list', <IconList size={14} />]] as const).map(([k, n, help, icon]) => <button key={n} role="radio" data-help={help} aria-label={n} aria-checked={asList.value === k} class={asList.value === k ? 'on' : ''} onClick={() => setAsList(k)}>{icon}</button>)}
        </div>
        <label class="home-search"><IconSearch size={14} /><input type="search" data-help="home.search" aria-label="Search projects" placeholder="Search" value={q} onInput={(e) => setQ(e.currentTarget.value)} /></label>
      </div>
      {shared ? DriveList && <DriveList q={q} f={f} setF={setF} go={go} /> : shown === undefined ? <p class="muted">Loading…</p> : !recent!.length ? <p class="muted home-empty">Projects you work on are kept in this browser and listed here.</p> : <>
        <HomeFilters f={here} set={setF} times={recent!.map((r) => r.at)} />
        {!shown.length ? <p class="muted home-empty">{q ? `No project matches “${q}”.` : 'No project matches these filters.'}</p> : <>{asList.value && <ListHead second="Contents" />}<ul class={`recent${asList.value ? ' list' : ''}`}>
          {rest!.map((r) => (
            <li key={r.id}>
              <button class="recent-open" data-help="start.recent" onClick={() => open(r)}>
                {r.thumb ? <img src={r.thumb} alt="" /> : <span class="thumb-empty" />}
                <span class="recent-name">{r.name}</span>
                <span class="muted small when">{when(r.at)}</span>
                <span class="muted small who-by">{contents(r)}</span>
              </button>
              <button class="btn icon ghost duplicate" data-help="start.duplicate" aria-label={`Duplicate ${r.name}`} onClick={() => duplicate(r)}><IconCopy size={12} /></button>
              <button class="btn icon ghost forget" data-help="start.forget" aria-label={`Remove ${r.name} from recent`} onClick={() => forget(r)}><IconClose size={12} /></button>
            </li>
          ))}
        </ul></>}</>}
    </div>
  );
  return send ? page : <div class="overlay home-backdrop" onClick={(e) => e.target === e.currentTarget && close()}>{page}</div>;
}
