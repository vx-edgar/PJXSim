// Design options: each holds a whole stage of its own. The project's own lists are the active option's; the others wait in
// `layers[].stage`, so everything that reads the project sees one option only. The same item may have the same id in several
// options (a duplicated option): they never meet.
import type { Project, Stage } from './types';

export const STAGE = ['surfaces', 'projectors', 'seats', 'cameras', 'measurements', 'nodes', 'effectors', 'instances'] as const;
export const stageOf = (x?: Partial<Stage>) => Object.fromEntries(STAGE.map((k) => [k, x?.[k] ?? []])) as unknown as Stage;
export const everyStage = (p: Project): Stage[] => [p, ...p.layers.flatMap((l) => (l.stage ? [l.stage] : []))];

// The project as it is with this option on stage. The active one (or one that isn't there) gives the project itself.
export function inOption(p: Project, id: string): Project {
  const to = p.layers.find((l) => l.id === id);
  if (!to || id === p.activeLayerId) return p;
  return { ...p, ...stageOf(to.stage), activeLayerId: id,
    layers: p.layers.map((l) => (l === to ? { id: l.id, name: l.name } : l.id === p.activeLayerId ? { ...l, stage: stageOf(p) } : l)) };
}
export const switchOption = (d: Project, id: string) => { Object.assign(d, inOption(d, id)); };

// A new option, on stage at once: empty, or with these items (copied). Returns its id.
export function addOption(d: Project, l: { id: string; name: string }, items?: Stage) {
  d.layers.push({ ...l, stage: structuredClone(stageOf(items)) });
  switchOption(d, l.id);
}
export function deleteOption(d: Project, id: string) {
  if (d.layers.length < 2) return;
  if (id === d.activeLayerId) switchOption(d, d.layers.find((l) => l.id !== id)!.id);
  d.layers = d.layers.filter((l) => l.id !== id);
}
// Anything in the project, on whichever option.
export const hasWork = (p: Project) => everyStage(p).some((s) => s.surfaces.length + s.projectors.length > 0);
