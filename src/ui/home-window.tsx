// Desktop only: Home is its own window, 60 % of the screen, like a launcher. The main window stays hidden behind it at
// start-up (the last project loads there) and shows once a project is picked; closing Home without a pick quits.
import { render } from 'preact';
import { effect } from '@preact/signals';
import { get, set, del } from 'idb-keyval';
import { app, overlay } from './app-parts';
import { toast } from '../actions';
import { filePaths } from '../core/platform';
import { StartScreen, runPick, runRename, type HomePick, type HomeRename } from './StartScreen';
import { Guide } from './Guide';
import { Toasts } from './Overlays';
import { openRecent, loadHistory } from '../store/autosave';
import type { SavedView } from '../model/types';

const LABEL = 'home';
let picked = false;

// In the main window: open Home whenever the app asks for it (start-up, the Home button, Back from the wizard).
// True: the app was started by double-clicking a .pjx file, which is open now, so no Home and no last project.
export async function startHomeWindow(): Promise<boolean> {
  const [{ WebviewWindow }, { getCurrentWindow }, { listen, emitTo }] = await Promise.all([
    import('@tauri-apps/api/webviewWindow'), import('@tauri-apps/api/window'), import('@tauri-apps/api/event'),
  ]);
  const { invoke } = await import('@tauri-apps/api/core');
  const main = getCurrentWindow();
  await listen<HomePick>('home:pick', async ({ payload }) => {
    picked = true;
    await main.show(); await main.setFocus();
    void runPick(payload);
  });
  await listen('home:save', async () => { await emitTo(LABEL, 'home:saved', await saveForRestart()); }); // Home is about to restart the app for an update
  await listen<HomeRename>('home:rename', async ({ payload }) => { await emitTo(LABEL, 'home:renamed', await runRename(payload).then(() => '', (e) => (e as Error).message)); });
  // .pjx files double-clicked in Finder / Explorer (src-tauri/src/lib.rs keeps them until asked)
  const openWaiting = async () => {
    const files = await invoke<{ name: string; path: string; text: string | null; error: string | null }[]>('take_opened');
    if (!files.length) return false;
    picked = true;
    await main.show(); await main.setFocus();
    void WebviewWindow.getByLabel(LABEL).then((home) => home?.close());
    const f = files[files.length - 1]; // one project at a time: the last one picked
    if (f.text === null) toast(`Could not open ${f.name}: ${f.error}`, 8000);
    else { const file = new File([f.text], f.name); filePaths.set(file, f.path); await app.actions.openProjectFile(file); }
    return true;
  };
  await listen('file:opened', () => { void openWaiting(); });
  const opened = await openWaiting();
  effect(() => {
    if (overlay.value !== 'start') return;
    overlay.value = null;
    void WebviewWindow.getByLabel(LABEL).then(async (open) => {
      if (open) return open.setFocus();
      const visible = await main.isVisible();
      // four project cards wide, the shape Home has in the browser
      const w = Math.min(896, screen.availWidth);
      const h = Math.max(560, Math.round(screen.availHeight * 0.92));
      const home = new WebviewWindow(LABEL, {
        url: 'index.html#home', title: 'PJxSim', width: w, height: h, center: true,
        resizable: false, maximizable: false, minimizable: !visible, parent: visible ? main : undefined, backgroundColor: '#161616',
      });
      picked = false;
      home.once('tauri://destroyed', () => { if (!visible && !picked) void main.close(); }); // closed at start-up without a pick: quit
    });
  });
  return opened;
}

// Claude (the connector) started working while Home is up: show the main window and close Home, as a pick does.
export async function showMainWindow() {
  const [{ WebviewWindow }, { getCurrentWindow }] = await Promise.all([import('@tauri-apps/api/webviewWindow'), import('@tauri-apps/api/window')]);
  const main = getCurrentWindow();
  if (await main.isVisible()) return;
  picked = true;
  await main.show(); await main.setFocus();
  await (await WebviewWindow.getByLabel(LABEL))?.close();
  await new Promise((r) => setTimeout(r, 300)); // let the 3D view take its size
}

// An update restarts the app: save the project and note where the person is, so the app opens there again and not on Home.
// Not when the main window is still hidden behind Home: nothing was open. False: the project could not be saved.
const PLACE = 'resume';
interface Place { id: string; view: Omit<SavedView, 'id' | 'name' | 'mode'>; selection: string[] }
export async function saveForRestart(): Promise<boolean> {
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  if (!await app.flushAutosave()) return false;
  const { store, vp } = app;
  if (await getCurrentWindow().isVisible()) await set(PLACE, { id: store.project.value.id, view: vp.currentView() ?? vp.orbitView(), selection: store.selection.value } satisfies Place);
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
  const [{ emitTo }, { getCurrentWindow }] = await Promise.all([import('@tauri-apps/api/event'), import('@tauri-apps/api/window')]);
  const send = async (p: HomePick) => { await emitTo('main', 'home:pick', p); await getCurrentWindow().close(); };
  document.body.classList.add('home-window');
  render(<HomeWindow send={send} />, el);
}

function HomeWindow({ send }: { send: (p: HomePick) => void }) {
  return <>{overlay.value === 'guide' ? <Guide /> : <StartScreen send={send} />}<Toasts /></>;
}
