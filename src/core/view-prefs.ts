// View preferences from the Settings page (kept in this browser, not in the project).
import { signal } from '@preact/signals';
import type { Settings } from '../model/types';
import { nitsFromLux } from '../model/photometry';
import { ROOT_PX } from './root-px';
import type { LookId, RampId } from '../analysis/looks';

export const SIZES = { tight: ['Tight', 1], airy: ['Airy', 1.25], comfy: ['Comfy', 1.5] } as const;
export type UiSize = keyof typeof SIZES;
export const accent = signal('#ff4040'); // Settings › Accent colour: what is selected in the 3D view (useAccent in scene/outline.ts)
export const uiScale = signal(1); // Settings › Interface size
export const rem = (px: number) => `${px / ROOT_PX}rem`; // a size set in code that grows with the interface, as the lengths in style.css do (tools/css-rem.ts)
export const showBeams = signal(true); // off: only the selected projector's beam lines are drawn
export const beamInfo = signal(true); // off: a selected projector's beam shows no values (sizes, throw, lux)
export const rangeFor = (s: Pick<Settings, 'ranges' | 'pixelUnit' | 'brightnessUnit'>, key: 'pixels' | 'brightness'): [number, number] => {
  if (key === 'pixels') return s.ranges[s.pixelUnit === 'px/m' ? 'density' : 'pixels'];
  const [lo, hi] = s.ranges[s.brightnessUnit === 'contrast' ? 'contrast' : 'brightness'];
  return s.brightnessUnit === 'nits' ? [nitsFromLux(lo), nitsFromLux(hi)] : [lo, hi];
};
export const solo = signal<string | null>(null); // id of the only projector that shines (an effector copy has its own id): a viewing aid: not saved, and the report ignores it
export const GUIDE_COLOR = '#f2f2f2'; // tape guides with no colour of their own
export const measureColor = signal('#c6ff00'); // dimensions with no colour of their own
export const ORIGIN_COLOR = '#ff4fd8', originColor = signal(ORIGIN_COLOR); // the same for From origin (Automatic dimension): fuchsia pink (Edgar)
export const ANGLE_COLOR = '#ffb020', angleColor = signal(ANGLE_COLOR), ARC_COLOR = '#3fe0ff', arcColor = signal(ARC_COLOR); // the same for angles and for arc lengths, by hand or automatic
export const measureSize = signal(13); // px on screen: dimensions with no text size of their own
export const coverageLook = signal<LookId>('aurora'); // how Coverage paints the light (analysis/looks.ts)
export const gridCell = signal(1), gridSize = signal(60); // floor grid: one square and the whole, in metres (model/floor-grid.ts)
export const backdrop = signal(10); // the background of the 3D view, % from black to white; the grid follows (scene/viewport.ts)
export const mapRamp = signal<RampId>('rainbow'); // the colours of Pixels and Brightness (RAMPS in analysis/looks.ts)
export const structureWire = signal(false); // the X-ray button: truss, scaffold and projector bodies as lines, surfaces see-through with their edges; shadows stay
export const shadowsOn = signal(false); // stripes where the light is blocked, in the 3D view; off: those places stay plain, never lit. Not saved: off again with every project opened (store.ts). Reports and exported pictures always have them
export const dimensionsOn = signal(true); // dimensions in the 3D view, all at once; one hidden in the Scene list stays hidden either way. Not saved: on again with every project opened (store.ts). Guides stay. Reports, shares and exported pictures always have them
export const proxyBodies = signal(false); // library projectors drawn as a plain box + lens of the same size: fast to move and orbit
export type PaneLook = { beams: boolean; proxy: boolean; wire: boolean }; // split view: each view has its own (scene/viewport.ts), painted on just before it is drawn
export const splitView = signal(false);
export const held = signal(false); // a button or finger is down in the 3D view: the figures wait until it is let go
export const quickBodies = signal(false); // the same plain shapes, only while the view or something in it moves
export const simplify = signal(true); // big models as light copies, trusses and scaffolds as boxes while something moves (setLight in scene/sync.ts)
export const moveSpeed = signal(1); // how far orbit and pan go for the same drag (the slider beside the view cube)
export const fastView = signal(false); // draw at one pixel per screen point: far less GPU work on high-DPI screens
// The saved view last opened, saved or updated: lit in the Views list, so it is clear which one to update after moving the camera.
export const lastView = signal<string | null>(null);
