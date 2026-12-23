// Split view: the frame round each pane and its own view list (like the view label in a CAD viewport). scene/viewport.ts draws the panes.
import { viewers } from '../model/people';
import { app } from './app-parts';
import type { ViewKind } from '../scene/viewport';
import { Menu, MenuItem } from './Menu';
import { IconLayoutFour, IconLayoutOne, IconLayoutStack, IconLayoutTwo } from './icons';

const FLAT: [string, string][] = [['persp', 'Perspective'], ['iso', 'Isometric'], ['top', 'Top'], ['bottom', 'Bottom'], ['front', 'Front'], ['back', 'Back'], ['side', 'Right'], ['left', 'Left']];
const keyOf = (v: ViewKind) => (typeof v === 'string' ? v : 'lens' in v ? `lens:${v.lens}` : `seat:${v.seat}`);
const viewOf = (k: string): ViewKind => (k.startsWith('lens:') ? { lens: k.slice(5) } : k.startsWith('seat:') ? { seat: k.slice(5) } : k as ViewKind);

export function Panes() {
  const { vp, store } = app;
  if (vp.layout.value === 'one') return null;
  const seats = viewers(store.project.value), prj = app.actions.activeProjectors();
  return <>{vp.paneRects().map((r) => (
    <div key={r.i} class={`pane${vp.activePane.value === r.i ? ' on' : ''}`} style={{ left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` }}>
      <select class="field" data-help="view.pane" aria-label={`View in pane ${vp.paneRects().findIndex((x) => x.i === r.i) + 1}`} value={keyOf(vp.paneViews.value[r.i])}
        onChange={(e) => { vp.setPaneView(r.i, viewOf(e.currentTarget.value)); e.currentTarget.blur(); }}>
        {FLAT.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
        {prj.length > 0 && <optgroup label="Through lens">{prj.map((x) => <option key={x.id} value={`lens:${x.id}`}>{x.name}</option>)}</optgroup>}
        {seats.length > 0 && <optgroup label="From a seat or person">{seats.map((x) => <option key={x.id} value={`seat:${x.id}`}>{x.name}</option>)}</optgroup>}
      </select>
    </div>))}</>;
}

const LAYOUTS = [['one', 'One view', IconLayoutOne], ['two', 'Two, side by side', IconLayoutTwo], ['stack', 'Two, one above the other', IconLayoutStack], ['four', 'Four views', IconLayoutFour]] as const;
export function LayoutMenu() {
  const { vp } = app, now = LAYOUTS.find(([k]) => k === vp.layout.value)!, Icon = now[2];
  return <Menu help="view.layout" name={`Layout: ${now[1]}`} label={<Icon size={14} />}>
    {(close) => LAYOUTS.map(([k, n, I]) => <MenuItem key={k} help="view.layout" onClick={() => { vp.setLayout(k); close(); }}><I size={14} /> {n}{k === vp.layout.value ? ' ✓' : ''}</MenuItem>)}
  </Menu>;
}
