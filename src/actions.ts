// Every user action in one place, shared by toolbar, keys, context menu, library and sprinkles.
import { held } from './share/on-stage';
import { assetsOf } from './model/picture';
import { aimCentreAt } from './model/frustum';
import * as THREE from 'three';
import { signal } from '@preact/signals';
import type { Store } from './store/store';
import type { Viewport } from './scene/viewport';
import type { Asset, Effector, Instance, Measurement, Project, Projector, SceneNode, Surface, SurfaceKind, Vec3, ViewLayer } from './model/types';
import { ancestors, canOpen, children, descendants, groupAround, nestsInItself, editSpread, bakeEffector, findPosed, detachInstance, makeMaster, makeUnique, explodeCopy, componentOf, componentName, copiesOf, pivotWorld, sortedChildren, isLocked, untieEnd, anchorForNew, nestNew, onActiveLayer, withContents } from './model/scene';
import { collectClip, pasteClip, pasteInto, putIn, holdersOf, itemsOf, type Clip } from './model/clipboard';
import { everyStage, inOption, switchOption } from './model/options';
import { switchZone } from './model/zones';
import type { ProjectorModel } from './library/types';
import { dimensionsOn, lastView, solo } from './core/view-prefs';
import { AUTO_FOLDER, AUTO_SETS, among, autoLine, autoWanted, setOf, type AutoSet } from './scene/auto-dimensions';
import { EFFECT_START, createSurface, createSeat, activeProjectors, litProjectors, nextViewName } from './model/project';
import { createProjector, aimAt, applyModel, PALETTE } from './model/projector';
import { createCamera, aimCamera } from './model/camera';
import type { CameraKit, CameraLens } from './library/data/cameras';
import { projectBlob, readProject } from './model/file';
import { loadModelFile, extensionOf, MODEL_EXTENSIONS } from './importers/load';
import { placementOffset, unitScale, upAxisRotation } from './importers/helper';
import { newId } from './core/ids';
import { toast, progress, pickFiles, download, writeAt, fileTime, filePaths } from './core/platform';
import { createProjectFile } from './store/project-file';
import { pageAssets } from './report/page-assets';
import { driveConfig, looking } from './drive/config';
export { isDesktop, toasts, toast, progress, pickFiles, download } from './core/platform';
import { isProjectorTable, parseProjectorTable } from './importers/projector-table';
import type { Format3D } from './export/list';
import { WHO, type PersonId } from './model/people';
import { isStructure } from './model/structures';
import { buildPreset, PRESET_DIMS, PRESET_NAMES, presetAnchor, type PresetKind } from './presets/presets';

const allItems = (p: Project) => [...p.surfaces, ...p.projectors, ...p.seats, ...p.cameras, ...p.measurements, ...p.nodes, ...p.effectors, ...p.instances];

// What was copied or cut, from which design option (their ids are unique over all zones).
export const copied = signal<{ clip: Clip; cut: boolean; from: string; quiet?: boolean } | null>(null);
// Takes the place of a picture copied earlier elsewhere, so ⌘V on a floor pastes whatever was copied last.
const newestCopy = () => { navigator.clipboard?.writeText('PJxSim').catch(() => {}); };

// An image chosen by the person, ready to keep in project.assets; null when they cancel.
export async function pickImage(): Promise<Asset | null> {
  const [f] = await pickFiles('image/*');
  return f ? readImage(f) : null;
}
export function readImage(f: File): Promise<Asset | null> {
  return new Promise((resolve) => {
    const r = new FileReader();
    r.onload = () => { const url = String(r.result); resolve({ format: f.type || 'image/png', fileName: f.name, data: url.slice(url.indexOf(',') + 1) }); };
    r.onerror = () => { toast(`Could not read ${f.name}`); resolve(null); };
    r.readAsDataURL(f);
  });
}

// Files no option uses any more.
export function dropUnused(d: Project) {
  const used = new Set([...everyStage(d).flatMap((o) => [...o.surfaces.flatMap(assetsOf), ...o.projectors.map((x) => x.patternOptions?.imageAssetId)]), d.logoAssetId, ...pageAssets(d)]);
  for (const k of Object.keys(d.assets)) if (!used.has(k)) delete d.assets[k];
}

// The model just imported, waiting for its units to be confirmed against the size references.
// The question when a projector inside an anchor, group, structure or array is duplicated: does the copy stay inside?
// No cancel: the copy is already made (Alt-drag), so Esc keeps it inside.
export const duplicateAsk = signal<{ holders: string[]; pick: (place: 'inside' | 'outside') => void; cancel?: boolean } | null>(null);
export const importCheck = signal<{ assetId: string; fileName: string; ids: string[]; groupId: string } | null>(null);
const everyPosed = (d: Project) => [...d.surfaces, ...d.projectors, ...d.seats, ...d.cameras, ...d.measurements, ...d.nodes, ...d.effectors, ...d.instances];
export const IMPORT_ACCEPT = [...MODEL_EXTENSIONS, '.csv', '.txt'].join(','); // .csv / .txt = projector table
export const OPEN_ACCEPT = '.pjx,.json'; // .json: files saved before .pjx (.pjx.json)

export function createActions(store: Store, vp: Viewport, saveNow: () => Promise<unknown> = async () => {}) {
  const commit = store.commit;
  const file = createProjectFile(store);
  // Another zone came on stage, also by Undo or from the person who edits: its own camera, or all of it the first time.
  let seen = store.project.value;
  const cams = new Map<string | undefined, ReturnType<typeof vp.orbitView>>();
  store.subscribe((p) => {
    const was = seen; seen = p;
    if (p.id !== was.id) return cams.clear();
    if (p.activeZoneId === was.activeZoneId) return;
    cams.set(was.activeZoneId ?? p.zones?.[0].id, vp.orbitView()); // no zones yet: what was there is the first one now
    const { look: _, ...cam } = cams.get(p.activeZoneId) ?? {};
    void vp.sync.whenLoaded().then(() => { if (store.project.value.activeZoneId !== p.activeZoneId) return; if ('kind' in cam) vp.applyView(cam); else vp.frameAll(); });
  });
  let saving: Promise<unknown> = Promise.resolve(), paused = ''; // paused: the project whose next save has a question, which autosave leaves to the person
  // Saves run one at a time, and a quick one still shows the loading icon for half a second.
  const inTurn = (save: () => Promise<unknown>) => {
    const from = Date.now();
    file.saving.value++;
    return (saving = saving.then(() => new Promise((r) => setTimeout(r, 30))) // lets the icon show before a big project keeps the page busy; no animation frame, a hidden window gets none
      .then(save).catch((e) => toast(`Could not save: ${(e as Error)?.message ?? e}`, 8000)).finally(() => { setTimeout(() => file.saving.value--, from + 500 - Date.now()); }));
  };
  const pjx = (p: Project) => `${p.name.replace(/[^\w-]+/g, '_') || 'project'}.pjx`, PJX = 'application/octet-stream'; // not JSON's type: some browsers would add .json to the name
  const sel = () => store.selection.value;
  const select = (ids: string[]) => { store.selection.value = ids; vp.sync.updateSelection(); };

  // A point a few metres in front of the current view, on the floor plane height of the orbit target.
  function inFront(distance = 6): { at: Vec3; target: Vec3 } {
    const t = vp.orbit.target.clone();
    const toCam = vp.camera.position.clone().sub(t).setY(0);
    if (toCam.lengthSq() < 1e-6) toCam.set(0, 0, 1);
    toCam.normalize().multiplyScalar(distance);
    return { at: [t.x + toCam.x, Math.max(t.y, 1) + 0.6, t.z + toCam.z], target: [t.x, t.y, t.z] };
  }

  // The id of the anchor that is selected on its own, or else of the open group: new items go inside it, with it as their origin.
  const newHome = () => anchorForNew(store.project.value, sel())?.id ?? store.open.value ?? undefined;
  // Locked means nothing changes it (Edgar): says so, and the action stops.
  const stays = (ids: string[]) => { const on = ids.some((id) => isLocked(store.project.value, id)); if (on) toast('Locked: unlock it first'); return on; };
  const IN_ITSELF = "A component can't go inside itself";

  let lastDuplicate: Vec3 = [1, 0, 0];
  // Adds the copy and selects it; asks first where it goes when its projectors sit inside something.
  function place(label: string, clip: Clip, offset: Vec3, quiet = false, into: { parentId?: string } | null = null) {
    const add = (where?: 'inside' | 'outside') => {
      let fresh: string[] = [], ok = true;
      commit(label, (d) => { fresh = pasteClip(d, clip, offset, into ? 'outside' : where); if (into) ok = putIn(d, fresh, into.parentId); });
      select(fresh);
      if (!ok) { store.open.value = null; toast(`${IN_ITSELF}: pasted in the scene`); }
    };
    const holders = quiet || into ? [] : holdersOf(store.project.value, clip, store.open.value);
    if (holders.length) duplicateAsk.value = { holders, pick: add, cancel: true }; else add();
  }
  // Keeps the selection for Paste; false when there is nothing in it that can be copied.
  function keep(cut: boolean) {
    const p = store.project.value, clip = collectClip(p, sel(), cut);
    if (!itemsOf(clip).length) { toast('Select what it belongs to as well'); return false; }
    copied.value = { clip, cut, from: p.activeLayerId }; newestCopy();
    return true;
  }
  // Delete these items. A deleted group takes everything inside it (Edgar); an anchor, an array and Ungroup hand their
  // members to their own parent.
  function deleteIds(chosen: string[], withGroupContents: boolean, label = '') {
    const ids = new Set(chosen);
    if (!ids.size) return toast('Select something to delete');
    if (withGroupContents) {
      const p = store.project.value, all = [...p.surfaces, ...p.projectors, ...p.seats, ...p.cameras, ...p.nodes, ...p.effectors, ...p.instances, ...p.measurements];
      const inside = new Set([...p.nodes, ...p.effectors].filter((n) => ids.has(n.id)).map((n) => n.id)); // a group's, anchor's (a preset room) or effector's contents go too
      for (let grew = true; grew;) { grew = false; for (const x of all) if (x.parentId && inside.has(x.parentId) && !inside.has(x.id)) { inside.add(x.id); ids.add(x.id); grew = true; } }
    }
    commit(label || (ids.size === 1 ? 'Delete' : `Delete ${ids.size} items`), (d) => {
      // every copy of a component is equal: deleting the copy that holds it hands its role to a copy that stays
      if (withGroupContents) for (const c of d.nodes.filter((n) => n.component && ids.has(n.id))) {
        if (!ids.has(c.id)) continue; // it stays inside a component that was just handed over
        const other = d.instances.find((i) => i.componentId === c.id && !ids.has(i.id));
        if (!other) continue;
        makeMaster(d, other.id);
        for (const x of [c, ...descendants(d, c.id)]) ids.delete(x.id);
        ids.add(other.id);
      }
      // removed nodes and structures hand their members to their own parent; effectors lose deleted sources
      for (const n of [...d.nodes, ...d.effectors, ...d.surfaces.filter((s) => isStructure(s.kind))].filter((x) => ids.has(x.id))) for (const x of [...d.surfaces, ...d.projectors, ...d.seats, ...d.cameras, ...d.nodes, ...d.effectors, ...d.instances, ...d.measurements]) if (x.parentId === n.id) x.parentId = n.parentId;
      const lost = d.measurements.filter((m) => m.auto && [m.aAt, m.bAt].some((t) => t && ids.has(t.id))); // an automatic one goes with what it measures, and the folder it leaves empty
      d.measurements = d.measurements.filter((m) => !lost.includes(m));
      for (const id of new Set(lost.map((m) => m.parentId))) if (id && !children(d, id).length) ids.add(id);
      for (const m of d.measurements) for (const k of ['aAt', 'bAt', 'cAt'] as const) if (m[k] && ids.has(m[k].id)) untieEnd(d, m, k);
      d.surfaces = d.surfaces.filter((x) => !ids.has(x.id));
      d.projectors = d.projectors.filter((x) => !ids.has(x.id));
      d.seats = d.seats.filter((x) => !ids.has(x.id)); d.cameras = d.cameras.filter((x) => !ids.has(x.id));
      d.measurements = d.measurements.filter((x) => !ids.has(x.id));
      // a component deleted with every copy (or by Ungroup) takes its remaining copies with it (undo brings them back)
      const gone = new Set(d.nodes.filter((x) => ids.has(x.id) && x.component).map((x) => x.id));
      d.instances = d.instances.filter((x) => !ids.has(x.id) && !gone.has(x.componentId));
      d.nodes = d.nodes.filter((x) => !ids.has(x.id));
      d.effectors = d.effectors.filter((x) => !ids.has(x.id)).map((e) => ({ ...e, sourceIds: e.sourceIds.filter((s) => !ids.has(s)) }));
      dropUnused(d);
      if (d.settings.acuitySeatId && ids.has(d.settings.acuitySeatId)) d.settings.acuitySeatId = d.seats[0]?.id ?? null;
    });
    select([]);
  }

  const actions = {
    async pickLogo() { // one logo for the report and for test patterns with "Show logo"
      const asset = await pickImage(), id = newId('logo');
      if (asset) store.commit('Logo', (d) => { d.assets[id] = asset; d.logoAssetId = id; });
    },
    select,
    addSurface(kind: SurfaceKind, fields: Partial<Surface> = {}) {
      const s = createSurface(kind, fields), home = newHome();
      s.position = [0, 0, 0]; // new elements always start at the origin
      if (kind === 'truss-line' || kind === 'truss-circle' || kind === 'truss-corner' || kind === 'truss-square') { s.position = [0, 5, 0]; s.pivot = [0, 0.145, 0]; } // hung at 5 m, anchor at the truss centre
      if (kind === 'screen') s.position = [0, 1, 0];
      if (home) s.position = [0, 0, 0]; // no stand-off: the anchor is the origin
      commit(`Add ${s.name}`, (d) => { d.surfaces.push(onActiveLayer(d, s)); nestNew(d, home, s.id); });
      select([s.id]);
    },
    addPerson(person: PersonId) {
      const who = WHO.find((w) => person.startsWith(w[0]))![1];
      const n = store.project.value.surfaces.filter((s) => s.kind === 'person' && s.name.startsWith(who)).length + 1;
      actions.addSurface('person', { person, name: `${who} ${n}` });
    },
    // A ready-made set of surfaces (wall, curved screen, dome, room, building) added to this project, in an anchor.
    addPresetSurfaces(kind: PresetKind) {
      const ss = buildPreset(kind, PRESET_DIMS[kind]);
      const n = presetAnchor(kind, PRESET_DIMS[kind], ss), home = newHome();
      commit(`Add ${PRESET_NAMES[kind].toLowerCase()}`, (d) => { d.nodes.push(onActiveLayer(d, n)); d.surfaces.push(...ss); nestNew(d, home, n.id); });
      select([n.id]);
    },
    addProjector(model?: ProjectorModel, lensId?: string) {
      const p0 = store.project.value;
      const n = p0.projectors.length, home = newHome();
      let prj: Projector = createProjector({ color: PALETTE[n % PALETTE.length], name: `PJ ${n + 1}`, position: [0, 0, 0] });
      if (model) prj = applyModel(prj, model, lensId ?? model.lenses[0].id);
      commit(`Add ${prj.name}`, (d) => { d.projectors.push(onActiveLayer(d, prj)); nestNew(d, home, prj.id); });
      select([prj.id]);
      return prj;
    },
    addSeat() {
      const s = createSeat({ position: [0, 0, 0], name: `Seat ${store.project.value.seats.length + 1}` }), home = newHome();
      commit('Add seat', (d) => { d.seats.push(onActiveLayer(d, s)); nestNew(d, home, s.id); if (!d.settings.acuitySeatId) d.settings.acuitySeatId = s.id; });
      select([s.id]);
    },
    addCamera(kit: CameraKit, lens: CameraLens = kit.lenses[0]) {
      const c = createCamera(kit, lens, store.project.value.cameras.length + 1, { position: [0, 0, 0] }), home = newHome();
      commit(`Add ${c.name}`, (d) => { d.cameras.push(onActiveLayer(d, c)); nestNew(d, home, c.id); });
      select([c.id]);
    },
    deleteSelection() {
      const p = store.project.value, held = sel().filter((id) => isLocked(p, id)), rest = sel().filter((id) => !held.includes(id));
      if (rest.length) deleteIds(rest, true);
      if (held.length) { select(held); toast(`${held.length === 1 ? 'A locked item stays' : `${held.length} locked items stay`}: unlock first to delete`); }
    },
    ungroup() {
      if (stays(sel())) return;
      const p = store.project.value, groups = p.nodes.filter((n) => sel().includes(n.id));
      if (sel().some((id) => componentOf(p, id))) return actions.explode(); // a component copy explodes into loose items
      if (!groups.length) return toast('Select a group or anchor to ungroup');
      const members = groups.flatMap((g) => [...p.surfaces, ...p.projectors, ...p.seats, ...p.cameras, ...p.nodes, ...p.effectors, ...p.instances].filter((x) => x.parentId === g.id).map((x) => x.id));
      deleteIds(groups.map((g) => g.id), false);
      select(members);
    },
    // Duplicate, offset 1 m along an axis (the last one used, +X at first).
    duplicateSelection(offset?: Vec3) {
      if (!sel().length) return;
      if (offset) lastDuplicate = offset;
      const clip = collectClip(store.project.value, sel());
      place('Duplicate', clip, lastDuplicate);
    },
    copySelection() {
      if (!sel().length) return toast('Select something to copy');
      if (!keep(false)) return;
      toast(`Copied ${sel().length === 1 ? '1 item' : `${sel().length} items`}`, 1500);
    },
    cutSelection() {
      if (!sel().length) return toast('Select something to cut');
      if (sel().some((id) => isLocked(store.project.value, id))) return toast('Locked: unlock first to cut');
      if (!keep(true)) return;
      actions.deleteSelection();
    },
    // The picture window for a floor: with a picture just pasted, or (none given) with the one it has.
    async planPicture(id: string, f?: File) {
      if (stays([id])) return;
      try { await (await import('./ui/PictureDialog')).planPicture(id, f); } catch (e) { toast(`Could not open the picture: ${(e as Error).message}`); }
    },
    paste() {
      const c = copied.value, p = store.project.value;
      if (!c) return toast('Nothing copied yet');
      // in another option or zone it lands on the same spot, unless the original stands there too; a second paste moves aside
      // so does what was just cut, which is how it goes into a group or out of it (SketchUp's Paste in place)
      const away = c.from !== p.activeLayerId, there = (away || c.cut) && !itemsOf(c.clip).some((x) => findPosed(p, x.id)), empty = away && !allItems(p).length;
      place('Paste', c.clip, there ? [0, 0, 0] : [0.5, 0, 0.5], c.cut || c.quiet, pasteInto(p, c.clip, store.open.value));
      copied.value = { ...c, cut: false, quiet: c.cut || c.quiet, from: p.activeLayerId };
      if (empty) void vp.sync.whenLoaded().then(() => vp.frame(sel())); // the view of an empty stage may look elsewhere
    },
    // On / off: a switched-off projector gives no light; a switched-off surface, node or effector disappears.
    toggleEnabled(ids = sel()) {
      if (!ids.length) return;
      const p = store.project.value, first = findPosed(p, ids[0]);
      const on = first ? !('visible' in first && first.visible === false) : true;
      commit(on ? 'Switch off' : 'Switch on', (d) => {
        for (const x of [...d.surfaces, ...d.projectors, ...d.nodes, ...d.effectors, ...d.instances, ...d.seats, ...d.cameras, ...d.measurements]) if (ids.includes(x.id)) x.visible = !on;
      });
    },
    // Lock: not clickable or movable in the view. ids empty = every top-level item on the stage.
    setLocked(on: boolean, ids = sel()) {
      commit(on ? 'Lock' : 'Unlock', (d) => {
        for (const x of allItems(d)) if (ids.length ? ids.includes(x.id) : !x.parentId) { if (on) x.locked = true; else delete x.locked; }
        if (!ids.length && !on) for (const x of allItems(d)) delete x.locked; // Unlock all: nothing stays locked
      });
      if (on) select(store.selection.value.filter((id) => !isLocked(store.project.value, id)));
    },
    // Whatever holds the lock lets go: the item, a group it sits in, its display layer.
    unlock(ids = sel()) {
      const d = store.project.value, own = new Set<string>(), by = new Set<string>(), layers = new Set<string>();
      for (const id of ids) for (let x = findPosed(d, id); x; x = x.parentId ? findPosed(d, x.parentId) : undefined) {
        if ((x as { locked?: boolean }).locked) { own.add(x.id); if (x.id !== id) by.add('name' in x ? x.name : 'its folder'); }
        const l = d.viewLayers?.find((q) => q.id === (x as { viewLayerId?: string }).viewLayerId); if (l?.locked) { layers.add(l.id); by.add(l.name); }
      }
      store.withMerge('unlock', () => { if (own.size) actions.setLocked(false, [...own]); for (const l of layers) actions.editViewLayer(l, { locked: false }); }); store.endMerge();
      const first = findPosed(d, ids[0]);
      if (by.size) toast(`Unlocked ${[...by].join(' and ')} too: ${ids.length === 1 && first && 'name' in first ? `${first.name} was` : 'they were'} locked with it`);
    },
    // ---- display layers (Layers tab) ----
    addViewLayer() {
      const id = newId('vl');
      commit('Add layer', (d) => { const n = (d.viewLayers ??= []).length; d.viewLayers.push({ id, name: `Layer ${n + 1}`, color: PALETTE[(n + 3) % PALETTE.length], visible: true, locked: false }); });
      return id;
    },
    editViewLayer(id: string, patch: Partial<Omit<ViewLayer, 'id'>>) {
      commit(patch.name != null ? 'Rename layer' : patch.visible != null ? (patch.visible ? 'Show layer' : 'Hide layer') : patch.locked != null ? (patch.locked ? 'Lock layer' : 'Unlock layer') : 'Layer colour',
        (d) => { const l = d.viewLayers?.find((x) => x.id === id); if (l) Object.assign(l, patch); });
    },
    // The layer to work on (none = Default): new items go on it.
    setActiveViewLayer(id?: string) {
      if (id !== store.project.value.activeViewLayerId) commit('Switch layer', (d) => { d.activeViewLayerId = id; }, { merge: 'activeViewLayer' });
    },
    deleteViewLayer(id: string) { // its elements go back to Default
      commit('Delete layer', (d) => { d.viewLayers = d.viewLayers?.filter((x) => x.id !== id); if (d.activeViewLayerId === id) delete d.activeViewLayerId; for (const x of everyPosed(d)) if (x.viewLayerId === id) delete x.viewLayerId; });
    },
    setViewLayerOf(ids: string[], layerId: string | undefined) {
      commit('Assign layer', (d) => { for (const x of everyPosed(d)) if (ids.includes(x.id)) { if (layerId) x.viewLayerId = layerId; else delete x.viewLayerId; } });
    },
    // Items (with what they hold) go to another design option, at the same place.
    moveToOption(ids: string[], option: string) {
      const p = store.project.value, clip = collectClip(p, ids, true), all = new Set(withContents(p, ids));
      if (option === p.activeLayerId) return;
      // a clip can't carry these: they stay here, loose
      const stay = new Set([...p.measurements, ...p.effectors.filter((e) => e.sourceIds.some((s) => !all.has(s)))].map((x) => x.id).filter((id) => all.has(id)));
      if (stay.size === all.size) return toast('Select what it belongs to as well');
      store.withMerge(newId('move'), () => {
        commit('Move to option', (d) => {
          switchOption(d, option); pasteClip(d, clip, [0, 0, 0]); switchOption(d, p.activeLayerId);
          for (const x of [...d.measurements, ...d.effectors]) if (stay.has(x.id)) delete x.parentId;
        });
        deleteIds([...all].filter((id) => !stay.has(id)), true, 'Move to option');
      });
      toast(`Moved to “${p.layers.find((l) => l.id === option)!.name}”`, 2000);
    },
    // Hang elements from a node (or from nothing). World positions stay as they are.
    setParent(ids: string[], parentId: string | undefined) {
      const p = store.project.value;
      if (parentId && ids.some((id) => id === parentId || descendants(p, id).some((x) => x.id === parentId))) return toast("A node can't go inside itself");
      if (nestsInItself(p, ids, parentId)) return toast(IN_ITSELF);
      commit(parentId ? 'Attach' : 'Detach', (d) => {
        for (const x of [...d.surfaces, ...d.projectors, ...d.seats, ...d.cameras, ...d.nodes, ...d.effectors, ...d.instances, ...d.measurements]) if (ids.includes(x.id)) x.parentId = parentId;
      });
    },
    // Scene list drag and drop: put ids just before / after another row, or into a folder, and renumber that folder.
    moveInList(ids: string[], targetId: string, where: 'before' | 'after' | 'into') {
      const p = store.project.value, target = findPosed(p, targetId);
      if (!target || ids.includes(targetId)) return;
      const parentId = where === 'into' ? targetId : target.parentId;
      if (parentId && ids.some((id) => id === parentId || descendants(p, id).some((x) => x.id === parentId))) return toast("A folder can't go inside itself");
      if (nestsInItself(p, ids, parentId)) return toast(IN_ITSELF);
      const rest = sortedChildren(p, parentId).filter((x) => !ids.includes(x.id)).map((x) => x.id);
      const at = where === 'into' ? rest.length : rest.indexOf(targetId) + (where === 'after' ? 1 : 0);
      const seq = [...rest.slice(0, at), ...ids, ...rest.slice(at)];
      commit(where === 'into' ? 'Move into folder' : 'Reorder', (d) => {
        for (const x of [...d.surfaces, ...d.projectors, ...d.seats, ...d.cameras, ...d.nodes, ...d.effectors, ...d.instances, ...d.measurements]) {
          if (ids.includes(x.id)) x.parentId = parentId;
          const i = seq.indexOf(x.id);
          if (i >= 0) x.order = i;
        }
      });
    },
    // A new anchor or group. With take = false it starts empty, at the view's centre (a blank anchor).
    // Measures the screens and the projectors (relative), or every lens from the origin. Pressed again, it adds what is new and drops what is gone; the others keep their colour, text and place.
    // selected: only the selected surfaces and projectors; what is already measured of the others stays as it is.
    async autoDimensions(set: AutoSet, selected = false) {
      await vp.sync.whenLoaded();
      const p = store.project.value, name = AUTO_SETS[set], top = p.nodes.find((n) => n.name === AUTO_FOLDER && n.type === 'anchor'), folder = top && p.nodes.find((n) => n.name === name && n.parentId === top.id);
      if (stays([top, folder].flatMap((n) => n?.id ?? []))) return;
      const key = (m: Pick<Measurement, 'auto' | 'aAt' | 'bAt'>) => [m.auto!.what, m.aAt?.id, m.bAt?.id, m.auto!.side ?? 0].join();
      const mine = (m: Measurement) => !!m.auto && setOf(m.auto.what) === set, had = new Map(p.measurements.filter(mine).map((m) => [key(m), m]));
      const topId = top?.id ?? newId('anc'), fid = folder?.id ?? newId('anc'), only = selected ? among(p, sel()) : undefined, want = autoWanted(p, vp.sync.seen, set, only);
      if (selected && !want.length) return toast(set === 'origin' ? 'Select a projector first' : 'Select a surface or a projector first');
      if (!want.length && !had.size) return toast(set === 'origin' ? 'Nothing to measure yet: add a projector' : 'Nothing to measure yet: add a screen or a projector');
      dimensionsOn.value = true;
      let fresh = 0, renamed = false;
      // From origin: a folder for each projector (Edgar), found again by the lines it holds.
      const own = new Map<string, string>(), names = new Map(activeProjectors(p).map((x) => [x.id, x.name])), inside = new Set(p.nodes.filter((n) => n.parentId === fid).map((n) => n.id));
      const home = (id: string) => { if (set !== 'origin') return fid; if (!own.has(id)) own.set(id, p.measurements.find((m) => mine(m) && m.aAt?.id === id && inside.has(m.parentId ?? ''))?.parentId ?? newId('anc')); return own.get(id)!; };
      const next = want.map(({ from, to, ...line }): Measurement => {
        const at = { aAt: { id: from, f: [0, 0, 0] as Vec3 }, bAt: { id: to, f: [0, 0, 0] as Vec3 } }, old = had.get(key({ ...line, ...at }));
        if (!old) { fresh++; return { id: newId('msr'), ...line, ...at, parentId: home(from) }; }
        home(from);
        had.delete(key(old)); renamed ||= old.auto!.name !== line.auto.name;
        return { ...old, auto: line.auto };
      });
      // What stays besides: with Only selected, all that is not about the selection; else the size of a surface that was once selected for it, such as a box without an image.
      const about = new Set(want.map((w) => w.from));
      for (const [k, m] of had) { const { id } = m.aAt!, what = m.auto!.what; if (only ? what === 'gap' || !(about.has(id) || only(id)) : !about.has(id) && !['throw', 'lens', 'gap', 'x', 'y', 'z'].includes(what) && autoLine(p, m.auto!, id, id, vp.sync.seen)) had.delete(k); }
      const gone = had.size, drop = new Set([...had.values(), ...next].map((m) => m.id));
      if (fresh || gone || renamed) commit(name, (d) => {
        const add = (id: string, called: string, parentId?: string) => { if (!d.nodes.some((n) => n.id === id)) d.nodes.push({ id, name: called, type: 'anchor', position: [0, 0, 0], rotation: [0, 0, 0], visible: true, parentId }); };
        add(topId, AUTO_FOLDER); add(fid, name, topId); for (const [id, node] of own) { add(node, names.get(id)!, fid); d.nodes.find((n) => n.id === node)!.name = names.get(id)!; }
        const known = new Set(d.measurements.map((m) => m.id));
        d.measurements = [...d.measurements.filter((m) => !drop.has(m.id)), ...next.map((m) => (known.has(m.id) ? m : onActiveLayer(d, m)))];
        if (set === 'origin') d.nodes = d.nodes.filter((n) => n.parentId !== fid || children(d, n.id).length); // of a projector that is gone
      });
      toast(!fresh && !gone ? `${name}: already up to date` : `${name}: ${[fresh && `${fresh} added`, gone && `${gone} removed`].filter(Boolean).join(', ')}`);
    },
    addNode(type: SceneNode['type'], take = true) {
      const p = store.project.value, chosen = sel(), ids = take ? chosen.filter((id) => { const x = findPosed(p, id); return x && !ancestors(p, x).some((n) => chosen.includes(n.id)); }) : []; // what is in a chosen group stays in it
      const items = ids.map((id) => findPosed(p, id)!);
      const at = items.map((x) => pivotWorld(x));
      const c: Vec3 = items.length ? [0, 1, 2].map((k) => at.reduce((a, x) => a + x[k], 0) / at.length) as Vec3 : store.open.value ? pivotWorld(findPosed(p, store.open.value)!) : [0, 0, 0];
      const parents = new Set(items.map((x) => x.parentId));
      const n: SceneNode = { id: newId(type === 'group' ? 'grp' : 'anc'), name: `${type === 'group' ? 'Group' : 'Anchor'} ${p.nodes.filter((x) => x.type === type).length + 1}`,
        type, position: c, rotation: [0, 0, 0], visible: true, parentId: parents.size === 1 ? [...parents][0] : store.open.value ?? undefined };
      if (type === 'group' && !items.length) return toast('Select the elements to group first');
      commit(type === 'group' ? 'Group' : 'Add anchor', (d) => {
        d.nodes.push(items.length ? n : onActiveLayer(d, n)); // around items that exist it stays on Default, so they keep to their own layers
        for (const x of [...d.surfaces, ...d.projectors, ...d.seats, ...d.cameras, ...d.nodes, ...d.effectors, ...d.instances]) if (ids.includes(x.id)) x.parentId = n.id;
      });
      select([n.id]);
    },
    // What of the selection a line, circle or symmetry can repeat.
    repeatable() {
      const p = store.project.value;
      return [...p.surfaces, ...p.projectors, ...p.seats, ...p.cameras, ...p.nodes, ...p.effectors].filter((x) => sel().includes(x.id)); // anchors bring what they hold; an effector brings its copies
    },
    addEffector(effect: Effector['effect'], axis: Effector['axis'] = 'x', spread?: Effector['spread']) {
      const p = store.project.value;
      const src = actions.repeatable();
      if (!src.length) return toast('Select the elements or anchors to repeat first');
      const at = src.map((x) => pivotWorld(x));
      const c = [0, 1, 2].map((k) => at.reduce((a, x) => a + x[k], 0) / at.length) as Vec3;
      const label = { line: 'Line array', circle: 'Circular array', mirror: 'Symmetry' }[effect];
      const e: Effector = { id: newId('eff'), name: `${label} ${p.effectors.length + 1}`, effect, sourceIds: src.map((x) => x.id), visible: true,
        position: effect === 'line' ? c : [0, 0, 0], // a ring turns about the origin and symmetry mirrors across it, until moved
        count: EFFECT_START.count[effect], step: [...EFFECT_START.step] as Vec3, angleDeg: EFFECT_START.angleDeg, axis, ...(effect === 'line' ? { rotation: [0, 0, 0] as Vec3 } : {}) };
      const parents = new Set(src.map((x) => x.parentId));
      e.parentId = parents.size === 1 ? [...parents][0] : undefined; // the effector is a folder holding its sources
      commit(`Add ${label.toLowerCase()}`, (d) => { d.effectors.push(e); for (const x of [...d.surfaces, ...d.projectors, ...d.seats, ...d.cameras, ...d.nodes, ...d.effectors]) if (e.sourceIds.includes(x.id)) x.parentId = e.id;
        if (spread) editSpread(d, e.id, (x) => { x.spread = spread; }); }); // a centre spread moves an even count's source to its slot
      select([e.id]);
    },
    // Component: the selected group or anchor becomes a component (keeping its kind), or the selection is grouped into a new one.
    makeComponent() {
      const p = store.project.value, s = sel();
      const node = s.length === 1 ? p.nodes.find((n) => n.id === s[0]) : undefined;
      if (!node) actions.addNode('group');
      const id = node?.id ?? sel()[0];
      if (!id || !store.project.value.nodes.some((n) => n.id === id)) return;
      commit('Make component', (d) => { const n = d.nodes.find((x) => x.id === id)!; n.component = true; if (!/component/i.test(n.name)) n.name = n.name.replace(/^Group/, 'Component'); });
      select([id]);
    },
    // Another copy of the component, 2 m along X from the copy given (or the selected one), or in the selected anchor; it keeps that copy's scale and flips.
    addInstance(copyId?: string) {
      const p = store.project.value, id = copyId ?? sel()[0], c = id ? componentOf(p, id) : undefined;
      if (!c) return toast('Select a component to place a copy of it');
      const from = copiesOf(p, c.id).find((x) => x.id === id) ?? c;
      const inst: Instance = { id: newId('ins'), name: `${componentName(c)} ${copiesOf(p, c.id).length + 1}`, componentId: c.id, position: [from.position[0] + 2, from.position[1], from.position[2]],
        rotation: [...from.rotation], visible: true, pivot: from.pivot, ...(from.scale && { scale: [...from.scale] as Vec3 }), ...(from.parentId && { parentId: from.parentId }) };
      const home = newHome(), nest = !!home && !nestsInItself(p, [c.id], home) && !(home === store.open.value && from.parentId === home); // a copy beside one that is already in the open group stands beside it
      if (nest) Object.assign(inst, { position: [0, 0, 0], rotation: [0, 0, 0] });
      commit('Place a copy', (d) => { d.instances.push(onActiveLayer(d, inst)); if (nest) nestNew(d, home, inst.id); });
      select([inst.id]);
    },
    // Edit in place (double-click a copy): its parts become clickable and every copy changes with them. Behind the scenes
    // the copy becomes the one that holds the real parts, so they are edited right where the person sees them. A plain group opens the same way.
    openComponent(copyId = sel()[0]) {
      const p = store.project.value, c = copyId && canOpen(p, copyId) ? componentOf(p, copyId) ?? p.nodes.find((n) => n.id === copyId) : undefined;
      if (!c) return;
      if (copyId !== c.id) commit('Edit component', (d) => makeMaster(d, copyId));
      store.open.value = c.id;
      select([]);
    },
    closeComponent() {
      const id = store.open.value;
      if (!id) return;
      const p = store.project.value, x = p.nodes.find((n) => n.id === id);
      store.open.value = groupAround(p, x); // one level up, like SketchUp
      if (x && !x.component && !children(p, id).length) return deleteIds([id], true, 'Remove empty group'); // like SketchUp: nothing is left to click
      if (x) select([id]);
    },
    // Make Unique: each selected copy becomes a component of its own; editing it no longer changes the others.
    makeUnique(ids = sel()) {
      const p = store.project.value, which = ids.filter((id) => componentOf(p, id));
      if (!which.length) return toast('Select one or more component copies');
      const out: string[] = [];
      commit(which.length === 1 ? 'Make unique' : `Make ${which.length} unique`, (d) => { for (const id of which) { const g = makeUnique(d, id, newId); if (g) out.push(g); } });
      select(out);
    },
    // Explode: each selected copy turns into loose items where it stood (the other copies stay).
    explode(ids = sel()) {
      if (stays(ids)) return;
      const p = store.project.value, which = ids.filter((id) => componentOf(p, id));
      if (!which.length) return toast('Select one or more component copies');
      const out: string[] = [];
      commit(which.length === 1 ? 'Explode' : `Explode ${which.length} copies`, (d) => { for (const id of which) out.push(...explodeCopy(d, id, newId)); });
      select(out);
    },
    unlinkInstances(ids = sel()) { actions.explode(ids); }, // older name, kept for sprinkles and the Claude connector
    // Replace selected: the selected copies become copies of another component, keeping their place, turn and scale.
    replaceWith(compId: string, ids = sel()) {
      if (stays(ids)) return;
      const p = store.project.value, which = ids.filter((id) => { const c = componentOf(p, id); return c && c.id !== compId; });
      if (!which.length) return toast('Select copies of another component to replace');
      if (which.some((id) => nestsInItself(p, [compId], findPosed(p, id)!.parentId))) return toast(IN_ITSELF);
      let fresh: string[] = [];
      commit(which.length === 1 ? 'Replace copy' : `Replace ${which.length} copies`, (d) => {
        fresh = which.map((id) => {
          const own = d.nodes.find((n) => n.id === id && n.component);
          if (own) { // the copy that holds a component: keep the parts in a remaining copy, or drop them with it
            const next = d.instances.find((i) => i.componentId === own.id);
            if (next) { makeMaster(d, next.id); id = next.id; }
            else {
              const gone = new Set([own.id, ...descendants(d, own.id).map((x) => x.id)]);
              const inst: Instance = { id: newId('ins'), name: own.name, componentId: compId, position: own.position, rotation: own.rotation, visible: true, ...(own.scale && { scale: own.scale }), ...(own.parentId && { parentId: own.parentId }) };
              d.surfaces = d.surfaces.filter((x) => !gone.has(x.id)); d.projectors = d.projectors.filter((x) => !gone.has(x.id)); d.seats = d.seats.filter((x) => !gone.has(x.id)); d.cameras = d.cameras.filter((x) => !gone.has(x.id));
              d.measurements = d.measurements.filter((x) => !gone.has(x.id)); d.effectors = d.effectors.filter((x) => !gone.has(x.id)); d.instances = d.instances.filter((x) => !gone.has(x.id));
              d.nodes = d.nodes.filter((x) => !gone.has(x.id));
              d.instances.push(inst);
              return inst.id;
            }
          }
          const i = d.instances.find((x) => x.id === id)!;
          i.componentId = compId;
          return i.id;
        });
      });
      select(fresh);
    },
    makeMaster(id: string) { commit('Make master', (d) => makeMaster(d, id)); },
    // Camera presets for the report: the current view, analysis and look (grid, beams, wire…), by name.
    saveView(name?: string) {
      const v = vp.currentView();
      if (!v) return toast('Lens views can’t be saved; switch to Perspective, a flat view or a seat');
      const p = store.project.value;
      const sv = { ...v, id: newId('view'), name: name?.trim() || nextViewName(p.views), mode: p.settings.mode };
      commit('Save view', (d) => { d.views.push(sv); }); lastView.value = sv.id;
      toast(`Saved “${sv.name}” in Views`, 1500);
    },
    updateView(id: string) { // same name and place in the list, so the report keeps it
      const v = vp.currentView(), old = store.project.value.views.find((x) => x.id === id);
      if (!old) return;
      if (!v) return toast('Lens views can’t be saved; switch to Perspective, a flat view or a seat');
      commit('Update view', (d) => { d.views = d.views.map((x) => (x.id === id ? { ...v, id, name: x.name, mode: d.settings.mode } : x)); }); lastView.value = id;
      toast(`Updated “${old.name}” to the current view`, 1500);
    },
    renameView(id: string, name: string) {
      const v = store.project.value.views.find((x) => x.id === id);
      if (v && name.trim() && name.trim() !== v.name) commit('Rename view', (d) => { d.views.find((x) => x.id === id)!.name = name.trim(); });
    },
    goToView(id: string) {
      const v = store.project.value.views.find((x) => x.id === id);
      if (!v) return;
      vp.glideTo(v); lastView.value = id;
      commit('Analysis mode', (d) => { d.settings.mode = v.mode; if (v.look) d.settings.blend = v.look.blend; }, { merge: 'mode' });
    },
    async exportView(id: string) { // the view as it was saved, whatever is on screen now
      const p = store.project.value, v = p.views.find((x) => x.id === id);
      if (!v) return;
      await vp.sync.whenDrawn();
      const png = await (await fetch(vp.snapshot(v, 1920, 1080, p.settings.brightnessUnit, 'image/png'))).arrayBuffer();
      if (await download(`${p.name} - ${v.name}.png`.replace(/[\\/:*?"<>|]/g, '_'), new Uint8Array(png), 'image/png')) toast(`Exported “${v.name}”`, 1500);
    },
    deleteView(id: string) { commit('Delete view', (d) => { d.views = d.views.filter((x) => x.id !== id); if (d.defaultViewId === id) delete d.defaultViewId; }); },
    setDefaultView(id: string) { commit('Default view', (d) => { if (d.defaultViewId === id) delete d.defaultViewId; else d.defaultViewId = id; }); }, // pressing the star again clears it
    // One part of a model of very many, which is a single item: it becomes an item of its own beside the rest.
    takeOutPart(id: string, part: string) {
      let own: string | null = null;
      commit(`Take out ${part}`, (d) => {
        const s = d.surfaces.find((x) => x.id === id); if (!s?.model) return;
        const { without = [], ...model } = s.model, one = { ...structuredClone(s), id: (own = newId('srf')), name: part, model: { ...model, part } };
        s.model.without = [...without, part]; d.surfaces.push(one);
      });
      return own;
    },
    bake(id: string) {
      if (stays([id])) return;
      let g: string | null = null;
      commit('Bake', (d) => { g = bakeEffector(d, id, newId); });
      if (g) select([g]);
    },
        // Aim one projector's image centre at a point; a locked aim moves its lock point instead.
    aimPointTo(id: string, point: Vec3, merge?: string) {
      if (stays([id])) return;
      commit('Aim', (d) => { const x = d.projectors.find((y) => y.id === id); if (!x) return; if (x.aimLock) x.aimLock = point; else Object.assign(x, aimCentreAt(x, point)); }, merge ? { merge } : undefined);
    },
    // Aim lock on: each projector keeps aiming where its image centre lands now; one that hits nothing is left alone.
    setAimLock(on: boolean, ids: string[]) {
      if (stays(ids)) return;
      const at = new Map(ids.map((id) => [id, vp.sync.centreOf(id)?.point]));
      if (on && ![...at.values()].some(Boolean)) return toast('Not aimed at a surface: nothing to lock to');
      commit(on ? 'Lock aim' : 'Unlock aim', (d) => { for (const x of d.projectors) if (at.has(x.id)) { if (!on) delete x.aimLock; else if (at.get(x.id)) x.aimLock ??= at.get(x.id); } });
    },
    aimSelectedAt(point: Vec3) {
      const ids = new Set(sel());
      const { projectors, cameras } = store.project.value;
      if (![...projectors, ...cameras].some((x) => ids.has(x.id))) return toast('Select a projector or camera first');
      for (const id of ids) if (isLocked(store.project.value, id)) ids.delete(id);
      if (![...projectors, ...cameras].some((x) => ids.has(x.id))) return toast('Locked: unlock first to aim');
      commit('Aim', (d) => {
        for (const p of d.projectors) if (ids.has(p.id)) Object.assign(p, aimAt(p, point));
        for (const c of d.cameras) if (ids.has(c.id)) aimCamera(c, point);
      });
    },
    hideSelection() {
      const ids = new Set(sel());
      commit('Hide', (d) => { for (const s of [...d.surfaces, ...d.projectors, ...d.nodes, ...d.effectors]) if (ids.has(s.id)) s.visible = false; });
    },
    frameSelection: () => vp.frame(sel()),

    // Mapping Matter / disguise projector table: new names go into a group named after the file, a name already in the project is updated.
    importProjectorTable(fileName: string, text: string) {
      if (!isProjectorTable(text)) return toast(`${fileName} is not a projector table (needs Lens_X/Y/Z and a throw ratio column)`, 8000);
      const { projectors, skipped } = parseProjectorTable(text);
      if (!projectors.length) return toast(`No projectors in ${fileName}${skipped[0] ? `: line ${skipped[0].line}, ${skipped[0].reason}` : ''}`, 8000);
      const p0 = store.project.value, byName = new Map(p0.projectors.map((x) => [x.name, x.id]));
      const group: SceneNode = { id: newId('grp'), name: fileName.replace(/\.[^.]+$/, ''), type: 'group', position: [0, 0, 0], rotation: [0, 0, 0], visible: true };
      const ids: string[] = [];
      let added = 0;
      commit(`Import ${fileName}`, (d) => {
        for (const t of projectors) {
          const old = d.projectors.find((x) => x.id === byName.get(t.name));
          const limits = (L: Projector['limits']) => ({ ...L, throwMin: Math.min(L.throwMin, t.throwRatio), throwMax: Math.max(L.throwMax, t.throwRatio),
            shiftHMin: Math.min(L.shiftHMin, t.shiftH), shiftHMax: Math.max(L.shiftHMax, t.shiftH), shiftVMin: Math.min(L.shiftVMin, t.shiftV), shiftVMax: Math.max(L.shiftVMax, t.shiftV) });
          if (old) { Object.assign(old, t, { limits: limits(old.limits) }); delete old.chip; ids.push(old.id); continue; }
          const n = d.projectors.length;
          const prj = createProjector({ color: PALETTE[n % PALETTE.length], parentId: group.id, ...t });
          prj.limits = limits(prj.limits);
          d.projectors.push(prj); ids.push(prj.id); added++;
        }
        if (added) d.nodes.push(onActiveLayer(d, group));
      });
      select(added ? [group.id] : ids);
      vp.frame(ids);
      const updated = projectors.length - added;
      toast(`${added} projector${added === 1 ? '' : 's'} added${updated ? `, ${updated} updated` : ''}${skipped.length ? `, ${skipped.length} line${skipped.length === 1 ? '' : 's'} skipped (line ${skipped[0].line}: ${skipped[0].reason})` : ''}`, 8000);
    },
    async importFiles(files: File[]) {
      const home = newHome(); // every file of this import goes into the same anchor
      for (const [i, file] of files.entries()) {
        const ext = extensionOf(file.name);
        if (ext === '.json' || ext === '.pjx') { await actions.openProjectFile(file); continue; }
        if (ext === '.csv' || ext === '.txt') { actions.importProjectorTable(file.name, await file.text()); continue; }
        const mb = file.size / 1e6;
        const many = files.length > 1, bar = progress(`Importing ${file.name}${many ? ` (${i + 1} of ${files.length})` : ''}${mb > 100 ? ` (${mb.toFixed(0)} MB: this can take a while and use a lot of memory)` : ''}…`, many ? i / files.length : null);
        try {
          await saveNow(); // a crash on a huge file must not lose the last edits
          await bar.step(many ? i / files.length : null); // drawn before parsing blocks the page
          const m = await loadModelFile(file);
          const holder = new THREE.Group();
          holder.scale.setScalar(unitScale(m.surfaceModel.units));
          holder.rotation.set(...upAxisRotation(m.surfaceModel.upAxis));
          holder.add(m.object);
          holder.updateMatrixWorld(true);
          const position = placementOffset(new THREE.Box3().setFromObject(holder), 'floor');
          const assetId = newId('asset');
          const parts = m.parts.length > 1 && m.parts.length <= 200 ? m.parts : [undefined];
          // every import lands in a group named after the file, its pivot at the model's base centre (the origin after placementOffset)
          const group: SceneNode = { id: newId('grp'), name: file.name.replace(/\.[^.]+$/, ''), type: 'group', position: [0, 0, 0], rotation: [0, 0, 0], visible: true };
          const surfaces = parts.map((part) => createSurface('model', { name: part ?? file.name, position, parentId: group.id, model: { assetId, ...m.surfaceModel, ...(part ? { part } : {}) } }));
          m.object.removeFromParent(); vp.sync.adopt(assetId, m.object);
          commit(`Import ${file.name}`, (d) => { d.assets[assetId] = m.asset; d.nodes.push(onActiveLayer(d, group)); d.surfaces.push(...surfaces); nestNew(d, home, group.id); });
          select([group.id]);
          await vp.sync.whenLoaded();
          vp.scaleRef.value = 'all'; // a person, box and car beside it show if the units are right
          vp.frame(surfaces.map((s) => s.id));
          importCheck.value = { assetId, fileName: file.name, ids: surfaces.map((s) => s.id), groupId: group.id };
        } catch (err) { toast((err as Error).message, 8000); }
        finally { bar.close(); }
      }
    },
    async openProjectFile(f: File) {
      const bar = progress(`Opening ${f.name}…`);
      try {
        await bar.step(null);
        const p = await readProject(f), path = filePaths.get(f);
        store.load(p);
        file.wrote(p, path, path ? await fileTime(path) : undefined);
        vp.sync.whenLoaded().then(() => vp.frameAll());
        toast(`Opened ${f.name}`);
      } catch (err) { toast(`Could not open ${f.name}: ${(err as Error).message}`, 8000); }
      finally { bar.close(); }
    },
    file,
    // Writes to the project's own file; asks where only the first time, with `as` (Save as), or when that file can't be used.
    // auto: the timer of Settings → Autosave, which never asks anything and stays quiet when all is well.
    saveProjectFile(as = false, auto = false) {
      const p = store.project.value;
      if (!auto) paused = '';
      const pause = () => { paused = p.id; toast(`Autosave paused: “${p.name}” was changed elsewhere, or its file is gone or locked. Press Save to choose`, 12_000); };
      const save = async () => {
        const drive = driveConfig.value && await (await import('./drive/drive')).save(p, as, auto);
        if (drive === 'done' || drive === 'wait') return drive;
        if (drive === 'ask') return pause();
        const data = projectBlob(p), { path, time } = file.entry(p.id) ?? {};
        if (path && !as) {
          const name = path.split(/[\\/]/).pop(), now = await fileTime(path);
          const newer = time && now && now > time + 2000;
          if (newer && !auto) toast(`${name} was changed outside PJxSim since you last saved. Choose where to save`, 9000); // e.g. on another computer; 2 s: some drives round the time
          else if (!newer && await writeAt(path, data, auto)) { file.wrote(p, path, await fileTime(path)); if (!auto) toast(`Saved ${name}`, 2000); return; }
        }
        if (auto) return pause();
        const to = await download(pjx(p), data, PJX, path);
        if (to) file.wrote(p, to === true ? undefined : to, to === true ? undefined : await fileTime(to));
      };
      return inTurn(async () => {
        const how = await save();
        if (!auto && driveConfig.value && !file.unsaved.value && how !== 'wait' && store.project.value.shares?.some((s) => s.kind === 'live')) void import('./drive/link').then((m) => m.renewLive());
      });
    },
    // The project as it is now into another file, as a project of its own. The one on screen stays open, with its own file and its unsaved changes.
    saveCopy() {
      return inTurn(async () => {
        const p = store.project.value, copy: Project | null = driveConfig.value ? await (await import('./drive/drive')).saveCopy() : { ...p, id: newId('prj'), name: `${p.name} copy` };
        if (!copy) return;
        const path = await download(pjx(copy), projectBlob(copy), PJX, file.entry(p.id)?.path?.replace(/[^\\/]+$/, pjx(copy)));
        if (typeof path !== 'string') return; // cancelled, or a browser's download, which shows itself
        file.wrote(copy, path, await fileTime(path));
        toast(`Saved a copy: ${path.split(/[\\/]/).pop()}. You are still in “${store.project.value.name}”`, 5000);
      });
    },
    // Only a project that has a file of its own, with changes: a first save asks where, and a plain browser would download a copy each time.
    async autosaveFile() {
      const { id } = store.project.value, e = file.entry(id);
      if (held() || file.saving.value || !file.unsaved.value || looking.value || paused === id) return;
      if (e?.path || (driveConfig.value && e?.drive)) await actions.saveProjectFile(false, true);
    },
    // The scene as a standard 3D file (SketchUp, DXF, FBX, OBJ, DAE, STL, GLB) for other apps.
    async export3d(format: Format3D, beams: boolean) {
      const bar = progress(`Writing ${format.toUpperCase()}…`);
      try {
        const [{ collectMeshes }, { export3d }] = await Promise.all([import('./export/collect'), import('./export/formats')]);
        await vp.sync.whenDrawn(); await bar.step(null);
        const p = store.project.value, meshes = collectMeshes(vp.sync, p, { beams });
        if (!meshes.length) return toast('Nothing to export: the view is empty');
        const { data, type } = await export3d(format, meshes);
        bar.close();
        await download(`${p.name.replace(/[^\w-]+/g, '_') || 'project'}.${format}`, data, type);
      } catch (err) { toast(`Could not export ${format.toUpperCase()}: ${(err as Error).message}`, 8000); }
      finally { bar.close(); }
    },
    setZone(id: string) { commit('Switch zone', (d) => switchZone(d, id)); select([]); },
    setLayer(id: string) { commit('Switch layer', (d) => switchOption(d, id)); select([]); },
    activeProjectors: () => activeProjectors(store.project.value),
    litProjectors: () => vp.sync.focused(litProjectors(store.project.value, solo.value)), // as the light goes: fold mirrors applied (model/fold.ts)
    allItems: () => allItems(store.project.value),
  };
  return actions;
}

export type Actions = ReturnType<typeof createActions>;
