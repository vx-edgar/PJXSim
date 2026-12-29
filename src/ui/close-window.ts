// Desktop: closing the main window waits until the last changes are kept. An upload that is under way ends in the background, with the
// window hidden, and then PJxSim quits. One handler for both: Tauri closes the window as soon as any handler lets it.
import { getCurrentWindow } from '@tauri-apps/api/window';
import { listen } from '@tauri-apps/api/event';
import { app } from './app-parts';
import { driveConfig } from '../drive/config';
import { toast } from '../core/platform';
import { closeHome, hideMain, showMain } from './home-window';

const PATIENCE = 10_000; // a save that hangs must not keep the window open for ever
export async function guardClose() {
  const w = getCurrentWindow();
  let told = 0, saving = false, leaving = false; // leaving: hidden, and the upload still runs
  await listen('app:reopen', () => { if (leaving) { leaving = false; void showMain(); } }); // a Mac: clicked in the Dock meanwhile
  await w.onCloseRequested(async (e) => {
    if (saving) return e.preventDefault(); // a second click while it saves
    if (leaving && !await w.isVisible()) return; // ⌘Q again: quit now
    if (Date.now() - told > 15_000) { // else told already: this click closes
      saving = true;
      const kept = await Promise.race([app.flushAutosave(), new Promise<false>((r) => setTimeout(() => r(false), PATIENCE))]);
      saving = false;
      if (!kept) { told = Date.now(); e.preventDefault(); await w.show(); toast('Your last changes could not be kept. Save the project to a file, or close again to quit', 12_000); return; }
    }
    await closeHome().catch(() => {});
    const drive = driveConfig.value && await import('../drive/drive').catch(() => null);
    if (!drive || !drive.unfinished()) return;
    leaving = true;
    await hideMain(() => leaving);
    const quit = await drive.finish(async () => !leaving || await w.isVisible()); // visible: a .pjx was opened, or Claude started working
    leaving = false;
    if (!quit) e.preventDefault();
  });
}
