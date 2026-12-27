// View preferences from the Settings page (kept in this browser, not in the project).
import { signal } from '@preact/signals';
import { CONTRAST_RANGE } from '../model/photometry';
import type { LookId } from '../analysis/looks';

export const showBeams = signal(true); // off: only the selected projector's beam lines are drawn
// Auto legend range, fitted to the lit surfaces by the legend (not saved: it follows the scene)
export const autoFit = signal<Partial<Record<'pixels' | 'brightness', [number, number]>>>({});
export const rangeFor = (s: { ranges: Record<'pixels' | 'brightness', [number, number]>; autoRange?: boolean; brightnessUnit: string }, key: 'pixels' | 'brightness') =>
  key === 'brightness' && s.brightnessUnit === 'contrast' ? CONTRAST_RANGE : (s.autoRange !== false && autoFit.value[key]) || s.ranges[key];
export const solo = signal<string | null>(null); // id of the only projector that shines (an effector copy has its own id): a viewing aid: not saved, and the report ignores it
export const GUIDE_COLOR = '#f2f2f2'; // tape guides with no colour of their own
export const measureColor = signal('#c6ff00'); // dimensions with no colour of their own
export const coverageLook = signal<LookId>('aurora'); // how Coverage paints the light (analysis/looks.ts)
export const structureWire = signal(false); // Wire: truss, scaffold and projector bodies as lines, surfaces see-through with their edges; shadows stay
export const proxyBodies = signal(false); // library projectors drawn as a plain box + lens of the same size: fast to move and orbit
export type PaneLook = { beams: boolean; proxy: boolean; wire: boolean }; // split view: each view has its own (scene/viewport.ts), painted on just before it is drawn
export const splitView = signal(false);
export const held = signal(false); // a button or finger is down in the 3D view: the figures wait until it is let go
export const quickBodies = signal(false); // the same plain shapes, only while the view or something in it moves
export const fastView = signal(false); // draw at one pixel per screen point: far less GPU work on high-DPI screens
// The saved view last opened, saved or updated: lit in the Views list, so it is clear which one to update after moving the camera.
export const lastView = signal<string | null>(null);
