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

// Which overlay is open over the workspace. home-settings: Settings opened from Home, which comes back when it closes.
export const overlay = signal<null | 'start' | 'home-settings' | 'wizard' | 'versions' | 'model-editor' | 'defaults' | 'symmetry' | 'spread' | 'guide' | 'share' | 'warp' | 'ndi' | 'map' | 'disclaimer'>(null);
// The report: a panel in place of the inspector and its pages under the 3D view. The stage stays in use.
export const reportOpen = signal(false);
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
// Modern (Settings › Window style): what a closed inspector section is set to, shown in its title.
export const sectionValue = signal<((id: string) => string) | null>(null);
export const listSide = () => (upright.value ? 'side' : 'left'); // where the Scene list is now
// The open tab of Settings and the row open in it; both stay as last used.
export type SettingsTab = 'look' | 'view' | 'working' | 'shortcuts' | 'sharing' | 'about';
export const settingsTab = signal<SettingsTab>('look'), settingsRow = signal('size');
export const openSharing = (row: 'drive' | 'claude') => { settingsTab.value = 'sharing'; settingsRow.value = row; overlay.value = 'defaults'; };
// Panels sprinkles add; rendered in the right column.
export const sprinklePanels = signal<{ id: string; title: string; render: (el: HTMLElement) => void | (() => void) }[]>([]);

// Dragging a floating window by its bar. keep: how much of it stays inside the page sideways, all of it if left out.
export function dragWindow(e: PointerEvent, el: HTMLElement, set: (at: { x: number; y: number }) => void, keep?: number) {
  if (e.button !== 0 || (e.target as Element).closest('button')) return;
  const r = el.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top, k = keep ?? r.width;
  const move = (m: PointerEvent) => set({ x: Math.max(k - r.width, Math.min(innerWidth - k, m.clientX - dx)), y: Math.max(0, Math.min(innerHeight - 40, m.clientY - dy)) });
  const up = () => { for (const [n, f] of on) window.removeEventListener(n, f as EventListener); };
  const on = [['pointermove', move], ['pointerup', up], ['pointercancel', up]] as const;
  for (const [n, f] of on) window.addEventListener(n, f as EventListener);
}

export const fmt = (v: number, d = 2) => (Number.isFinite(v) ? v.toFixed(d) : '–');
export const deg = (r: number) => (r * 180) / Math.PI;
export const rad = (d: number) => (d * Math.PI) / 180;
