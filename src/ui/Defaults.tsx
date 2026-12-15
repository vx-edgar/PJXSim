// Defaults page: what every new project starts with.
import { app, overlay } from './app';
import { defaults, resetDefaults } from '../store/defaults';
import { Group } from './fields';

export function DefaultsPage() {
  const d = defaults.value, close = () => { overlay.value = null; };
  const setSnap = (patch: Partial<typeof d.snap>) => { defaults.value = { ...d, snap: { ...d.snap, ...patch } }; };
  return (
    <div class="overlay" role="dialog" aria-label="Defaults" onClick={(e) => e.target === e.currentTarget && close()}>
      <div class="dialog">
        <h2>Defaults</h2>
        <p class="muted">New projects start with these. Kept in this browser.</p>
        <Group title="Snapping">
          <label class="check"><input type="checkbox" checked={d.snap.on} onChange={(e) => setSnap({ on: e.currentTarget.checked })} /> Snap on</label>
          <div class="xyz">
            <label class="f"><span>Move step <i>m</i></span><input class="field" type="number" step="0.05" min="0.001" aria-label="Default move snap in metres" value={d.snap.move}
              onChange={(e) => setSnap({ move: Math.max(0.001, +e.currentTarget.value || 0.1) })} /></label>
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
