// Settings: five tabs on top, below them the open tab's rows. A row shows its name and what it is set to, and opens under itself, one at a time. Loaded when first opened, so the tabs' help is registered here, not in help-text.ts.
import type { ComponentChildren } from 'preact';
import { app, overlay, settingsRow, settingsTab, type SettingsTab } from './app-parts';
import { emptyProject } from '../model/project';
import { ACCENT, defaults, factory, resetDefaults } from '../store/defaults';
import { registerHelp } from './help';
import { IconChevron, IconClose, IconEye, IconGrip, IconRuler } from './icons';
import { IconAbout, IconKeys, IconLook, IconShare } from './section-icons';
import { KIND_NAMES, dragProps, kindOf, resetSections, sectionName, sectionOrder, setStartsOpen, startsOpen, type Kind } from './sections';
import { LENGTH_UNITS, fmtLen, lenFactor, lenLabel } from '../core/length';
import { LOOK_NAMES, lookCss, RAMP_NAMES, rampBar } from '../analysis/looks';
import { floorGrid } from '../model/floor-grid';
import { SIZES, type UiSize } from '../core/view-prefs';
import { signal } from '@preact/signals';
import { useEffect, useRef, useState } from 'preact/hooks';
import { isDesktop } from '../actions';
import { connectorOn, connectorState, connectorKey, connectorLast, parseKey } from '../connector/bridge';
import { openGuideAt } from './Guide';
import { driveConfig } from '../drive/config';
import { Shortcuts } from './Shortcuts';
import { DriveSettings } from './DriveSettings';
import { AccessSettings } from './AccessSettings';
import { LicensesPage } from './Licenses';
import { accessIds, kept, lock } from '../access/access';
import { savedWith } from '../access/my-settings';
import { UpdateButton, updateState, version } from './update';

export const CONNECTOR_TEXT = {
  off: 'Off: Claude cannot see or change anything in PJxSim.',
  'no-key': isDesktop ? 'No connector key yet: install the PJxSim connector in Claude, then start Claude once.' : 'Paste the connector key below.',
  waiting: 'Waiting for Claude: start Claude Desktop (or Claude Code) with the PJxSim connector.',
  connected: 'Connected: Claude can use PJxSim. Every change it makes is an undo step labelled “Claude: …”.',
  'bad-key': 'Claude is running but the key does not match: paste the key from connector.json again.',
} as const;

// The GPU the 3D view runs on, as the browser reports it (a built-in chip here explains a slow view).
const gpuName = () => {
  const r = app.vp.renderer as any;
  if (r.isWebGPURenderer && r.backend.isWebGPUBackend) {
    const i = r.backend.device?.adapterInfo ?? {};
    return `WebGPU · ${[i.vendor, i.architecture, i.description].filter(Boolean).join(' ') || 'unknown GPU'}`;
  }
  const gl: WebGLRenderingContext = r.isWebGPURenderer ? r.backend.gl : r.getContext();
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  return `${r.isWebGPURenderer ? 'WebGL 2 (WebGPU not available here)' : 'WebGL 2'} · ${String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER))}`;
};

// The tabs, in order, and the rows help shows for each. A new row needs a Row in its tab below and a line in ROW_TIPS.
const TABS = [['look', 'Look', 'Size, colours and the coverage look', IconLook], ['view', 'View', 'Beams, floor grid, speed and renderer of the 3D view', IconEye], ['working', 'Working', 'Units, snapping, autosave and the inspector', IconRuler],
  ['shortcuts', 'Shortcuts', 'The key of every button', IconKeys],
  ['sharing', 'Sharing', 'Shared folder, access codes and Claude', IconShare], ['about', 'About', 'Version, licenses and reset', IconAbout]] as const;
for (const [id, name, tip] of TABS) registerHelp(`settings.tab.${id}`, { name, tip });
const ROW_TIPS = { size: 'How big the text, buttons and panels are', window: 'Classic, or the look of a Mac or Windows 11 app', accent: 'The colour of what is on', dimension: 'The colour of new dimensions', stage: 'How dark or bright the 3D view is behind the scene', coverage: 'How Coverage paints the light', ramp: 'The colours of Brightness and Pixels', grid: 'Size of the squares and of the whole grid', renderer: 'How the 3D view is drawn', units: 'Lengths in fields and readouts', snapping: 'Snap steps new projects start with', autosave: 'Save the project by itself',
  inspector: 'Order of the inspector sections', drive: 'Projects on Google Drive, on every device', access: 'Who may use PJxSim', claude: 'Let Claude operate PJxSim', version: 'Look for a newer version', licenses: 'The open source parts PJxSim is made with', reset: 'Back to the built-in settings' };
for (const [id, tip] of Object.entries(ROW_TIPS)) registerHelp(`settings.row.${id}`, { tip });
const ACCENTS = [['Red', ACCENT], ['Orange', '#ff9500'], ['Yellow', '#ffd60a'], ['Green', '#34c759'], ['Cyan', '#32ade6'], ['Blue', '#4f8bff'], ['Purple', '#a78bfa'], ['Pink', '#ff5fa2'], ['Grey', '#b0b0b0']] as const;
const ACCENT_DESC = 'The colour of the buttons and tabs that are on and of what you select in the 3D view, in this app only: projects, reports and share previews stay as they are. Red is the default. A very dark colour is shown lighter, so it stays visible.';
for (const [n] of ACCENTS) registerHelp(`settings.accent.${n}`, { name: `Accent colour: ${n}`, tip: n === 'Red' ? 'Red (default)' : n, desc: ACCENT_DESC });
registerHelp('settings.accent.custom', { name: 'Accent colour: your own', tip: 'Pick any colour', desc: ACCENT_DESC });
for (const [k, [n, by]] of Object.entries(SIZES)) registerHelp(`settings.size.${k}`, { name: `Interface size: ${n}`, tip: by === 1 ? 'The smallest size (default)' : `Everything ${Math.round(by * 100 - 100)} % bigger`,
  desc: 'How big the text, buttons, fields and panels are, in this app only: projects, reports and share previews stay as they are. Tight leaves the most room for the 3D view; Airy and Comfy are easier to read on a 4K screen.' });
registerHelp('Reset all settings', { tip: 'Back to the built-in settings', desc: 'Every setting in this window goes back to how PJxSim came, the inspector order and shortcuts too, on every device where you sign in. The Claude connector and your projects stay as they are.' });

// "group-block" lets the help find "Units › mm" by the row's name.
function Row({ id, name, value, children }: { id: keyof typeof ROW_TIPS | `keys.${string}`; name: string; value?: string; children: ComponentChildren }) {
  const open = settingsRow.value === id;
  return <section class="group-block set-item">
    <button class="set-top" id={`set-top-${id}`} data-help={`settings.row.${id}`} aria-label={name} aria-expanded={open} onClick={() => { settingsRow.value = open ? '' : id; }}><h4>{name}</h4>{!open && value && <span class="value">{value}</span>}<IconChevron size={12} /></button>
    {open && <div class="set-in" role="region" aria-labelledby={`set-top-${id}`}>{children}</div>}</section>;
}
const Note = ({ children }: { children: ComponentChildren }) => <p class="muted small">{children}</p>;
// A part of a long row: its title, its settings, its note.
const Card = ({ title, note, children }: { title?: string; note?: ComponentChildren; children: ComponentChildren }) => <div class="set-card">{title && <h5>{title}</h5>}{children}{note && <Note>{note}</Note>}</div>;
// Buttons in a line, one of them on.
const Choose = <T extends string | number>({ label, list, on, set, help }: { label: string; list: readonly (readonly [T, string])[]; on: T; set: (v: T) => void; help?: string }) => <div class="choose" role="radiogroup" aria-label={label}>
  {list.map(([v, n]) => <button key={v} role="radio" aria-checked={on === v} class={on === v ? 'on' : ''} data-help={help && `${help}${v}`} onClick={() => set(v)}>{n}</button>)}</div>;
const Switch = ({ label, on, set }: { label: string; on: boolean; set: (v: boolean) => void }) =>
  <label class="check set-row"><span>{label}</span><input type="checkbox" checked={on} onChange={(e) => set(e.currentTarget.checked)} /></label>;

const set = (patch: Partial<typeof defaults.value>) => { defaults.value = { ...defaults.value, ...patch }; };

const nameOf = <T,>(list: readonly (readonly [T, string])[], v: T) => list.find(([k]) => k === v)?.[1];

const pad = document.documentElement.classList.contains('touch'), mac = /Mac/.test(navigator.platform), STYLES = [['classic', 'Classic'], ['modern', 'Modern']] as const;
registerHelp('settings.window.classic', { name: 'Window style: Classic', tip: `The bars PJxSim came with${pad ? '' : ' (default)'}` });
registerHelp('settings.window.modern', { name: 'Window style: Modern', tip: pad ? 'The look of an iPad app (default)' : mac ? 'The look of a Mac app' : 'The look of a Windows 11 app', desc: `The same tools and panels, arranged as in the other apps of this device. New things are ${pad ? 'in the Assets tab' : 'under Insert'}. Your projects, reports and the Dashboard stay as they are.` });
function Look() {
  const d = defaults.value, accent = ACCENTS.find(([, c]) => c === d.accent)?.[0], sizes = (Object.keys(SIZES) as UiSize[]).map((k) => [k, SIZES[k][0]] as const);
  return <>
    <Row id="size" name="Interface size" value={nameOf(sizes, d.uiSize)}>
      <Choose label="Interface size" list={sizes} on={d.uiSize} set={(uiSize) => set({ uiSize })} help="settings.size." />
      <Note>How big the text, buttons and panels are. Airy or Comfy for a 4K screen.</Note></Row>
    {(isDesktop || pad) && <Row id="window" name="Window style" value={nameOf(STYLES, pad ? d.padStyle : d.windowStyle)}>
      <Choose label="Window style" list={STYLES} on={pad ? d.padStyle : d.windowStyle} set={(v) => set(pad ? { padStyle: v } : { windowStyle: v })} help="settings.window." />
      <Note>Modern follows {pad ? 'the iPad: the 3D view fills the screen, and the panels and tools float on it' : mac ? 'the Mac: menus, one tool bar and floating panels' : 'Windows 11: menus in the title bar, a command bar and a rail'}. Classic is the layout PJxSim came with.{!pad && ' The web version on a computer always uses Classic.'}</Note></Row>}
    <Row id="accent" name="Accent colour" value={accent ?? 'Your own'}>
      <div class="accents" role="radiogroup" aria-label="Accent colour">
        {ACCENTS.map(([n, c]) => <button key={n} role="radio" aria-label={n} aria-checked={d.accent === c} class={d.accent === c ? 'on' : ''} data-help={`settings.accent.${n}`} style={{ background: c }} onClick={() => set({ accent: c })} />)}
        <label class={accent ? '' : 'on'} data-help="settings.accent.custom" style={accent ? undefined : { background: d.accent }}><input type="color" aria-label="Your own accent colour" data-help="settings.accent.custom" value={d.accent} onInput={(e) => set({ accent: e.currentTarget.value })} /></label>
      </div></Row>
    <Row id="dimension" name="Dimensions" value={`${d.measureSize} px`}>
      <label class="f set-row" data-help="Default dimension colour"><span>Colour</span><input type="color" aria-label="Default dimension colour" value={d.measureColor} onInput={(e) => set({ measureColor: e.currentTarget.value })} /></label>
      <label class="f set-row" data-help="Default origin colour"><span>From origin colour</span><input type="color" aria-label="Default origin colour" value={d.originColor} onInput={(e) => set({ originColor: e.currentTarget.value })} /></label>
      <label class="f set-row" data-help="Default angle colour"><span>Angle colour</span><input type="color" aria-label="Default angle colour" value={d.angleColor} onInput={(e) => set({ angleColor: e.currentTarget.value })} /></label>
      <label class="f set-row" data-help="Default arc length colour"><span>Arc length colour</span><input type="color" aria-label="Default arc length colour" value={d.arcColor} onInput={(e) => set({ arcColor: e.currentTarget.value })} /></label>
      <label class="f set-row" data-help="Default dimension text size"><span>Text size <i>px</i></span><input class="field" type="number" step="any" data-steps={1} data-reset={factory().measureSize} min="6" aria-label="Default dimension text size" value={d.measureSize}
        onChange={(e) => { const v = Math.round(+e.currentTarget.value); if (v >= 6) set({ measureSize: v }); else e.currentTarget.value = String(d.measureSize); }} /></label>
      <Note>For every dimension without a colour or text size of its own.{pad && ' On the iPad the text is drawn at 75% of this size.'}</Note></Row>
    <Row id="stage" name="Scene background" value={`${d.backdrop} %`}>
      <label class="set-row stage"><span>Dark</span><input type="range" data-help="settings.stage" min={0} max={100} step={1} value={d.backdrop} aria-label="Scene background" aria-valuetext={`${d.backdrop} %`} onInput={(e) => set({ backdrop: +e.currentTarget.value })} /><span>Bright</span></label>
      <div class="set-row"><span>{d.backdrop} %</span><button class="btn" data-help="settings.stageReset" disabled={d.backdrop === factory().backdrop} onClick={() => set({ backdrop: factory().backdrop })}>Use default</button></div>
      <Note>Used in the 3D view, and in the pictures of reports and share previews.</Note></Row>
    <Row id="coverage" name="Coverage look" value={nameOf(LOOK_NAMES, d.look)}>
      <div class="looks" role="radiogroup" aria-label="Coverage look" data-help="settings.look">
        {LOOK_NAMES.map(([k, n]) => { const on = d.look === k, c = lookCss(k) ?? { light: 'linear-gradient(90deg, #ff6b4a 50%, #3fb6ff 50%)', over: 'repeating-linear-gradient(45deg, #d4d4d4 0 3px, #808080 3px 6px)', shadow: 'repeating-linear-gradient(45deg, #b3141b 0 3px, #2a2a2a 3px 6px)' };
          return <button key={k} role="radio" aria-checked={on} class={on ? 'on' : ''} data-help="settings.look" onClick={() => set({ look: k })}>
            <span class="strip"><i style={{ background: c.light }} /><i style={{ background: c.over }} /><i style={{ background: c.shadow }} /></span>{n}</button>; })}
      </div>
      <Note>Used in every project, report and share preview. Each strip shows lit, overlap and shadow.</Note></Row>
    <Row id="ramp" name="Map colours" value={nameOf(RAMP_NAMES, d.ramp)}>
      <div class="looks" role="radiogroup" aria-label="Map colours">
        {RAMP_NAMES.map(([k, n]) => <button key={k} role="radio" aria-checked={d.ramp === k} class={d.ramp === k ? 'on' : ''} data-help="settings.ramp" onClick={() => set({ ramp: k })}><span class="strip"><i style={{ background: rampBar(k) }} /></span>{n}</button>)}
      </div>
      <Note>For Brightness, Pixel size and Pixel density, with their legend, histogram and reports. Low values are on the left.</Note></Row>
  </>;
}

registerHelp('settings.gridCell', { name: 'Square size', tip: 'How wide one square of the floor grid is', desc: 'Pick what you measure in, such as 500 mm or 1 m. The lines count from 0, 0, so a line always runs through the middle.' });
registerHelp('settings.gridSize', { name: 'Total size', tip: 'How wide the whole floor grid is', desc: 'From edge to edge, in both directions, with 0, 0 in the middle. The grid has whole squares, so it can end a little wider or narrower; the line below says how big it is drawn.' });
function FloorGrid() {
  const d = defaults.value, k = lenFactor(), inch = d.units === 'in', g = floorGrid(d.gridCell, d.gridSize), start = factory();
  const field = (id: 'gridCell' | 'gridSize', name: string, step: number) => <label class="f set-row" data-help={`settings.${id}`}><span>{name} <i>{lenLabel()}</i></span><input class="field" type="number" step="any" data-steps={step} data-reset={+(start[id] * k).toFixed(4)} min="0" aria-label={name} data-help={`settings.${id}`} value={+(d[id] * k).toFixed(4)}
    onChange={(e) => { const v = +e.currentTarget.value / k; if (v > 0) set({ [id]: v }); else e.currentTarget.value = String(+(d[id] * k).toFixed(4)); }} /></label>;
  return <>
    {field('gridCell', 'Square size', inch ? 1 : 0.1 * k)}{field('gridSize', 'Total size', inch ? 12 : k)}
    <Note>Drawn now: {g.squares} × {g.squares} squares, {fmtLen(g.size)} wide. Used in every project, and in the pictures of reports and share previews.</Note>
  </>;
}

const RENDERERS = [['webgl', 'WebGL (classic)'], ['webgpu', 'WebGPU (beta)']] as const;
function View() {
  const d = defaults.value;
  return <>
    <Switch label="Projector beams" on={d.beams} set={(beams) => set({ beams })} />
    <Switch label="Fast view" on={d.fastView} set={(fastView) => set({ fastView })} />
    <Switch label="Plain projector bodies while moving" on={d.quickBodies} set={(quickBodies) => set({ quickBodies })} />
    <Row id="grid" name="Floor grid" value={`${fmtLen(d.gridCell)} squares`}><FloorGrid /></Row>
    <Row id="renderer" name="Renderer" value={nameOf(RENDERERS, d.renderer)}>
      <Choose label="Renderer" list={RENDERERS} on={d.renderer} set={(renderer) => set({ renderer })} />
      {d.renderer !== ((app.vp.renderer as any).isWebGPURenderer ? 'webgpu' : 'webgl') && <button class="set-row" onClick={() => location.reload()}>Restart the 3D view now</button>}
      <div class="set-row"><span>Drawing with</span><span class="muted value">{gpuName()}</span></div>
      <Note>A change takes effect when the app restarts. The desktop app asks Windows for the fast graphics chip. If a built-in chip (Intel, AMD Radeon Graphics) or Microsoft Basic Render is named here, plug the laptop in and update its graphics driver.</Note></Row>
  </>;
}

const MINUTES = [0, 1, 5, 10, 15, 30, 60].map((m) => [m, m ? `${m} min` : 'Off'] as const);
function Working() {
  const d = defaults.value, unit = LENGTH_UNITS.map(([u, n]) => [u, n] as const), step = +(d.snap.move * lenFactor()).toFixed(4);
  return <>
    <Row id="units" name="Units" value={nameOf(unit, d.units)}><Choose label="Length units" list={unit} on={d.units} set={(units) => set({ units })} /><Note>Lengths in fields and readouts. Files and sprinkles keep metres.</Note></Row>
    <Row id="snapping" name="Snapping" value={d.snap.on ? `${step} ${lenLabel()}, ${d.snap.rotateDeg}°` : 'Off'}><Snapping /></Row>
    <Row id="autosave" name="Autosave" value={nameOf(MINUTES, d.autosave)}><Choose label="Autosave every" list={MINUTES} on={d.autosave} set={(autosave) => set({ autosave })} help="settings.autosave." />
      <Note>{isDesktop ? 'Saves the open project to its own file or the shared folder when it has changes. Save a new project once yourself first.' : 'Saves the open project to the shared folder when it has changes. Save a new project there once yourself first. A browser can’t write to a .pjx file on its own.'}</Note></Row>
    <Row id="inspector" name="Inspector sections"><InspectorLayout /></Row>
  </>;
}

// The order of the inspector's sections and which start open, per kind of item. Opens on the kind that is selected.
function InspectorLayout() {
  const [kind, setKind] = useState<Kind>(() => {
    const ids = app.store.selection.value, item = ids.length === 1 && app.actions.allItems().find((x) => x.id === ids[0]);
    return ids.length > 1 ? 'multi' : (item && kindOf(item)) || 'projector';
  });
  const drag = dragProps(kind);
  return <>
    <label class="f set-row"><span>Sections for</span><select class="field" value={kind} onChange={(e) => setKind(e.currentTarget.value as Kind)}>
      {Object.entries(KIND_NAMES).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
      <ul class="section-list">{sectionOrder(kind).map((s) => <li key={s} class="set-row" data-section={s} data-help="settings.section" tabIndex={0} {...drag}>
        <span class="grip"><IconGrip size={12} /></span><span class="name">{sectionName(s)}</span>
        <label class="check" data-help="settings.sectionOpen">Open <input type="checkbox" aria-label={`${sectionName(s)} starts open`} data-help="settings.sectionOpen" checked={startsOpen(kind, s)} onChange={(e) => setStartsOpen(kind, s, e.currentTarget.checked)} /></label>
      </li>)}</ul>
      <button class="set-row" onClick={() => resetSections(kind)}>Reset these sections</button>
    <Note>Drag the sections into the order you want and switch off the ones that should start folded. You can also drag them by their titles in the inspector itself. Each kind of item has its own order, used in every project.</Note>
  </>;
}

const START = emptyProject().settings.snap;
function Snapping() {
  const { snap } = defaults.value, setSnap = (patch: Partial<typeof snap>) => set({ snap: { ...snap, ...patch } });
  return <>
      <Switch label="Snap on" on={snap.on} set={(on) => setSnap({ on })} />
      <label class="f set-row"><span>Move step <i>{lenLabel()}</i></span><input class="field" type="number" step="any" data-steps={defaults.value.units === 'mm' ? 10 : 1} data-reset={+(START.move * lenFactor()).toFixed(4)} min="0" aria-label="Default move snap" value={+(snap.move * lenFactor()).toFixed(4)}
        onChange={(e) => setSnap({ move: Math.max(0.001, +e.currentTarget.value / lenFactor() || 0.1) })} /></label>
      <label class="f set-row"><span>Rotate step <i>°</i></span><input class="field" type="number" step="1" data-reset={START.rotateDeg} min="0.1" aria-label="Default rotate snap in degrees" value={snap.rotateDeg}
        onChange={(e) => setSnap({ rotateDeg: Math.max(0.1, +e.currentTarget.value || 15) })} /></label>
    {overlay.value !== 'home-settings' && <button class="set-row" onClick={() => app.store.commit('Snap from defaults', (p) => { p.settings.snap = { ...defaults.value.snap }; })}>Use in this project</button>}
    <Note>The steps a new project starts with.{overlay.value !== 'home-settings' && ' Use in this project gives the open one the same.'}</Note>
  </>;
}

const Claude = () => <>
  <Card title="Connection" note="Only this computer can connect (127.0.0.1), and only with the key.">
    <Switch label="Let Claude use PJxSim" on={connectorOn.value} set={(on) => { connectorOn.value = on; }} />
    <p class="set-row" role="status"><span><span class={`claude-dot ${connectorState.value}`} /> {CONNECTOR_TEXT[connectorState.value]}{connectorState.value === 'connected' && connectorLast.value ? ` Last: ${connectorLast.value}.` : ''}</span></p>
  </Card>
  <Card title="Key" note={isDesktop && 'The app reads the key by itself; paste one only to override it.'}>
    <label class="f set-row"><span>Connector key</span>
      <input class="field wide" type="password" autocomplete="off" aria-label="Connector key" placeholder="From .pjxsim/connector.json in your home folder" value={connectorKey.value}
        onChange={(e) => { const v = e.currentTarget.value.trim(); connectorKey.value = !v || parseKey(v) ? v : connectorKey.value; }} /></label>
    {connectorKey.value && !parseKey(connectorKey.value) && <p class="set-row warn">That is not a connector key.</p>}
  </Card>
  <Card title="Help" note="Opens the user guide."><button class="set-row" onClick={() => openGuideAt('32-claude-connector.md')}>How to set up</button></Card>
</>;


const seesAccess = () => lock ? kept.value?.owner : accessIds();
const Sharing = () => <>
  <Row id="drive" name="Shared folder" value={driveConfig.value ? 'Set up' : 'Not set up'}><DriveSettings Card={Card} /></Row>
  {seesAccess() && <Row id="access" name="Access codes" value={lock ? 'Locked' : 'Open for everyone'}><AccessSettings Card={Card} /></Row>}
  <Row id="claude" name="Claude connector" value={{ off: 'Off', 'no-key': 'No key yet', waiting: 'Waiting', connected: 'Connected', 'bad-key': 'Wrong key' }[connectorState.value]}><Claude /></Row>
</>;

const About = () => <>
  <Row id="version" name="Version" value={version.value}>
    <div class="set-row"><span>Version {version.value}</span><UpdateButton class="small" /></div>
    <p class="muted small" role="status">{updateState.value || (isDesktop ? 'Saves your work, installs the new build and restarts.' : 'Looks for a newer version. If there is one, the page reloads with your work kept.')}</p></Row>
  <Row id="licenses" name="Open source licenses"><LicensesPage Card={Card} /></Row>
  <Row id="reset" name="Reset"><button class="set-row danger" onClick={resetDefaults}>Reset all settings</button><Note>{savedWith.value ? 'On every device where you sign in, since your settings go with your account.' : 'Settings are kept on this device, not in the project.'} Your projects and the Claude connector stay as they are.</Note></Row>
</>;

const PAGES: Record<SettingsTab, () => ComponentChildren> = { look: Look, view: View, working: Working, shortcuts: () => <Shortcuts Row={Row} />, sharing: Sharing, about: About };

export function DefaultsPage() {
  const home = overlay.value === 'home-settings', close = () => { overlay.value = home ? 'start' : null; }, tab = settingsTab.value, Page = PAGES[tab];
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => { bar.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, [tab]); // a narrow window shows only some of the tabs
  const onKeyDown = (e: KeyboardEvent) => { // ← / → / Home / End move through the tabs
    const i = TABS.findIndex(([id]) => id === tab), n = TABS.length;
    const to = { ArrowRight: (i + 1) % n, ArrowDown: (i + 1) % n, ArrowLeft: (i + n - 1) % n, ArrowUp: (i + n - 1) % n, Home: 0, End: n - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault(); e.stopPropagation();
    settingsTab.value = TABS[to][0];
    bar.current!.querySelectorAll<HTMLElement>('[role=tab]')[to].focus();
  };
  return (
    <div class={`overlay${home ? ' home-backdrop' : ''}`} role="dialog" aria-label="Settings" onClick={(e) => e.target === e.currentTarget && close()}>
      <div class="dialog settings">
        <header><h2>Settings</h2><button class="btn icon ghost" aria-label="Close settings" onClick={close}><IconClose /></button></header>
        <div class="set-tabs" ref={bar} role="tablist" aria-label="Settings" onKeyDown={onKeyDown}>
          {TABS.map(([id, name, , Icon]) => <button key={id} role="tab" id={`set-${id}`} aria-selected={id === tab} aria-controls="set-page" tabIndex={id === tab ? 0 : -1} data-help={`settings.tab.${id}`}
            onClick={() => { settingsTab.value = id; }}><Icon size={14} />{name}</button>)}
        </div>
        <div class="set-page" key={tab} id="set-page" role="tabpanel" aria-labelledby={`set-${tab}`}><Page />
          {tab !== 'sharing' && tab !== 'about' && <p class="muted small saved-with" role="status">{savedWith.value ? `Saved with ${savedWith.value}. The same on every device where you sign in.` : 'Saved on this device.'}</p>}</div>
      </div>
    </div>
  );
}
