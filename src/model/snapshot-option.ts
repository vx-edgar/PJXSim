// A snapshot of a shared project, added to the project as a design option.
import { assetsOf } from './picture';
import { addOption, STAGE, stageOf } from './options';
import { createLayer } from './project';
import { viewLayerOn } from './scene';
import type { Project } from './types';

// Adds everything on the snapshot's own option as a new option and switches to it. Mutates the draft.
export function addSnapshotOption(d: Project, snapshot: Project, name: string) {
  addOption(d, createLayer(name), stageOf(snapshot));
  // display layers are the project's own: an item whose layer was shown or hidden differently leaves it, and looks as it did
  for (const x of STAGE.flatMap((k) => d[k] as { visible?: boolean; viewLayerId?: string }[])) {
    const was = viewLayerOn(snapshot, x);
    if (was === viewLayerOn(d, x)) continue;
    delete x.viewLayerId;
    if (!was) x.visible = false;
  }
  for (const id of [...d.surfaces.flatMap(assetsOf), ...d.projectors.map((x) => x.patternOptions?.imageAssetId)]) if (id && snapshot.assets[id]) d.assets[id] ??= snapshot.assets[id];
}
