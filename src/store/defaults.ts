// App-wide defaults (kept in this browser), applied to every new project.
import { signal, effect } from '@preact/signals';
import type { Project, Settings } from '../model/types';
import { emptyProject } from '../model/project';
import { lengthUnit, type LengthUnit } from '../core/length';
import { showBeams, measureColor, coverageLook, fastView, proxyBodies, quickBodies } from '../core/view-prefs';
import type { LookId } from '../analysis/looks';

export interface Defaults { snap: Settings['snap']; units: LengthUnit; beams: boolean; proxy: boolean; quickBodies: boolean; measureColor: string; accent: string; look: LookId; fastView: boolean; renderer: 'webgl' | 'webgpu'; autosave: number;
  sections: Record<string, { order?: string[]; shut?: string[] }>; } // autosave: minutes between saves to the project's file, 0 = off; sections: inspector layout per kind of item (ui/sections.ts)
const KEY = 'pjx:defaults';
export const ACCENT = '#ff4040'; // as --accent in ui/style.css
const factory = (): Defaults => ({ snap: emptyProject().settings.snap, units: 'm', beams: false, proxy: false, quickBodies: false, measureColor: '#c6ff00', accent: ACCENT, look: 'aurora', fastView: false, renderer: 'webgl', autosave: 0, sections: {} });

function load(): Defaults {
  try { const d = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (d?.measureColor === '#ffd166') delete d.measureColor; // the default until 1.0.2, saved in every install
    return d ? { ...factory(), ...d, snap: { ...factory().snap, ...d.snap } } : factory(); } catch { return factory(); }
}
export const defaults = signal<Defaults>(load());
effect(() => { localStorage.setItem(KEY, JSON.stringify(defaults.value)); lengthUnit.value = defaults.value.units; showBeams.value = defaults.value.beams; measureColor.value = defaults.value.measureColor; coverageLook.value = defaults.value.look; fastView.value = defaults.value.fastView; proxyBodies.value = defaults.value.proxy; quickBodies.value = defaults.value.quickBodies; document.documentElement.style.setProperty('--accent', defaults.value.accent); });
export const resetDefaults = () => { defaults.value = factory(); };

export function newProject(): Project {
  const p = emptyProject();
  p.settings.snap = { ...defaults.value.snap };
  return p;
}

export const toggleBeams = () => { defaults.value = { ...defaults.value, beams: !defaults.value.beams }; };
export const toggleProxy = () => { defaults.value = { ...defaults.value, proxy: !defaults.value.proxy }; };
