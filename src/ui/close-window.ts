// Desktop: closing the main window waits until the last changes are kept, and says so first when an upload is under way.
// One handler for both: Tauri closes the window as soon as any handler lets it.
import { getCurrentWindow } from '@tauri-apps/api/window';
import { app } from './app-parts';
import { driveConfig } from '../drive/config';
import { toast } from '../core/platform';

const PATIENCE = 10_000; // a save that hangs must not keep the window open for ever
export async function guardClose() {
  const w = getCurrentWindow();
  let told = 0, saving = false;
  await w.onCloseRequested(async (e) => {
    if (saving) return e.preventDefault(); // a second click while it saves
    if (Date.now() - told < 15_000) return; // told already: this click closes
    saving = true;
    const kept = await Promise.race([app.flushAutosave(), new Promise<false>((r) => setTimeout(() => r(false), PATIENCE))]);
    const goingUp = !!driveConfig.value && await import('../drive/drive').then((m) => m.goingUp(), () => false);
    saving = false;
    const why = !kept ? 'Your last changes could not be kept. Save the project to a file, or close again to quit' : goingUp ? 'Still uploading to the shared folder. Close again to quit: it goes on when you next open PJxSim' : '';
    if (!why) return;
    told = Date.now(); e.preventDefault();
    await w.show(); toast(why, 12_000);
  });
}
