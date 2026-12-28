// Settings: tabs on top, the open tab's cards below, each with its name and note on the left and its settings on the right. Loaded when first opened, so the tabs' help is registered here, not in help-text.ts.
import type { ComponentChildren } from 'preact';
import { app, overlay, settingsTab } from './app-parts';
import { ACCENT, defaults, resetDefaults } from '../store/defaults';
import { registerHelp } from './help';
import { IconGrip } from './icons';
import { KIND_NAMES, dragProps, kindOf, resetSections, sectionName, sectionOrder, setStartsOpen, startsOpen, type Kind } from './sections';
import { LENGTH_UNITS, lenFactor, lenLabel } from '../core/length';
import { LOOK_NAMES, lookCss } from '../analysis/looks';
import { SIZES, type UiSize } from '../core/view-prefs';
import { signal } from '@preact/signals';
import { useEffect, useRef, useState } from 'preact/hooks';
import { isDesktop } from '../actions';
import { connectorOn, connectorState, connectorKey, connectorLast, parseKey } from '../connector/bridge';
import { openGuideAt } from './Guide';
import { DriveSettings } from './DriveSettings';
import { AccessSettings } from './AccessSettings';
import { LicensesPage } from './Licenses';
import { accessIds, kept, lock } from '../access/access';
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

// The tabs, in order. A new one needs a line here and its cards in PAGES.
const TABS = [
  ['general', 'General', 'Updates, interface size, autosave, units, accent and dimension colour, beams, reset'], ['look', 'Coverage look', 'How Coverage paints the light'], ['graphics', 'Graphics', 'Renderer and speed'],
  ['inspector', 'Inspector', 'Order of the inspector sections'], ['snapping', 'Snapping', 'Snap steps new projects start with'],
  ['drive', 'Shared folder', 'Projects on Google Drive, on every device'], ['access', 'Access codes', 'Who may use PJxSim'], ['claude', 'Claude connector', 'Let Claude operate PJxSim'],
  ['licenses', 'Licenses', 'The open source parts PJxSim is made with'],
] as const;
for (const [id, name, tip] of TABS) registerHelp(`settings.tab.${id}`, { name, tip });
const ACCENTS = [['Red', ACCENT], ['Orange', '#ff9500'], ['Yellow', '#ffd60a'], ['Green', '#34c759'], ['Cyan', '#32ade6'], ['Blue', '#4f8bff'], ['Purple', '#a78bfa'], ['Pink', '#ff5fa2'], ['Grey', '#b0b0b0']] as const;
const ACCENT_DESC = 'The colour of the buttons and tabs that are on, in this app only: projects, reports and share previews stay as they are. Red is the default. A very dark colour is shown lighter, so it stays visible.';
for (const [n] of ACCENTS) registerHelp(`settings.accent.${n}`, { name: `Accent colour: ${n}`, tip: n === 'Red' ? 'Red (default)' : n, desc: ACCENT_DESC });
registerHelp('settings.accent.custom', { name: 'Accent colour: your own', tip: 'Pick any colour', desc: ACCENT_DESC });
for (const [k, [n, by]] of Object.entries(SIZES)) registerHelp(`settings.size.${k}`, { name: `Interface size: ${n}`, tip: by === 1 ? 'The smallest size (default)' : `Everything ${Math.round(by * 100 - 100)} % bigger`,
  desc: 'How big the text, buttons, fields and panels are, in this app only: projects, reports and share previews stay as they are. Tight leaves the most room for the 3D view; Airy and Comfy are easier to read on a 4K screen.' });
registerHelp('Reset all settings', { tip: 'Back to the built-in settings', desc: 'Every setting in this window goes back to how PJxSim came, the inspector order too. The Claude connector and your projects stay as they are.' });

// A card: its title and a note on the left, its rows on the right. "group-block" lets the help find "Units › mm".
const Card = ({ title, note, children }: { title?: string; note?: ComponentChildren; children: ComponentChildren }) => <section class="group-block set-group">
  <div class="set-head">{title && <h4>{title}</h4>}{note && <p class="muted small">{note}</p>}</div><div class="set-card">{children}</div></section>;
const Switch = ({ label, on, set }: { label: string; on: boolean; set: (v: boolean) => void }) =>
  <label class="check set-row"><span>{label}</span><input type="checkbox" checked={on} onChange={(e) => set(e.currentTarget.checked)} /></label>;

const set = (patch: Partial<typeof defaults.value>) => { defaults.value = { ...defaults.value, ...patch }; };

function General() {
  const d = defaults.value, own = !ACCENTS.some(([, c]) => c === d.accent);
  return <>
    <Card title="Update" note={<span role="status">{updateState.value || (isDesktop ? 'Saves your work, installs the new build and restarts.' : 'Looks for a newer version. If there is one, the page reloads with your work kept.')}</span>}>
      <div class="set-row"><span>Version {version.value}</span><UpdateButton class="small" /></div>
    </Card>
    <Card title="Interface size" note="How big the text, buttons and panels are. Airy or Comfy for a 4K screen.">
      <div class="set-row"><div class="seg" role="radiogroup" aria-label="Interface size">
        {(Object.keys(SIZES) as UiSize[]).map((k) => <button key={k} role="radio" aria-checked={d.uiSize === k} class={d.uiSize === k ? 'on' : ''} data-help={`settings.size.${k}`} onClick={() => set({ uiSize: k })}>{SIZES[k][0]}</button>)}
      </div></div>
    </Card>
    <Card title="Saving" note={isDesktop ? 'Saves the open project to its own file or the shared folder when it has changes. Save a new project once yourself first.' : 'Saves the open project to the shared folder when it has changes. Save a new project there once yourself first. A browser can’t write to a .pjx file on its own.'}>
      <label class="f set-row"><span>Autosave every</span><select class="field" value={d.autosave} onChange={(e) => set({ autosave: +e.currentTarget.value })}>
        {[0, 1, 5, 10, 15, 30, 60].map((m) => <option key={m} value={m}>{m ? `${m} min` : 'Off'}</option>)}</select></label>
    </Card>
    <Card title="Units" note="Lengths in fields and readouts. Files and sprinkles keep metres.">
      <div class="set-row"><div class="seg" role="radiogroup" aria-label="Length units">
        {LENGTH_UNITS.map(([u, n]) => <button key={u} role="radio" aria-checked={d.units === u} class={d.units === u ? 'on' : ''} onClick={() => set({ units: u })}>{n}</button>)}
      </div></div>
    </Card>
    <Card title="View" note="With beams off, only the selected projector shows its beam.">
      <div class="set-row"><span>Accent colour</span><div class="accents" role="radiogroup" aria-label="Accent colour">
        {ACCENTS.map(([n, c]) => <button key={n} role="radio" aria-label={n} aria-checked={d.accent === c} class={d.accent === c ? 'on' : ''} data-help={`settings.accent.${n}`} style={{ background: c }} onClick={() => set({ accent: c })} />)}
        <label class={own ? 'on' : ''} data-help="settings.accent.custom" style={own ? { background: d.accent } : undefined}><input type="color" aria-label="Your own accent colour" data-help="settings.accent.custom" value={d.accent} onInput={(e) => set({ accent: e.currentTarget.value })} /></label>
      </div></div>
      <label class="f set-row"><span>Dimension colour</span><input type="color" aria-label="Default dimension colour" value={d.measureColor} onInput={(e) => set({ measureColor: e.currentTarget.value })} /></label>
      <Switch label="Projector beams" on={d.beams} set={(beams) => set({ beams })} />
    </Card>
    <Card title="Reset" note="Settings are kept on this computer, not in the project. The Claude connector is not reset.">
      <button class="set-row danger" onClick={resetDefaults}>Reset all settings</button>
    </Card>
  </>;
}

const Look = () => <Card title="Colours" note="Used in every project, report and share preview. Each strip shows lit, overlap and shadow.">
  <div class="looks" role="radiogroup" aria-label="Coverage look" data-help="settings.look">
    {LOOK_NAMES.map(([k, n]) => { const on = defaults.value.look === k, c = lookCss(k) ?? { light: 'linear-gradient(90deg, #ff6b4a 50%, #3fb6ff 50%)', over: 'repeating-linear-gradient(45deg, #d4d4d4 0 3px, #808080 3px 6px)', shadow: 'repeating-linear-gradient(45deg, #b3141b 0 3px, #2a2a2a 3px 6px)' };
      return <button key={k} role="radio" aria-checked={on} class={on ? 'on' : ''} data-help="settings.look" onClick={() => set({ look: k })}>
        <span class="strip"><i style={{ background: c.light }} /><i style={{ background: c.over }} /><i style={{ background: c.shadow }} /></span>{n}</button>; })}
  </div>
</Card>;

function Graphics() {
  const d = defaults.value;
  return <>
    <Card title="Renderer" note="A change takes effect when the app restarts. The desktop app asks Windows for the fast graphics chip. If a built-in chip (Intel, AMD Radeon Graphics) or Microsoft Basic Render is named here, plug the laptop in and update its graphics driver.">
      <div class="set-row"><span>Drawing with</span><span class="muted value">{gpuName()}</span></div>
      <div class="set-row"><span>Renderer</span><div class="seg" role="radiogroup" aria-label="Renderer">
        {([['webgl', 'WebGL (classic)'], ['webgpu', 'WebGPU (beta)']] as const).map(([k, n]) => <button key={k} role="radio" aria-checked={d.renderer === k} class={d.renderer === k ? 'on' : ''}
          onClick={() => set({ renderer: k })}>{n}</button>)}
      </div></div>
      {d.renderer !== ((app.vp.renderer as any).isWebGPURenderer ? 'webgpu' : 'webgl') && <button class="set-row" onClick={() => location.reload()}>Restart the 3D view now</button>}
    </Card>
    <Card title="Speed" note="Fast view draws one pixel per screen point: smoother on high-resolution and laptop screens, slightly softer.">
      <Switch label="Fast view" on={d.fastView} set={(fastView) => set({ fastView })} />
      <Switch label="Plain projector bodies while moving" on={d.quickBodies} set={(quickBodies) => set({ quickBodies })} />
    </Card>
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
    <Card title="Kind of item" note="Each kind has its own order."><label class="f set-row"><span>Sections for</span><select class="field" value={kind} onChange={(e) => setKind(e.currentTarget.value as Kind)}>
      {Object.entries(KIND_NAMES).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label></Card>
    <Card title="Order" note="Drag the sections into the order you want and switch off the ones that should start folded. You can also drag them by their titles in the inspector itself. Used in every project.">
      <ul class="section-list">{sectionOrder(kind).map((s) => <li key={s} class="set-row" data-section={s} data-help="settings.section" tabIndex={0} {...drag}>
        <span class="grip"><IconGrip size={12} /></span><span class="name">{sectionName(s)}</span>
        <label class="check" data-help="settings.sectionOpen">Open <input type="checkbox" aria-label={`${sectionName(s)} starts open`} data-help="settings.sectionOpen" checked={startsOpen(kind, s)} onChange={(e) => setStartsOpen(kind, s, e.currentTarget.checked)} /></label>
      </li>)}</ul>
      <button class="set-row" onClick={() => resetSections(kind)}>Reset these sections</button>
    </Card>
  </>;
}

function Snapping() {
  const { snap } = defaults.value, setSnap = (patch: Partial<typeof snap>) => set({ snap: { ...snap, ...patch } });
  return <>
    <Card title="New projects" note="The snap steps a new project starts with.">
      <Switch label="Snap on" on={snap.on} set={(on) => setSnap({ on })} />
      <label class="f set-row"><span>Move step <i>{lenLabel()}</i></span><input class="field" type="number" step="any" min="0" aria-label="Default move snap" value={+(snap.move * lenFactor()).toFixed(4)}
        onChange={(e) => setSnap({ move: Math.max(0.001, +e.currentTarget.value / lenFactor() || 0.1) })} /></label>
      <label class="f set-row"><span>Rotate step <i>°</i></span><input class="field" type="number" step="1" min="0.1" aria-label="Default rotate snap in degrees" value={snap.rotateDeg}
        onChange={(e) => setSnap({ rotateDeg: Math.max(0.1, +e.currentTarget.value || 15) })} /></label>
    </Card>
    <Card title="This project" note="Gives the open project the same steps."><button class="set-row" onClick={() => app.store.commit('Snap from defaults', (p) => { p.settings.snap = { ...defaults.value.snap }; })}>Use in this project</button></Card>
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

const PAGES = { general: General, look: Look, graphics: Graphics, inspector: InspectorLayout, snapping: Snapping, drive: () => <DriveSettings Card={Card} />, access: () => <AccessSettings Card={Card} />, claude: Claude, licenses: () => <LicensesPage Card={Card} /> };

export function DefaultsPage() {
  const close = () => { overlay.value = null; }, tabs = TABS.filter(([id]) => id !== 'access' || (lock ? kept.value?.owner : accessIds())), tab = tabs.some(([id]) => id === settingsTab.value) ? settingsTab.value : 'general', Page = PAGES[tab];
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => { bar.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, [tab]); // a narrow window shows only some of the tabs
  const onKeyDown = (e: KeyboardEvent) => { // ← / → / Home / End move through the tabs
    const i = tabs.findIndex(([id]) => id === tab), n = tabs.length;
    const to = { ArrowRight: (i + 1) % n, ArrowLeft: (i + n - 1) % n, Home: 0, End: n - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault(); e.stopPropagation();
    settingsTab.value = tabs[to][0];
    bar.current!.querySelectorAll<HTMLElement>('[role=tab]')[to].focus();
  };
  return (
    <div class="overlay" role="dialog" aria-label="Settings" onClick={(e) => e.target === e.currentTarget && close()}>
      <div class="dialog settings">
        <header><h2>Settings</h2><button class="btn primary" onClick={close}>Done</button></header>
        <div class="set-tabs" ref={bar} role="tablist" aria-label="Settings" onKeyDown={onKeyDown}>
          {tabs.map(([id, name]) => <button key={id} role="tab" id={`set-${id}`} aria-selected={id === tab} aria-controls="set-page" tabIndex={id === tab ? 0 : -1} data-help={`settings.tab.${id}`}
            onClick={() => { settingsTab.value = id; }}>{name}</button>)}
        </div>
        <div class="set-page" key={tab} id="set-page" role="tabpanel" aria-labelledby={`set-${tab}`}><Page /></div>
      </div>
    </div>
  );
}
