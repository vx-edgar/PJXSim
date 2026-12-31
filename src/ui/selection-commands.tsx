// What the selection can do: the buttons that come with it and go with it (Edgar, 2026-12-31: "make the UI reactive"). One list for every look; the look decides how it is drawn.
// own: what this kind of item can do. copies: what makes more of it, while it can be copied. Nothing selected: both empty.
import type { ComponentChildren } from 'preact';
import { app } from './app-parts';
import { RUN } from './run-keys';
import { keyName } from '../core/keys';
import { solo } from '../core/view-prefs';
import { looking } from '../drive/config';
import { viewers } from '../model/people';
import { soloed } from '../model/project';
import { componentOf, copiesOf } from '../model/scene';
import type { ViewKind } from '../scene/viewport';
import { IconAimLock, IconAnchor, IconCircleArray, IconComponent, IconCopy, IconEnter, IconEye, IconGroup, IconInstance, IconLayers, IconLayoutFour, IconMirror, IconPencil, IconPicture, IconRepeat, IconSpark, IconTrash } from './icons';

export interface Command { key: string; name: string; help: string; icon: (p: { size?: number }) => ComponentChildren; on?: boolean; run: () => unknown }

const byKey = (id: string, help: string, icon: Command['icon']): Command => ({ key: id, name: keyName(id), help, icon, run: RUN[id] });
const seeFrom = (name: string, help: string, view: Exclude<ViewKind, string>, on: boolean): Command => ({ key: 'see', name, help, icon: IconEye, on, run: () => app.vp.setView(on ? 'persp' : view) });

const goIn = (name: string, id: string): Command => ({ key: 'inside', name, help: name, icon: IconEnter, run: () => { app.actions.openComponent(id); app.refreshHandles(); } });

export function selectionCommands(): { own: Command[]; copies: Command[] } {
  const { store, actions, vp } = app, p = store.project.value, ids = store.selection.value, [id] = ids, view = vp.view.value;
  const at = (x: string) => typeof view === 'object' && Object.values(view).includes(x);
  const own: Command[] = [], edit = !looking.value;
  if (ids.length > 1) {
    if (edit) own.push(byKey('group', 'Organise › Group', IconGroup), byKey('anchor', 'Organise › Anchor', IconAnchor), byKey('component', 'Organise › Component', IconComponent));
  } else if (id) {
    const prj = p.projectors.find((x) => x.id === id), viewer = viewers(p).find((x) => x.id === id), node = p.nodes.find((x) => x.id === id);
    if (prj) {
      const alone = soloed(p, solo.value)?.id === id;
      own.push(seeFrom('Through lens', 'View from projector', { lens: id }, at(id)), { key: 'solo', name: 'Solo', help: 'Solo', icon: IconSpark, on: alone, run: () => { solo.value = alone ? null : id; } });
      if (edit) own.push({ key: 'aim', name: 'Lock aim', help: 'projector.aimLock', icon: IconAimLock, on: !!prj.aimLock, run: () => actions.setAimLock(!prj.aimLock, [id]) });
    } else if (p.cameras.some((x) => x.id === id)) own.push(seeFrom('Through lens', 'View from camera', { lens: id }, at(id)));
    else if (viewer) own.push(seeFrom('View from here', `View from this ${'eyeHeight' in viewer ? 'seat' : 'person'}`, { seat: id }, at(id)));
    else if (!edit) return { own, copies: [] };
    else if (componentOf(p, id)) own.push(goIn('Edit component', id), ...[{ key: 'another', name: 'Place a copy', help: 'Place a copy', icon: IconInstance, run: () => actions.addInstance() }, { key: 'unique', name: 'Make unique', help: 'Make unique', icon: IconPencil, run: () => actions.makeUnique() }, { key: 'explode', name: 'Explode', help: 'Explode', icon: IconLayoutFour, run: () => actions.explode() }].filter((c) => c.key !== 'unique' || copiesOf(p, componentOf(p, id)!.id).length > 1)); // the only copy is unique already
    else if (node) own.push(...(node.type === 'group' ? [goIn('Edit group', id)] : []), byKey('ungroup', 'Ungroup', IconLayoutFour), byKey('component', 'Organise › Component', IconComponent));
    else if (p.effectors.some((x) => x.id === id)) own.push({ key: 'bake', name: 'Bake', help: 'Bake into a group', icon: IconLayers, run: () => actions.bake(id) });
    else if (p.surfaces.some((x) => x.id === id && x.plan)) own.push({ key: 'picture', name: 'Edit picture', help: 'Edit picture…', icon: IconPicture, run: () => actions.planPicture(id) });
  }
  const copies = edit && actions.repeatable().length ? [byKey('line', 'Copies › Line', IconRepeat), byKey('circle', 'Copies › Circle', IconCircleArray), byKey('symmetry', 'Copies › Symmetry', IconMirror), byKey('duplicate', 'Duplicate', IconCopy), byKey('delete', 'Delete', IconTrash)] : [];
  return { own, copies };
}
