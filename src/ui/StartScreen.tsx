// Home (Dashboard on screen, Edgar 2027-01-01): the page the app opens on. Recent projects (kept in this browser) and the ways to start one.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { signal } from '@preact/signals';
import './home-modern.css';
import { Menu, MenuItem } from './Menu';
import { rem, uiScale } from '../core/view-prefs';
import { app, overlay, reportOpen } from './app-parts';
import { driveConfig } from '../drive/config';
import { listRecent, countOptions, openRecent, forgetRecent, duplicateRecent, renameRecent, loadHistory, wideOf, type RecentEntry } from '../store/autosave';
import { pickFiles, IMPORT_ACCEPT, OPEN_ACCEPT, toast } from '../actions';
import { hasWork } from '../model/options';
import { modernLook, newProject } from '../store/defaults';
import { openGuide } from './guide-open';
import { HomeFilters, NO_FILTER, filtering, passes, type HomeFilter } from './HomeFilter';
import { UpdateButton, updateState, version } from './update';
import { AppLogo } from './icons';
import type { ThrowCalc } from './ThrowCalc';
import type { Plan } from '../library/throw';
import { IconBook, IconClose, IconCopy, IconCube, IconGrid, IconHistory, IconList, IconMore, IconOpen, IconPencil, IconPlus, IconPreset, IconSearch, IconSpark, IconThrow, IconWrench } from './icons';

export const ago = (t: number) => {
  const m = (Date.now() - t) / 60000;
  if (m < 1) return 'Just now';
  if (m < 60) return `${Math.round(m)} min ago`;
  if (m < 60 * 24 && new Date(t).getDate() === new Date().getDate()) return `${Math.round(m / 60)} h ago`;
  if (m < 60 * 48) return 'Yesterday';
  return new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: new Date(t).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
};
// The day and the hour, as this computer writes them.
export const when = (t: number) => {
  if (!modernLook()) return new Date(t).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const d = new Date(t), now = new Date(), back = (n: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - n).toDateString() === d.toDateString();
  const day = back(0) ? 'Today' : back(1) ? 'Yesterday' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
  return `${day}, ${d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}`;
};
// Thumbnails or a list, for both tabs; each device remembers its own.
const VIEW = 'pjx:home-view';
export const asList = signal(globalThis.localStorage?.getItem(VIEW) === 'list');
const setAsList = (on: boolean) => { asList.value = on; localStorage.setItem(VIEW, on ? 'list' : 'thumbs'); };
export const ListHead = ({ second }: { second: string }) => <div class="list-head muted small" aria-hidden="true"><span>Name</span><span>{second}</span><span>Last saved</span></div>;
export const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
const facts = (r: RecentEntry) => r.projectors == null ? [] : [plural(r.projectors, 'projector'), plural(r.surfaces ?? 0, 'surface'), r.options ? plural(r.options, 'option') : ''].filter(Boolean);
const contents = (r: RecentEntry) => facts(r).join(' · ');
// What a project in the list can do: buttons on it in Classic, one list behind … in Modern.
export interface Act { help: string; label: string; name: string; icon: ComponentChildren; run: () => void; off?: boolean; last?: boolean }
export const Acts = ({ of, acts }: { of: string; acts: Act[] }) => <span class="recent-acts">{modernLook()
  ? <Menu label={<IconMore size={16} />} name={`More for ${of}`} help="home.more" align="right">{(close) => acts.map((a) => <MenuItem key={a.label} help={a.help} disabled={a.off} onClick={() => { close(); a.run(); }}>{a.icon}{a.label}</MenuItem>)}</Menu>
  : acts.map((a) => <button key={a.label} class={`btn icon ghost${a.last ? ' forget' : ''}`} data-help={a.help} aria-label={a.name} disabled={a.off} onClick={a.run}>{a.icon}</button>)}</span>;

const CARD = 'card'; // the big card is being renamed, not a project in the list

// The Home button: the last state is saved, a shared project is released, and no project stays open behind Home.
export async function goHome() {
  const { store } = app, kept = await app.flushAutosave(), p = store.project.value; // first, so its card is up to date
  const drive = driveConfig.value && await import('../drive/drive').catch((e) => { toast((e as Error).message); });
  overlay.value = 'start'; reportOpen.value = false;
  if (kept && !drive?.goHome() && store.project.value === p) store.close(newProject());
}

// What Home asks the app to do. On the desktop, Home is its own window and sends this to the main one (home-window.tsx).
export type HomePick = { kind: 'recent' | 'drive'; id: string } | { kind: 'throw'; plan: Plan } | { kind: 'new' | 'preset' | 'import' | 'open' | 'settings' };
export async function runPick(pick: HomePick) {
  const { store, actions, vp } = app, close = () => { overlay.value = null; };
  const cur = store.project.value, work = hasWork(cur);
  const onDrive = driveConfig.value && 'id' in pick && (pick.kind === 'drive' ? pick.id : actions.file.entry(pick.id)?.drive?.id);
  if (onDrive) await (await import('../drive/drive')).openDrive(onDrive);
  else if (pick.kind === 'recent') {
    if (pick.id === cur.id && work) return close();
    try { const p = await openRecent(pick.id); store.load(p, await loadHistory(p)); close(); vp.sync.whenLoaded().then(() => vp.frameAll()); } catch (e) { toast((e as Error).message); }
  } else if (pick.kind === 'throw') {
    const { stageOf } = await import('../library/throw'), p = newProject(), { ambient } = pick.plan, stage = stageOf(pick.plan), pj = stage.projectors[0].id;
    store.load({ ...p, name: 'Throw calculation', ...stage, settings: { ...p.settings, ...(ambient > 0 && { ambient }) } }); close(); actions.select([pj]); vp.sync.whenLoaded().then(() => vp.frame([stage.surfaces[0].id, pj])); // selected: its beam shows
  } else if (pick.kind === 'new') { store.load(newProject()); close(); }
  else if (pick.kind === 'preset') overlay.value = 'wizard';
  else if (pick.kind === 'settings') overlay.value = 'home-settings';
  else if (pick.kind === 'import') { const fs = await pickFiles(IMPORT_ACCEPT, true); if (fs.length) { store.load(newProject()); close(); await actions.importFiles(fs); } }
  else if (pick.kind === 'open') { const [f] = await pickFiles(OPEN_ACCEPT); if (f) { await actions.openProjectFile(f); close(); } }
}

export type HomeRename = { kind: 'recent' | 'drive'; id: string; name: string };
// drive: its file has the new name already, and the copy on this device follows.
export async function runRename({ kind, id: which, name }: HomeRename) {
  const { store, actions: { file } } = app, shared = kind === 'drive', id = shared ? file.ofDrive(which) : which;
  if (!id) return;
  if (store.project.value.id === id) {
    const on = store.guard?.on() && file.entry(id)?.drive?.id; // released, or only looked at: its file takes the name
    if (shared) file.follow(name); else if (on) file.follow(await (await import('../drive/list')).renameFile(on, name)); else store.rename(name);
    if (!await app.flushAutosave()) throw new Error('the change could not be kept in this browser');
  } else if (!shared) { await renameRecent(id, name); file.touched(id); }
  else if ((await listRecent()).some((r) => r.id === id)) { await renameRecent(id, name); file.link(id, { ...file.entry(id)!.drive!, name }); }
}
// The name as a text box: Enter or a click elsewhere keeps it, Escape or an empty one does not.
export function NameField({ name, done }: { name: string; done: (name?: string) => void }) {
  const box = useRef<HTMLInputElement>(null), over = useRef(false);
  useEffect(() => { box.current!.focus(); box.current!.select(); }, []);
  const end = (v = '') => { if (over.current) return; over.current = true; done(v.trim() && v.trim() !== name ? v.trim() : undefined); }; // once: closing blurs
  return <input ref={box} class="field name-field" data-help="start.name" aria-label="New name" defaultValue={name} onClick={(e) => e.stopPropagation()} onBlur={(e) => end(e.currentTarget.value)}
    onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') end(e.currentTarget.value); if (e.key === 'Escape') end(); }} />;
}

// In the browser: Home's frame, resized by its edges or its corner. It stays centred, so both sides move. This device remembers the size; double-click goes back.
const SIZE = 'pjx:home-size';
const size = signal<{ w?: number; h?: number }>(JSON.parse(globalThis.localStorage?.getItem(SIZE) ?? '{}'));
const setSize = (s: typeof size.value) => { size.value = s; localStorage.setItem(SIZE, JSON.stringify(s)); };
function HomeFrame({ children, close }: { children: ComponentChildren; close: () => void }) {
  const pressed = useRef<EventTarget | null>(null); // a drag that ends outside Home is not a click there
  const move = (side: string) => (e: PointerEvent) => {
    if (!(e.buttons & 1) || pressed.current !== e.currentTarget) return;
    const w = Math.round(Math.abs(e.clientX - innerWidth / 2) * 2), h = Math.round(Math.abs(e.clientY - innerHeight / 2) * 2);
    setSize({ ...size.value, ...(/[ew]/.test(side) && { w: Math.min(Math.max(560 * uiScale.value, w), innerWidth) / uiScale.value }), ...(/[ns]/.test(side) && { h: Math.min(Math.max(420 * uiScale.value, h), innerHeight) / uiScale.value }) });
  };
  const { w, h } = size.value, look = modernLook();
  if (look) return <div class="overlay home-backdrop"><div class={`home-frame home-modern ${look}`}>{children}</div></div>; // an iPad: all of the screen
  return <div class="overlay home-backdrop" onPointerDown={(e) => { pressed.current = e.target; }} onClick={(e) => e.target === e.currentTarget && pressed.current === e.target && close()}>
    <div class="home-frame" style={{ '--hw': w && rem(w), '--hh': h && rem(h) }}>{children}
      {['n', 'e', 's', 'w', 'se'].map((side) => <div key={side} class={`home-edge ${side}`} role="separator" aria-label="Resize Dashboard" title="Drag to resize"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); e.preventDefault(); }} onPointerMove={move(side)} onDblClick={() => setSize({})} />)}
    </div></div>;
}

export interface DriveListProps { q: string; f: HomeFilter; setF: (f: HomeFilter) => void; go: (p: HomePick) => void; rename: (change: () => Promise<HomeRename>) => void; forget: (id: string) => Promise<void>; recent: RecentEntry[] | null }
// standalone: Home fills its own desktop window, and a pick goes to `send` instead of running here.
export function StartScreen({ send }: { send?: (p: HomePick) => void }) {
  const [recent, setRecent] = useState<RecentEntry[] | null>(null);
  const [q, setQ] = useState(''), [f, setF] = useState<HomeFilter>(NO_FILTER);
  const [shared, setShared] = useState(!!driveConfig.value), [DriveList, setDriveList] = useState<null | ((p: DriveListProps) => ComponentChildren)>(null);
  useEffect(() => { if (driveConfig.value) void import('./DriveParts').then((m) => setDriveList(() => m.DriveList)); }, []);
  useEffect(() => { listRecent().then((l) => { setRecent(l); if (l.some((r) => r.options == null)) void countOptions().then(setRecent, () => {}); }); }, []);
  const close = () => { overlay.value = null; };
  const [naming, setNaming] = useState(''), renamed = useRef(Promise.resolve()); // a project opens after its new name is kept
  const go = async (p: HomePick) => { if ('id' in p) await renamed.current; if (send) send(p); else void runPick(p); };
  const rename = (change: () => Promise<HomeRename>) => {
    renamed.current = renamed.current.then(async () => {
      const r = await change();
      await (send ? (await import('./home-window')).renameInMain(r) : runRename(r));
    }).catch((e) => { toast(`Could not rename it: ${(e as Error).message}`, 8000); }).then(async () => setRecent(await listRecent()));
  };
  const nameField = (r: RecentEntry) => <NameField name={r.name} done={(name) => { setNaming(''); if (name) rename(async () => ({ kind: 'recent', id: r.id, name })); }} />;
  const here = { ...f, author: '' }; // the author of a project on this device isn't known
  const shown = recent?.filter((r) => r.name.toLowerCase().includes(q.trim().toLowerCase()) && passes(here, r.at));
  const open = (r: RecentEntry) => go({ kind: 'recent', id: r.id });
  const forget = async (id: string) => { await forgetRecent(id); setRecent(await listRecent()); };
  const duplicate = async (r: RecentEntry) => {
    try { await renamed.current; await duplicateRecent(r.id); setRecent(await listRecent()); } catch (e) { toast((e as Error).message); }
  };
  const last = q ? undefined : recent?.[0];
  const rest = last && !asList.value && !filtering(here) ? shown!.slice(1) : shown; // the list is complete
  const look = modernLook(), [wide, setWide] = useState<{ id: string; url: string }>(); // Modern: the picture behind the big card
  useEffect(() => { if (look && last) void wideOf(last.id).catch(() => '').then((url) => setWide({ id: last.id, url })); }, [last?.id, look]);
  const [Calc, setCalc] = useState<null | typeof ThrowCalc>(null); // the throw calculator, in place of the page while it is open
  const hero = look && last ? wide?.id === last.id ? wide.url || last.thumb : undefined : last?.thumb;
  const starts: [string, ComponentChildren, string, string, () => void][] = [
    ['home.new', <IconPlus size={15} />, 'Empty project', 'A blank scene', () => go({ kind: 'new' })],
    ['home.preset', <IconPreset size={15} />, 'From a preset', 'Wall, dome, room or building with projectors placed', () => go({ kind: 'preset' })],
    ['home.import', <IconCube size={15} />, 'Import a 3D model', 'OBJ, GLB, DAE, FBX or SKP', () => go({ kind: 'import' })],
    ['home.open', <IconOpen size={15} />, 'Open a project file', 'A .pjx saved from PJxSim', () => go({ kind: 'open' })],
  ];
  const tabs = ([[true, 'Shared folder', 'home.shared', <IconOpen size={15} />], [false, 'On this device', 'home.here', <IconHistory size={15} />]] as const).filter(([k]) => !k || driveConfig.value);
  const list = <>
      <div class="home-head">
        <h3>{shared ? 'Shared folder' : 'Recent'}</h3>
        <div class="spacer" />
        {!shared && !!recent?.length && <HomeFilters f={here} set={setF} times={recent.map((r) => r.at)} />}
        <label class="home-search"><IconSearch size={14} /><input type="search" data-help="home.search" aria-label="Search projects" placeholder="Search" value={q} onInput={(e) => setQ(e.currentTarget.value)} /></label>
        <div class="seg home-view" role="radiogroup" aria-label="View">
          {([[false, 'Thumbnails', 'home.thumbs', <IconGrid size={14} />], [true, 'List', 'home.list', <IconList size={14} />]] as const).map(([k, n, help, icon]) => <button key={n} role="radio" data-help={help} aria-label={n} aria-checked={asList.value === k} class={asList.value === k ? 'on' : ''} onClick={() => setAsList(k)}>{icon}{look && <span>{n}</span>}</button>)}
        </div>
      </div>
      {shared ? DriveList && <DriveList q={q} f={f} setF={setF} go={go} rename={rename} forget={forget} recent={recent} /> : shown === undefined ? <p class="muted">Loading…</p> : !recent!.length ? <p class="muted home-empty">Projects you work on are kept in this browser and listed here.</p> : <>
        {!shown.length ? <p class="muted home-empty">{q ? `No project matches “${q}”.` : 'No project matches these filters.'}</p> : <>{asList.value && <ListHead second="Contents" />}<ul class={`recent${asList.value ? ' list' : ''}`}>
          {rest!.map((r) => { const Row = naming === r.id ? 'div' : 'button'; return ( // no text box inside a button
            <li key={r.id}>
              <Row class="recent-open" data-help={naming === r.id ? undefined : "start.recent"} onClick={() => { if (naming !== r.id) void open(r); }}>
                {r.thumb ? <img src={r.thumb} alt="" /> : <span class="thumb-empty" />}
                {naming === r.id ? nameField(r) : <span class="recent-name">{r.name}</span>}
                <span class="muted small when">{when(r.at)}</span>
                <span class="muted small who-by">{look && !asList.value ? facts(r)[0] : contents(r)}</span>
              </Row>
              <Acts of={r.name} acts={[
                { help: 'start.rename', label: 'Rename', name: `Rename ${r.name}`, icon: <IconPencil size={12} />, run: () => setNaming(r.id) },
                { help: 'start.duplicate', label: 'Duplicate', name: `Duplicate ${r.name}`, icon: <IconCopy size={12} />, run: () => void duplicate(r) },
                { help: 'start.forget', label: 'Remove from list', name: `Remove ${r.name} from recent`, icon: <IconClose size={12} />, run: () => void forget(r.id), last: true }]} />
            </li>); })}
        </ul></>}</>}
  </>;
  // While scrolled, the list is at least a window tall, so the big card can leave even when only a row or two was out of sight.
  const scrolled = (e: Event) => { const el = e.currentTarget as HTMLElement; el.classList.toggle('scrolled', el.scrollTop > 0); };
  const page = Calc ? <Calc back={() => setCalc(null)} open={(plan) => void go({ kind: 'throw', plan })} /> : (
    <div class={`home${send ? ' standalone' : ''}`} role={send ? 'main' : 'dialog'} aria-label="Dashboard" onScroll={scrolled}>
      <div class="home-side">
        <header class="home-top"><span class="brand"><AppLogo />PJxSim</span>{version.value && <span class="muted small">Version {version.value}</span>}</header>
        <div class="starts" role="group" aria-label="Start something new">
          <h4>Start</h4>
          {starts.map(([help, icon, name, note, go]) => <button key={help} class="side-item start-tile" data-help={help} onClick={go}>
            {icon}<span><b>{name}</b><span class="muted small">{note}</span></span></button>)}
        </div>
        <div class="starts" role="group" aria-label="Tools"><h4>Tools</h4>
          <button class="side-item start-tile" data-help="home.throw" onClick={() => void import('./ThrowCalc').then((m) => setCalc(() => m.ThrowCalc), (e) => toast(`Could not open the throw calculator: ${e.message}`))}><IconThrow size={15} /><span><b>Throw calculator</b><span class="muted small">Distance, image size and lens</span></span></button>
        </div>
        <div class={`home-tabs${tabs.length > 1 ? '' : ' one'}`}>
          <h4>Projects</h4>
          <div role="tablist" aria-label="Projects">{tabs.map(([k, n, help, icon]) => <button key={n} role="tab" class="side-item" data-help={help} aria-selected={shared === k} onClick={() => setShared(k)}>
            {icon}<span>{n}</span>{!k && !!recent?.length && <span class="muted small" aria-hidden="true">{recent.length}</span>}</button>)}</div>
        </div>
        <div class="home-help">
          <button class="btn ghost" data-help="home.whatsnew" onClick={() => openGuide(0)}><IconSpark size={15} />What's new</button>
          <UpdateButton class="ghost" />
          {updateState.value && <span class="muted small home-update" role="status">{updateState.value}</span>}
          <button class="btn ghost" data-help="home.settings" onClick={() => go({ kind: 'settings' })}><IconWrench size={15} />Settings</button>
          <button class="btn ghost" data-help="home.guide" onClick={() => openGuide()}><IconBook size={15} />User guide</button>
        </div>
      </div>
      <div class="home-main" onScroll={scrolled}>
      {last && <div class="continue" onClick={() => { if (naming !== CARD) void open(last); }}>{/* anywhere on the card; its Open button does it through here too */}
        {hero ? <img class={look && hero === last.thumb ? 'whole' : ''} src={hero} alt="" /> : <span class="thumb-empty" />}
        <div class="continue-foot">
          <div><div class="eyebrow">Continue</div>{naming === CARD ? nameField(last) : <div class="continue-name">{last.name}</div>}<div class="muted small">{look ? [when(last.at), ...facts(last)].map((x) => <span key={x}>{x}</span>) : <>{when(last.at)}{contents(last) && ` · ${contents(last)}`}</>}</div></div>
          <button class="btn icon" data-help="start.rename" aria-label="Rename" onClick={(e) => { e.stopPropagation(); setNaming(CARD); }}><IconPencil size={14} />{look && 'Rename'}</button>
          <button class="btn icon" data-help="start.duplicate" aria-label="Duplicate" onClick={(e) => { e.stopPropagation(); void duplicate(last); }}><IconCopy size={14} />{look && 'Duplicate'}</button>
          <button class="btn primary" data-help="home.continue">Open</button>
        </div>
      </div>}
      <div class="home-list">{list}</div>
      </div>
    </div>
  );
  return send ? <div class={`home-frame standalone${look && ` home-modern ${look}`}`}>{page}</div> : <HomeFrame close={close}>{page}</HomeFrame>;
}
