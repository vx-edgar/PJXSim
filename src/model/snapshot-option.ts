// A snapshot of a shared project, added to the project as a design option.
import { newId } from '../core/ids';
import { createLayer } from './project';
import { resolveScene } from './scene';
import type { Project, Surface } from './types';

const shape = (s: Surface) => JSON.stringify([s.kind, s.position, s.rotation, s.params, s.scale, s.flip, s.model]);

// Adds what the snapshot's own option shows as a new option and switches to it. Mutates the draft. Returns the names of the
// surfaces that are not as they were in the snapshot: every option shares those, so they stay as the project has them.
// shortcut: items come loose (out of folders; array and component copies as single items), and switched-off projectors are
// left out; carry the folders over if someone wants to go on editing the array itself.
export function addSnapshotOption(d: Project, snapshot: Project, name: string): string[] {
  const l = createLayer(name), was = structuredClone(resolveScene(snapshot));
  const now = resolveScene({ ...d, activeLayerId: l.id }).surfaces.filter((s) => s.visible); // what any new option shows
  const seen = was.surfaces.filter((s) => s.visible), old = new Map(seen.map((s) => [s.id, s])), kept = new Set(now.map((s) => s.id));
  const loose = { layerId: l.id, parentId: undefined, viewLayerId: undefined };
  const surfaces = seen.filter((s) => !kept.has(s.id)).map((s) => ({ ...s, ...loose, id: newId('srf'), holes: undefined }));
  const projectors = was.projectors.map((x) => ({ ...x, ...loose, id: newId('prj') }));
  for (const id of [...surfaces.flatMap((s) => [s.model?.assetId, s.image]), ...projectors.map((x) => x.patternOptions?.imageAssetId)]) if (id && snapshot.assets[id]) d.assets[id] ??= snapshot.assets[id];
  d.layers.push(l); d.surfaces.push(...surfaces); d.projectors.push(...projectors); d.activeLayerId = l.id;
  return now.filter((s) => { const o = old.get(s.id); return !o || shape(o) !== shape(s); }).map((s) => s.name);
}
