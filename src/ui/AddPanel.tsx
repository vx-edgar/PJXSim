// The Add tab of the left panel: new things as tiles, then the library. Surface and Structure open their list, one at a time.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { app, overlay } from './app-parts';
import { looking } from '../drive/config';
import { pickFiles, IMPORT_ACCEPT } from '../actions';
import type { SurfaceKind } from '../model/types';
import { IconCube, SurfaceGlyph, Beam, IconSeat } from './icons';
import { IconStructure } from './section-icons';
import { Library } from './Library';

export const KINDS: Record<'Surface' | 'Structure', [SurfaceKind, string][]> = {
  Surface: [['wall', 'Wall'], ['floor', 'Floor'], ['floor', 'Floor plan'], ['box', 'Box'], ['column', 'Column'], ['curved', 'Curved screen'], ['dome', 'Dome'], ['sphere', 'Sphere'], ['screen', 'Motorized screen']],
  Structure: [['truss-line', 'Truss line'], ['truss-corner', 'Corner block'], ['truss-square', 'Square truss'], ['truss-circle', 'Truss circle'], ['truss-tower', 'Truss tower'], ['goal-post', 'Goal post'], ['scaffold-tower', 'Layher tower']],
};

export const importModel = async () => { const fs = await pickFiles(IMPORT_ACCEPT, true); if (fs.length) app.actions.importFiles(fs); };

// The same in a list that closes once something was added: Insert in Modern, and a right-click on an empty part of the stage.
export function InsertItems({ close }: { close: () => void }) {
  const p = app.store.project.value, was = useRef(p);
  useEffect(() => { if (p !== was.current || overlay.value) close(); }, [p, overlay.value]);
  return <AddPanel />;
}

export function AddPanel() {
  const { actions } = app;
  const [open, setOpen] = useState<keyof typeof KINDS | null>(null);
  const Tile = ({ icon, name, title, onClick }: { icon: ComponentChildren; name: string; title: string; onClick?: () => void }) => {
    const list = name in KINDS, on = open === name;
    return <button class={`tile${on ? ' on' : ''}`} data-help={`Add › ${name}`} title={title} aria-expanded={list ? on : undefined} onClick={onClick ?? (() => setOpen(on ? null : name as keyof typeof KINDS))}>{icon}{name}</button>;
  };
  return <section class="panel scroll add-panel" aria-label="Add" inert={looking.value}>
    <h4>New</h4>
    <div class="tiles">
      <Tile icon={<IconCube />} name="Model" title="Import a 3D model (OBJ, GLB, DAE, FBX, SKP) or a projector table (CSV)" onClick={importModel} />
      <Tile icon={<Beam color="currentColor" />} name="Projector" title="Add a generic projector (or pick a model in the library below)" onClick={() => actions.addProjector()} />
      <Tile icon={<SurfaceGlyph />} name="Surface" title="Choose a surface to add" />
      <Tile icon={<IconStructure />} name="Structure" title="Choose a truss or scaffold to add" />
      <Tile icon={<IconSeat />} name="Seat" title="Add a seat" onClick={() => actions.addSeat()} />
    </div>
    {open && <><h4>{open}</h4><div class="new-list" role="group" aria-label={open}>
      {KINDS[open].map(([k, n]) => <button key={n} class="menu-item" data-help={n === 'Floor plan' ? 'library.plan' : open === 'Structure' ? 'library.structure' : 'library.surface'}
        onClick={() => actions.addSurface(k, n === 'Floor plan' ? { name: n } : {})}>{n}</button>)}</div></>}
    <h4>From the library</h4>
    <Library />
  </section>;
}
