// The app's side of the Claude connector: while switched on, it asks the local connector server
// (connector/server.mjs, started by Claude Desktop or Claude Code) for tool calls and runs them.
// Only http://127.0.0.1 is ever contacted, and only with the secret key from ~/.pjxsim/connector.json
// (read on the desktop; pasted in the browser). Off by default.
import { signal, effect } from '@preact/signals';
import { isDesktop } from '../actions';
import { overlay } from '../ui/app-parts';

export type ConnectorState = 'off' | 'no-key' | 'waiting' | 'connected' | 'bad-key';
export const connectorOn = signal(localStorage.getItem('pjx:claude') === 'on');
export const connectorState = signal<ConnectorState>('off');
export const connectorKey = signal(localStorage.getItem('pjx:claude-key') ?? ''); // browser, or a desktop override
export const connectorLast = signal(''); // the last tool Claude ran, for Settings
const DEFAULT_PORT = 47321;

effect(() => { localStorage.setItem('pjx:claude', connectorOn.value ? 'on' : 'off'); localStorage.setItem('pjx:claude-key', connectorKey.value); });

// "key" alone, or the whole connector.json pasted
export function parseKey(text: string): { key: string; port: number } | null {
  const t = text.trim();
  try { const j = JSON.parse(t); if (typeof j.key === 'string' && j.key.length >= 32) return { key: j.key, port: Number(j.port) || DEFAULT_PORT }; } catch { /* plain key */ }
  return /^[0-9a-f]{32,}$/i.test(t) ? { key: t, port: DEFAULT_PORT } : null;
}

async function readKeyFile(): Promise<{ key: string; port: number } | null> {
  if (!isDesktop) return null;
  try {
    const [{ homeDir, join }, { readTextFile }] = await Promise.all([import('@tauri-apps/api/path'), import('@tauri-apps/plugin-fs')]);
    return parseKey(await readTextFile(await join(await homeDir(), '.pjxsim', 'connector.json')));
  } catch { return null; } // no file yet: Claude has not started the connector on this computer
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let running = false, abort = new AbortController();
async function loop() {
  if (running) return; running = true;
  try {
    while (connectorOn.value) {
      const cfg = parseKey(connectorKey.value) ?? await readKeyFile();
      if (!cfg) { connectorState.value = 'no-key'; await sleep(3000); continue; }
      const base = `http://127.0.0.1:${cfg.port}`, auth = { Authorization: `Bearer ${cfg.key}` };
      let res: Response;
      try { res = await fetch(`${base}/pull${connectorState.value === 'connected' ? '' : '?hello=1'}`, { headers: auth, cache: 'no-store', signal: abort.signal }); }
      catch { if (!connectorOn.value) break; connectorState.value = 'waiting'; await sleep(3000); continue; } // Claude (and so the connector) isn't running
      if (res.status === 401) { connectorState.value = 'bad-key'; await sleep(4000); continue; }
      if (!connectorOn.value) break;
      connectorState.value = 'connected';
      if (res.status === 204) continue; // nothing asked for during this wait
      if (res.status !== 200) { await sleep(3000); continue; }
      const cmd = await res.json() as { id: number; tool: string; args: Record<string, unknown> };
      connectorLast.value = cmd.tool;
      if (overlay.value === 'start' || overlay.value === 'home-settings') overlay.value = null; // Claude works in the open project, so show it
      if (isDesktop) await import('../ui/home-window').then((m) => m.showMainWindow()).catch(() => {});
      const { runTool } = await import('./handlers'); // loaded on first use, not at app start
      const out = await runTool(cmd.tool, cmd.args);
      await fetch(`${base}/reply`, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ id: cmd.id, ...out }) }).catch(() => {});
    }
  } finally { running = false; connectorState.value = 'off'; }
}

export function startConnector() {
  effect(() => {
    if (connectorOn.value) { if (abort.signal.aborted) abort = new AbortController(); void loop(); }
    else abort.abort(); // switching off ends the open wait at once
  });
}
