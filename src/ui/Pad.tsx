// The Modern look on an iPad: the stage fills the screen, the tools float on it, and a selected projector gets its lens ring under the thumb.
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { app, setShut, shut, upright } from './app-parts';
import { ArrangeItems, Do, It, List, Modes, Panel, Pop, ShowItems, ViewItems, viewName } from './Modern';
import { Menu } from './Menu';
import { OptionItems, OptionName } from './LayerMenu';
import { ZoneItems, ZoneName } from './ZoneMenu';
import { AppNotes, Export3D, ProjectName, ProjectNotes, SaveIcon, UnsavedDot } from './TopBar';
import { IconComponent, IconCube, IconEye, IconMap, IconRedo, IconUndo, IconWrench } from './icons';
import { IconShare } from './section-icons';
import { LensRing } from './LensRing';
import { selectionCommands } from './selection-commands';
import { driveNote } from '../drive/config';
import { uiScale } from '../core/view-prefs';

// The document menu, behind the project's name as in every iPad app.
function PadTitle() {
  const p = app.store.project.value, [naming, setNaming] = useState<'option' | 'zone' | null>(null), zone = p.zones?.find((z) => z.id === p.activeZoneId), done = () => setNaming(null);
  return <div class="mtitle"><UnsavedDot /><ProjectName />
    {naming === 'option' ? <OptionName done={done} /> : naming === 'zone' ? <ZoneName done={done} /> :
      <Menu help="modern.pad.project" name="Project" cls="doc" label={<span>{zone && `${zone.name}, `}{p.layers.find((l) => l.id === p.activeLayerId)?.name}</span>}>{(close) => <>
        {driveNote.value && <p class={`drive-note ${driveNote.value.tone}`} data-help="drive.note">{driveNote.value.text}</p>}
        <List group="File" ids={['save', 'saveAs', 'saveCopy', 'versions', 'open', '-', 'report', 'share']} close={close} /><Export3D close={close} />
        <h5>Design options</h5><OptionItems close={close} rename={() => setNaming('option')} />
        <h5>Zones</h5><ZoneItems close={close} rename={() => setNaming('zone')} />
        <hr /><It id="map" name="Project map" help="map.open" close={close} /><It id="guide" name="User guide" help="File › Guide" close={close} /><It id="settings" help="File › Settings" close={close} /></>}</Menu>}</div>;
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

// The bar gives way in steps until all of it fits, whatever stands beside the project's name: the notes become dots, the five maps a list, "View only" goes (its dot stays).
function useFit() {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!, over = () => el.lastElementChild!.getBoundingClientRect().right > el.getBoundingClientRect().right - parseFloat(getComputedStyle(el).paddingRight) + 1;
    const fit = () => { el.classList.remove('dots', 'terse'); el.classList.toggle('tight', el.clientWidth / uiScale.value < 1100); for (const step of ['dots', 'tight', 'terse']) if (over()) el.classList.add(step); };
    const size = new ResizeObserver(fit), text = new MutationObserver(fit); size.observe(el); text.observe(el, { childList: true, characterData: true, subtree: true }); fit();
    return () => { size.disconnect(); text.disconnect(); };
  }, [uiScale.value]);
  return ref;
}

export function PadTools() {
  usePanelFollows();
  const bar = useFit(), up = upright.value, side = up ? 'side' as const : 'right' as const, { left, right } = shut.value;
  const one = () => !upright.value && innerWidth < 1250 && !shut.value.left && !shut.value.right; // an 11" iPad holds one panel: opening one puts the other away
  useEffect(() => { if (one()) setShut('left', true); }, [right]); useEffect(() => { if (one()) setShut('right', true); }, [left]);
  return <>
    <div class="mtools" ref={bar} role="toolbar" aria-label="Tools">
      <div class="cap"><Do id="home" help="File › Dashboard" icon={<svg width="20" height="20" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3 5 8l5 5" /></svg>} />{!up && <Panel side="left" />}<Do id="map" name="Map" help="map.open" icon={<IconMap />} /></div>
      <PadTitle /><ProjectNotes /><AppNotes /><div class="grow" />
      <div class="cap maps"><Modes /></div><div class="grow" />
      <div class="cap"><Pop name={viewName()} help="modern.view" icon={<IconCube />} cls="views">{(close) => <ViewItems close={close} />}</Pop>
        <Pop name="Show" help="modern.show" icon={<IconEye />}>{(close) => <ShowItems close={close} />}</Pop>
        <Pop name="Arrange" help="modern.arrange" icon={<IconComponent />}>{(close) => <ArrangeItems close={close} />}</Pop><Do id="settings" help="File › Settings" icon={<IconWrench />} /></div>
      <div class="cap files"><button class="btn" aria-label="Save" data-help="File › Save" onClick={() => app.actions.saveProjectFile()}><SaveIcon /></button><Do id="share" help="File › Share preview" icon={<IconShare />} /></div>
      <div class="cap"><button class="btn" aria-label="Inspector" data-help="modern.panel" aria-pressed={!shut.value[side]} onClick={() => setShut(side, !shut.value[side])}><svg width="20" height="20" viewBox="0 0 16 16" fill="none" stroke="currentColor"><rect x="1.5" y="2.5" width="13" height="11" rx="2" /><path d="M10 2.5v11" /></svg></button></div>
    </div>
    <div class="pad-foot"><div class="cap history"><Do id="undo" icon={<IconUndo />} /><Do id="redo" icon={<IconRedo />} /></div><div class="pad-now"><LensRing /><Follow /></div></div></>;
}
