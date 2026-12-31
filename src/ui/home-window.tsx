// Desktop only: Home is its own window, like a launcher. The main window is hidden while Home is up (at start-up the last
// project loads there) and shows once a project is picked. Closing Home without a pick quits at start-up, else it brings the main window back.
import { render } from 'preact';
import { effect } from '@preact/signals';
import { uiScale } from '../core/view-prefs';
import { get, set, del } from 'idb-keyval';
import { app, overlay } from './app-parts';
import { toast, toasts } from '../actions';
import type { Toast } from '../core/platform';
import { defaults } from '../store/defaults';
import { driveAsk, turnAsk } from '../drive/config';
import { filePaths, stored } from '../core/platform';
import { StartScreen, runPick, runRename, type HomePick, type HomeRename } from './StartScreen';
import { Guide } from './Guide';
import { Toasts } from './Overlays';
import { openRecent, loadHistory } from '../store/autosave';
import type { SavedView } from '../model/types';

const LABEL = 'home', SIZE = 'pjx:home-window';
let up = false; // Home is open and nothing was picked yet

// macOS leaves an empty black desktop behind when a full screen window is hidden, so it leaves full screen first and goes back after.
let full = false;
export async function hideMain(still = () => up) {
  const main = (await import('@tauri-apps/api/window')).getCurrentWindow();
  if (await main.isFullscreen()) { full = true; await main.setFullscreen(false); await new Promise((r) => setTimeout(r, 1000)); } // its animation
  if (still()) await main.hide(); // unless a project was picked meanwhile
}
export async function showMain() {
  const main = (await import('@tauri-apps/api/window')).getCurrentWindow();
  await main.show(); await main.setFocus();
  if (full) { full = false; await main.setFullscreen(true); }
}

// In the main window: open Home whenever the app asks for it (start-up, the Home button, Back from the wizard).
// True: the app was started by double-clicking a .pjx file, which is open now, so no Home and no last project.
export async function startHomeWindow(): Promise<boolean> {
  const [{ WebviewWindow }, { getCurrentWindow }, { listen, emitTo }] = await Promise.all([
    import('@tauri-apps/api/webviewWindow'), import('@tauri-apps/api/window'), import('@tauri-apps/api/event'),
  ]);
  const { invoke } = await import('@tauri-apps/api/core');
  const main = getCurrentWindow();
  await listen<HomePick>('home:pick', async ({ payload }) => {
    up = false;
    await showMain();
    void runPick(payload);
  });
  await listen('home:save', async () => { await emitTo(LABEL, 'home:saved', await saveForRestart()); }); // Home is about to restart the app for an update
  await listen<HomeRename>('home:rename', async ({ payload }) => { await emitTo(LABEL, 'home:renamed', await runRename(payload).then(() => '', (e) => (e as Error).message)); });
  // .pjx files double-clicked in Finder / Explorer (src-tauri/src/lib.rs keeps them until asked)
  const openWaiting = async () => {
    const files = await invoke<{ name: string; path: string }[]>('take_opened');
    if (!files.length) return false;
    up = false;
    await showMain();
    void WebviewWindow.getByLabel(LABEL).then((home) => home?.close());
    const f = files[files.length - 1]; // one project at a time: the last one picked
    try { const file = new File([await (await import('@tauri-apps/plugin-fs')).readFile(f.path)], f.name); filePaths.set(file, f.path); await app.actions.openProjectFile(file); }
    catch (e) { toast(`Could not open ${f.name}: ${e}`, 8000); }
    return true;
  };
  await listen('file:opened', () => { void openWaiting(); });
  // The main window's messages show on Home while it is hidden, and it comes back for a question that needs an answer.
  const tell = () => { const list = toasts.value; if (up) void emitTo(LABEL, 'home:toasts', list); };
  effect(tell);
  await listen('home:ready', tell);
  let asked = false;
  effect(() => {
    const ask = !!(driveAsk.value || turnAsk.value);
    if (ask === asked) return;
    asked = ask;
    if (up) void (ask ? showMain() : hideMain());
  });
  const opened = await openWaiting();
  effect(() => {
    if (overlay.value !== 'start') return;
    overlay.value = null;
    void WebviewWindow.getByLabel(LABEL).then(async (open) => {
      if (open) return open.setFocus();
      const visible = await main.isVisible();
      // the side menu and three project cards, the shape Home has in the browser
      const kept = stored<{ w?: number; h?: number }>(SIZE, {}); // the size Home was last given
      const k = uiScale.value; // Settings › Interface size: the size is kept as at Tight
      const w = Math.min((kept.w ?? 1120) * k, screen.availWidth);
      const h = Math.min(kept.h ? kept.h * k : Math.max(560, Math.round(screen.availHeight * 0.92)), screen.availHeight);
      const home = new WebviewWindow(LABEL, {
        url: 'index.html#home', title: 'PJxSim', width: w, height: h, center: true,
        minWidth: Math.min(640 * k, w), minHeight: Math.min(480 * k, h), backgroundColor: '#161616',
      });
      up = true;
      home.once('tauri://created', () => { if (visible) void hideMain().then(() => { if (up) void home.setFocus(); }); });
      home.once('tauri://error', (e) => { up = false; void showMain(); toast(`Home window: ${e.payload}`, 8000); });
      home.once('tauri://destroyed', () => { // closed without a pick
        if (!up) return;
        up = false;
        void (visible ? showMain() : main.close());
      });
    });
  });
  return opened;
}

// PJxSim quits while Home may be up (⌘Q on a Mac): Home goes too, without bringing the main window back.
export async function closeHome() {
  up = false;
  await (await (await import('@tauri-apps/api/webviewWindow')).WebviewWindow.getByLabel(LABEL))?.close();
}

// Claude (the connector) started working while Home is up: show the main window and close Home, as a pick does.
export async function showMainWindow() {
  const [{ WebviewWindow }, { getCurrentWindow }] = await Promise.all([import('@tauri-apps/api/webviewWindow'), import('@tauri-apps/api/window')]);
  const main = getCurrentWindow();
  if (await main.isVisible()) return;
  up = false;
  await showMain();
  await (await WebviewWindow.getByLabel(LABEL))?.close();
  await new Promise((r) => setTimeout(r, 300)); // let the 3D view take its size
}

// An update restarts the app: save the project and note where the person is, so the app opens there again and not on Home.
// Not when the main window is still hidden behind Home, or shows only Home's Settings: nothing was open. False: the project could not be saved.
const PLACE = 'resume';
interface Place { id: string; view: Omit<SavedView, 'id' | 'name' | 'mode'>; selection: string[] }
export async function saveForRestart(): Promise<boolean> {
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  if (!await app.flushAutosave()) return false;
  const { store, vp } = app;
  if (overlay.value !== 'home-settings' && await getCurrentWindow().isVisible()) await set(PLACE, { id: store.project.value.id, view: vp.currentView() ?? vp.orbitView(), selection: store.selection.value } satisfies Place);
  return true;
}
export const forgetPlace = () => del(PLACE);
// At start-up, once: true when the project from before the restart is open again.
export async function resumePlace(): Promise<boolean> {
  const place: Place | undefined = await get(PLACE);
  if (!place) return false;
  await forgetPlace(); // first, so a project that will not open cannot block the next start
  const { store, vp } = app;
  try { const p = await openRecent(place.id); store.load(p, await loadHistory(p)); } catch { return false; } // an empty, never edited project: Home
  store.selection.value = place.selection;
  const main = (await import('@tauri-apps/api/window')).getCurrentWindow();
  await main.show(); await main.setFocus();
  void vp.sync.whenLoaded().then(() => vp.applyView(place.view));
  return true;
}

// From the Home window: the main window saves its project. False: it could not.
export async function saveInMain(): Promise<boolean> {
  const { once, emitTo } = await import('@tauri-apps/api/event');
  return new Promise((resolve, reject) => {
    once<boolean>('home:saved', (e) => resolve(e.payload)).then(() => emitTo('main', 'home:save')).catch(reject);
    setTimeout(() => resolve(false), 20_000);
  });
}

// From the Home window: the main window renames, because the project may be the one open there.
export async function renameInMain(r: HomeRename): Promise<void> {
  const { once, emitTo } = await import('@tauri-apps/api/event');
  const wrong = await new Promise<string>((resolve, reject) => {
    once<string>('home:renamed', (e) => resolve(e.payload)).then(() => emitTo('main', 'home:rename', r)).catch(reject);
    setTimeout(() => resolve('PJxSim did not answer'), 20_000);
  });
  if (wrong) throw new Error(wrong);
}

// In the Home window itself (index.html#home): just Home and the guide; a pick goes to the main window.
export async function bootHomeWindow(el: HTMLElement) {
  const [{ emitTo, listen }, { getCurrentWindow }] = await Promise.all([import('@tauri-apps/api/event'), import('@tauri-apps/api/window')]);
  const send = async (p: HomePick) => { await emitTo('main', 'home:pick', p); await getCurrentWindow().close(); };
  document.body.classList.add('home-window');
  if (defaults.value.windowStyle === 'modern' && !/Mac/.test(navigator.platform)) { await import('./win-home.css'); document.body.classList.add('win-home'); } // Settings › Window style
  render(<HomeWindow send={send} />, el);
  addEventListener('resize', () => localStorage.setItem(SIZE, JSON.stringify({ w: innerWidth / uiScale.value, h: innerHeight / uiScale.value })));
  let seen = -1;
  await listen<Toast[]>('home:toasts', ({ payload }) => {
    const bars = payload.filter((t) => t.at !== undefined);
    for (const t of payload) if (t.at === undefined && t.id > seen) { seen = t.id; toast(t.text, 8000); }
    toasts.value = [...toasts.value.filter((t) => t.id >= 0), ...bars.map((t) => ({ ...t, id: -1 - t.id }))]; // the main window's bars as they are now; its ids below 0, apart from ours
  });
  await emitTo('main', 'home:ready');
}

function HomeWindow({ send }: { send: (p: HomePick) => void }) {
  return <>{overlay.value === 'guide' ? <Guide /> : <StartScreen send={send} />}<Toasts /></>;
}
