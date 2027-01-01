import { viewers } from '../model/people';
import { ClearanceButton } from './Clearance';
import { parseAngle } from '../scene/arcs';
import { fmtLen, fmtLens, lengthUnit, lenFactor, lenLabel, lenDigits, parseLen } from '../core/length';
import { DuplicateButtons } from './Inspector';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { InsertItems } from './AddPanel';
// Things that float over the 3D view: hover readout, right-click menu, toasts, tool bar.
import { app, listSide, openWarp, shut } from './app-parts';
import { hintOf } from '../core/keys';
import { transformLive, typeBox } from '../scene/interact';
import { hover, contextMenu, tool, selectMany, marquee, measuring, measureStart, measureSnap, measureSnapKind, measureLevel, measureLive, angleLive, clicks, gizmoSpace, type Tool } from '../scene/interact';
import { SelectFilter } from './SelectFilter';
import { ActiveLayer } from './Outliner';
import { useRows } from './rows';
import { Menu } from './Menu';
import { copied, toast, toasts } from '../actions';
import { canOpen, componentName, componentOf, findPosed, groupAround, resolveScene } from '../model/scene';
import { defaults, toggleBeamInfo } from '../store/defaults';
import { soloed } from '../model/project';
import { beamInfo, shadowsOn, solo } from '../core/view-prefs';
import { toUp, axisFromUp } from '../core/axes';
import { cameraPixelAt } from '../model/camera';
import { readoutLines } from '../sprinkles/host';
import { towards, blendWeight, luxAt, nitsFromLux, seenGain, pixelShapeAt, pixelSizeAt, acuityOf, STRETCH_OK, STRETCH_MAX, contrastRatio, contrastWord } from '../model/photometry';
import { AutoDimItems } from './AutoDimItems';
import { looking } from '../drive/config';
import { IconMove, IconRotate, IconScale, IconPointer, IconRuler, IconAutoDim, IconTape, IconAngle, IconArc, IconMagnet, IconAnchor, IconBlend, IconShadow, IconInfo } from './icons';
import { basis } from '../model/projector';
import { dot, sub } from '../core/vec';
import { blurOf, sharpnessAt } from '../model/focus';
import { gainOf } from '../library/data/screens';
import { shineOf } from '../library/data/shine';
import type { Project, SceneNode, SurfaceKind, Vec3 } from '../model/types';

export function Readout() {
  const h = hover.value;
  if (!h || contextMenu.value || transformLive.value || ['tape', 'angle'].includes(typeBox.value?.kind ?? '')) return null;
  if (app.store.project.value.settings.mode === 'cameras') return <CameraReadout h={h} />;
  const p = app.store.project.value, s = p.settings, nits = s.brightnessUnit === 'nits';
  const on = resolveScene(p).surfaces.find((x) => x.id === h.surfaceId);
  const dark = !!on?.noLight, gain = on ? gainOf(on) : 1, at = app.vp.view.value;
  const shine = on && typeof at === 'object' && 'seat' in at ? shineOf(on) : null, from = app.vp.camera.position.toArray() as Vec3; // from a seat a shiny surface has its own gain for each projector
  const rows = app.actions.litProjectors().map((x) => {
    const n = on?.rear ? towards(x, h.point, h.normal) : h.normal, lux = luxAt(x, h.point, n, s.efficiency);
    return lux > 0 ? { x, lux, gain: shine ? seenGain(shine, x.position, h.point, h.normal, from, on!.rear) : gain, w: blendWeight(x, h.point), pix: pixelSizeAt(x, h.point, n), shape: pixelShapeAt(x, h.point, n), sharp: sharpnessAt(x, h.point), blur: x.lens ? blurOf(x.lens, dot(sub(h.point, x.position), basis(x).forward)) : 0 } : null;
  }).filter(Boolean) as { x: { id: string; name: string; color: string }; lux: number; gain: number; w: number; pix: number | null; shape: ReturnType<typeof pixelShapeAt>; sharp: number | null; blur: number }[];
  if (s.blend) { const W = rows.reduce((a, r) => a + r.w, 0); for (const r of rows) r.lux *= r.w / W; } // each image's share after the blend
  const best = s.mode === 'pixels' || s.mode === 'acuity' ? rows.reduce<typeof rows[number] | null>((a, r) => (r.pix && r.pix < (a?.pix ?? Infinity) ? r : a), null) : null; // the finest pixel here, as the map shows it
  const eye = best && app.vp.eye(), seat = p.seats.find((x) => x.id === s.acuitySeatId) ?? p.seats[0], arcmin = eye ? acuityOf(best!.pix!, h.point, eye) : 0;
  const sharpMap = s.mode === 'pixels' && s.pixelUnit === 'sharp', all = rows.reduce((a, r) => a + r.lux, 0), known = rows.every((r) => r.sharp !== null);
  const seen = rows.reduce((a, r) => a + r.lux * r.gain, 0);
  return (
    <div class="readout" style={{ left: `${h.x + 16}px`, top: `${h.y + 16}px` }} aria-hidden="true">
      <div class="muted small">{fmtLens(toUp(h.point), ', ')}</div>
      {dark ? <div class="muted">Set to take no light</div> : rows.length === 0 ? <div class="muted">No projector reaches here</div> : rows.map((r) => (
        <div key={r.x.id} class="readout-row"><i style={{ background: r.x.color }} />{r.x.name}
          <span>{(nits ? nitsFromLux(r.lux, r.gain) : r.lux).toFixed(0)} {nits ? 'nits' : 'lx'}</span><span>{r.pix?.toFixed(1)} mm</span></div>
      ))}
      {!dark && rows.length > 1 && <div class="readout-row total">Together<span>{(nits ? nitsFromLux(seen) : all).toFixed(0)} {nits ? 'nits' : 'lx'}</span><span /></div>}
      {!dark && sharpMap && rows.map((r) => <div key={`${r.x.id}:sharp`} class="readout-row total">{rows.length > 1 ? `Sharpness, ${r.x.name}` : 'Sharpness'}<span>{r.sharp === null ? '–' : `${(100 * r.sharp).toFixed(0)} %`}</span>
        <span>{r.sharp === null ? 'no lens figures' : `blur ${r.blur.toFixed(1)} px, ${(r.blur * (r.pix ?? 0)).toFixed(1)} mm`}</span></div>)}
      {!dark && sharpMap && rows.length > 1 && known && <div class="readout-row total">Sharpness together<span>{((100 * rows.reduce((a, r) => a + r.sharp! * r.lux, 0)) / all).toFixed(0)} %</span><span /></div>}
      {!dark && !sharpMap && best?.shape && <>
        <div class="readout-row total">Pixel, long × short side<span>{best.shape.long.toFixed(1)} × {best.shape.short.toFixed(1)}</span><span>mm</span></div>
        <div class="readout-row total">Stretch<span>{best.shape.stretch.toFixed(2)}</span><span>{best.shape.stretch <= STRETCH_OK ? 'fine' : best.shape.stretch <= STRETCH_MAX ? 'stretched' : 'too stretched'}</span></div>
        <div class="readout-row total">Density<span>{Math.round(1000 / best.pix!)}</span><span>px/m</span></div>
        {eye && <div class="readout-row total">Acuity from {seat?.name ?? 'this view'}<span>{arcmin.toFixed(1)}′</span><span>{arcmin < 1 ? 'not visible' : arcmin < 2 ? 'just visible' : 'visible'}</span></div>}
      </>}
      {!dark && !s.ambient && rows.length > 0 && <div class="readout-row total">Contrast<span>dark room</span><span>set an ambient light in Brightness</span></div>}
      {!dark && !!s.ambient && rows.length > 0 && (() => { const c = contrastRatio(rows.reduce((a, r) => a + r.lux, 0), s.ambient); return (
        <div class="readout-row total">Contrast in {s.ambient} lx ambient<span>{c.toFixed(1)}:1</span><span>{contrastWord(c)}</span></div>); })()}
      {readoutLines.value.map((l) => { let v: string; try { v = l.compute({ point: h.point, normal: h.normal }, app.actions.litProjectors()); } catch { v = '–'; } return <div key={l.id} class="readout-row"><i style={{ background: "transparent" }} />{l.label}<span>{v}</span><span /></div>; })}
      {!dark && rows.length > 0 && (shine || gain !== 1) && <div class="readout-row total">{shine ? 'Gain from this seat' : 'Gain'}<span>{shine ? (seen / all).toFixed(2) : gain}</span><span>{nits ? 'in the nits' : 'not in the lux'}</span></div>}
      <div class="est">{sharpMap ? 'Brightness and sharpness are estimates' : 'Brightness is an estimate'}</div>
    </div>
  );
}

// Cameras mode: which cameras have this spot in their picture, and the size of one camera pixel there.
function CameraReadout({ h }: { h: NonNullable<typeof hover.value> }) {
  const rows = resolveScene(app.store.project.value).cameras.map((c) => ({ c, mm: cameraPixelAt(c, h.point, h.normal) })).filter((r) => r.mm !== null);
  return <div class="readout" style={{ left: `${h.x + 16}px`, top: `${h.y + 16}px` }} aria-hidden="true">
    <div class="muted small">{fmtLens(toUp(h.point), ', ')}</div>
    {rows.length ? rows.map(({ c, mm }) => <div key={c.id} class="readout-row"><i style={{ background: c.color }} />{c.name}<span>{mm!.toFixed(1)} mm</span><span /></div>) : <div class="muted">Outside every camera's picture</div>}
    {rows.length > 0 && <div class="est">Size of one camera pixel here</div>}
  </div>;
}

// Solo, beside a projector's name: only this one shines until it is pressed again.
export function SoloButton({ id, after }: { id: string; after: () => void }) {
  const on = soloed(app.store.project.value, solo.value)?.id === id;
  return <button class={`btn small solo-btn${on ? ' on' : ''}`} role="menuitemcheckbox" aria-checked={on} aria-label="Solo" onClick={() => { solo.value = on ? null : id; after(); }}>SOLO</button>;
}
// Info, beside Solo: the values on the beam of a selected projector on / off, for every projector.
const InfoButton = ({ after }: { after: () => void }) =>
  <button class={`btn small info-btn${beamInfo.value ? ' on' : ''}`} role="menuitemcheckbox" aria-checked={beamInfo.value} aria-label="Info" onClick={() => { toggleBeamInfo(); after(); }}><IconInfo size={18} /></button>;
export function SoloBanner() {
  const x = soloed(app.store.project.value, solo.value);
  return x ? <div class="comp-banner solo-banner" role="status"><span>Solo: only <b>{x.name}</b> is shining</span><button class="btn small" onClick={() => { solo.value = null; }}>Turn off solo</button></div> : null;
}

export const anyLocked = (p: Project) => [...p.surfaces, ...p.projectors, ...p.seats, ...p.cameras, ...p.measurements, ...p.nodes, ...p.effectors, ...p.instances].some((x) => x.locked);

// Insert where the mouse is. It grows as its lists open, and stays inside the window.
function InsertHere({ at, children }: { at: { x: number; y: number }; children: ComponentChildren }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!, place = () => { el.style.left = `${Math.max(8, Math.min(at.x, innerWidth - el.offsetWidth - 8))}px`; el.style.top = `${Math.max(8, Math.min(at.y, innerHeight - el.offsetHeight - 8))}px`; };
    place(); const see = new ResizeObserver(place); see.observe(el); return () => see.disconnect();
  }, [at]);
  return <div class="menu-list context insert" role="group" aria-label="Insert" ref={ref} onPointerDown={(e) => e.stopPropagation()}>{children}</div>;
}

export function ContextMenu() {
  const m = contextMenu.value;
  useEffect(() => {
    if (!m) return;
    const off = () => { contextMenu.value = null; };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') off(); }; // also while typing in the search of Insert
    window.addEventListener('pointerdown', off); window.addEventListener('keydown', esc);
    return () => { window.removeEventListener('pointerdown', off); window.removeEventListener('keydown', esc); };
  }, [m]);
  if (!m) return null;
  const { actions, store, refreshHandles } = app;
  const sel = store.selection.value;
  const canAim = sel.some((id) => [...store.project.value.projectors, ...store.project.value.cameras].some((p) => p.id === id));
  const viewer = sel.length === 1 ? viewers(store.project.value).find((s) => s.id === sel[0]) : undefined;
  const cam = sel.length === 1 ? store.project.value.cameras.find((x) => x.id === sel[0]) : undefined;
  const prj = sel.length === 1 ? store.project.value.projectors.find((x) => x.id === sel[0]) : undefined;
  const alone = soloed(store.project.value, m.projectorId); // the projector that was clicked
  const inside = sel.length === 1 && canOpen(store.project.value, sel[0]) ? sel[0] : null; // a group or component copy, to go into
  const locked = !!findPosed(store.project.value, m.targetId && sel.includes(m.targetId) ? m.targetId : sel[0])?.locked; // the item that was clicked decides for the whole selection
  const close = () => { contextMenu.value = null; };
  const item = (label: string, fn: () => void, hint?: string, disabled = false) => (
    <button class="menu-item" role="menuitem" disabled={disabled} onClick={() => { close(); fn(); refreshHandles(); }}>{label}{hint && <kbd>{hint}</kbd>}</button>
  );
  if (m.insert) { const p = store.project.value; return <InsertHere at={m}><InsertItems close={close} /><hr />
    {copied.value && item('Paste', actions.paste, hintOf('paste'))}{item('Lock all', () => actions.setLocked(true, []))}{anyLocked(p) && item('Unlock all', () => actions.setLocked(false, []))}</InsertHere>; }
  const addHere = (kind: SurfaceKind) => { actions.addSurface(kind); if (m.point) store.commit('Move', (d) => { const s = d.surfaces.at(-1)!; s.position = [m.point![0], 0, m.point![2]]; }, { merge: 'place' }); };
  return (
    <div class="menu-list context" role="menu" style={{ left: `${m.x}px`, top: `${m.y}px` }} ref={(el) => { if (!el) return; el.style.top = `${Math.max(8, Math.min(m.y, innerHeight - el.offsetHeight - 8))}px`; el.style.left = `${Math.max(8, Math.min(m.x, innerWidth - el.offsetWidth - 8))}px`; }} onPointerDown={(e) => e.stopPropagation()}>
      {sel.length > 0 && !(m.list && !m.targetId) && <>
        {alone && <><div class="menu-head"><b>{alone.name}</b><InfoButton after={close} /><SoloButton id={alone.id} after={close} /></div><hr /></>}
        {viewer && item(`View from ${'eyeHeight' in viewer ? 'seat' : 'person'}`, () => app.vp.setView({ seat: viewer.id }))}
        {prj && item('View from projector', () => app.vp.setView({ lens: prj.id }))}
        {prj && item('Warp preview…', () => openWarp(prj.id))}
        {cam && item('View from camera', () => app.vp.setView({ lens: cam.id }))}
        {m.planId && item('Edit picture…', () => void actions.planPicture(m.planId!))}
        {item('Frame', actions.frameSelection, hintOf('frame'))}
        {item('Copy', actions.copySelection, hintOf('copy'))}
        {item('Cut', actions.cutSelection, hintOf('cut'))}
        {item('Duplicate', () => actions.duplicateSelection(), hintOf('duplicate'))}
        <div class="menu-row"><span class="muted small">1 m</span><DuplicateButtons after={() => { close(); refreshHandles(); }} /></div>
        {inside && item(`Edit ${componentOf(store.project.value, inside) ? 'component' : 'group'}`, () => actions.openComponent(inside), '↵')}
        {item('Group', () => actions.addNode('group'), hintOf('group'))}
        {inside && item('Ungroup', actions.ungroup, hintOf('ungroup'))}
        {item('Switch on / off', () => actions.toggleEnabled(), hintOf('enabled'))}
        {item(locked ? 'Unlock' : 'Lock', () => actions.setLocked(!locked))}
        {item('Delete', actions.deleteSelection, hintOf('delete'))}
        <hr />
      </>}
      {item('Paste', actions.paste, hintOf('paste'))}
      {store.open.value && item('Close group', actions.closeComponent, 'Esc')}
      {m.point && item('Aim selected here', () => actions.aimSelectedAt(m.point!), '⌥ click', !canAim)}
      {!m.list && <>
        {item('Add projector', () => actions.addProjector())}
        {item('Add wall here', () => addHere('wall'))}
        {item('Add seat', actions.addSeat)}
      </>}
    </div>
  );
}

// Messages at the bottom centre, work with a progress bar in the bottom left corner (Edgar).
export function Toasts() {
  const all = toasts.value;
  return <><div class="toasts" role="status" aria-live="polite">{all.map((t) => t.at === undefined && <div key={t.id} class="toast">{t.text}{t.act && <button onClick={() => { toasts.value = toasts.value.filter((x) => x !== t); t.act!.run(); }}>{t.act.label}</button>}</div>)}</div>
    <div class="toasts works" role="status" aria-live="polite">{all.map((t) => t.at !== undefined && <div key={t.id} class="toast work"><span>{t.text}</span>
      {t.at !== null && <b aria-hidden="true">{Math.round(t.at * 100)}%</b>}<Bar at={t.at} name={t.text} /></div>)}</div></>;
}
// How far something is, 0 to 1; null: it can't be told, and the bar runs along. Moved by the graphics card, so it goes on while the page is busy.
export const Bar = ({ at, name }: { at: number | null; name: string }) =>
  <i class={`bar${at === null ? ' runs' : ''}`} role="progressbar" aria-label={name} aria-valuemin={0} aria-valuemax={100} aria-valuenow={at === null ? undefined : Math.round(at * 100)}><i style={at === null ? undefined : { transform: `scaleX(${at})` }} /></i>;

const tablet = () => document.documentElement.classList.contains('touch');
const TOOLS: [Tool, string, (p: { size?: number }) => any][] = [
  ['move', 'Move', IconMove], ['rotate', 'Rotate', IconRotate], ['scale', 'Scale', IconScale], ['pivot', 'Anchor point', IconAnchor], ['select', 'Select only', IconPointer], ['measure', 'Measure', IconRuler], ['tape', 'Tape', IconTape], ['angle', 'Angle', IconAngle], ['arc', 'Arc length', IconArc]];

export const SNAP_NAME = { lens: 'Lens centre', body: 'Projector body', centre: 'Image centre (+)', box: 'Bounding box', vertex: 'Corner', edge: 'Object edge', bounds: 'Image edge', axis: 'Straight line', guide: 'Guide', free: 'Free point', surface: 'Surface' };
const TAPE_STEP = ['click a start: an edge for a line beside it, a point for a dotted line', 'click the end, or type the length and press Enter'];
const STEPS = { angle: ['click the corner', 'click the first side', 'click the second side, or type the degrees and press Enter'], arc: ['click one end of the curve', 'click its other end', 'click a point of the curve between them'] };
const TOUCH_HINT: Partial<Record<Tool, string>> = { tape: 'Press on an edge or a point, slide away and lift. Then type the distance. Two fingers move the view.', angle: 'Press on the corner, slide along the first side and lift. Then press on the second side and lift.', arc: 'Press on one end of the curve, slide to the other end and lift. Then press on the curve between them and lift.' };
function MeasureOptions({ menu }: { menu: boolean }) { // menu: the switches in a list, for the short bar on an iPad
  const o = measureSnap.value, set = (patch: Partial<typeof o>) => { measureSnap.value = { ...o, ...patch }; };
  const kinds = [['vertex', 'Corners', '#4fd1ff'], ['edge', 'Object edges', '#7dff8a'], ['bounds', 'Image edges', '#ff9f43']] as const;
  return <>
    {menu ? <div class="seg quiet"><Menu help="measure.snap" align="up" name="Snap to" on={kinds.some(([k]) => o[k])} label={<><IconMagnet size={14} />Snap to</>}>
      {() => kinds.map(([k, n, c]) => <label key={k} class="menu-item check"><input type="checkbox" checked={o[k]} onChange={() => set({ [k]: !o[k] })} /><i class="dot" style={{ background: c }} />{n}</label>)}</Menu></div> :
    <div class="seg" role="group" aria-label="Measure snapping">
      <span class="unit">Snap to</span>
      {kinds.map(([k, n, c]) =>
        <button key={k} class={o[k] ? 'on' : ''} aria-pressed={o[k]} onClick={() => set({ [k]: !o[k] })}><i class="dot" style={{ background: c }} />{n}</button>)}
    </div>}
    {tool.value === 'angle' && <><div class="seg" role="radiogroup" aria-label="Plane of the protractor">
      {(['auto', 'x', 'y', 'z'] as const).map((k) => { const d = k === 'auto' ? k : axisFromUp(k); return <button key={k} role="radio" data-help={`plane.${k}`} aria-checked={o.plane === d} class={o.plane === d ? 'on' : ''} onClick={() => set({ plane: d })}>{k === 'auto' ? 'Auto' : k.toUpperCase()}</button>; })}
    </div>
    <div class="seg"><button data-help="angle.guide" class={o.guide ? 'on' : ''} aria-pressed={o.guide} onClick={() => set({ guide: !o.guide })}>With guide</button></div></>}
    {(tool.value === 'measure' || tool.value === 'tape') && <div class="seg" role="radiogroup" aria-label="Second point direction">
      {(['free', 'x', 'y', 'z'] as const).map((k) => { const d = k === 'free' ? k : axisFromUp(k); return <button key={k} role="radio" data-help={k === 'free' ? undefined : `axis.${k}`} aria-checked={o.axis === d} class={o.axis === d ? 'on' : ''}
        title={k === 'free' ? 'Second point anywhere' : `Second point straight along ${k.toUpperCase()} from the first`} onClick={() => set({ axis: d })}>{k === 'free' ? 'Free' : k.toUpperCase()}</button>; })}
    </div>}
  </>;
}


export function ToolBar() {
  const { store, refreshHandles } = app;
  const snap = store.project.value.settings.snap;
  const setSnap = (fn: (s: typeof snap) => void) => store.commit('Snap', (d) => fn(d.settings.snap), { merge: 'snap' });
  // Modern on an iPad: while measuring only what measuring needs. By hand, Measure and Tape are switches: pressed again they give one finger the view back.
  const short = measuring() && tablet() && defaults.value.padStyle === 'modern';
  const pick = (k: Tool) => {
    const off = tablet() && tool.value === k && (measuring() || k === 'select');
    tool.value = off ? 'move' : k; if (tool.value !== 'select') selectMany.value = false; measureStart.value = null; refreshHandles();
    if (tablet() && measuring()) toast(TOUCH_HINT[k] ?? 'Press on the start, slide to the end and lift. Two fingers move the view.');
    else if (tablet() && tool.value === 'select') toast('Drag over what you want: to the right takes what is all inside, to the left whatever it touches. Press Select again to turn the view.');
  };
  return (
    <div class={`toolbar${short ? ' short' : ''}`} ref={useRows()}>
      <div class="seg" role="radiogroup" aria-label="Tool">
        {TOOLS.filter(([k]) => short ? ['select', 'measure', 'tape', 'angle', 'arc'].includes(k) : measuring() || !tablet() || (k !== 'angle' && k !== 'arc')) /* a tablet's full bar has no room for these two: they come with Measure */.map(([k, n, Icon]) => <button key={k} role="radio" aria-label={n} data-help={k === 'angle' ? 'tool.angle' : undefined} aria-checked={tool.value === k} class={tool.value === k ? 'on' : ''} title={n}
          onClick={() => pick(k)}><Icon size={14} />{short && k !== 'select' && <span>{k === 'tape' ? 'Guide' : n}</span>}</button>)}
      </div>
      {!short && !looking.value && <div class="seg quiet auto-dim" role="group" aria-label="Dimensions of the scene">
        <Menu help="autodim.menu" align="up" name="Automatic dimension" label={<><IconAutoDim size={14} /><span class="adname">Auto dimension</span></>}>{(close) => <AutoDimItems close={close} />}</Menu></div>}
      {!short && <>{shut.value[listSide()] && <><SelectFilter /><ActiveLayer /></>}
      <div class="seg quiet" role="group" aria-label="Snapping">
        <Menu help="snap.menu" align="up" name="Snap" on={snap.on} label={<><IconMagnet size={14} />{snap.on ? `Snap ${+(snap.move * lenFactor()).toFixed(4)} ${lenLabel()}` : 'Snap off'}</>}>
          {() => <>
            <label class="menu-item check"><input type="checkbox" checked={snap.on} onChange={() => setSnap((s) => { s.on = !s.on; })} />Snap{hintOf('snap') && <kbd>{hintOf('snap')}</kbd>}</label>
            <label class="menu-item"><span>Distance {lenLabel()}</span><input class="field tiny" type="number" step="any" data-steps={lengthUnit.value === 'mm' ? 10 : 1} data-reset={+(defaults.value.snap.move * lenFactor()).toFixed(4)} min="0" aria-label="Snap distance" value={+(snap.move * lenFactor()).toFixed(4)} onChange={(e) => setSnap((s) => { s.move = Math.max(0.001, +e.currentTarget.value / lenFactor() || 0.1); })} /></label>
            <label class="menu-item"><span>Angle °</span><input class="field tiny" type="number" step="5" data-reset={defaults.value.snap.rotateDeg} min="1" aria-label="Snap angle in degrees" value={snap.rotateDeg} onChange={(e) => setSnap((s) => { s.rotateDeg = Math.max(1, +e.currentTarget.value || 15); })} /></label>
          </>}
        </Menu>
      </div>
      <div class="seg quiet" role="group" aria-label="Light">
        <button aria-label="Simulate blend" class={store.project.value.settings.blend ? 'on' : ''} aria-pressed={!!store.project.value.settings.blend} title="Simulate edge blending: overlapping images fade into each other, so the overlap is no brighter"
          onClick={() => store.commit('Blend', (d) => { d.settings.blend = !d.settings.blend; })}><IconBlend size={14} /><span class="tname">Blend</span></button>
        <button aria-label="Shadows" class={shadowsOn.value ? 'on' : ''} aria-pressed={shadowsOn.value} onClick={() => { shadowsOn.value = !shadowsOn.value; }}><IconShadow size={14} /><span class="tname">Shadows</span></button>
        <ClearanceButton />
      </div></>}
      {measuring() && <MeasureOptions menu={short} />}
      {measuring() && !short && <span class="hint">{angleLive.value != null ? `${angleLive.value.toFixed(1)}° · ` : measureLive.value != null ? `${fmtLen(measureLive.value)} · ` : ''}{SNAP_NAME[measureSnapKind.value ?? 'surface']}{measureLevel.value ? ` · level with: ${SNAP_NAME[measureLevel.value]}` : ''}{tool.value === 'angle' || tool.value === 'arc' ? ` · ${STEPS[tool.value][clicks.value]}` : tool.value === 'tape' ? ` · ${TAPE_STEP[measureStart.value ? 1 : 0]}` : measureStart.value ? ' · click the second point' : ' · click the first point'} · Esc to stop</span>}
      {!measuring() && <span class="hint idle">Drag handles to move (Alt: copy) · WASD fly · right-click for more · Alt-click aims</span>}
    </div>
  );
}

// The rectangle drawn with Select on a tablet: solid to the right (all inside), dashed to the left (touched).
export function Marquee() {
  const m = marquee.value;
  return m && <div class={`marquee${m.x1 < m.x0 ? ' touching' : ''}`} style={{ left: `${Math.min(m.x0, m.x1)}px`, top: `${Math.min(m.y0, m.y1)}px`, width: `${Math.abs(m.x1 - m.x0)}px`, height: `${Math.abs(m.y1 - m.y0)}px` }} />;
}

// Distance, angle or scale so far, by the cursor while a handle is dragged.
export function TransformTag() {
  const t = transformLive.value;
  if (!t) return null;
  return <div class="cursor-tag" style={{ left: `${t.x + 18}px`, top: `${t.y + 18}px` }} aria-live="off">
    {t.kind === 'scale' ? `${t.value.toFixed(1)} %` : t.kind === 'rotate' ? `${t.value.toFixed(1)}°` : fmtLen(t.value)}</div>;
}

// Type an exact distance / angle / scale: after a drag (opens on the first digit) or a click on a handle.
export function TypeBox() {
  const b = typeBox.value;
  if (!b?.open || document.documentElement.classList.contains('touch')) return null; // on a tablet it would open the keyboard after every drag (Edgar): exact values go in the inspector
  const angle = b.kind === 'angle', tape = b.kind === 'tape' || angle; // both follow the cursor
  const [name, unit] = angle ? ['Angle (degrees)', '°'] : tape ? [`Tape length (${lenLabel()})`, lenLabel()] : b.kind === 'move' ? [`Move by (${lenLabel()})`, lenLabel()] : b.kind === 'rotate' ? ['Rotate by (degrees)', '°'] : ['Scale to (%)', '%'];
  const go = (el: HTMLInputElement) => {
    const v = angle ? parseAngle(el.value) ?? NaN : tape ? parseLen(el.value) ?? NaN : parseFloat(el.value.replace(',', '.'));
    if (!Number.isFinite(v)) {
      if (tape && el.value.trim()) return toast(angle ? 'Type degrees such as 45, or a slope such as 1:12.' : 'Type a length such as 2500, 250cm or 8in.'); typeBox.value = null; return; }
    b.apply(b.kind === 'move' ? v / lenFactor() : v);
    app.refreshHandles();
  };
  return <div class={`cursor-tag type-box${tape ? ' tape' : ''}`} style={{ left: `${b.x + 18}px`, top: `${b.y + 18}px` }} onPointerDown={(e) => e.stopPropagation()}>
    <input class="field tiny" autoFocus aria-label={name} defaultValue='' placeholder={b.hint === undefined ? undefined : angle ? b.hint.toFixed(1) : (b.hint * lenFactor()).toFixed(lenDigits())}
      ref={(el) => { if (el && document.activeElement !== el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }} // autoFocus only works once per page
      onKeyDown={(e) => {
        if (/^[a-z]$/i.test(e.key) && !e.metaKey && !e.ctrlKey && !(tape && e.currentTarget.value)) { // after a digit the tape takes a unit: 250cm
          e.currentTarget.blur(); return; } // a letter is a shortcut (R rotate, M move…): close and let it through
        e.stopPropagation(); if (e.key === 'Enter') go(e.currentTarget); if (e.key === 'Escape') { typeBox.value = null; b.cancel?.(); } }}
      onBlur={() => { typeBox.value = null; }} />
    <span class="muted">{unit}</span>
  </div>;
}

// Shown while a group or component is open for editing (double-click it): what is open, and how to close it.
export function ComponentBanner() {
  const p = app.store.project.value, id = app.store.open.value, c = id && p.nodes.find((n) => n.id === id);
  if (!c) return null;
  const up: SceneNode[] = []; // the groups it stands in, outermost first
  for (let g = groupAround(p, c); g; g = groupAround(p, up[0])) up.unshift(p.nodes.find((x) => x.id === g)!);
  const nameOf = (x: SceneNode) => (x.component ? componentName(x) : x.name);
  const backTo = (id: string) => { while (app.store.open.value && app.store.open.value !== id) app.actions.closeComponent(); app.refreshHandles(); };
  const what = c.component ? 'component' : 'group', n = 1 + p.instances.filter((i) => i.componentId === c.id).length;
  return <div class="comp-banner" role="status">
    <span>Editing {up.map((x) => <><button class="to-level" data-help="group.level" onClick={() => backTo(x.id)}>{nameOf(x)}</button> › </>)}<b>{nameOf(c)}</b>{n > 1 ? `: all ${n} copies change` : c.component ? '' : ': click a part to select it'}</span>
    <button class="btn small primary" onClick={() => { app.actions.closeComponent(); app.refreshHandles(); }}>Close {what} <kbd>Esc</kbd></button>
  </div>;
}
