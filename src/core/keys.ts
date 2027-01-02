// Keyboard shortcuts: what each button's key is, and the check a new key goes through (Settings › Shortcuts). No DOM, no app: what a key does is in ui/run-keys.ts.
// A key is written "mod+shift+s": mod is ⌘ on a Mac and Ctrl elsewhere.
import { signal } from '@preact/signals';

const kinds = (list: [string, string][]) => list.map(([k, n]) => [`add.${k}`, n] as const);
type Line = readonly [id: string, name: string, ...keys: string[]];
// A button with a key needs a line here and what it does in ui/run-keys.ts.
export const KEY_GROUPS: Record<string, readonly Line[]> = {
  Tools: [['move', 'Move', 'm'], ['rotate', 'Rotate', 'r'], ['scale', 'Scale', 'e'], ['pivot', 'Anchor point', 'p'], ['select', 'Select only', 'v'], ['measure', 'Measure', 't'], ['tape', 'Tape', 'shift+t'], ['angle', 'Angle'], ['arc', 'Arc length'], ['snap', 'Snap on / off', 'n'], ['axes', 'World / Object', '\\']],
  View: [['frame', 'Zoom to selection', 'f'], ['fitAll', 'Fit all', 'mod+f'], ['extents', 'Zoom extents', 'shift+f'], ['zoomIn', 'Zoom in', 'plus'], ['zoomOut', 'Zoom out', '-'], ['persp', '3D'], ['iso', 'ISO'], ['top', 'Top'], ['front', 'Front'], ['side', 'Side'],
    ['grid', 'Grid', 'g'], ['ruler', 'Ruler'], ['dimensions', 'Dimensions', 'alt+d'], ['beams', 'Beams', 'b'], ['xray', 'X-ray', 'x'], ['boxy', 'Boxy', 'mod+b'], ['simplify', 'Simplify', 'alt+s'], ['saveView', 'Save current view', 'shift+v']],
  Analysis: [['coverage', 'Coverage', 'shift+1'], ['overlap', 'Overlap', 'shift+2'], ['pixels', 'Pixels', 'shift+3'], ['brightness', 'Brightness', 'shift+4'], ['cameras', 'Cameras'], ['blend', 'Blend', 'shift+6'], ['shadows', 'Shadows', 'shift+5'], ['clearance', 'Clearance']],
  Edit: [['undo', 'Undo', 'mod+z'], ['redo', 'Redo', 'mod+shift+z', 'mod+y'], ['cut', 'Cut', 'mod+x'], ['copy', 'Copy', 'mod+c'], ['paste', 'Paste', 'mod+v'], ['duplicate', 'Duplicate', 'mod+d'], ['enabled', 'Selection on / off', 'h'], ['delete', 'Delete', 'backspace', 'delete']],
  Add: [['add.model', 'Model'], ['add.projector', 'Projector'], ['add.seat', 'Seat'],
    ...kinds([['wall', 'Wall'], ['floor', 'Floor'], ['plan', 'Floor plan'], ['box', 'Box'], ['column', 'Column'], ['curved', 'Curved screen'], ['dome', 'Dome'], ['sphere', 'Sphere'], ['screen', 'Motorized screen'],
      ['truss-line', 'Truss line'], ['truss-corner', 'Corner block'], ['truss-square', 'Square truss'], ['truss-circle', 'Truss circle'], ['truss-tower', 'Truss tower'], ['goal-post', 'Goal post'], ['scaffold-tower', 'Layher tower']])],
  Arrange: [['anchor', 'Anchor'], ['group', 'Group', 'mod+g'], ['ungroup', 'Ungroup', 'mod+shift+g'], ['component', 'Component'], ['line', 'Line'], ['circle', 'Circle'], ['symmetry', 'Symmetry'], ['relativeDimension', 'Relative dimension'], ['originDimension', 'From origin'], ['relativeSelected', 'Relative, only selected'], ['originSelected', 'From origin, only selected']],
  'File and app': [['home', 'Dashboard'], ['open', 'Open'], ['save', 'Save', 'mod+s'], ['saveAs', 'Save as', 'mod+shift+s'], ['saveCopy', 'Save a copy'], ['versions', 'Versions'], ['map', 'Project map'], ['report', 'Report'], ['share', 'Share preview'], ['settings', 'Settings', 'mod+,'], ['guide', 'Guide', 'f1']],
};
const LINES = Object.values(KEY_GROUPS).flat();
export const keyName = (id: string) => LINES.find((l) => l[0] === id)?.[1] ?? id;

export type OwnKeys = Record<string, string[]>; // only the buttons whose keys were changed; [] = none
export const ownKeys = signal<OwnKeys>({}); // Settings › Shortcuts (store/defaults.ts keeps it)
// A key the person gave to one button is not another one's built-in key any more, also when a new version brings that one.
export const keysOf = (id: string, own = ownKeys.value): string[] => own[id] ?? (LINES.find((l) => l[0] === id)?.slice(2) ?? []).filter((k) => !Object.values(own).some((ks) => ks.includes(k)));
export const holderOf = (key: string, own = ownKeys.value) => LINES.find(([id]) => keysOf(id, own).includes(key))?.[0];
export const giveKey = (own: OwnKeys, id: string, key: string | null): OwnKeys => {
  const from = key && holderOf(key, own);
  return { ...own, ...(from && from !== id && { [from]: keysOf(from, own).filter((k) => k !== key) }), [id]: key ? [key] : [] };
};

export interface Press { key: string; code: string; metaKey: boolean; ctrlKey: boolean; altKey: boolean; shiftKey: boolean; }
// The key that was pressed, or null while only Shift, Ctrl… are down.
export function keyFrom(e: Press): string | null {
  if (['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'AltGraph', 'Fn', 'Dead', 'Process', 'Unidentified'].includes(e.key) && !(e.key === 'Dead' && /^Key/.test(e.code))) return null;
  const code = /^(?:Key|Digit)(.)$/.exec(e.code)?.[1].toLowerCase();
  let k = e.key === ' ' ? 'space' : e.key === '+' ? 'plus' : e.key.toLowerCase();
  // ⌥ turns letters into signs, Shift digits too, and an Arabic keyboard has no Latin letters: then the place of the key counts
  if (code && (/\d/.test(code) || !/^[a-z]$/.test(k))) k = code;
  const mod = e.metaKey || e.ctrlKey, shift = e.shiftKey && (k === 'plus' ? mod : k.length > 1 || /[a-z\d]/.test(k)); // "?" and "+" are Shift already
  return [mod && 'mod', e.altKey && 'alt', shift && 'shift', k].filter(Boolean).join('+');
}

const MAC: Record<string, string> = { mod: '⌘', alt: '⌥', shift: '⇧', backspace: '⌫', delete: 'Del' }, PC: Record<string, string> = { mod: 'Ctrl', alt: 'Alt', shift: '⇧', backspace: '⌫', delete: 'Del' };
const onMac = () => /Mac|iPad|iPhone/.test(globalThis.navigator?.platform ?? '');
export const keyParts = (key: string, mac = onMac()) => key.split('+').map((k) => (mac ? MAC : PC)[k] ?? (k === 'plus' ? '+' : k.length > 1 && !/^f\d/.test(k) ? k[0].toUpperCase() + k.slice(1) : k.toUpperCase()));
export const keyText = (key: string, mac?: boolean) => keyParts(key, mac).join(' ');
export const hintOf = (id: string) => { const [k] = keysOf(id); return k && keyText(k); }; // beside a menu item and in a tooltip

// Keys the browser, the system or the app itself keeps. One list for the web and the desktop app, so a key that works in one works in the other.
const KEPT: [RegExp, string][] = [
  [/^escape$|\+escape$/, 'cancels things everywhere'], [/^(shift\+)?[wasd]$/, 'flies the camera'], [/^(alt\+)?(shift\+)?(enter|space)$/, 'presses the button in focus'],
  [/(^|\+)tab$/, 'moves between buttons and windows'], [/(^|\+)(arrow\w+|home|end|pageup|pagedown)$/, 'moves in lists and fields'],
  [/^mod\+(shift\+)?t$/, 'opens a tab in the browser'], [/^mod\+(shift\+)?n$/, 'opens a window in the browser'], [/^mod\+(shift\+)?w$/, 'closes the tab in the browser'], [/^mod\+(alt\+)?(shift\+)?q$/, 'quits the app'],
  [/^mod\+(alt\+)?h$/, 'hides the app on a Mac'], [/^mod\+(alt\+)?m$/, 'makes the window small on a Mac'], [/^(mod\+(shift\+)?r|(mod\+)?(shift\+)?f5)$/, 'loads the page again'], [/^(mod\+l|f6)$/, 'goes to the address bar in the browser'],
  [/^mod\+(\d|(shift\+)?(plus|=|-|_))$/, 'zooms or changes tabs in the browser'], [/^mod\+shift\+[345]$/, 'takes a screenshot on a Mac'], [/^(mod\+(shift|alt)\+[ijc]|f12)$/, 'opens the browser’s developer tools'],
  [/^f11$/, 'is full screen in the browser'], [/^mod\+(alt\+)?(shift\+)?(space|`|~)$/, 'belongs to the system'], [/^(mod\+)?alt\+(f4|space|delete)$/, 'belongs to the system'], [/^mod\+shift\+(delete|backspace)$/, 'clears the browser’s history'],
];
export type Verdict = { kept: string } | { used: string } | 'free';
export function checkKey(id: string, key: string, own = ownKeys.value): Verdict {
  const why = KEPT.find(([r]) => r.test(key))?.[1];
  if (why) return { kept: why };
  if (!/(^|\+)([^\s+]|f\d+|space|plus|backspace|delete|enter|insert)$/.test(key)) return { kept: 'can’t be a shortcut' }; // volume, play…
  const used = holderOf(key, own);
  return used && used !== id ? { used } : 'free';
}
// What was saved may be from an older version or edited by hand.
export const cleanKeys = (x: unknown): OwnKeys => Object.fromEntries(Object.entries(x && typeof x === 'object' ? x : {}).filter(([id, ks]) => LINES.some((l) => l[0] === id) && Array.isArray(ks) && ks.every((k) => typeof k === 'string')));
