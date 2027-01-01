// Boot: store, 3D view, actions, interaction, autosave, UI, sprinkles.
import { SECTIONS } from './ui/sections';
import { applyAimLocks } from './model/scene';
import { render } from 'preact';
import * as THREE from 'three';
import { driveConfig, driveNote, liveNote, looking } from './drive/config';
import { loadSprinkles } from './sprinkles/host';
import { startConnector, connectorOn, connectorKey, connectorState } from './connector/bridge';
import { computed, effect } from '@preact/signals';
import './ui/style.css';
import { createStore } from './store/store';
import { emptyProject } from './model/project';
import { createViewport, createRenderer } from './scene/viewport';
import { defaults, modernLook } from './store/defaults';
import { appleTouch } from './core/platform';
import { createActions, toast, isDesktop } from './actions';
import { createInteraction } from './scene/interact';
import { startAutosave, recoverLeft, listRecent, openRecent, loadHistory } from './store/autosave';
import { loadCustomModels, findModel, loadLibrary } from './library/library';
import { loadBrands, downloadBrand } from './library/brands';
import { watchBrands } from './ui/Brands';
import { setApp, overlay, app, settingsRow, settingsTab, upright } from './ui/app-parts';
import { App } from './ui/App';
import { libVersion } from './ui/Library';
import { settingsOver } from './ui/update';
import { computeStats } from './ui/StatsPanel';
import { installShortcuts, RUN } from './ui/run-keys';
import { KEY_GROUPS } from './core/keys';
import { ring, stick } from './scene/interact';
import { installHelp, helpFor, controlName } from './ui/help';
import { diedLastTime } from './core/left-open';
import { installPencilTaps } from './ui/pencil-taps';

async function boot() {
  if (appleTouch() || matchMedia('(pointer: coarse)').matches) {
    document.documentElement.classList.add('touch'); // finger-sized controls (end of ui/style.css)
    installPencilTaps();
    const held = matchMedia('(orientation: portrait)'), turn = () => { upright.value = held.matches; };
    turn(); held.addEventListener('change', turn);
  }
  if (location.hash === '#home') { installHelp(); return (await import('./ui/home-window')).bootHomeWindow(document.getElementById('app')!); } // desktop: the Home window
  if (document.querySelector('meta[name=pjx-access]')) await (await import('./ui/AccessLock')).unlock(document.getElementById('app')!); // builds with access codes
  await Promise.all([loadLibrary(), loadBrands().catch(() => {})]);
  const store = createStore(emptyProject(), applyAimLocks);
  let told = 0;
  store.guard = { on: () => looking.value, refused: () => {
    if (Date.now() - told < 4000) return; // a drag or a held key asks many times
    told = Date.now(); const t = driveNote.value?.turn; toast(t?.help === 'drive.unask' ? 'Looking only until they let you edit' : `Looking only. Press ${t?.label ?? 'Edit'} beside the project name first`, 4000);
  } };
  const host = document.createElement('div');
  host.className = 'viewport-host';
  document.body.appendChild(host); // measured once it moves into the layout
  let renderer;
  try { renderer = await createRenderer(defaults.value.renderer); }
  catch (e) { toast(`WebGPU could not start (${(e as Error).message}): using the classic renderer`, 12000); renderer = await createRenderer('webgl'); }
  const vp = createViewport(host, store, (msg) => toast(msg, 8000), renderer);
  effect(() => vp.cover(overlay.value === 'start'));
  const autosave = startAutosave(store, () => vp.thumbnail(), (msg) => toast(msg, 12000), () => modernLook() ? vp.widePicture() : '');
  const actions = createActions(store, vp, autosave.flush);
  const interaction = createInteraction(store, vp, actions);
  setApp({ store, vp, actions, refreshHandles: interaction.refresh, turn: interaction.turn, endTurn: interaction.endTurn, flushAutosave: autosave.flush });
  // Keep transform handles on the selection after undo / redo / delete.
  effect(() => { store.project.value; store.selection.value; looking.value; queueMicrotask(interaction.refresh); });

  await recoverLeft().catch(() => {}); // the edit made just before the page was closed
  // The app opens on Home; the last project loads behind it, so "Back to …" is one click.
  // On the desktop Home is its own window and this one stays hidden until a project is picked.
  const fromFile = isDesktop && await import('./ui/home-window').then((m) => m.startHomeWindow()).catch(async (e) => { toast(`Dashboard window: ${(e as Error).message}`); (await import('@tauri-apps/api/window')).getCurrentWindow().show(); return false; });
  const resumed = isDesktop && !fromFile && await (await import('./ui/home-window')).resumePlace(); // restarted by an update: straight back to the project, no Home
  if (!fromFile && !resumed) overlay.value = 'start';
  // <html data-start="new"> (the browser preview link): start on a new, empty job every time; Home still lists recent ones
  // After a crash on an iPad the last project is not loaded by itself: it may be what was too much, and the page would crash again and again.
  const died = appleTouch() && diedLastTime();
  if (died) toast('PJxSim stopped unexpectedly, so your last project was not opened by itself. Tap it here to open it', 12000);
  const [last] = died || fromFile || resumed || document.documentElement.dataset.start === 'new' ? [] : await listRecent().catch(() => []);
  if (last) { try { const p = await openRecent(last.id); store.load(p, await loadHistory(p)); vp.sync.whenLoaded().then(() => vp.frameAll()); if (p.id === settingsOver) { settingsTab.value = 'about'; settingsRow.value = 'version'; overlay.value = 'defaults'; } } catch { /* stays on Home */ } }
  loadCustomModels().then(() => { libVersion.value++; }).catch(() => {});

  if (import.meta.env.DEV || new URLSearchParams(location.search).has('debug') || navigator.webdriver) (window as any).__pjx = { app, KEY_GROUPS, RUN, THREE, handles: interaction.handles, computeStats, eachSurface: (...a: Parameters<typeof import('./report/each-surface').eachSurface>) => import('./report/each-surface').then((m) => m.eachSurface(...a)), ring, stick, helpFor, controlName, overlay, findModel, downloadBrand, SECTIONS, connector: { handlers: async () => (await import('./connector/handlers')).HANDLERS, connectorOn, connectorKey, connectorState }, driveNote, liveNote };
  installHelp(); installShortcuts(); watchBrands();
  render(<App viewportHost={host} />, document.getElementById('app')!);
  effect(() => { if (driveConfig.value) void import('./drive/drive').then((m) => m.start()); }); // Settings → Shared folder
  if (document.querySelector('meta[name=pjx-access]')) void import('./ui/AccessLock').then((m) => m.keepChecking(autosave.flush));
  if (localStorage.getItem('pjx:access')) void import('./access/my-settings').then((m) => m.startMySettings()); // signed in: the settings go with the account
  const every = computed(() => defaults.value.autosave); // on its own: another setting doesn't start the wait again
  effect(() => { if (!every.value) return; const t = setInterval(actions.autosaveFile, every.value * 60_000); return () => clearInterval(t); }); // Settings → Autosave
  if (isDesktop) void import('./ui/close-window').then((m) => m.guardClose()).catch(() => {});
  startConnector(); // Settings → Claude connector (off by default)
  loadSprinkles(app).catch((e) => toast(`Sprinkles: ${(e as Error).message}`));
}
boot();
