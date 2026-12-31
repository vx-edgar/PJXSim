// The desktop app's updater: signed builds from the PJXSim repo's public releases. It looks for a new build by itself and
// shows a button (title bar, Home, Settings) that downloads it, saves the project, installs and restarts where the person was.
import { signal } from '@preact/signals';
import type { Update } from '@tauri-apps/plugin-updater';
import { app, overlay } from './app-parts';
import { isDesktop, progress, toast } from '../actions';
import { IconRefresh } from './icons';

declare const __BUILD__: { version: string; at: number }; // from vite.config.ts
export const updateState = signal(''), version = signal('');
const found = signal<Update | null>(null); // a newer build, waiting for a press
const busy = () => updateState.value.endsWith('…');
const named = (v: string) => `${v} Beta`; // only for people (Edgar: beta until his first major release): builds, tags and the updater keep the plain number
// "pre-release" comes from latest.json (ticked when the build is started: .github/workflows/desktop.yml)
const label = (u: Update) => `${named(u.version)}${u.rawJson?.prerelease ? ' (pre-release)' : ''}`;

const NO_ANSWER = 'Could not look for updates. Check your internet connection, or try again later.';
async function look() {
  const { check } = await import('@tauri-apps/plugin-updater');
  found.value = await check();
}
if (!isDesktop) version.value = `${named(__BUILD__.version)} (web, ${new Date(__BUILD__.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })})`; // the web is updated more often than the number
else {
  void import('@tauri-apps/api/app').then((m) => m.getVersion()).then((v) => { version.value = named(v); });
  const quietly = () => { if (!busy() && !found.value) look().catch(() => {}); }; // offline is fine: Check for updates says why
  quietly();
  setInterval(quietly, 4 * 3600_000);
}

const saveWork = async () => {
  const { saveForRestart, saveInMain } = await import('./home-window');
  if (!await (app ? saveForRestart() : saveInMain())) throw new Error('your last changes could not be kept. Save the project to a file, then try again');
};

// On the web (Edgar): reload only when the site has a newer page, with the project kept as it is, and come back to Settings when it was
// pressed there. Nothing reloads while offline or when the work can't be kept.
const FRESH = 'pjx:fresh';
const LATEST = 'You have the latest version.';
export const settingsOver = isDesktop ? null : sessionStorage.getItem(FRESH); // the project that was open behind Settings (main.tsx)
if (settingsOver) { sessionStorage.removeItem(FRESH); updateState.value = LATEST; }
async function reloadPage() {
  if ((globalThis as any).claude?.use) { updateState.value = 'This preview is always the latest build.'; return; }
  updateState.value = 'Checking…';
  let page: string;
  try { const r = await fetch(location.href.split('#')[0], { cache: 'reload' }); if (!r.ok) throw 0; page = await r.text(); } // also replaces the browser's own copy of the page
  catch { updateState.value = NO_ANSWER; return; }
  const running = document.querySelector('script[type=module][src]')?.getAttribute('src'); // its name changes with every build, the version number doesn't
  if (running && page.includes(running)) { updateState.value = LATEST; return; }
  if (!await app.flushAutosave()) { updateState.value = 'Not reloaded: your last changes could not be kept. Save the project to a file, then try again.'; return; }
  sessionStorage.setItem(FRESH, overlay.value === 'defaults' ? app.store.project.value.id : 'home');
  location.reload();
}

export async function update() {
  if (busy()) return;
  if (!isDesktop) return reloadPage();
  let bar: ReturnType<typeof progress> | undefined;
  try {
    if (!found.value) {
      updateState.value = 'Checking…';
      try { await look(); } catch (e) { console.warn('update check', e); updateState.value = NO_ANSWER; return; }
      updateState.value = found.value ? '' : 'You have the latest build.';
      return;
    }
    const u = found.value;
    let size = 0, got = 0;
    updateState.value = 'Downloading…'; bar = progress('Downloading the update…');
    await u.download((e) => {
      if (e.event === 'Started') size = e.data.contentLength ?? 0;
      else if (e.event === 'Progress' && size) { const at = Math.min(1, (got += e.data.chunkLength) / size); updateState.value = `Downloading ${Math.round(at * 100)} %…`; void bar!.step(at); }
    });
    updateState.value = 'Installing…'; void bar.step(null, 'Installing the update…');
    await saveWork(); // after the download, so edits made meanwhile are in. Windows closes the app inside install()
    await u.install();
    await saveWork(); // Mac: edits made while it installed
    const { relaunch } = await import('@tauri-apps/plugin-process');
    await relaunch();
  } catch (e) { void import('./home-window').then((m) => m.forgetPlace()); updateState.value = `Update failed: ${(e as Error)?.message ?? e}`; toast(updateState.value, 12000); }
  finally { bar?.close(); }
}

// auto: only there when a new build is out (title bar); otherwise it also checks on a press.
export function UpdateButton({ auto, class: cls = '' }: { auto?: boolean; class?: string }) {
  const u = found.value;
  if (auto && !u) return null;
  return <button class={`btn ${cls} ${u ? 'primary' : ''}`} data-help="home.update" disabled={busy()} onClick={update}>
    <IconRefresh size={15} />{u ? (busy() ? updateState.value : `Update to ${label(u)}`) : 'Check for updates'}</button>;
}
