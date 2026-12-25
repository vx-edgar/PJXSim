// Layers are design options: each holds a scene of its own (model/options.ts).
import { useState } from 'preact/hooks';
import { app } from './app-parts';
import { looking } from '../drive/config';
import { Menu, MenuItem } from './Menu';
import { createLayer } from '../model/project';
import { addOption, deleteOption } from '../model/options';

export function LayerMenu() {
  const { store, actions } = app;
  const p = store.project.value, look = looking.value;
  const active = p.layers.find((l) => l.id === p.activeLayerId);
  const [renaming, setRenaming] = useState(false);
  const rename = (name: string) => {
    setRenaming(false);
    if (name.trim() && name !== active?.name) store.commit('Rename option', (d) => { d.layers.find((l) => l.id === d.activeLayerId)!.name = name.trim(); });
  };
  if (renaming) return <input class="field layer-rename" aria-label="Option name" value={active?.name} autoFocus onBlur={(e) => rename(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter') rename(e.currentTarget.value); if (e.key === 'Escape') setRenaming(false); }} />;
  return (
    <Menu help="option.menu" title="Design options: each has its own scene" label={<span>Option: <b>{active?.name}</b></span>} align="right">
      {(close) => <>
        {p.layers.map((l) => <MenuItem key={l.id} help="option.pick" onClick={() => { actions.setLayer(l.id); close(); }}>{l.id === p.activeLayerId ? '● ' : '○ '}{l.name}</MenuItem>)}
        <hr />
        <MenuItem disabled={look} onClick={() => { store.commit('New option', (d) => addOption(d, createLayer(`Option ${String.fromCharCode(65 + d.layers.length)}`))); close(); }}>New empty option</MenuItem>
        <MenuItem disabled={look} onClick={() => { store.commit('Duplicate option', (d) => addOption(d, createLayer(`${active?.name} copy`), d)); close(); }}>Duplicate this option</MenuItem>
        <MenuItem disabled={look} onClick={() => { setRenaming(true); close(); }}>Rename…</MenuItem>
        <MenuItem disabled={look || p.layers.length < 2} onClick={() => { store.commit('Delete option', (d) => deleteOption(d, d.activeLayerId)); close(); }}>Delete this option</MenuItem>
      </>}
    </Menu>
  );
}
