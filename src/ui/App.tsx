import { MediaBar } from './MediaBar';
import { aimPop, dragging, measuring } from '../scene/interact';
import { PatternPanel } from './PatternPanel';
import { ActionRing } from './ActionRing';
import { SpreadPicker } from './SpreadPicker';
import { useEffect, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { held, rem, uiScale } from '../core/view-prefs';
import { app, overlay, reportOpen, setShut, shut, sprinklePanels, upright } from './app-parts';
import { driveAsk, looking, turnAsk } from '../drive/config';
import { defaults } from '../store/defaults';
import { isDesktop, stored, toast } from '../core/platform';
import { importCheck } from '../actions';
import type { ComponentChild } from 'preact';
import { TopBar, ActionBar } from './TopBar';
import { Outliner } from './Outliner';
import { LensFrame, Panes } from './Panes';
import { DuplicateAsk } from './DuplicateAsk';
import { Inspector } from './Inspector';
import { StatsPanel } from './StatsPanel';
import { InfoPanel } from './InfoPanel';
import { EmptyStage } from './EmptyStage';
import { ViewBar } from './ViewBar';
import { ViewCube } from './ViewCube';
import { Legend } from './Legend';
import { ClearancePanel, startClearance } from './Clearance';
import { HeldValue, Stepper } from './Stepper';
import { RotateSliders } from './RotateSliders';
import { SeatStick } from './SeatStick';
import { Readout, ContextMenu, Toasts, ToolBar, Marquee, TransformTag, TypeBox, ComponentBanner, SoloBanner } from './Overlays';
import { StartScreen } from './StartScreen';

// A window loaded the first time it opens (it keeps the app's first download small).
function Lazy({ name, load }: { name: string; load: () => Promise<() => ComponentChild> }) {
  const [Page, setPage] = useState<(() => ComponentChild) | null>(null);
  useEffect(() => { load().then((p) => setPage(() => p), (e) => { overlay.value = null; if (name === 'Report') reportOpen.value = false; toast(`Could not open ${name}: ${e.message}`); }); }, []);
  return Page && <Page />;
}

function SprinklePanel({ panel }: { panel: { id: string; title: string; render: (el: HTMLElement) => void | (() => void) } }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const off = panel.render(ref.current!); return () => { if (typeof off === 'function') off(); }; }, [panel]);
  return <section class="panel sprinkle" aria-label={panel.title}><h3>{panel.title}</h3><div ref={ref} class="sprinkle-body" /></section>;
}

// Side panes are resizable by dragging their inner edge, and on an upright tablet the list by the bar under it (its height); remembered in this browser, as they are at Tight (Settings › Interface size).
const PANES = { left: 264, right: 300, list: 380 };
const paneWidths = signal<typeof PANES>({ ...PANES, ...stored('pjx:panes', {}) });
let dragged = false; // the click that ends a drag of the handle is not a tap on it
function Splitter({ side }: { side: keyof typeof PANES }) {
  const panel = side === 'list' ? null : upright.value ? 'side' : side; // what the handle folds away; the list only resizes
  const down = (e: PointerEvent) => {
    if (e.button !== 0) return;
    const list = side === 'list', from = list ? e.clientY : e.clientX, shown = document.querySelector(list ? 'aside.left' : `aside.${side}`)!.getBoundingClientRect(), start = list ? shown.height : shown.width;
    dragged = false;
    const move = (m: PointerEvent) => {
      const by = (side === 'right' ? -1 : 1) * ((list ? m.clientY : m.clientX) - from);
      if (!dragged && Math.abs(by) < 5) return;
      dragged = true;
      if (panel) { setShut(panel, start + by < 100); if (shut.value[panel]) return; } // dragged to the edge: away; out again: back
      const w = Math.min(Math.max(180 * uiScale.value, start + by),
        list ? window.innerHeight * 0.7 : Math.max(240, upright.value ? window.innerWidth - 420 : window.innerWidth / 2 - 200));
      paneWidths.value = { ...paneWidths.value, [side]: Math.round(w / uiScale.value) };
    };
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); localStorage.setItem('pjx:panes', JSON.stringify(paneWidths.value)); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    e.preventDefault();
  };
  const name = `${{ left: 'Left', right: 'Right', side: 'Side' }[panel ?? 'side']} panel handle`;
  return <><div class={`splitter ${side}`} role="separator" aria-orientation={side === 'list' ? 'horizontal' : 'vertical'} aria-label={side === 'list' ? 'Resize the list' : `Resize the ${side} pane`} title="Drag to resize" onPointerDown={down}
    onDblClick={() => { paneWidths.value = { ...paneWidths.value, [side]: PANES[side] }; localStorage.setItem('pjx:panes', JSON.stringify(paneWidths.value)); }} />
    {panel && <button class={`grab at-${side}`} aria-label={name} aria-expanded={!shut.value[panel]} onPointerDown={down} onClick={() => { if (!dragged) setShut(panel, !shut.value[panel]); dragged = false; }} />}</>;
}

export function App({ viewportHost }: { viewportHost: HTMLElement }) {
  const slot = useRef<HTMLDivElement>(null), appEl = useRef<HTMLDivElement>(null);
  const widths = paneWidths.value;
  const [dropping, setDropping] = useState(false);
  useEffect(() => { slot.current!.appendChild(viewportHost); startClearance(); }, []);

  // Drop a model or a project file anywhere on the window.
  useEffect(() => {
    let depth = 0;
    const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files');
    const enter = (e: DragEvent) => { if (hasFiles(e)) { depth++; setDropping(true); } };
    const leave = () => { depth = Math.max(0, depth - 1); if (!depth) setDropping(false); };
    const over = (e: DragEvent) => { if (hasFiles(e)) e.preventDefault(); };
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault(); depth = 0; setDropping(false);
      const files = [...(e.dataTransfer?.files ?? [])];
      if (files.length) { overlay.value = null; app.actions.importFiles(files); }
    };
    window.addEventListener('dragenter', enter); window.addEventListener('dragleave', leave);
    window.addEventListener('dragover', over); window.addEventListener('drop', drop);
    return () => { window.removeEventListener('dragenter', enter); window.removeEventListener('dragleave', leave); window.removeEventListener('dragover', over); window.removeEventListener('drop', drop); };
  }, []);

  // Settings › Window style, in the desktop app and on a tablet, each with its own choice: the web on a computer is always Classic (Edgar). Classic stays on screen until Modern has loaded.
  const pad = document.documentElement.classList.contains('touch'), modern = pad ? defaults.value.padStyle === 'modern' : isDesktop && defaults.value.windowStyle === 'modern';
  const [Shell, setShell] = useState<(() => ComponentChild) | null>(null);
  useEffect(() => { if (modern && !Shell) import('./Modern').then((m) => setShell(() => m.Modern), (e) => toast(`Could not load the Modern look: ${e.message}`)); }, [modern]);
  const own = modern && Shell, { vp } = app, mac = pad || /Mac/.test(navigator.platform);
  const wide = own && mac && vp.layout.value === 'one' && !defaults.value.ruler && typeof vp.view.value !== 'object'; // the stage goes on under the panels, except where what lies on it follows its edges

  const o = overlay.value;
  return (
    <div class={`app${own ? ` modern ${pad ? 'mac ipad' : mac ? 'mac' : 'win'}${wide ? ' wide' : ''}${measuring() ? ' measuring' : ''}${reportOpen.value ? ' reporting' : ''}${vp.layout.value === 'one' ? '' : ' split'}${pad && !app.store.selection.value.length && !reportOpen.value && !measuring() ? ' idle' : ''}${pad && held.value ? ` held${dragging.value ? ' dragging' : ''}` : ''}` : ''}${looking.value ? ' looking' : ''}${upright.value ? ' upright' : ''}${(upright.value ? ['side'] as const : ['left', 'right'] as const).map((k) => (shut.value[k] ? ` ${k}-shut` : '')).join('')}`} ref={appEl} style={{ '--lw': rem(widths.left), '--rw': rem(widths.right), '--lh': rem(widths.list) }}>
      {own ? <Shell /> : <><TopBar /><ActionBar /></>}
      <aside class="left"><Outliner /></aside>
      {upright.value && <Splitter side="list" />}
      <main class="centre">
        {!upright.value && <Splitter side="left" />}<Splitter side="right" />
        {!(own && pad) && <ViewBar />}
        <div class={`viewport-wrap${defaults.value.ruler ? ' ruled' : ''}`}><div class="viewport" data-help="viewport" ref={slot} />{defaults.value.ruler && <Lazy key="ruler" name="the ruler" load={() => import('./Ruler').then((m) => m.Ruler)} />}<LensFrame /><Panes /><ViewCube tablet={document.documentElement.classList.contains('touch') && <Lazy key="cube" name="the view controls" load={() => import('./CubeTablet').then((m) => m.TabletControls)} />} /><SeatStick />{pad && <Lazy key="by-hand" name="measuring by finger" load={() => import('./MeasureTouch').then((m) => m.MeasureTouch)} />}{!(own && pad) && vp.layout.value === 'one' && !measuring() && !reportOpen.value && <Lazy key="ring" name="the lens ring" load={() => import('./LensRing').then((m) => m.LensRing)} />}<Legend /><EmptyStage /><ComponentBanner /><SoloBanner /><ClearancePanel /><MediaBar />{importCheck.value && <Lazy key="import-check" name="the size check" load={() => import('./ImportCheck').then((m) => m.ImportCheck)} />}</div>{aimPop.value && <Lazy key="aim" name="the aim point" load={() => import('./AimPop').then((m) => m.AimPop)} />}<PatternPanel />
        <div class="centre-foot">{reportOpen.value && <Lazy key="strip" name="Report" load={() => import('./ReportStrip').then((m) => m.ReportStrip)} />}<ToolBar /></div>
      </main>
      <aside class={`right${reportOpen.value ? ' for-report' : ''}`}>{/* the report takes the place of the inspector while it is open */}
        {reportOpen.value && <Lazy key="report" name="Report" load={() => import('./ReportPanel').then((m) => m.ReportPanel)} />}
        <Inspector />
        <StatsPanel />
        {sprinklePanels.value.map((p) => <SprinklePanel key={p.id} panel={p} />)}
        <InfoPanel />
      </aside>
      <Readout />
      <Marquee /><TransformTag />
      <TypeBox />
      <Stepper />
      <HeldValue />
      <RotateSliders />
      <ContextMenu />
      <ActionRing />
      <DuplicateAsk />
      {o === 'start' && <StartScreen />}
      {o === 'wizard' && <Lazy key="wizard" name="Presets" load={() => import('./Wizard').then((m) => m.Wizard)} />}
      {o === 'versions' && <Lazy key="versions" name="Earlier versions" load={() => import('./Versions').then((m) => m.Versions)} />}
      {(o === 'defaults' || o === 'home-settings') && <Lazy key="settings" name="Settings" load={() => import('./Defaults').then((m) => m.DefaultsPage)} />}
      {o === 'map' && <Lazy key="map" name="the project map" load={() => import('./ZoneMap').then((m) => m.ZoneMap)} />}
      {o === 'warp' && <Lazy key="warp" name="Warp preview" load={() => import('./WarpPreview').then((m) => m.WarpPreview)} />}
      {o === 'ndi' && <Lazy key="ndi" name="NDI source" load={() => import('./NdiPicker').then((m) => m.NdiPicker)} />}
      {o === 'disclaimer' && <Lazy key="disclaimer" name="the disclaimer" load={() => import('./Disclaimer').then((m) => m.Disclaimer)} />}
      {o === 'share' && <Lazy key="share" name="Share preview" load={() => import('./ShareDialog').then((m) => m.ShareDialog)} />}
      {turnAsk.value && <div class="turn-ask" role="alert"><span><strong>{turnAsk.value.name}</strong> {turnAsk.value.name.startsWith('You') ? 'ask' : 'asks'} to edit this project</span>
        <button class="btn primary" data-help="drive.approve" onClick={turnAsk.value.yes}>Approve</button><button class="btn" data-help="drive.refuse" onClick={turnAsk.value.no}>Not now</button></div>}
      {driveAsk.value && <Lazy key="drive-ask" name="Question" load={() => import('./DriveParts').then((m) => m.DriveAsk)} />}
      {o === 'symmetry' && <Lazy key="symmetry" name="Symmetry" load={() => import('./SymmetryPicker').then((m) => m.SymmetryPicker)} />}
      {o === 'spread' && <SpreadPicker />}
      {o === 'model-editor' && <Lazy key="model-editor" name="the projector editor" load={() => import('./ModelEditor').then((m) => m.ModelEditor)} />}
      {o === 'guide' && <Lazy key="guide" name="the user guide" load={() => import('./Guide').then((m) => m.Guide)} />}
      {dropping && <div class="dropzone"><p>Drop to import<br /><span class="muted">OBJ, GLB, glTF, DAE, FBX, SKP, a projector table (.csv) or a .pjx project</span></p></div>}
      <Toasts />
    </div>
  );
}
