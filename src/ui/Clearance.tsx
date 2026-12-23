// Check clearance: free space around each projector's case against the maker's minimum (model/clearance.ts).
// While on, it re-checks after every edit, draws the needed space around each case (red where something is too close)
// and lists the warnings over the view; the scene list marks the projectors with a warning.
import * as THREE from 'three';
import { effect, signal } from '@preact/signals';
import { app } from './app-parts';
import { findModel } from '../library/library';
import { caseBox, checkClearance, type ClearanceResult, type Side } from '../model/clearance';
import { HELPER_LAYER } from '../analysis/shadowmaps';
import { fmtLen } from '../core/length';
import type { Projector } from '../model/types';
import { IconClearance } from './icons';

export const clearanceOn = signal(false);
export const clearance = signal<ClearanceResult | null>(null);
export const clearanceOf = (p: Projector) => p.clearance ?? findModel(p.ref.modelId ?? null)?.clearance;
const SIDE_NAME: Record<Side, string> = { front: 'front (lens side)', back: 'back', left: 'left', right: 'right', top: 'top', bottom: 'bottom' };
const FACE: Record<Side, [number, number]> = { right: [0, 1], left: [0, -1], top: [1, 1], bottom: [1, -1], back: [2, 1], front: [2, -1] };

let group: THREE.Group | null = null;
function draw(r: ClearanceResult | null) {
  const { vp } = app;
  if (group) { vp.scene.remove(group); group.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose(); }); group = null; }
  if (r) {
    group = new THREE.Group();
    const red = new THREE.MeshBasicMaterial({ color: 0xff3030, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide });
    for (const p of app.actions.activeProjectors()) {
      const b = caseBox(p), cl = clearanceOf(p);
      if (!b || !cl || !r.checked.includes(p.id)) continue;
      const bad = new Set(r.issues.filter((i) => i.id === p.id).map((i) => i.side));
      const basis = new THREE.Matrix4().makeBasis(...b.ax.map((a) => new THREE.Vector3(...a)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3]);
      const place = (o: THREE.Object3D, c: number[]) => { o.applyMatrix4(new THREE.Matrix4().makeTranslation(c[0], c[1], c[2]).premultiply(basis).premultiply(new THREE.Matrix4().makeTranslation(...b.c))); group!.add(o); };
      // the whole needed envelope as a thin outline, the failing sides as red slabs
      const e = (s: Side) => cl[s] ?? 0, lo = [-b.h[0] - e('left'), -b.h[1] - e('bottom'), -b.h[2] - e('front')], hi = [b.h[0] + e('right'), b.h[1] + e('top'), b.h[2] + e('back')];
      const env = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2])),
        new THREE.LineBasicMaterial({ color: bad.size ? 0xff3030 : 0x6fcf97, transparent: true, opacity: 0.8 }));
      place(env, [0, 1, 2].map((i) => (hi[i] + lo[i]) / 2));
      for (const s of bad) {
        const [i, sg] = FACE[s], size = [b.h[0] * 2, b.h[1] * 2, b.h[2] * 2], c = [0, 0, 0];
        size[i] = e(s); c[i] = sg * (b.h[i] + e(s) / 2);
        place(new THREE.Mesh(new THREE.BoxGeometry(...size as [number, number, number]), red.clone()), c);
      }
    }
    group.traverse((o) => o.layers.set(HELPER_LAYER));
    vp.scene.add(group);
  }
  vp.invalidate();
}

// re-check after edits, once the scene has caught up (and again when imported models finish loading)
let started = false;
export function startClearance() {
  if (started) return; started = true;
  let frame = 0;
  effect(() => {
    void app.store.project.value;
    const on = clearanceOn.value;
    cancelAnimationFrame(frame);
    if (!on) { clearance.value = null; draw(null); return; }
    const run = () => { const r = checkClearance(app.actions.activeProjectors(), app.vp.probe, clearanceOf); clearance.value = r; draw(r); };
    frame = requestAnimationFrame(() => { run(); app.vp.sync.whenLoaded().then(() => { if (clearanceOn.value) run(); }); });
  });
}

export function ClearancePanel() {
  const r = clearance.value;
  if (!clearanceOn.value || !r) return null;
  const prj = app.actions.activeProjectors(), name = (id: string) => prj.find((x) => x.id === id)?.name ?? '?';
  return <div class="clearance-panel" role="region" aria-label="Clearance check">
    <div class="clearance-head"><strong>Clearance</strong>
      <button class="btn icon ghost" aria-label="Close clearance check" title="Close" onClick={() => { clearanceOn.value = false; }}>×</button></div>
    {r.issues.length ? <ul>
      {r.issues.map((i) => <li key={i.id + i.side}><button class="link" data-help="clearance.row" onClick={() => app.actions.select([i.id])}>
        <b class="warn-inline">⚠ {name(i.id)}</b> {SIDE_NAME[i.side]}: {fmtLen(i.free)} free, needs {fmtLen(i.need)}</button></li>)}
    </ul> : r.checked.length ? <p class="small">All {r.checked.length} projectors with data have their space.</p> : null}
    {!!r.noData.length && <p class="muted small">No clearance data: {r.noData.map(name).join(', ')}.</p>}
    <p class="muted small">Minimum space for air flow, from the makers' spec sheets; some sides are read from drawings (not verified).</p>
  </div>;
}

// In the bottom tool bar: on / off, with the number of projectors that have a warning.
export function ClearanceButton() {
  const n = new Set(clearance.value?.issues.map((i) => i.id)).size;
  return <div class="seg" role="group" aria-label="Checks">
    <button aria-label="Check clearance" class={clearanceOn.value ? 'on' : ''} aria-pressed={clearanceOn.value} title="Check the free space round every projector"
      onClick={() => { clearanceOn.value = !clearanceOn.value; }}><IconClearance size={14} /><span class="tname">Clearance</span>{n ? <span class="badge">{n}</span> : null}</button>
  </div>;
}
