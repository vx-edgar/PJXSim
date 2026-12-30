import { useState } from 'preact/hooks';
import { app, overlay, reportOpen, openSharing } from './app-parts';
import { goHome } from './StartScreen';
import { openSpread } from './SpreadPicker';
import { HoldMenu, Menu, MenuItem } from './Menu';
import { LayerMenu } from './LayerMenu';
import { ZoneMenu } from './ZoneMenu';
import { AppLogo } from './icons';
import { IconRedo, IconUndo, IconOpen, IconSave, IconSaveAs, IconHistory, IconWrench, IconReport, IconClientFile, IconExport, IconBook, IconHome, IconAnchor, IconGroup, IconComponent, IconCopy, IconRepeat, IconCircleArray, IconMirror, IconMenu, IconChevron, IconMap } from './icons';
import { hintOf } from '../core/keys';
import { openGuide } from './guide-open';
import type { ComponentChildren } from 'preact';
import { pickFiles, OPEN_ACCEPT } from '../actions';
import { FORMATS_3D } from '../export/list';
import { signal } from '@preact/signals';
import { UpdateButton } from './update';
import { driveNote, looking, liveNote, livePaused, setLivePaused } from '../drive/config';
import { connectorOn, connectorState } from '../connector/bridge';

const exportBeams = signal(false); // include each projector's beam pyramid in 3D exports

// What stands beside the project's name: the shared folder, view only, the live link.
export const ProjectNotes = () => <>
      {driveNote.value && <span class={`drive-note ${driveNote.value.tone}`} data-help="drive.note" role="status">{driveNote.value.text}</span>}
      {looking.value && <b class="view-only" data-help="drive.note">View only</b>}
      {driveNote.value?.turn && <button class="btn small" data-help={driveNote.value.turn.help} onClick={driveNote.value.turn.go}>{driveNote.value.turn.label}</button>}
      {liveNote.value && <button class={`live-note ${liveNote.value.tone}`} data-help="live.note" aria-pressed={!livePaused.value} onClick={() => setLivePaused(!livePaused.value)}><i />{liveNote.value.text}</button>}
</>;
// A newer version, and Claude's connection.
export const AppNotes = () => <>
      <UpdateButton auto class="small" />
      {connectorOn.value && <button class="btn small claude-pill" aria-label="Claude connector" onClick={() => openSharing('claude')}>
        <span class={`claude-dot ${connectorState.value}`} />Claude</button>}
</>;
export const UnsavedDot = () => <span class={`unsaved-dot${app.actions.file.unsaved.value ? ' on' : ''}`} data-help="project.unsaved" role="status" aria-label={app.actions.file.unsaved.value ? 'Unsaved changes' : 'Saved'} />;
export const ProjectName = () => { const { store } = app, p = store.project.value;
  return <input class="project-name" aria-label="Project name" value={p.name} disabled={looking.value}
    onChange={(e) => { const v = e.currentTarget.value.trim(); if (v && v !== p.name) store.commit('Rename project', (d) => { d.name = v; }); }} />; };

export function TopBar() {
  const { store } = app;
  return (
    <header class="topbar">
      <UnsavedDot /><ProjectName />
      <ProjectNotes />
      <span class="brand mid" aria-label="PJxSim"><AppLogo />PJxSim</span>
      <div class="spacer" />
      <AppNotes />
      <div class="group" role="group" aria-label="History">
        <button class="btn icon" title="Undo" aria-label="Undo" disabled={!store.canUndo.value || looking.value} onClick={store.undo}><IconUndo /></button>
        <button class="btn icon" title="Redo" aria-label="Redo" disabled={!store.canRedo.value || looking.value} onClick={store.redo}><IconRedo /></button>
      </div>
      <button class="btn map-btn" data-help="map.open" aria-label="Map" onClick={() => { overlay.value = 'map'; }}><IconMap /><span>Map</span></button>
      <ZoneMenu />
      <LayerMenu />
    </header>
  );
}

// On its own, so that the strip around it (and the focus on Save) stays as it is while the icon changes.
export const SaveIcon = () => app.actions.file.saving.value ? <i class="saving" /> : <IconSave />;

// The strip under the title bar (down the left edge on an upright tablet): the File menu and the few commands always at hand, then what works on the selection.
export function ActionBar() {
  const { actions } = app;
  const B = ({ icon, label, title, onClick }: { icon: ComponentChildren; label: string; title?: string; onClick: () => void }) =>
    <button class="act" title={title ?? label} aria-label={label} onClick={onClick}>{icon}<span>{label}</span></button>;
  return (
    <nav class="actionbar" aria-label="Tools">
      <div class="seg file" role="group" aria-label="File">
        <Menu help="file.menu" name="File" cls="drawer" label={<><IconMenu /><span class="tname">File</span></>}>{(close) => <FileMenu close={close} />}</Menu>
        <B icon={<IconHome />} label="Home" title="Home: recent projects and new" onClick={goHome} />
        <HoldMenu icon={<SaveIcon />} label="Save" title="Save the project file" onClick={() => actions.saveProjectFile()}>{(close) => <SaveItems close={close} />}</HoldMenu>
        <B icon={<IconWrench />} label="Settings" title="Units, beams and snapping" onClick={() => { overlay.value = 'defaults'; }} />
      </div>
      <div class="mid-tools" inert={looking.value}>
        <div class="seg" role="group" aria-label="Organise"><span class="act-name">Organise</span>
          <B icon={<IconAnchor />} label="Anchor" title="Anchor holding the selection (or a blank one)" onClick={() => actions.addNode('anchor', true)} />
          <B icon={<IconGroup />} label="Group" title="Group the selection" onClick={() => actions.addNode('group')} />
          <B icon={<IconComponent />} label="Component" title="Make the selection a component: copies of it all change together" onClick={() => actions.makeComponent()} />
        </div>
        <div class="seg" role="group" aria-label="Copies"><span class="act-name">Copies</span>
          <B icon={<IconRepeat />} label="Line" title="Line array of the selection" onClick={() => openSpread('line')} />
          <B icon={<IconCircleArray />} label="Circle" title="Circular array of the selection" onClick={() => openSpread('circle')} />
          <B icon={<IconMirror />} label="Symmetry" title="Symmetry of the selection" onClick={() => { overlay.value = 'symmetry'; }} />
        </div>
      </div>
    </nav>
  );
}

export const SaveItems = ({ close }: { close: () => void }) => <>
  <MenuItem hint={hintOf('saveAs')} onClick={() => { close(); void app.actions.saveProjectFile(true); }}><IconSaveAs />Save as</MenuItem>
  <MenuItem hint={hintOf('saveCopy')} onClick={() => { close(); void app.actions.saveCopy(); }}><IconCopy />Save a copy</MenuItem></>;

// The 3D formats, opened in place.
export function Export3D({ close }: { close: () => void }) {
  const [formats, setFormats] = useState(false);
  return <>
      <button class="menu-item" role="menuitem" data-help="File › Export 3D" aria-expanded={formats} onClick={() => setFormats(!formats)}><IconExport />Export 3D<IconChevron size={12} /></button>
      {formats && <div class="under">
        {FORMATS_3D.map((f) => <MenuItem key={f.id} help={`export.${f.id}`} onClick={() => { close(); app.actions.export3d(f.id, exportBeams.value); }}>{f.label}</MenuItem>)}
        <label class="menu-item check" data-help="export.beams"><input type="checkbox" data-help="export.beams" checked={exportBeams.value} onChange={(e) => { exportBeams.value = e.currentTarget.checked; }} /> Include projector beams</label>
      </div>}
  </>;
}

function FileMenu({ close }: { close: () => void }) {
  const { actions } = app;
  const I = ({ icon, name, hint, off, go }: { icon: ComponentChildren; name: string; hint?: string; off?: boolean; go: () => void }) =>
    <MenuItem hint={hint} disabled={off} onClick={() => { close(); go(); }}>{icon}{name}</MenuItem>;
  return <>
    <div class="col"><h5>Project</h5>
      <I icon={<IconHome />} name="Home" hint={hintOf('home')} go={goHome} />
      <I icon={<IconOpen />} name="Open" hint={hintOf('open')} go={async () => { const [f] = await pickFiles(OPEN_ACCEPT); if (f) actions.openProjectFile(f); }} />
      <I icon={<IconSave />} name="Save" hint={hintOf('save')} go={() => actions.saveProjectFile()} />
      <SaveItems close={close} />
      <I icon={<IconHistory />} name="Versions" hint={hintOf('versions')} go={() => { overlay.value = 'versions'; }} />
    </div>
    <div class="col"><h5>Give to others</h5>
      <I icon={<IconReport />} name="Report" hint={hintOf('report')} go={() => { reportOpen.value = true; }} />
      <I icon={<IconClientFile />} name="Share preview" hint={hintOf('share')} off={looking.value} go={() => { overlay.value = 'share'; }} />
      <Export3D close={close} />
    </div>
    <div class="col"><h5>App</h5><I icon={<IconBook />} name="Guide" hint={hintOf('guide')} go={() => openGuide()} /></div>
  </>;
}
