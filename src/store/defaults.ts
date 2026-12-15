// App-wide defaults (kept in this browser), applied to every new project.
import { signal, effect } from '@preact/signals';
import type { Project, Settings } from '../model/types';
import { emptyProject } from '../model/project';
import { lengthUnit, type LengthUnit } from '../core/length';
import { showBeams, measureColor } from '../core/view-prefs';

export interface Defaults { snap: Settings['snap']; units: LengthUnit; beams: boolean; measureColor: string; }
const KEY = 'pjx:defaults';
const factory = (): Defaults => ({ snap: emptyProject().settings.snap, units: 'm', beams: true, measureColor: '#ffd166' });

function load(): Defaults {
  try { const d = JSON.parse(localStorage.getItem(KEY) ?? 'null'); return d ? { ...factory(), ...d, snap: { ...factory().snap, ...d.snap } } : factory(); } catch { return factory(); }
}
export const defaults = signal<Defaults>(load());
effect(() => { localStorage.setItem(KEY, JSON.stringify(defaults.value)); lengthUnit.value = defaults.value.units; showBeams.value = defaults.value.beams; measureColor.value = defaults.value.measureColor; });
export const resetDefaults = () => { defaults.value = factory(); };

export function newProject(): Project {
  const p = emptyProject();
  p.settings.snap = { ...defaults.value.snap };
  return p;
}
