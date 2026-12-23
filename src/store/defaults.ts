// App-wide defaults (kept in this browser), applied to every new project.
import { signal, effect } from '@preact/signals';
import type { Project, Settings } from '../model/types';
import { emptyProject } from '../model/project';
import { lengthUnit, type LengthUnit } from '../core/length';
import { showBeams, measureColor, fastView, proxyBodies, quickBodies } from '../core/view-prefs';

export interface Defaults { snap: Settings['snap']; units: LengthUnit; beams: boolean; proxy: boolean; quickBodies: boolean; measureColor: string; fastView: boolean; renderer: 'webgl' | 'webgpu';
  sections: Record<string, { order?: string[]; shut?: string[] }>; } // inspector layout per kind of item (ui/sections.ts)
const KEY = 'pjx:defaults';
const factory = (): Defaults => ({ snap: emptyProject().settings.snap, units: 'm', beams: false, proxy: false, quickBodies: false, measureColor: '#ffd166', fastView: false, renderer: 'webgl', sections: {} });

function load(): Defaults {
  try { const d = JSON.parse(localStorage.getItem(KEY) ?? 'null'); return d ? { ...factory(), ...d, snap: { ...factory().snap, ...d.snap } } : factory(); } catch { return factory(); }
}
export const defaults = signal<Defaults>(load());
effect(() => { localStorage.setItem(KEY, JSON.stringify(defaults.value)); lengthUnit.value = defaults.value.units; showBeams.value = defaults.value.beams; measureColor.value = defaults.value.measureColor; fastView.value = defaults.value.fastView; proxyBodies.value = defaults.value.proxy; quickBodies.value = defaults.value.quickBodies; });
export const resetDefaults = () => { defaults.value = factory(); };

export function newProject(): Project {
  const p = emptyProject();
  p.settings.snap = { ...defaults.value.snap };
  return p;
}

export const toggleBeams = () => { defaults.value = { ...defaults.value, beams: !defaults.value.beams }; };
export const toggleProxy = () => { defaults.value = { ...defaults.value, proxy: !defaults.value.proxy }; };
