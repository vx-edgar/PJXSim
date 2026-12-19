// Desktop only: Home is its own window, 60 % of the screen, like a launcher. The main window stays hidden behind it at
// start-up (the last project loads there) and shows once a project is picked; closing Home without a pick quits.
import { render } from 'preact';
import { effect } from '@preact/signals';
import { overlay } from './app-parts';
import { StartScreen, runPick, type HomePick } from './StartScreen';
import { Guide } from './Guide';

const LABEL = 'home';
let picked = false;

// In the main window: open Home whenever the app asks for it (start-up, the Home button, Back from the wizard).
export async function startHomeWindow() {
  const [{ WebviewWindow }, { getCurrentWindow }, { listen }] = await Promise.all([
    import('@tauri-apps/api/webviewWindow'), import('@tauri-apps/api/window'), import('@tauri-apps/api/event'),
  ]);
  const main = getCurrentWindow();
  await listen<HomePick>('home:pick', async ({ payload }) => {
    picked = true;
    await main.show(); await main.setFocus();
    void runPick(payload);
  });
  effect(() => {
    if (overlay.value !== 'start') return;
    overlay.value = null;
    void WebviewWindow.getByLabel(LABEL).then(async (open) => {
      if (open) return open.setFocus();
      const visible = await main.isVisible();
      // 60 % of the screen, never smaller than the layout needs (as ShowCaptain's start screen)
      const w = Math.max(980, Math.min(screen.availWidth, Math.round(screen.availWidth * 0.6)));
      const h = Math.max(560, Math.min(screen.availHeight, Math.round(screen.availHeight * 0.6)));
      const home = new WebviewWindow(LABEL, {
        url: 'index.html#home', title: 'PJX Sim', width: w, height: h, center: true,
        resizable: false, maximizable: false, minimizable: !visible, parent: visible ? main : undefined, backgroundColor: '#161616',
      });
      picked = false;
      home.once('tauri://destroyed', () => { if (!visible && !picked) void main.close(); }); // closed at start-up without a pick: quit
    });
  });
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

// In the Home window itself (index.html#home): just Home and the guide; a pick goes to the main window.
export async function bootHomeWindow(el: HTMLElement) {
  const [{ emitTo }, { getCurrentWindow }] = await Promise.all([import('@tauri-apps/api/event'), import('@tauri-apps/api/window')]);
  const send = async (p: HomePick) => { await emitTo('main', 'home:pick', p); await getCurrentWindow().close(); };
  document.body.classList.add('home-window');
  render(<HomeWindow send={send} />, el);
}

function HomeWindow({ send }: { send: (p: HomePick) => void }) {
  return <>{overlay.value === 'guide' ? <Guide /> : <StartScreen send={send} />}</>;
}
