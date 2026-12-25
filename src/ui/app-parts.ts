// The running app's parts, set once at boot so panels can reach them without prop drilling.
import { signal } from '@preact/signals';
import type { Store } from '../store/store';
import type { Viewport } from '../scene/viewport';
import type { Actions } from '../actions';

export interface App { store: Store; vp: Viewport; actions: Actions; refreshHandles: () => void; turn: (axis: 'x' | 'y' | 'z', deg: number) => void; endTurn: () => void; flushAutosave: () => Promise<boolean>; }
export let app: App;
export const setApp = (a: App) => { app = a; };

// Which overlay is open over the workspace.
export const overlay = signal<null | 'start' | 'wizard' | 'versions' | 'model-editor' | 'defaults' | 'report' | 'symmetry' | 'spread' | 'guide' | 'share'>(null);
// The open tab of Settings; it stays on the last one used.
export const settingsTab = signal<'general' | 'look' | 'graphics' | 'inspector' | 'snapping' | 'drive' | 'access' | 'claude'>('general');
// Panels sprinkles add; rendered in the right column.
export const sprinklePanels = signal<{ id: string; title: string; render: (el: HTMLElement) => void | (() => void) }[]>([]);

export const fmt = (v: number, d = 2) => (Number.isFinite(v) ? v.toFixed(d) : '–');
export const deg = (r: number) => (r * 180) / Math.PI;
export const rad = (d: number) => (d * Math.PI) / 180;
