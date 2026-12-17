// Layers are design options: each holds its own projectors over the same scene.
import { useState } from 'preact/hooks';
import { app } from './app-parts';
import { Menu, MenuItem } from './Menu';
import { createLayer } from '../model/project';
import { newId } from '../core/ids';

export function LayerMenu() {
  const { store, actions } = app;
  const p = store.project.value;
  const active = p.layers.find((l) => l.id === p.activeLayerId);
  const [renaming, setRenaming] = useState(false);
  const rename = (name: string) => {
    setRenaming(false);
    if (name.trim() && name !== active?.name) store.commit('Rename option', (d) => { d.layers.find((l) => l.id === d.activeLayerId)!.name = name.trim(); });
  };
  if (renaming) return <input class="field layer-rename" aria-label="Option name" value={active?.name} autoFocus onBlur={(e) => rename(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter') rename(e.currentTarget.value); if (e.key === 'Escape') setRenaming(false); }} />;
  return (
    <Menu help="option.menu" title="Design options: each keeps its own projectors" label={<span>Option: <b>{active?.name}</b></span>} align="right">
      {(close) => <>
        {p.layers.map((l) => <MenuItem key={l.id} help="option.pick" onClick={() => { actions.setLayer(l.id); close(); }}>{l.id === p.activeLayerId ? '● ' : '○ '}{l.name}</MenuItem>)}
        <hr />
        <MenuItem onClick={() => { const l = createLayer(`Option ${String.fromCharCode(65 + p.layers.length)}`); store.commit('New option', (d) => { d.layers.push(l); d.activeLayerId = l.id; }); close(); }}>New empty option</MenuItem>
        <MenuItem onClick={() => {
          const l = createLayer(`${active?.name} copy`);
          store.commit('Duplicate option', (d) => {
            const copies = d.projectors.filter((x) => x.layerId === d.activeLayerId).map((x) => ({ ...structuredClone(x), id: newId('prj'), layerId: l.id }));
            d.layers.push(l); d.projectors.push(...copies); d.activeLayerId = l.id;
          }); close();
        }}>Duplicate this option</MenuItem>
        <MenuItem onClick={() => { setRenaming(true); close(); }}>Rename…</MenuItem>
        <MenuItem disabled={p.layers.length < 2} onClick={() => {
          store.commit('Delete option', (d) => {
            d.projectors = d.projectors.filter((x) => x.layerId !== d.activeLayerId);
            d.layers = d.layers.filter((l) => l.id !== d.activeLayerId);
            d.activeLayerId = d.layers[0].id;
          }); close();
        }}>Delete this option and its projectors</MenuItem>
      </>}
    </Menu>
  );
}
