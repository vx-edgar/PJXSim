// The first step, on the stage of an empty project.
import { app, overlay } from './app-parts';
import { looking } from '../drive/config';
import { importModel, KINDS } from './AddPanel';
import { Beam, IconCube, SurfaceGlyph } from './icons';
import { Menu, MenuItem } from './Menu';

export function EmptyStage() {
  if (app.actions.allItems().length || overlay.value || looking.value) return null;
  return <div class="empty-stage" role="group" aria-label="Start here">
    <h2>Start with what you project on</h2>
    <p class="muted">You can also drop a 3D model here.</p>
    <div>
      <button class="btn" data-help="Add › Model" onClick={importModel}><IconCube />Import a model</button>
      <Menu help="Add › Surface" label={<><SurfaceGlyph />Add a surface</>}>
        {(close) => KINDS.Surface.map(([k, n]) => <MenuItem key={n} onClick={() => { app.actions.addSurface(k, n === 'Floor plan' ? { name: n } : {}); close(); }}>{n}</MenuItem>)}
      </Menu>
      <button class="btn" data-help="Add › Projector" onClick={() => app.actions.addProjector()}><Beam color="currentColor" />Add a projector</button>
    </div>
  </div>;
}
