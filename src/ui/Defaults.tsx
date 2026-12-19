// Defaults page: what every new project starts with.
import { app, overlay } from './app-parts';
import { defaults, resetDefaults } from '../store/defaults';
import { Group } from './fields';
import { LENGTH_UNITS, lenFactor, lenLabel } from '../core/length';
import { signal } from '@preact/signals';
import { isDesktop } from '../actions';
import { connectorOn, connectorState, connectorKey, connectorLast, parseKey } from '../connector/bridge';
import { openGuideAt } from './Guide';

export const CONNECTOR_TEXT = {
  off: 'Off: Claude cannot see or change anything in PJX Sim.',
  'no-key': isDesktop ? 'No connector key yet: install the PJX Sim connector in Claude, then start Claude once.' : 'Paste the connector key below.',
  waiting: 'Waiting for Claude: start Claude Desktop (or Claude Code) with the PJX Sim connector.',
  connected: 'Connected: Claude can use PJX Sim. Every change it makes is an undo step labelled “Claude: …”.',
  'bad-key': 'Claude is running but the key does not match: paste the key from connector.json again.',
} as const;

// Settings → Update (desktop only): signed builds from the public PJXSim-releases repo, installed and relaunched.
export const updateState = signal(''), version = signal('');
if (isDesktop) void import('@tauri-apps/api/app').then((m) => m.getVersion()).then((v) => { version.value = v; });
export async function checkUpdate() {
  if (!isDesktop) { updateState.value = 'The browser version is always the latest build: reload the page to get it.'; return; }
  updateState.value = 'Checking…';
  try {
    const { check } = await import('@tauri-apps/plugin-updater');
    const u = await check();
    if (!u) { updateState.value = 'You have the latest build.'; return; }
    updateState.value = `Downloading ${u.version}…`;
    await app?.actions.saveNow(); // the restart must not lose the last edits (none in the Home window)
    await u.downloadAndInstall();
    const { relaunch } = await import('@tauri-apps/plugin-process');
    await relaunch();
  } catch (e) { updateState.value = `Update failed: ${(e as Error)?.message ?? e}`; }
}

// The GPU the 3D view runs on, as the browser reports it (a built-in chip here explains a slow view).
const gpuName = () => {
  const r = app.vp.renderer as any;
  if (r.isWebGPURenderer && r.backend.isWebGPUBackend) {
    const i = r.backend.device?.adapterInfo ?? {};
    return `WebGPU · ${[i.vendor, i.architecture, i.description].filter(Boolean).join(' ') || 'unknown GPU'}`;
  }
  const gl: WebGLRenderingContext = r.isWebGPURenderer ? r.backend.gl : r.getContext();
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  return `${r.isWebGPURenderer ? 'WebGL 2 (WebGPU not available here)' : 'WebGL 2'} · ${String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER))}`;
};

export function DefaultsPage() {
  const d = defaults.value, close = () => { overlay.value = null; };
  const setSnap = (patch: Partial<typeof d.snap>) => { defaults.value = { ...d, snap: { ...d.snap, ...patch } }; };
  return (
    <div class="overlay" role="dialog" aria-label="Settings" onClick={(e) => e.target === e.currentTarget && close()}>
      <div class="dialog">
        <h2>Settings</h2>
        <p class="muted">Kept in this browser. Snapping is what new projects start with.</p>
        <Group title="Units">
          <div class="seg" role="radiogroup" aria-label="Length units">
            {LENGTH_UNITS.map(([u, n]) => <button key={u} role="radio" aria-checked={d.units === u} class={d.units === u ? 'on' : ''} onClick={() => { defaults.value = { ...d, units: u }; }}>{n}</button>)}
          </div>
          <p class="muted small">Lengths in fields and readouts. Files and sprinkles keep metres.</p>
        </Group>
        <Group title="View">
          <label class="f inline"><span>Dimension colour</span><input type="color" aria-label="Default dimension colour" value={d.measureColor} onInput={(e) => { defaults.value = { ...d, measureColor: e.currentTarget.value }; }} /></label>
          <label class="check"><input type="checkbox" checked={d.beams} onChange={(e) => { defaults.value = { ...d, beams: e.currentTarget.checked }; }} /> Projector beams (off: only the selected projector's beam)</label>
        </Group>
        <Group title="Graphics">
          <p class="muted small">Drawing with: {gpuName()}</p>
          <div class="f"><span>Renderer (takes effect when the app restarts)</span><div class="seg" role="radiogroup" aria-label="Renderer">
            {([['webgl', 'WebGL (classic)'], ['webgpu', 'WebGPU (beta)']] as const).map(([k, n]) => <button key={k} role="radio" aria-checked={d.renderer === k} class={d.renderer === k ? 'on' : ''}
              onClick={() => { defaults.value = { ...d, renderer: k }; }}>{n}</button>)}
          </div></div>
          {d.renderer !== ((app.vp.renderer as any).isWebGPURenderer ? 'webgpu' : 'webgl') && <p class="small"><button class="btn small" onClick={() => location.reload()}>Restart the 3D view now</button></p>}
          <label class="check"><input type="checkbox" checked={d.fastView} onChange={(e) => { defaults.value = { ...d, fastView: e.currentTarget.checked }; }} /> Fast view (one pixel per screen point: smoother on high-resolution and laptop screens, slightly softer)</label>
          <p class="muted small">On a Windows laptop with two graphics chips, choose High performance for PJX Sim in Settings → System → Display → Graphics.</p>
        </Group>
        {isDesktop && <Group title="Update">
          <p class="small"><button class="btn small" disabled={updateState.value.endsWith('…')} onClick={checkUpdate}>Update</button> <span class="muted">{updateState.value || `Version ${version.value}. Gets the latest build, then restarts.`}</span></p>
        </Group>}
        <Group title="Claude connector">
          <label class="check"><input type="checkbox" checked={connectorOn.value} onChange={(e) => { connectorOn.value = e.currentTarget.checked; }} /> Let Claude use PJX Sim</label>
          <p class="small" role="status"><span class={`claude-dot ${connectorState.value}`} /> {CONNECTOR_TEXT[connectorState.value]}{connectorState.value === 'connected' && connectorLast.value ? ` Last: ${connectorLast.value}.` : ''}</p>
          <label class="f"><span>Connector key {isDesktop && <i>(read by itself; paste only to override)</i>}</span>
            <input class="field" type="password" autocomplete="off" aria-label="Connector key" placeholder="From .pjxsim/connector.json in your home folder" value={connectorKey.value}
              onChange={(e) => { const v = e.currentTarget.value.trim(); connectorKey.value = !v || parseKey(v) ? v : connectorKey.value; }} /></label>
          {connectorKey.value && !parseKey(connectorKey.value) && <p class="warn small">That is not a connector key.</p>}
          <p class="small muted">Only this computer can connect (127.0.0.1), and only with the key. <button class="btn small ghost" onClick={() => openGuideAt('14-claude-connector.md')}>How to set up</button></p>
        </Group>
        <Group title="Snapping">
          <label class="check"><input type="checkbox" checked={d.snap.on} onChange={(e) => setSnap({ on: e.currentTarget.checked })} /> Snap on</label>
          <div class="xyz">
            <label class="f"><span>Move step <i>{lenLabel()}</i></span><input class="field" type="number" step="any" min="0" aria-label="Default move snap" value={+(d.snap.move * lenFactor()).toFixed(4)}
              onChange={(e) => setSnap({ move: Math.max(0.001, +e.currentTarget.value / lenFactor() || 0.1) })} /></label>
            <label class="f"><span>Rotate step <i>°</i></span><input class="field" type="number" step="1" min="0.1" aria-label="Default rotate snap in degrees" value={d.snap.rotateDeg}
              onChange={(e) => setSnap({ rotateDeg: Math.max(0.1, +e.currentTarget.value || 15) })} /></label>
          </div>
        </Group>
        <div class="dialog-foot">
          <button class="btn ghost" onClick={resetDefaults}>Reset</button>
          <button class="btn" onClick={() => app.store.commit('Snap from defaults', (p) => { p.settings.snap = { ...defaults.value.snap }; })}>Use in this project</button>
          <button class="btn primary" onClick={close}>Done</button>
        </div>
      </div>
    </div>
  );
}
