// The Modern look on an iPad: the stage fills the screen, the tools float on it, and a selected projector gets its lens ring under the thumb.
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { app, deg, rad, setShut, shut, upright } from './app-parts';
import { ArrangeItems, Do, It, List, Modes, Panel, Pop, ShowItems, ViewItems, useTight, viewName } from './Modern';
import { Menu } from './Menu';
import { OptionItems, OptionName } from './LayerMenu';
import { ZoneItems, ZoneName } from './ZoneMenu';
import { AppNotes, Export3D, ProjectName, ProjectNotes, SaveIcon, UnsavedDot } from './TopBar';
import { IconComponent, IconCube, IconEye, IconRedo, IconUndo } from './icons';
import { IconShare } from './section-icons';
import { clampToLens } from '../model/projector';
import { isLocked, turnAboutPivot } from '../model/scene';
import { selectionCommands } from './selection-commands';
import type { Projector } from '../model/types';

// The document menu, behind the project's name as in every iPad app.
function PadTitle() {
  const p = app.store.project.value, [naming, setNaming] = useState<'option' | 'zone' | null>(null), zone = p.zones?.find((z) => z.id === p.activeZoneId), done = () => setNaming(null);
  return <div class="mtitle"><UnsavedDot /><ProjectName />
    {naming === 'option' ? <OptionName done={done} /> : naming === 'zone' ? <ZoneName done={done} /> :
      <Menu help="modern.pad.project" name="Project" cls="doc" label={<span>{zone && `${zone.name}, `}{p.layers.find((l) => l.id === p.activeLayerId)?.name}</span>}>{(close) => <>
        <List group="File" ids={['save', 'saveAs', 'saveCopy', 'versions', 'open', '-', 'report', 'share']} close={close} /><Export3D close={close} />
        <h5>Design options</h5><OptionItems close={close} rename={() => setNaming('option')} />
        <h5>Zones</h5><ZoneItems close={close} rename={() => setNaming('zone')} />
        <hr /><It id="map" name="Project map" help="map.open" close={close} /><It id="guide" name="User guide" help="File › Guide" close={close} /><It id="settings" help="File › Settings" close={close} /></>}</Menu>}</div>;
}

// One value of the lens on a ring: a tick is `step`, ten ticks are numbered.
interface Turn { id: string; name: string; at: (p: Projector) => number; put: (v: number) => Partial<Projector>; step: number; text: (v: number) => string; mark: (v: number) => string; range: (p: Projector) => [number, number] }
const pct = (v: number) => `${v.toFixed(0)}%`, turned = (v: number) => `${v.toFixed(1)}°`;
const TURNS: Turn[] = [
  { id: 'throw', name: 'Zoom', at: (p) => p.throwRatio, put: (throwRatio) => ({ throwRatio }), step: 0.01, text: (v) => `${v.toFixed(2)}:1`, mark: (v) => v.toFixed(1), range: (p) => [p.limits.throwMin, p.limits.throwMax] },
  { id: 'h', name: 'Shift H', at: (p) => p.shiftH, put: (shiftH) => ({ shiftH }), step: 1, text: pct, mark: (v) => v.toFixed(0), range: (p) => [p.limits.shiftHMin, p.limits.shiftHMax] },
  { id: 'v', name: 'Shift V', at: (p) => p.shiftV, put: (shiftV) => ({ shiftV }), step: 1, text: pct, mark: (v) => v.toFixed(0), range: (p) => [p.limits.shiftVMin, p.limits.shiftVMax] },
  { id: 'pan', name: 'Pan', at: (p) => deg(p.pan), put: (v) => ({ pan: rad(v) }), step: 0.5, text: turned, mark: (v) => `${v.toFixed(0)}°`, range: () => [-180, 180] },
  { id: 'tilt', name: 'Tilt', at: (p) => deg(p.tilt), put: (v) => ({ tilt: rad(v) }), step: 0.5, text: turned, mark: (v) => `${v.toFixed(0)}°`, range: () => [-90, 90] },
];
const GAP = 9; // px between two ticks
export function LensRing() {
  const ids = app.store.selection.value, p = ids.length === 1 ? app.store.project.value.projectors.find((x) => x.id === ids[0]) : undefined, [on, setOn] = useState('throw'), held = useRef<{ x: number; v: number } | null>(null);
  if (!p) return null;
  const t = TURNS.find((x) => x.id === on)!, v = t.at(p), [min, max] = t.range(p), n = v / t.step, ticks = [];
  for (let i = Math.ceil(n - 34); i <= n + 34; i++) if (i * t.step >= min - 1e-6 && i * t.step <= max + 1e-6) ticks.push(i);
  const aim = t.id === 'pan' || t.id === 'tilt', locked = isLocked(app.store.project.value, p.id) || aim && !!p.aimLock;
  const put = (to: number) => { if (!locked) app.store.commit(t.name, (d) => {
    const x = d.projectors.find((q) => q.id === p.id)!, y = structuredClone(x), turned = t.put(Math.max(min, Math.min(max, to)));
    if (aim) turnAboutPivot(y, (z) => Object.assign(z, turned)); else Object.assign(y, turned); // about its anchor point, as in the inspector
    Object.assign(x, clampToLens(y).projector);
  }, { merge: `ring:${t.id}:${p.id}` }); };
  return <section class="lens-ring" aria-label="Lens ring">
    <div class="ring-tabs" role="tablist">{TURNS.map((x) => <button key={x.id} role="tab" aria-label={x.name} data-help={`ring.${x.id}`} aria-selected={x.id === on} disabled={!!p.aimLock && (x.id === 'pan' || x.id === 'tilt')} onClick={() => setOn(x.id)}><b>{x.text(x.at(p))}</b>{x.name}</button>)}</div>
    <div class="ring" role="slider" tabIndex={0} data-help={`ring.${t.id}`} aria-disabled={locked} aria-label={t.name} aria-valuemin={min} aria-valuemax={max} aria-valuenow={v} aria-valuetext={t.text(v)}
      onKeyDown={(e) => { const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (by) { e.preventDefault(); e.stopPropagation(); put(v + by * t.step); app.store.endMerge(); } }}
      onPointerDown={(e) => { held.current = { x: e.clientX, v }; e.currentTarget.setPointerCapture(e.pointerId); }}
      onPointerMove={(e) => { const h = held.current; if (h) put(h.v + (h.x - e.clientX) / GAP * t.step); }}
      onLostPointerCapture={() => { held.current = null; app.store.endMerge(); }}>
      {ticks.map((i) => <i key={i} class={i % 10 ? i % 5 ? '' : 'five' : 'ten'} style={{ transform: `translateX(${(i - n) * GAP}px)` }}>{i % 10 === 0 && <span>{t.mark(i * t.step)}</span>}</i>)}
    </div></section>;
}

// What the selection can do, over the tools: other buttons for another kind of item, none with nothing selected.
function Follow() {
  const { own, copies } = selectionCommands();
  if (!own.length && !copies.length) return null;
  const row = (list: typeof own) => list.map((c) => <button key={c.key} class={c.on ? 'on' : ''} data-help={c.help} aria-label={c.name} aria-pressed={c.on} onClick={() => { void c.run(); app.refreshHandles(); }}><c.icon size={20} />{c.name}</button>);
  return <div class="pad-follow" role="group" aria-label="For the selection" key={app.store.selection.value.join()}>{row(own)}{own.length > 0 && copies.length > 0 && <i class="line" />}{row(copies)}</div>;
}

// The inspector comes with a selection and goes with it. Closed by hand while something is selected, it stays closed until it is opened by hand.
function usePanelFollows() {
  const some = app.store.selection.value.length > 0, wanted = useRef(true), was = useRef<boolean | null>(null);
  useLayoutEffect(() => {
    if (upright.value) return; // there the list shares the column: App.tsx (idle)
    if (some) { if (was.current === false && wanted.current && (innerWidth >= 1250 || shut.value.left)) setShut('right', false); }
    else { if (was.current) wanted.current = !shut.value.right; setShut('right', true); }
    was.current = some;
  }, [some]);
}

export function PadTools() {
  usePanelFollows();
  const bar = useTight(1100), up = upright.value, side = up ? 'side' as const : 'right' as const, { left, right } = shut.value;
  const one = () => !upright.value && innerWidth < 1250 && !shut.value.left && !shut.value.right; // an 11" iPad holds one panel: opening one puts the other away
  useEffect(() => { if (one()) setShut('left', true); }, [right]); useEffect(() => { if (one()) setShut('right', true); }, [left]);
  return <>
    <div class="mtools" ref={bar} role="toolbar" aria-label="Tools">
      <div class="cap"><Do id="home" help="File › Home" icon={<svg width="20" height="20" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3 5 8l5 5" /></svg>} />{!up && <Panel side="left" />}</div>
      <PadTitle /><ProjectNotes /><AppNotes /><div class="grow" />
      <div class="cap maps"><Modes /></div><div class="grow" />
      <div class="cap"><Pop name={viewName()} help="modern.view" icon={<IconCube />} cls="views">{(close) => <ViewItems close={close} />}</Pop>
        <Pop name="Show" help="modern.show" icon={<IconEye />}>{(close) => <ShowItems close={close} />}</Pop>
        <Pop name="Arrange" help="modern.arrange" icon={<IconComponent />}>{(close) => <ArrangeItems close={close} />}</Pop></div>
      <div class="cap files"><button class="btn" aria-label="Save" data-help="File › Save" onClick={() => app.actions.saveProjectFile()}><SaveIcon /></button><Do id="share" help="File › Share preview" icon={<IconShare />} /></div>
      <div class="cap"><button class="btn" aria-label="Inspector" data-help="modern.panel" aria-pressed={!shut.value[side]} onClick={() => setShut(side, !shut.value[side])}><svg width="20" height="20" viewBox="0 0 16 16" fill="none" stroke="currentColor"><rect x="1.5" y="2.5" width="13" height="11" rx="2" /><path d="M10 2.5v11" /></svg></button></div>
    </div>
    <div class="pad-foot"><div class="cap history"><Do id="undo" icon={<IconUndo />} /><Do id="redo" icon={<IconRedo />} /></div><div class="pad-now"><LensRing /><Follow /></div></div></>;
}
