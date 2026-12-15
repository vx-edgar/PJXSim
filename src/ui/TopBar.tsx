import { app, overlay } from './app';
import { Menu, MenuItem } from './Menu';
import { LayerMenu } from './LayerMenu';
import { IconRedo, IconUndo, IconOpen, IconSave, IconReport, IconCube, SurfaceGlyph, Beam, IconSeat, IconBook, IconAnchor, IconGroup, IconComponent, IconRepeat, IconCircleArray, IconMirror } from './icons';
import { libraryOpen } from './Library';
import type { ComponentChildren } from 'preact';
import { pickFiles, IMPORT_ACCEPT, OPEN_ACCEPT } from '../actions';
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
          <MenuItem onClick={() => { overlay.value = 'report'; close(); }}>Report (PDF) and CSV…</MenuItem>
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
          <MenuItem onClick={() => { overlay.value = 'symmetry'; close(); }}>Symmetry of the selection…</MenuItem>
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

// The tool strip under the title bar: the common commands as icon + text, in labelled groups.
export function ActionBar() {
  const { actions } = app;
  const B = ({ icon, label, title, on, onClick }: { icon: ComponentChildren; label: string; title?: string; on?: boolean; onClick: () => void }) =>
    <button class={on ? 'act on' : 'act'} title={title ?? label} aria-pressed={on} onClick={onClick}>{icon}<span>{label}</span></button>;
  const G = ({ name, children }: { name: string; children: ComponentChildren }) =>
    <div class="act-group" role="group" aria-label={name}><span class="act-name">{name}</span><div class="act-row">{children}</div></div>;
  return (
    <nav class="actionbar" aria-label="Tools">
      <G name="File">
        <B icon={<IconOpen />} label="Open" title="Open a project file" onClick={async () => { const [f] = await pickFiles(OPEN_ACCEPT); if (f) actions.openProjectFile(f); }} />
        <B icon={<IconSave />} label="Save" title="Save the project file" onClick={() => actions.saveProjectFile()} />
        <B icon={<IconReport />} label="Report" title="Report (PDF) and CSV" onClick={() => { overlay.value = 'report'; }} />
      </G>
      <G name="Add">
        <B icon={<IconCube />} label="Model" title="Import a 3D model (OBJ, GLB, DAE, FBX, SKP)" onClick={async () => { const fs = await pickFiles(IMPORT_ACCEPT, true); if (fs.length) actions.importFiles(fs); }} />
        <Menu label={<><SurfaceGlyph />Surface</>} title="Add a surface">
          {(close) => SURFACES.map(([k, n]) => <MenuItem key={k} onClick={() => { actions.addSurface(k); close(); }}>{n}</MenuItem>)}
        </Menu>
        <B icon={<Beam color="currentColor" />} label="Projector" title="Add a generic projector (or pick a model in the library)" onClick={() => actions.addProjector()} />
        <B icon={<IconSeat />} label="Seat" onClick={() => actions.addSeat()} />
        <B icon={<IconBook />} label="Library" title="Show or hide the floating library" on={libraryOpen.value} onClick={() => { libraryOpen.value = !libraryOpen.value; localStorage.setItem('pjx:libOpen', libraryOpen.value ? 'yes' : 'no'); }} />
      </G>
      <G name="Organise">
        <B icon={<IconAnchor />} label="Anchor" title="Anchor holding the selection (or a blank one)" onClick={() => actions.addNode('anchor', true)} />
        <B icon={<IconGroup />} label="Group" title="Group the selection" onClick={() => actions.addNode('group')} />
        <B icon={<IconComponent />} label="Component" title="Make the selection a component with linked instances" onClick={() => actions.makeComponent()} />
      </G>
      <G name="Copies">
        <B icon={<IconRepeat />} label="Line" title="Line array of the selection" onClick={() => actions.addEffector('line')} />
        <B icon={<IconCircleArray />} label="Circle" title="Circular array of the selection" onClick={() => actions.addEffector('circle')} />
        <B icon={<IconMirror />} label="Symmetry" title="Symmetry of the selection" onClick={() => { overlay.value = 'symmetry'; }} />
      </G>
    </nav>
  );
}
