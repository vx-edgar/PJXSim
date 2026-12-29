// Views and analysis modes, over the top of the 3D view.
import { useState } from 'preact/hooks';
import { viewers } from '../model/people';
import { app } from './app-parts';
import { IconCamera, IconCube, IconEye, IconGrid, IconPencil, IconPicture, IconRefresh } from './icons';
import { IconLens, IconLight, IconOverlap } from './section-icons';
import { defaults, toggleBeams, toggleProxy, toggleRuler, toggleSimplify } from '../store/defaults';
import { lastView, structureWire } from '../core/view-prefs';
import { Menu, MenuItem } from './Menu';
import { Fold, useRows } from './Fold';
import { LayoutMenu } from './Panes';
import type { AnalysisMode, SavedView } from '../model/types';
import { resolveScene } from '../model/scene';
import { nextViewName } from '../model/project';
import { SCALE_REFS } from '../scene/scale-reference';

const VIEWS = [['persp', 'Perspective'], ['top', 'Top'], ['front', 'Front'], ['side', 'Side']] as const;
const MODES: [AnalysisMode, string, string][] = [
  ['coverage', 'Coverage', 'Where each projector lands, with shadows'],
  ['overlap', 'Overlap', 'How many projectors hit each spot'],
  ['pixels', 'Pixels', 'Size, density, stretch, sharpness and acuity of the pixels'],
  ['brightness', 'Brightness', 'Estimated light on the surface'],
  ['cameras', 'Cameras', 'What the calibration cameras see'],
];
const MODE_ICONS: Partial<Record<AnalysisMode, typeof IconLens>> = { coverage: IconLens, overlap: IconOverlap, pixels: IconGrid, brightness: IconLight, cameras: IconCamera };
const shown = (m: AnalysisMode) => (m === 'acuity' ? 'pixels' : m); // Acuity is one of the maps under Pixels, picked in the legend

// The name of a saved view while it is typed: Enter or a click outside keeps it, Escape or an empty name does not.
export function ViewName({ sv, done }: { sv: SavedView; done: () => void }) {
  const rename = (name: string) => { app.actions.renameView(sv.id, name); done(); };
  return <input class="field" aria-label="View name" value={sv.name} ref={(el) => { if (el && document.activeElement !== el) { el.focus(); el.select(); } }}
    onBlur={(e) => rename(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter') rename(e.currentTarget.value); if (e.key === 'Escape') { e.stopPropagation(); e.currentTarget.value = sv.name; done(); /* closing blurs, which saves */ } }} />;
}

// One saved view: click its name to go there, or update, rename or delete it.
function SavedViewRow({ sv, close }: { sv: SavedView; close: () => void }) {
  const { actions } = app;
  const [renaming, setRenaming] = useState(false);
  if (renaming) return <div class="menu-row"><ViewName sv={sv} done={() => setRenaming(false)} /></div>;
  const star = app.store.project.value.defaultViewId === sv.id;
  const last = lastView.value === sv.id;
  return <div class={`menu-row${last ? ' last' : ''}`} aria-current={last}>
    <button class={`btn icon ghost star${star ? ' on' : ''}`} data-help="view.default" aria-label={`Default view ${sv.name}`} aria-pressed={star} onClick={() => actions.setDefaultView(sv.id)}>{star ? '★' : '☆'}</button>
    <MenuItem help="view.go" onClick={() => { actions.goToView(sv.id); close(); }}>{sv.name} <span class="muted small">{sv.kind === 'persp' ? '3D' : sv.kind} · {MODES.find((m) => m[0] === shown(sv.mode))?.[1]}</span></MenuItem>
    <button class="btn icon ghost" data-help="view.update" aria-label={`Update view ${sv.name}`} onClick={() => { actions.updateView(sv.id); close(); }}><IconRefresh /></button>
    <button class="btn icon ghost" data-help="view.rename" aria-label={`Rename view ${sv.name}`} onClick={() => setRenaming(true)}><IconPencil /></button>
    <button class="btn icon ghost" data-help="view.png" aria-label={`Export view ${sv.name} as PNG`} onClick={() => { close(); actions.exportView(sv.id); }}><IconPicture /></button>
    <button class="btn icon ghost" data-help="view.delete" aria-label={`Delete view ${sv.name}`} title="Delete" onClick={() => actions.deleteView(sv.id)}>×</button>
  </div>;
}

export function ViewBar() {
  const { store, vp } = app;
  const p = store.project.value, v = vp.view.value, mode = shown(p.settings.mode);
  const prj = app.actions.activeProjectors(), cams = resolveScene(p).cameras;
  const setMode = (k: AnalysisMode) => k !== mode && store.commit('Analysis mode', (d) => { d.settings.mode = k; }, { merge: 'mode' });
  const one = vp.layout.value === 'one'; // split view: Beams, X-ray and Boxy are under each view (Panes.tsx)
  const lensOn = typeof v === 'object' && 'lens' in v, ModeIcon = MODE_ICONS[mode]!, now = [<ModeIcon size={14} />, MODES.find((m) => m[0] === mode)![1]] as const;
  return (
    <div class="viewbar" ref={useRows()}>
      <Fold name="Camera" icon={<IconCube />} now={typeof v === 'object' ? lensOn ? 'Lens' : 'Seat' : v === 'persp' ? '3D' : v === 'iso' ? 'ISO' : v[0].toUpperCase() + v.slice(1)} on>
        <LayoutMenu />
        {VIEWS.map(([k, n]) => <button key={k} class={`${v === k ? 'on' : ''} view-${k}`} aria-label={n} aria-pressed={v === k} onClick={() => vp.setView(k)}>{k === 'persp' ? <><IconCube size={14} />3D</> : n}</button>)}
        <Menu help="view.lens" name={lensOn ? undefined : 'Through lens'} label={lensOn ? `Lens: ${[...prj, ...cams].find((x) => x.id === (v as { lens: string }).lens)?.name}` : 'Lens'}>
          {(close) => prj.length + cams.length ? [...prj, ...cams].map((x) => <MenuItem key={x.id} help="view.lens.pick" onClick={() => { vp.setView({ lens: x.id }); close(); }}>{x.name}</MenuItem>) : <p class="menu-empty">No projectors or cameras yet</p>}
        </Menu>
        <Menu name="From seat" label="Seat">
          {(close) => viewers(p).length ? viewers(p).map((s) => <MenuItem key={s.id} help="view.seat.pick" onClick={() => { vp.setView({ seat: s.id }); close(); }}>{s.name}</MenuItem>) : <p class="menu-empty">Add a seat, or a person from the Add tab</p>}
        </Menu>
        <Menu name="Saved views" label="Views">
          {(close) => <>
            {p.views.map((sv) => <SavedViewRow key={sv.id} sv={sv} close={close} />)}
            {!p.views.length && <p class="menu-empty">Save camera views here; the report lays them out.</p>}
            <hr />
            <form class="menu-form" onSubmit={(e) => { e.preventDefault(); const f = e.currentTarget.elements.namedItem('vname') as HTMLInputElement; app.actions.saveView(f.value); f.value = ''; close(); }}>
              <input class="field" name="vname" placeholder={nextViewName(p.views)} aria-label="New view name" />
              <button class="btn small" type="submit">Save current view</button>
            </form>
          </>}
        </Menu>
      </Fold>
      <Fold name="Show" icon={<IconEye />}>
        <button aria-label="Grid" class={vp.showGrid.value ? 'on' : ''} aria-pressed={vp.showGrid.value} title="Show or hide the floor grid" onClick={() => { vp.showGrid.value = !vp.showGrid.value; }}>Grid</button>
        <button aria-label="Ruler" class={defaults.value.ruler ? 'on' : ''} aria-pressed={defaults.value.ruler} onClick={toggleRuler}>Ruler</button>
        {one && <button aria-label="Beams" class={defaults.value.beams ? 'on' : ''} aria-pressed={defaults.value.beams} title="Beams of all projectors on / off; a selected projector always shows its beam" onClick={toggleBeams}>Beams</button>}
        <Menu help="view.scale" name={`Scale: ${SCALE_REFS.find(([k]) => k === vp.scaleRef.value)![1].split(' ')[0]}`} label="Scale">
          {(close) => <>
            {SCALE_REFS.map(([k, n]) => <MenuItem key={k} onClick={() => { vp.scaleRef.value = k; close(); }}>{vp.scaleRef.value === k ? '✓ ' : ''}{n}</MenuItem>)}
            <p class="menu-empty">Stands beside the selected model to check its size.</p>
          </>}
        </Menu>
        {one && <button aria-label="X-ray" class={structureWire.value ? 'on' : ''} aria-pressed={structureWire.value} onClick={() => { structureWire.value = !structureWire.value; }}>X-ray</button>}
        {one && <button aria-label="Boxy" class={defaults.value.proxy ? 'on' : ''} aria-pressed={defaults.value.proxy} onClick={toggleProxy}>Boxy</button>}
        <button aria-label="Simplify" class={defaults.value.simplify ? 'on' : ''} aria-pressed={defaults.value.simplify} onClick={toggleSimplify}>Simplify</button>
      </Fold>
      {document.documentElement.classList.contains('touch') ? <div class="seg"><Menu help="view.analysis" name="Analysis" label={now[1]} align="right">
        {(close) => MODES.map(([k, n]) => <MenuItem key={k} help={n} onClick={() => { setMode(k); close(); }}>{mode === k ? '✓ ' : ''}{n}</MenuItem>)}
      </Menu></div> : <Fold name="Analysis" role="radiogroup" icon={now[0]} now={now[1]} on>
        {MODES.map(([k, n, t]) => { const I = MODE_ICONS[k]!; return <button key={k} role="radio" title={t} aria-checked={mode === k} class={mode === k ? 'on' : ''} onClick={() => setMode(k)}><I size={14} />{n}</button>; })}
      </Fold>}
    </div>
  );
}
