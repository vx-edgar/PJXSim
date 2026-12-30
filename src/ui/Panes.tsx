// Split view: the frame round each pane and its own view list (like the view label in a CAD viewport). scene/viewport.ts draws the panes.
import { viewers } from '../model/people';
import { app } from './app-parts';
import { resolveScene } from '../model/scene';
import { cameraAspect } from '../model/camera';
import { aspect } from '../model/projector';
import type { ViewKind } from '../scene/viewport';
import { Menu, MenuItem } from './Menu';
import { IconLayoutFour, IconLayoutOne, IconLayoutStack, IconLayoutTwo } from './icons';

const FLAT: [string, string][] = [['persp', 'Perspective'], ['iso', 'Isometric'], ['top', 'Top'], ['bottom', 'Bottom'], ['front', 'Front'], ['back', 'Back'], ['side', 'Right'], ['left', 'Left']];
const keyOf = (v: ViewKind) => (typeof v === 'string' ? v : 'lens' in v ? `lens:${v.lens}` : `seat:${v.seat}`);
const viewOf = (k: string): ViewKind => (k.startsWith('lens:') ? { lens: k.slice(5) } : k.startsWith('seat:') ? { seat: k.slice(5) } : k as ViewKind);

export function Panes() {
  const { vp, store } = app;
  if (vp.layout.value === 'one') return null;
  const seats = viewers(store.project.value), prj = app.actions.activeProjectors(), cams = resolveScene(store.project.value).cameras;
  return <>{vp.paneRects().map((r) => (
    <div key={r.i} class={`pane${vp.activePane.value === r.i ? ' on' : ''}`} style={{ left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` }}>
      <select class="field" data-help="view.pane" aria-label={`View in pane ${vp.paneRects().findIndex((x) => x.i === r.i) + 1}`} value={keyOf(vp.paneViews.value[r.i])}
        onChange={(e) => { vp.setPaneView(r.i, viewOf(e.currentTarget.value)); e.currentTarget.blur(); }}>
        {FLAT.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
        {prj.length > 0 && <optgroup label="Through lens">{prj.map((x) => <option key={x.id} value={`lens:${x.id}`}>{x.name}</option>)}</optgroup>}
        {cams.length > 0 && <optgroup label="Through camera">{cams.map((x) => <option key={x.id} value={`lens:${x.id}`}>{x.name}</option>)}</optgroup>}
        {seats.length > 0 && <optgroup label="From a seat or person">{seats.map((x) => <option key={x.id} value={`seat:${x.id}`}>{x.name}</option>)}</optgroup>}
      </select>
      <div class="pane-look seg quiet" role="group" aria-label={`Look of view ${vp.paneRects().findIndex((x) => x.i === r.i) + 1}`}>
        {([['wire', 'X-ray'], ['beams', 'Beams'], ['proxy', 'Boxy']] as const).map(([k, n]) => { const on = vp.paneLooks.value[r.i][k];
          return <button key={k} data-help={n} aria-label={n} aria-pressed={on} class={on ? 'on' : ''} onClick={() => vp.setPaneLook(r.i, { [k]: !on })}>{n}</button>; })}
      </div>
    </div>))}</>;
}

// Looking through a projector or calibration camera: its picture keeps its own shape, so its edge is drawn and what lies outside is dimmed.
export function LensFrame() {
  const { vp, store } = app, { projectors, cameras } = resolveScene(store.project.value);
  return <>{vp.paneRects().map((r) => {
    const v = vp.paneViews.value[r.i], id = typeof v === 'object' && 'lens' in v ? v.lens : null;
    const p = projectors.find((x) => x.id === id), c = cameras.find((x) => x.id === id), x = p ?? c;
    if (!x) return null;
    const a = p ? aspect(p) : cameraAspect(c!), w = Math.min(r.w, r.h * a), h = w / a;
    return <div key={r.i} class="cam-view" style={{ left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` }}>
      <div class="cam-frame" style={{ width: `${w}px`, height: `${h}px`, borderColor: x.color }}><span>{x.name} · {p ? `${p.resX} × ${p.resY}` : `${c!.model} · ${c!.fovH.toFixed(1)}° × ${c!.fovV.toFixed(1)}°`}</span></div></div>;
  })}</>;
}

const LAYOUTS = [['one', 'One view', IconLayoutOne], ['two', 'Two, side by side', IconLayoutTwo], ['stack', 'Two, one above the other', IconLayoutStack], ['four', 'Four views', IconLayoutFour]] as const;
export const LayoutItems = ({ close }: { close: () => void }) => { const { vp } = app;
  return <>{LAYOUTS.map(([k, n, I]) => <MenuItem key={k} help="view.layout" onClick={() => { vp.setLayout(k); close(); }}><I size={14} /> {n}{k === vp.layout.value ? ' ✓' : ''}</MenuItem>)}</>; };
export function LayoutMenu() {
  const { vp } = app, now = LAYOUTS.find(([k]) => k === vp.layout.value)!, Icon = now[2];
  return <Menu help="view.layout" name={`Layout: ${now[1]}`} label={<Icon size={14} />}>
    {(close) => <LayoutItems close={close} />}
  </Menu>;
}
