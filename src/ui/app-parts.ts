// The running app's parts, set once at boot so panels can reach them without prop drilling.
import { signal } from '@preact/signals';
import type { Store } from '../store/store';
import type { Viewport } from '../scene/viewport';
import type { Actions } from '../actions';
import type { VideoRef } from '../model/types';

export interface App { store: Store; vp: Viewport; actions: Actions; refreshHandles: () => void; turn: (axis: 'x' | 'y' | 'z', deg: number) => void; endTurn: () => void; flushAutosave: () => Promise<boolean>; }
export let app: App;
export const setApp = (a: App) => { app = a; };

// Set to an effector's id to change its mirror plane; null makes a new symmetry of the selection.
export const symmetryTarget = signal<string | null>(null);

// Which overlay is open over the workspace.
export const overlay = signal<null | 'start' | 'wizard' | 'versions' | 'model-editor' | 'defaults' | 'report' | 'symmetry' | 'spread' | 'guide' | 'share' | 'warp' | 'ndi'>(null);
// The projector the warp preview opens on.
export const warpOf = signal('');
export const openWarp = (id: string) => { warpOf.value = id; overlay.value = 'warp'; };
// Where a source chosen in the NDI window goes.
export const ndiPick = signal<((v: VideoRef) => void) | null>(null);
// A tablet held upright has its own layout: tools down the left edge, the two panels in one column on the right (set in main.tsx).
export const upright = signal(false);
// Panels folded away: left and right, or on an upright tablet the one column (side). Remembered in this browser.
export type PanelSide = 'left' | 'right' | 'side';
export const shut = signal<Partial<Record<PanelSide, boolean>>>(JSON.parse(globalThis.localStorage?.getItem('pjx:shut') ?? '{}'));
export const setShut = (side: PanelSide, on: boolean) => { shut.value = { ...shut.value, [side]: on }; localStorage.setItem('pjx:shut', JSON.stringify(shut.value)); };
export const listSide = () => (upright.value ? 'side' : 'left'); // where the Scene list and Library are now
// The open tab of Settings; it stays on the last one used.
export const settingsTab = signal<'general' | 'look' | 'graphics' | 'inspector' | 'snapping' | 'drive' | 'access' | 'claude' | 'licenses'>('general');
// Panels sprinkles add; rendered in the right column.
export const sprinklePanels = signal<{ id: string; title: string; render: (el: HTMLElement) => void | (() => void) }[]>([]);

export const fmt = (v: number, d = 2) => (Number.isFinite(v) ? v.toFixed(d) : '–');
export const deg = (r: number) => (r * 180) / Math.PI;
export const rad = (d: number) => (d * Math.PI) / 180;
