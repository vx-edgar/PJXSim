import { app, overlay } from './app';
import { Menu, MenuItem } from './Menu';
import { LayerMenu } from './LayerMenu';
import { IconRedo, IconUndo } from './icons';
import { pickFiles, IMPORT_ACCEPT, OPEN_ACCEPT, download } from '../actions';
import { equipmentCsv } from '../report/csv';
import { openReport } from '../report/report';
import type { SurfaceKind } from '../model/types';

const SURFACES: [SurfaceKind, string][] = [['wall', 'Wall'], ['floor', 'Floor'], ['box', 'Box'], ['column', 'Column'], ['curved', 'Curved screen'], ['dome', 'Dome']];

export function TopBar() {
  const { store, actions } = app;
  const p = store.project.value;
  const mod = navigator.platform.includes('Mac') ? '⌘' : 'Ctrl+';
  return (
    <header class="topbar">
      <span class="brand" aria-label="PJX Sim"><svg width="20" height="16" viewBox="0 0 20 16" aria-hidden="true"><path d="M8 8 19 2v12z" fill="var(--lamp)" opacity=".5" /><rect x="1" y="4.5" width="8" height="7" rx="2" fill="none" stroke="var(--lamp)" stroke-width="1.6" /></svg>PJX Sim</span>
      <input class="project-name" aria-label="Project name" value={p.name}
        onChange={(e) => { const v = e.currentTarget.value.trim(); if (v && v !== p.name) store.commit('Rename project', (d) => { d.name = v; }); }} />
      <Menu label="Project">
        {(close) => <>
          <MenuItem onClick={() => { overlay.value = 'start'; close(); }}>New or recent…</MenuItem>
          <MenuItem onClick={async () => { close(); const [f] = await pickFiles(OPEN_ACCEPT); if (f) actions.openProjectFile(f); }}>Open file…</MenuItem>
          <MenuItem hint={`${mod}S`} onClick={() => { actions.saveProjectFile(); close(); }}>Save file</MenuItem>
          <MenuItem onClick={() => { overlay.value = 'versions'; close(); }}>Earlier versions…</MenuItem>
          <MenuItem onClick={() => { overlay.value = 'defaults'; close(); }}>Defaults…</MenuItem>
          <hr />
          <MenuItem onClick={() => { openReport(); close(); }}>One-page report…</MenuItem>
          <MenuItem onClick={() => { download(`${p.name}-equipment.csv`, equipmentCsv(p, p.activeLayerId), 'text/csv'); close(); }}>Equipment list (CSV)</MenuItem>
        </>}
      </Menu>
      <Menu label="Add">
        {(close) => <>
          <MenuItem onClick={async () => { close(); const fs = await pickFiles(IMPORT_ACCEPT, true); if (fs.length) actions.importFiles(fs); }}>3D model… (OBJ, GLB, DAE, FBX, SKP)</MenuItem>
          <hr />
          {SURFACES.map(([k, n]) => <MenuItem key={k} onClick={() => { actions.addSurface(k); close(); }}>{n}</MenuItem>)}
          <hr />
          <MenuItem onClick={() => { actions.addProjector(); close(); }}>Projector (generic)</MenuItem>
          <MenuItem onClick={() => { actions.addSeat(); close(); }}>Seat</MenuItem>
          <hr />
          <MenuItem onClick={() => { actions.addNode('anchor', false); close(); }}>Blank anchor</MenuItem>
          <MenuItem onClick={() => { actions.addNode('anchor'); close(); }}>Anchor holding the selection</MenuItem>
          <MenuItem hint={`${mod}G`} onClick={() => { actions.addNode('group'); close(); }}>Group the selection</MenuItem>
          <MenuItem onClick={() => { actions.addEffector('line'); close(); }}>Line array of the selection</MenuItem>
          <MenuItem onClick={() => { actions.addEffector('circle'); close(); }}>Circular array of the selection</MenuItem>
          <MenuItem onClick={() => { actions.addEffector('mirror'); close(); }}>Symmetry of the selection</MenuItem>
        </>}
      </Menu>
      <div class="spacer" />
      <div class="group" role="group" aria-label="History">
        <button class="btn icon" title={`Undo (${mod}Z)`} aria-label="Undo" disabled={!store.canUndo.value} onClick={store.undo}><IconUndo /></button>
        <button class="btn icon" title={`Redo (${mod}⇧Z)`} aria-label="Redo" disabled={!store.canRedo.value} onClick={store.redo}><IconRedo /></button>
      </div>
      <LayerMenu />
    </header>
  );
}
