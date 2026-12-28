import { app, listSide, overlay, reportOpen, setShut, settingsTab, shut, upright, type PanelSide } from './app-parts';
import { goHome } from './StartScreen';
import { openSpread } from './SpreadPicker';
import { HoldMenu, Menu, MenuItem } from './Menu';
import { LayerMenu } from './LayerMenu';
import { ZoneMenu } from './ZoneMenu';
import { AppLogo } from './icons';
import { IconRedo, IconUndo, IconOpen, IconSave, IconSaveAs, IconHistory, IconGear, IconReport, IconClientFile, IconExport, IconCube, SurfaceGlyph, Beam, IconSeat, IconBook, IconHome, IconSidePanel, IconAnchor, IconGroup, IconComponent, IconCopy, IconRepeat, IconCircleArray, IconMirror } from './icons';
import { leftTab, showTab } from './Outliner';
import { openGuide } from './guide-open';
import type { ComponentChildren } from 'preact';
import { pickFiles, IMPORT_ACCEPT, OPEN_ACCEPT } from '../actions';
import type { SurfaceKind } from '../model/types';
import { FORMATS_3D } from '../export/formats';
import { signal } from '@preact/signals';
import { UpdateButton } from './update';
import { driveNote, looking, liveNote, livePaused, setLivePaused } from '../drive/config';
import { connectorOn, connectorState } from '../connector/bridge';

const exportBeams = signal(false); // include each projector's beam pyramid in 3D exports

const SURFACES: [SurfaceKind, string][] = [['wall', 'Wall'], ['floor', 'Floor'], ['floor', 'Floor plan'], ['box', 'Box'], ['column', 'Column'], ['curved', 'Curved screen'], ['dome', 'Dome'], ['sphere', 'Sphere'], ['screen', 'Motorized screen'],
  ['truss-line', 'Truss line'], ['truss-corner', 'Corner block'], ['truss-square', 'Square truss'], ['truss-circle', 'Truss circle'], ['truss-tower', 'Truss tower'], ['goal-post', 'Goal post'], ['scaffold-tower', 'Layher tower']];

// Folds a panel away and brings it back.
const PanelButton = ({ side, name }: { side: PanelSide; name: string }) =>
  <button class="btn icon ghost panel-btn" aria-label={name} aria-pressed={!shut.value[side]} onClick={() => setShut(side, !shut.value[side])}><IconSidePanel /></button>;

export function TopBar() {
  const { store, actions } = app;
  const p = store.project.value;
  const mod = navigator.platform.includes('Mac') ? '⌘' : 'Ctrl+';
  return (
    <header class="topbar">
      {!upright.value && <PanelButton side="left" name="Left panel" />}
      <span class={`unsaved-dot${actions.file.unsaved.value ? ' on' : ''}`} data-help="project.unsaved" role="status" aria-label={actions.file.unsaved.value ? 'Unsaved changes' : 'Saved'} />
      <input class="project-name" aria-label="Project name" value={p.name} disabled={looking.value}
        onChange={(e) => { const v = e.currentTarget.value.trim(); if (v && v !== p.name) store.commit('Rename project', (d) => { d.name = v; }); }} />
      {driveNote.value && <span class={`drive-note ${driveNote.value.tone}`} data-help="drive.note" role="status">{driveNote.value.text}</span>}
      {looking.value && <b class="view-only" data-help="drive.note">View only</b>}
      {driveNote.value?.turn && <button class="btn small" data-help={driveNote.value.turn.help} onClick={driveNote.value.turn.go}>{driveNote.value.turn.label}</button>}
      {liveNote.value && <button class={`live-note ${liveNote.value.tone}`} data-help="live.note" aria-pressed={!livePaused.value} onClick={() => setLivePaused(!livePaused.value)}><i />{liveNote.value.text}</button>}
      <span class="brand mid" aria-label="PJxSim"><AppLogo />PJxSim</span>
      <div class="spacer" />
      <UpdateButton auto class="small" />
      {connectorOn.value && <button class="btn small claude-pill" aria-label="Claude connector" onClick={() => { settingsTab.value = 'claude'; overlay.value = 'defaults'; }}>
        <span class={`claude-dot ${connectorState.value}`} />Claude</button>}
      {upright.value ? <PanelButton side="side" name="Side panel" /> : <PanelButton side="right" name="Right panel" />}
      <div class="group" role="group" aria-label="History">
        <button class="btn icon" title={`Undo (${mod}Z)`} aria-label="Undo" disabled={!store.canUndo.value || looking.value} onClick={store.undo}><IconUndo /></button>
        <button class="btn icon" title={`Redo (${mod}⇧Z)`} aria-label="Redo" disabled={!store.canRedo.value || looking.value} onClick={store.redo}><IconRedo /></button>
      </div>
      <ZoneMenu />
      <LayerMenu />
    </header>
  );
}

// On its own, so that the strip around it (and the focus on Save) stays as it is while the icon changes.
const SaveIcon = () => app.actions.file.saving.value ? <i class="saving" /> : <IconSave />;

const libraryOn = () => leftTab.value === 'library' && !shut.value[listSide()];

// The tool strip under the title bar (down the left edge on an upright tablet): the common commands as icon + text, in labelled groups.
export function ActionBar() {
  const { actions } = app;
  const mod = navigator.platform.includes('Mac') ? '⌘' : 'Ctrl+';
  const B = ({ icon, label, title, on, off, onClick }: { icon: ComponentChildren; label: string; title?: string; on?: boolean; off?: boolean; onClick: () => void }) =>
    <button class={on ? 'act on' : 'act'} title={title ?? label} aria-label={label} aria-pressed={on} disabled={off} onClick={onClick}>{icon}<span>{label}</span></button>;
  const G = ({ name, children }: { name: string; children: ComponentChildren }) =>
    <div class="act-group" role="group" aria-label={name} inert={looking.value && name !== 'File'}><span class="act-name">{name}</span><div class="act-row">{children}</div></div>;
  return (
    <nav class="actionbar" aria-label="Tools">
      <G name="File">
        <B icon={<IconHome />} label="Home" title="Home: recent projects and new" onClick={goHome} />
        <B icon={<IconOpen />} label="Open" title="Open a project file" onClick={async () => { const [f] = await pickFiles(OPEN_ACCEPT); if (f) actions.openProjectFile(f); }} />
        <HoldMenu icon={<SaveIcon />} label="Save" title={`Save the project file (${mod}S)`} onClick={() => actions.saveProjectFile()}>
          {(close) => <>
            <MenuItem hint={`${mod}⇧S`} onClick={() => { close(); void actions.saveProjectFile(true); }}><IconSaveAs />Save as</MenuItem>
            <MenuItem onClick={() => { close(); void actions.saveCopy(); }}><IconCopy />Save a copy</MenuItem>
          </>}
        </HoldMenu>
        <B icon={<IconHistory />} label="Versions" title="Earlier versions of this project" onClick={() => { overlay.value = 'versions'; }} />
        <B icon={<IconReport />} label="Report" title="Report (PDF) and CSV" onClick={() => { reportOpen.value = true; }} />
        <B icon={<IconClientFile />} label="Share preview" off={looking.value} title="Let your client look around the stage in a browser" onClick={() => { overlay.value = 'share'; }} />
        <Menu label={<><IconExport /><span>Export</span></>} title="Export the scene as a 3D file" name="Export 3D">
          {(close) => <>
            {FORMATS_3D.map((f) => <MenuItem key={f.id} help={`export.${f.id}`} onClick={() => { close(); actions.export3d(f.id, exportBeams.value); }}>{f.label}</MenuItem>)}
            <label class="menu-item check" data-help="export.beams"><input type="checkbox" checked={exportBeams.value} onChange={(e) => { exportBeams.value = e.currentTarget.checked; }} /> Include projector beams</label>
          </>}
        </Menu>
        <B icon={<IconGear />} label="Settings" title="Units, beams and snapping" onClick={() => { overlay.value = 'defaults'; }} />
        <B icon={<IconBook />} label="Guide" title="User guide (F1)" onClick={() => openGuide()} />
      </G>
      <G name="Add">
        <B icon={<IconCube />} label="Model" title="Import a 3D model (OBJ, GLB, DAE, FBX, SKP) or a projector table (CSV)" onClick={async () => { const fs = await pickFiles(IMPORT_ACCEPT, true); if (fs.length) actions.importFiles(fs); }} />
        <Menu label={<><SurfaceGlyph />Surface</>} title="Add a surface">
          {(close) => SURFACES.map(([k, n]) => <MenuItem key={n} onClick={() => { actions.addSurface(k, n === 'Floor plan' ? { name: n } : {}); close(); }}>{n}</MenuItem>)}
        </Menu>
        <B icon={<Beam color="currentColor" />} label="Projector" title="Add a generic projector (or pick a model in the library)" onClick={() => actions.addProjector()} />
        <B icon={<IconSeat />} label="Seat" onClick={() => actions.addSeat()} />
        <B icon={<IconBook />} label="Library" title="Projector and surface library (left panel)" on={libraryOn()} onClick={() => showTab(libraryOn() ? 'scene' : 'library')} />
      </G>
      <G name="Organise">
        <B icon={<IconAnchor />} label="Anchor" title="Anchor holding the selection (or a blank one)" onClick={() => actions.addNode('anchor', true)} />
        <B icon={<IconGroup />} label="Group" title="Group the selection" onClick={() => actions.addNode('group')} />
        <B icon={<IconComponent />} label="Component" title="Make the selection a component: copies of it all change together" onClick={() => actions.makeComponent()} />
      </G>
      <G name="Copies">
        <B icon={<IconRepeat />} label="Line" title="Line array of the selection" onClick={() => openSpread('line')} />
        <B icon={<IconCircleArray />} label="Circle" title="Circular array of the selection" onClick={() => openSpread('circle')} />
        <B icon={<IconMirror />} label="Symmetry" title="Symmetry of the selection" onClick={() => { overlay.value = 'symmetry'; }} />
      </G>
    </nav>
  );
}
