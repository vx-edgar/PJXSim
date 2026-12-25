// Looking only: someone else edits the project, and this window may look at it differently but change nothing in it.
import { inOption } from '../model/options';
import type { Project, Settings } from '../model/types';

// What each person chooses for their own screen: the analysis, its scale, blend and ambient light. The other settings belong to the project.
const OWN = ['mode', 'pixelUnit', 'brightnessUnit', 'ranges', 'steps', 'autoRange', 'blend', 'ambient'] as const satisfies readonly (keyof Settings)[];
const text = (p: Project) => JSON.stringify({ ...p, assets: 0 });

// An edit that only looks at the project another way (another analysis, another option) gives the project to show; any other edit gives null.
export function lookOnly(now: Project, edited: Project): Project | null {
  const { efficiency, snap, acuitySeatId } = now.settings;
  const p = { ...inOption(now, edited.activeLayerId), settings: { ...edited.settings, efficiency, snap, acuitySeatId } };
  return text(p) === text(edited) ? p : null;
}

// The editor's project came in again. What they switched since last time (was) switches here too; the rest of the look stays as chosen here (now).
export function followLook(was: Project, next: Project, now: Project): Project {
  const p = next.activeLayerId === was.activeLayerId ? inOption(next, now.activeLayerId) : next, settings: any = { ...p.settings };
  for (const k of OWN) if (JSON.stringify(next.settings[k]) === JSON.stringify(was.settings[k])) settings[k] = now.settings[k];
  return { ...p, settings };
}
