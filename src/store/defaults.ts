// App-wide defaults (kept in this browser), applied to every new project.
import { signal, effect } from '@preact/signals';
import type { Project, Settings } from '../model/types';
import { emptyProject } from '../model/project';
import { lengthUnit, type LengthUnit } from '../core/length';
import { accent, showBeams, beamInfo, measureColor, originColor, angleColor, arcColor, ORIGIN_COLOR, ANGLE_COLOR, ARC_COLOR, measureSize, coverageLook, backdrop, gridCell, gridSize, mapRamp, fastView, proxyBodies, quickBodies, simplify, moveSpeed, uiScale, SIZES, type UiSize } from '../core/view-prefs';
import { cleanKeys, ownKeys, type OwnKeys } from '../core/keys';
import { ROOT_PX } from '../core/root-px';
import { isDesktop } from '../core/platform';
import type { LookId, RampId } from '../analysis/looks';

export interface Defaults { snap: Settings['snap']; units: LengthUnit; unitsRev: number; beams: boolean; ruler: boolean; beamInfo: boolean; proxy: boolean; quickBodies: boolean; simplify: boolean; moveSpeed: number; measureColor: string; originColor: string; angleColor: string; arcColor: string; measureSize: number; accent: string; uiSize: UiSize; windowStyle: 'classic' | 'modern'; padStyle: 'classic' | 'modern'; look: LookId; backdrop: number; gridCell: number; gridSize: number; ramp: RampId; rampRev: number; fastView: boolean; renderer: 'webgl' | 'webgpu'; autosave: number; keys: OwnKeys;
  sections: Record<string, { order?: string[]; shut?: string[] }>; } // autosave: minutes between saves to the project's file, 0 = off; keys: shortcuts the person changed (core/keys.ts); windowStyle: modern = the Mac or Windows 11 look, in the desktop app only (ui/Modern.tsx); padStyle: the same choice on a tablet, apart so that a desktop's Modern leaves the iPad as it is (ui/Pad.tsx); sections: inspector layout per kind of item (ui/sections.ts)
const KEY = 'pjx:defaults';
export const SPEEDS = [0.1, 2] as const; // slowest and fastest orbit and pan (Edgar)
export const ACCENT = '#ff4040'; // as --accent in ui/style.css
export const factory = (): Defaults => ({ snap: emptyProject().settings.snap, units: 'mm', unitsRev: 1, beams: false, ruler: false, beamInfo: true, proxy: false, quickBodies: false, simplify: true, moveSpeed: 1, measureColor: '#c6ff00', originColor: ORIGIN_COLOR, angleColor: ANGLE_COLOR, arcColor: ARC_COLOR, measureSize: 13, accent: ACCENT, uiSize: 'tight', windowStyle: 'classic', padStyle: 'modern', look: 'aurora', backdrop: 10, gridCell: 1, gridSize: 60, ramp: 'rainbow', rampRev: 1, fastView: false, renderer: 'webgl', autosave: 0, keys: {}, sections: {} });

function load(): Defaults {
  try { const d = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (d?.measureColor === '#ffd166') delete d.measureColor; // the default until 1.0.2, saved in every install
    if (d && !d.unitsRev && d.units === 'm') delete d.units; // the default until 1.7.0, saved in every install; metres chosen since then stay
    if (d && !d.rampRev) delete d.ramp; // Rainbow is the default (Edgar, 2026-12-31): once on every device; what is chosen since then stays
    if (d) d.moveSpeed = Math.min(SPEEDS[1], Math.max(SPEEDS[0], Math.round((+d.moveSpeed || 1) * 10) / 10)); // it went from 0.25 to 4 for a day
    return d ? { ...factory(), ...d, snap: { ...factory().snap, ...d.snap }, keys: cleanKeys(d.keys) } : factory(); } catch { return factory(); }
}
export const defaults = signal<Defaults>(load());
// Settings › Window style: which Modern look this device shows, or none. The web on a computer is always Classic.
export function modernLook(): '' | 'mac' | 'win' | 'ipad' {
  if (document.documentElement.classList.contains('touch')) return defaults.value.padStyle === 'modern' ? 'ipad' : '';
  return isDesktop && defaults.value.windowStyle === 'modern' ? (/Mac/.test(navigator.platform) ? 'mac' : 'win') : '';
}
effect(() => { localStorage.setItem(KEY, JSON.stringify(defaults.value)); lengthUnit.value = defaults.value.units; showBeams.value = defaults.value.beams; beamInfo.value = defaults.value.beamInfo; measureColor.value = defaults.value.measureColor; originColor.value = defaults.value.originColor; angleColor.value = defaults.value.angleColor; arcColor.value = defaults.value.arcColor; measureSize.value = defaults.value.measureSize; coverageLook.value = defaults.value.look; backdrop.value = defaults.value.backdrop; gridCell.value = defaults.value.gridCell; gridSize.value = defaults.value.gridSize; mapRamp.value = defaults.value.ramp; fastView.value = defaults.value.fastView; proxyBodies.value = defaults.value.proxy; quickBodies.value = defaults.value.quickBodies; simplify.value = defaults.value.simplify; moveSpeed.value = defaults.value.moveSpeed; ownKeys.value = defaults.value.keys; accent.value = defaults.value.accent; document.documentElement.style.setProperty('--accent', defaults.value.accent);
  uiScale.value = SIZES[defaults.value.uiSize]?.[1] ?? 1; document.documentElement.style.fontSize = `${ROOT_PX * uiScale.value}px`; });
// Chrome keeps the font size a container query first saw: a new container makes "@container page" (ui/style.css) count with this one.
effect(() => { void uiScale.value; const b = document.body; b.style.containerType = 'normal'; void b.offsetWidth; b.style.containerType = ''; });
export const resetDefaults = () => { defaults.value = factory(); };

export function newProject(): Project {
  const p = emptyProject();
  p.settings.snap = { ...defaults.value.snap };
  return p;
}

export const toggleBeams = () => { defaults.value = { ...defaults.value, beams: !defaults.value.beams }; };
export const toggleRuler = () => { defaults.value = { ...defaults.value, ruler: !defaults.value.ruler }; };
export const toggleBeamInfo = () => { defaults.value = { ...defaults.value, beamInfo: !defaults.value.beamInfo }; };
export const toggleProxy = () => { defaults.value = { ...defaults.value, proxy: !defaults.value.proxy }; };
export const toggleSimplify = () => { defaults.value = { ...defaults.value, simplify: !defaults.value.simplify }; };
