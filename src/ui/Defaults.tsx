// Defaults page: what every new project starts with.
import { app, overlay } from './app-parts';
import { defaults, resetDefaults } from '../store/defaults';
import { Group } from './fields';
import { LENGTH_UNITS, lenFactor, lenLabel } from '../core/length';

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
