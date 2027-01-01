// Settings › Window style › Modern: what stands in place of the title bar and the two strips under it on a computer, in the look of the system it runs on.
// A Mac: menus, a tool bar with a name under every button, and the view bar of Classic over a stage that goes on under the panels: nothing of every day is only in a menu (Edgar, 2026-12-31). Windows 11: Classic's places and words, dressed as Windows: its title bar, a command bar with a name under every button (greyed out while it has nothing to work on, more of them with a selection, as in File Explorer), its view bar and tabs.
// Everything here calls what the Classic buttons call; the panels are the same components, dressed by modern.css. Loaded when chosen.
import './modern.css';
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { app, deg, overlay, sectionValue, setShut, shut } from './app-parts';
import { PadTools } from './Pad';
import './pad.css';
import { looking } from '../drive/config';
import { defaults } from '../store/defaults';
import { dimensionsOn, shadowsOn, structureWire, uiScale } from '../core/view-prefs';
import { hintOf, keyName } from '../core/keys';
import { fmtLens } from '../core/length';
import { rotToUp, toUp } from '../core/axes';
import { EDITS, RUN } from './run-keys';
import { dragging } from '../scene/interact';
import { selectionCommands, type Command } from './selection-commands';
import { InsertItems } from './AddPanel';
import { clearanceOn } from './Clearance';
import { AutoDimItems } from './AutoDimItems';
import { LayoutItems } from './Panes';
import { Menu } from './Menu';
import { OptionItems, OptionName } from './LayerMenu';
import { ZoneItems, ZoneName } from './ZoneMenu';
import { AppNotes, Export3D, FileMenu, TopBar, ProjectName, ProjectNotes, SaveIcon, UnsavedDot } from './TopBar';
import { LensItems, MODES, MODE_ICONS, SavedViews, ScaleItems, SeatItems, setMode, shown } from './ViewBar';
import { IconAnchor, IconBook, IconChevron, IconCircleArray, IconComponent, IconCopy, IconGroup, IconHome, IconMap, IconMenu, IconMirror, IconOpen, IconRedo, IconRepeat, IconReport, IconUndo, IconWrench } from './icons';
import { IconShare } from './section-icons';
import type { Projector } from '../model/types';

type Close = { close: () => void };
const OFF: Record<string, () => boolean> = { undo: () => looking.value || !app.store.canUndo.value, redo: () => looking.value || !app.store.canRedo.value };
const off = (id: string) => (looking.value && EDITS.has(id)) || !!OFF[id]?.();

// A line of a menu: what the shortcut of that name does. on: a switch, which leaves the menu open.
export function It({ id, name = keyName(id), help, on, close }: { id: string; name?: string; help?: string; on?: boolean } & Close) {
  return <button class="menu-item" role={on === undefined ? 'menuitem' : 'menuitemcheckbox'} aria-checked={on} data-help={help} disabled={off(id)} onClick={() => { if (on === undefined) close(); void RUN[id](); }}>
    {name}{hintOf(id) && <kbd>{hintOf(id)}</kbd>}{on !== undefined && <i class="sw" />}</button>;
}
export const List = ({ ids, group, close }: { ids: string[]; group?: string } & Close) => <>{ids.map((id, i) => id === '-' ? <hr key={i} /> : <It key={id} id={id} help={group && `${group} › ${keyName(id)}`} close={close} />)}</>;
// A line that opens more under itself.
export function Fold({ name, help, children }: { name: string; help: string; children: ComponentChildren }) {
  const [open, setOpen] = useState(false);
  return <><button class="menu-item fold" role="menuitem" data-help={help} aria-expanded={open} onClick={() => setOpen(!open)}>{name}<IconChevron size={12} /></button>{open && <div class="under">{children}</div>}</>;
}

export const ViewItems = ({ close }: Close) => { const v = app.vp.view.value; return <>
  {(['persp', 'iso', 'top', 'front', 'side'] as const).map((id) => <button key={id} class="menu-item" role="menuitemradio" aria-checked={v === id} data-help={keyName(id)} onClick={() => { close(); app.vp.setView(id); }}>{keyName(id)}{hintOf(id) && <kbd>{hintOf(id)}</kbd>}</button>)}
  <hr />
  <Fold name="Through lens" help="view.lens"><LensItems close={close} /></Fold>
  <Fold name="From seat" help="From seat"><SeatItems close={close} /></Fold>
  <Fold name="Saved views" help="Saved views"><SavedViews close={close} /></Fold>
  <Fold name="Split view" help="view.layout"><LayoutItems close={close} /></Fold>
  <hr />
  <It id="frame" help="Frame selection" close={close} /><List ids={['fitAll', 'extents']} close={close} /></>; };

export const ShowItems = ({ close }: Close) => { const d = defaults.value, one = app.vp.layout.value === 'one', set = app.store.project.value.settings; // split view: Beams, X-ray and Boxy are under each view
  const S = ({ id, on }: { id: string; on: boolean }) => <It id={id} on={on} close={close} />;
  return <>
    <S id="grid" on={app.vp.showGrid.value} /><S id="ruler" on={d.ruler} /><S id="dimensions" on={dimensionsOn.value} />{one && <><S id="beams" on={d.beams} /><S id="xray" on={structureWire.value} /><S id="boxy" on={d.proxy} /></>}<S id="simplify" on={d.simplify} />
    <hr />
    <It id="blend" help="Simulate blend" on={!!set.blend} close={close} /><S id="shadows" on={shadowsOn.value} /><It id="clearance" help="Clearance check" on={clearanceOn.value} close={close} />
    <hr />
    <Fold name="Scale figure" help="view.scale"><ScaleItems close={close} /></Fold></>; };

export const ArrangeItems = ({ close }: Close) => <><List group="Organise" ids={['anchor', 'group', 'ungroup', 'component']} close={close} /><h5>Copies</h5><List group="Copies" ids={['line', 'circle', 'symmetry']} close={close} /><h5>Automatic dimension</h5><AutoDimItems close={close} /></>;
const AnalysisItems = ({ close }: Close) => <>{MODES.map(([k, n]) => <button key={k} class="menu-item" role="menuitemradio" aria-checked={shown(app.store.project.value.settings.mode) === k} data-help={n} onClick={() => { close(); setMode(k); }}>{n}{hintOf(k) && <kbd>{hintOf(k)}</kbd>}</button>)}</>;

const MENUS: [string, (p: Close) => ComponentChildren][] = [
  ['File', ({ close }) => <><List group="File" ids={['home', 'open', 'versions', '-', 'save', 'saveAs', 'saveCopy', '-', 'report', 'share']} close={close} /><Export3D close={close} /></>],
  ['Edit', ({ close }) => <List group="Edit" ids={['undo', 'redo', '-', 'cut', 'copy', 'paste', 'duplicate', 'delete', '-', 'enabled']} close={close} />],
  ['View', ({ close }) => <><ViewItems close={close} /><hr /><Fold name="Show" help="modern.show"><ShowItems close={close} /></Fold></>],
  ['Insert', InsertItems],
  ['Analysis', AnalysisItems],
  ['Arrange', ArrangeItems],
  ['Help', ({ close }) => <><It id="guide" name="User guide" help="File › Guide" close={close} /><It id="map" name="Project map" help="map.open" close={close} /></>],
];
const PJX: [string, (p: Close) => ComponentChildren] = ['PJxSim', ({ close }) => <It id="settings" help="File › Settings" close={close} />];

// The row of menus of a Mac. One open: the mouse over another opens that one, as do ← and →; ↑ and ↓ go through its lines.
function MenuBar() {
  const all = [PJX, ...MENUS], [at, setAt] = useState(-1), bar = useRef<HTMLElement>(null), close = () => setAt(-1);
  useEffect(() => {
    if (at < 0) return;
    const out = (e: Event) => { const t = e.target as Element; if (!bar.current?.contains(t) && !t.closest?.('.stepper')) close(); }, esc = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    addEventListener('pointerdown', out); addEventListener('keydown', esc);
    return () => { removeEventListener('pointerdown', out); removeEventListener('keydown', esc); };
  }, [at]);
  const keys = (e: KeyboardEvent) => {
    if (at < 0 && e.key !== 'ArrowDown' || (e.target as Element).matches('input:not([type=checkbox]), select')) return;
    const names = bar.current!.querySelectorAll<HTMLElement>('.mb > button'), side = { ArrowRight: 1, ArrowLeft: -1 }[e.key], step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (e.key === 'Escape') { names[at].focus(); close(); }
    else if (side) { const to = (at + side + all.length) % all.length; names[to].focus(); setAt(to); }
    else if (step) {
      if (at < 0) setAt([...names].indexOf(e.target as HTMLElement));
      requestAnimationFrame(() => { const lines = [...bar.current!.querySelectorAll<HTMLElement>('.menu-list button:not(:disabled), .menu-list input')], i = lines.indexOf(document.activeElement as HTMLElement); lines[(i < 0 && step < 0 ? lines.length - 1 : i + step + lines.length) % lines.length]?.focus(); });
    } else return;
    e.preventDefault(); e.stopPropagation(); // not a nudge of the selection
  };
  return <nav class="menubar" aria-label="Menus" ref={bar} onKeyDown={keys}>{all.map(([name, Items], i) => <div class="mb" key={name}>
    <button data-help={`modern.menu.${name}`} aria-label={name} aria-haspopup="menu" aria-expanded={at === i} onClick={() => setAt(at === i ? -1 : i)} onPointerEnter={() => { if (at >= 0) setAt(i); }}>{name}</button>
    {at === i && <div class={`menu-list left${name === 'Insert' ? ' insert' : ''}`} role={name === 'Insert' ? undefined : 'menu'} aria-label={name}><Items close={close} /></div>}</div>)}</nav>;
}

// The project's name with its design options, zones and map behind the arrow.
export function Title() {
  const p = app.store.project.value, [naming, setNaming] = useState<'option' | 'zone' | null>(null), zone = p.zones?.find((z) => z.id === p.activeZoneId), done = () => setNaming(null);
  return <div class="mtitle"><UnsavedDot /><ProjectName />
    {naming === 'option' ? <OptionName done={done} /> : naming === 'zone' ? <ZoneName done={done} /> :
      <Menu help="modern.project" name="Options and zones" label={<span>{zone && `${zone.name}, `}{p.layers.find((l) => l.id === p.activeLayerId)?.name}</span>}>{(close) => <>
        <h5>Design options</h5><OptionItems close={close} rename={() => setNaming('option')} />
        <h5>Zones</h5><ZoneItems close={close} rename={() => setNaming('zone')} />
        <hr /><It id="map" name="Project map" help="map.open" close={close} /></>}</Menu>}</div>;
}

export function Modes() {
  const mode = shown(app.store.project.value.settings.mode);
  return <><div class="msegs" role="radiogroup" aria-label="Analysis">{MODES.map(([k, n]) => { const I = MODE_ICONS[k]!; return <button key={k} role="radio" aria-checked={mode === k} class={mode === k ? 'on' : ''} onClick={() => setMode(k)}><I size={16} />{n}</button>; })}</div>
    <div class="mode-pick"><Menu help="view.analysis" name="Analysis" label={MODES.find((m) => m[0] === mode)![1]} on>{(close) => <AnalysisItems close={close} />}</Menu></div></>;
}
export const Pop = ({ name, icon, help, cls, align, children }: { name: string; icon: ComponentChildren; help: string; cls?: string; align?: 'right'; children: (close: () => void) => ComponentChildren }) =>
  <Menu help={help} name={name} cls={cls} align={align} label={<>{icon}<span class="word">{name}</span></>}>{children}</Menu>;
export const Do = ({ id, name = keyName(id), help, icon, word }: { id: string; name?: string; help?: string; icon: ComponentChildren; word?: boolean }) =>
  <button class="btn" data-help={help} aria-label={name} disabled={off(id)} onClick={() => void RUN[id]()}>{icon}{word && <span class="word">{name}</span>}</button>;
export const viewName = () => { const v = app.vp.view.value; return typeof v === 'string' ? { persp: '3D', iso: 'ISO', side: 'Right' }[v as string] ?? v[0].toUpperCase() + v.slice(1) : 'lens' in v ? 'Lens' : 'Seat'; };
export const Panel = ({ side }: { side: 'left' | 'right' }) => <button class={`btn panel-btn ${side}`} data-help="modern.panel" aria-label={`${side === 'left' ? 'Left' : 'Right'} panel`} aria-pressed={!shut.value[side]} onClick={() => setShut(side, !shut.value[side])}>
  <svg width="1em" height="1em" viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true"><rect x="1.5" y="2.5" width="13" height="11" rx="2" /><path d={side === 'left' ? 'M6 2.5v11' : 'M10 2.5v11'} /></svg></button>;

// Too narrow for the five maps side by side: they become a list; narrower still, the words beside the icons go.
export function useTight(px: number) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = ref.current!, look = () => { const w = el.clientWidth / uiScale.value; el.classList.toggle('tight', w < px); el.classList.toggle('bare', w < 800); }, see = new ResizeObserver(look); see.observe(el); look(); return () => see.disconnect(); }, [uiScale.value]);
  return ref;
}

function Tools() {
  const bar = useTight(1116);
  return <div class="mtools" ref={bar} role="toolbar" aria-label="Tools"><Panel side="left" /><Do id="home" help="File › Dashboard" icon={<IconHome />} word /><Do id="open" help="File › Open" icon={<IconOpen />} word /><Do id="save" help="File › Save" icon={<SaveIcon />} word /><i class="line" /><Do id="undo" icon={<IconUndo />} word /><Do id="redo" icon={<IconRedo />} word /><i class="line" /><Do id="map" name="Map" help="map.open" icon={<IconMap />} word /><Title />
    <div class="grow" /><Modes /><div class="grow" /><Do id="report" help="File › Report" icon={<IconReport />} word /><Do id="share" name="Share" help="File › Share preview" icon={<IconShare />} word /><Do id="settings" help="File › Settings" icon={<IconWrench />} word /><Panel side="right" /></div>;
}

// Windows: the strip of Classic, in its order. What works on a selection is grey without one; what only this selection can do stands after it. These stand in the middle, as in Classic (Edgar, 2026-12-31: "Center as before").
function CommandBar() {
  const { own, copies } = selectionCommands(), fixed = ['group', 'anchor', 'component'], more = own.filter((c) => !fixed.includes(c.key)), none = !app.store.selection.value.length;
  const C = ({ id, help, icon: I, idle }: { id: string; help: string; icon: Command['icon']; idle?: boolean }) => <button class="btn" data-help={help} aria-label={keyName(id)} disabled={off(id) || idle} onClick={() => void RUN[id]()}><I /><span class="word">{keyName(id)}</span></button>;
  return <div class="mtools" role="toolbar" aria-label="Tools">
    <div><Menu help="file.menu" name="File" cls="drawer" label={<><IconMenu /><span class="word">File</span></>}>{(close) => <FileMenu close={close} />}</Menu>
    <Do id="home" help="File › Dashboard" icon={<IconHome />} word /><Do id="open" help="File › Open" icon={<IconOpen />} word /><Do id="save" help="File › Save" icon={<SaveIcon />} word /><Do id="settings" help="File › Settings" icon={<IconWrench />} word /></div>
    <div><C id="anchor" help="Organise › Anchor" icon={IconAnchor} /><C id="group" help="Organise › Group" icon={IconGroup} idle={none} /><C id="component" help="Organise › Component" icon={IconComponent} idle={none} /><i class="line" />
    <C id="line" help="Copies › Line" icon={IconRepeat} idle={!copies.length} /><C id="circle" help="Copies › Circle" icon={IconCircleArray} idle={!copies.length} /><C id="symmetry" help="Copies › Symmetry" icon={IconMirror} idle={!copies.length} /><C id="duplicate" help="Duplicate" icon={IconCopy} idle={!copies.length} />
    {!!more.length && <><i class="line" /><div class="with-sel" key={app.store.selection.value.join()} role="group" aria-label="Selection">{more.map((c) => <button key={c.key} class={`btn${c.on ? ' on' : ''}`} data-help={c.help} aria-label={c.name} aria-pressed={c.on} onClick={() => { void c.run(); app.refreshHandles(); }}><c.icon /><span class="word">{c.name}</span></button>)}</div></>}</div>
    <div><Do id="report" help="File › Report" icon={<IconReport />} word /><Do id="share" name="Share" help="File › Share preview" icon={<IconShare />} word /><Do id="guide" name="Guide" help="File › Guide" icon={<IconBook />} word /></div></div>;
}

// A Mac: under the view bar, what the selection can do. It comes and goes with the selection, and steps aside while a handle is held (Edgar: "make the UI reactive").
// Deleting is left out: a key and a menu do that, and this close to Duplicate it is a slip away.
function Follow() {
  const { own, copies: all } = selectionCommands(), copies = all.filter((c) => c.key !== 'delete');
  const B = (c: Command) => <button key={c.key} class={`btn${c.on ? ' on' : ''}`} data-help={c.help} aria-label={c.name} aria-pressed={c.on} onClick={() => { void c.run(); app.refreshHandles(); }}><c.icon size={14} /><span class="word">{c.name}</span></button>;
  return !own.length && !copies.length ? null : <div class={`follow${dragging.value ? ' away' : ''}`}>
    <div class="follow-pill" key={app.store.selection.value.join()} role="toolbar" aria-label="Selection">{own.map(B)}{!!own.length && !!copies.length && <i class="line" />}<div class="copies">{copies.map(B)}</div></div></div>;
}

// What a closed section of the inspector is set to.
const valueOf = (id: string) => {
  const ids = app.store.selection.value, x = ids.length === 1 ? app.actions.allItems().find((i) => i.id === ids[0]) as Partial<Projector> & { rotation?: [number, number, number] } | undefined : undefined;
  if (!x) return '';
  const three = (v: number[]) => v.map((r) => `${+deg(r).toFixed(1)}°`).join(', ');
  if (id === 'Position' && x.position) return fmtLens(toUp(x.position), ', ');
  if (id === 'Rotation' && x.rotation) return three(rotToUp(x.rotation));
  if (x.pan === undefined) return '';
  return { Projector: x.model ?? '', Lens: `${x.throwRatio!.toFixed(2)}:1`, 'Aim / Rotation': three([x.pan, x.tilt!, x.roll!]), Light: `${x.lumens} lm`, 'Fold mirror': x.mirror ? 'On' : 'Off' }[id] ?? '';
};

export function Modern() {
  useEffect(() => { sectionValue.value = valueOf; return () => { sectionValue.value = null; }; }, []);
  if (document.documentElement.classList.contains('touch')) return <PadTools />;
  if (!/Mac/.test(navigator.platform)) return <><TopBar /><CommandBar /></>;
  return <><header class="mtop"><MenuBar /><div class="notes"><ProjectNotes /><AppNotes /></div></header><Tools /><Follow /></>;
}
