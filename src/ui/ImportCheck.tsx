// After an import: pick the file's units against a person, box or car beside the model, then confirm (the references go away).
import { fmtLens } from '../core/length';
import { useEffect, useState } from 'preact/hooks';
import * as THREE from 'three';
import { app } from './app-parts';
import { importCheck } from '../actions';
import { sizeToUp } from '../core/axes';
import type { Units, Vec3 } from '../model/types';

const UNITS: [Units, string][] = [['mm', 'mm'], ['cm', 'cm'], ['m', 'm'], ['in', 'inch'], ['ft', 'ft']];
const REFS = [['person', 'Person'], ['cube', 'Box'], ['car', 'Car'], ['all', 'All']] as const;

export function ImportCheck() {
  const c = importCheck.value;
  const { store, vp } = app;
  const units = store.project.value.surfaces.find((s) => s.model?.assetId === c?.assetId)?.model?.units;
  const [size, setSize] = useState('');
  useEffect(() => {
    if (!c) return;
    let live = true;
    vp.sync.whenLoaded().then(() => requestAnimationFrame(() => {
      const b = new THREE.Box3();
      for (const id of c.ids) { const o = vp.sync.objectFor(id); if (o) b.expandByObject(o); }
      if (live) setSize(b.isEmpty() ? '' : fmtLens(sizeToUp(b.getSize(new THREE.Vector3()).toArray() as Vec3)));
      vp.frame(c.ids);
    }));
    return () => { live = false; };
  }, [c, units]);
  if (!c || !units) return null;
  const setUnits = (u: Units) => store.commit('Change units', (d) => { for (const x of d.surfaces) if (x.model?.assetId === c.assetId) x.model.units = u; });
  const done = () => { vp.scaleRef.value = 'off'; importCheck.value = null; };
  const ref = vp.scaleRef.value;
  return (
    <div class="import-check" role="dialog" aria-label="Check the model's size">
      <h3>Check the size of {c.fileName}</h3>
      <p class="muted small">Pick the file's units until the model looks right next to the reference.</p>
      <div class="f"><span>Units</span>
        <div class="seg" role="radiogroup" aria-label="Import units">
          {UNITS.map(([u, n]) => <button key={u} role="radio" aria-checked={units === u} class={units === u ? 'on' : ''} onClick={() => setUnits(u)}>{n}</button>)}
        </div></div>
      <div class="f"><span>Compare with</span>
        <div class="seg" role="radiogroup" aria-label="Compare with">
          {REFS.map(([k, n]) => <button key={k} role="radio" aria-checked={ref === k} class={ref === k ? 'on' : ''} onClick={() => { vp.scaleRef.value = k; }}>{n}</button>)}
        </div></div>
      <div class="f"><span>W × D × H</span><strong>{size || '…'}</strong></div>
      <div class="actions"><button class="btn primary" onClick={done}>Confirm size</button></div>
    </div>
  );
}
