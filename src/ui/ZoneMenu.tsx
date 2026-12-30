// Zones: projects inside the project, each with its own scene (model/zones.ts). Beside the design options, top right.
import { useState } from 'preact/hooks';
import { app, reportOpen } from './app-parts';
import { looking } from '../drive/config';
import { Menu, MenuItem } from './Menu';
import { nextViewName } from '../model/project';
import { addZone, deleteZone } from '../model/zones';

export function ZoneName({ done }: { done: () => void }) {
  const { store } = app;
  const p = store.project.value, zones = p.zones ?? [];
  const active = zones.find((z) => z.id === p.activeZoneId);
  const rename = (name: string) => {
    done();
    if (name.trim() && name !== active?.name) store.commit('Rename zone', (d) => { d.zones!.find((z) => z.id === d.activeZoneId)!.name = name.trim(); });
  };
  return <input class="field layer-rename" aria-label="Zone name" value={active?.name} autoFocus onBlur={(e) => rename(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter') rename(e.currentTarget.value); if (e.key === 'Escape') done(); }} />;
}
export function ZoneItems({ close, rename }: { close: () => void; rename: () => void }) {
  const { store, actions } = app;
  const p = store.project.value, look = looking.value, zones = p.zones ?? [];
  const active = zones.find((z) => z.id === p.activeZoneId);
  const add = (from: 'empty' | 'model' | 'copy') => store.commit(from === 'copy' ? 'Duplicate zone' : 'New zone', (d) => addZone(d, from === 'copy' ? `${active?.name ?? 'Zone 1'} copy` : nextViewName(zones.length ? zones : [{ name: 'Zone 1' }], 'Zone'), from));
  return <>
    {zones.map((z) => <MenuItem key={z.id} help="zone.pick" onClick={() => { actions.setZone(z.id); close(); }}>{z === active ? '● ' : '○ '}{z.name}</MenuItem>)}
    {zones.length > 0 && <hr />}
    <MenuItem help="zone.new" disabled={look} onClick={() => { add('empty'); close(); }}>New empty zone</MenuItem>
    <MenuItem help="zone.model" disabled={look} onClick={() => { add('model'); close(); }}>New zone with the same model</MenuItem>
    <MenuItem help="zone.copy" disabled={look} onClick={() => { add('copy'); close(); }}>{active ? 'Duplicate this zone' : 'Duplicate as a new zone'}</MenuItem>
    {active && <>
      <MenuItem help="zone.rename" disabled={look} onClick={() => { rename(); close(); }}>Rename zone…</MenuItem>
      <MenuItem help="zone.delete" disabled={look || zones.length < 2} onClick={() => { store.commit('Delete zone', (d) => deleteZone(d, d.activeZoneId!)); close(); }}>Delete this zone</MenuItem>
      <hr />
      <MenuItem help="zone.reports" onClick={() => { reportOpen.value = true; close(); }}>Report for every zone…</MenuItem>
    </>}
  </>;
}
export function ZoneMenu() {
  const p = app.store.project.value, zones = p.zones ?? [];
  const active = zones.find((z) => z.id === p.activeZoneId);
  const [renaming, setRenaming] = useState(false);
  if (renaming) return <ZoneName done={() => setRenaming(false)} />;
  return (
    <Menu help="zone.menu" label={active ? <span class="zone-name">Zone: <b>{active.name}</b></span> : 'Zones'} align="right">
      {(close) => <ZoneItems close={close} rename={() => setRenaming(true)} />}
    </Menu>
  );
}
