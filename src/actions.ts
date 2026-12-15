// Every user action in one place, shared by toolbar, keys, context menu, library and sprinkles.
import * as THREE from 'three';
import { signal } from '@preact/signals';
import type { Store } from './store/store';
import type { Viewport } from './scene/viewport';
import type { Project, Projector, SurfaceKind, Vec3 } from './model/types';
import type { ProjectorModel } from './library/types';
import { createSurface, createSeat, activeProjectors } from './model/project';
import { createProjector, aimAt, applyModel, PALETTE } from './model/projector';
import { parseProject, serializeProject } from './model/file';
import { loadModelFile, extensionOf, MODEL_EXTENSIONS } from './importers/load';
import { placementOffset, unitScale, upAxisRotation } from './importers/helper';
import { newId } from './core/ids';

export const toasts = signal<{ id: number; text: string }[]>([]);
let toastId = 0;
// ms 0 keeps the toast until the returned function is called.
export function toast(text: string, ms = 4000) {
  const id = toastId++;
  toasts.value = [...toasts.value, { id, text }];
  const close = () => { toasts.value = toasts.value.filter((t) => t.id !== id); };
  if (ms > 0) setTimeout(close, ms);
  return close;
}

const allItems = (p: Project) => [...p.surfaces, ...p.projectors, ...p.seats, ...p.measurements];

export function download(name: string, text: string, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function pickFiles(accept: string, multiple = false): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = accept; input.multiple = multiple;
    input.onchange = () => resolve([...(input.files ?? [])]);
    input.click();
  });
}

export const IMPORT_ACCEPT = MODEL_EXTENSIONS.join(',');
export const OPEN_ACCEPT = '.json,.pjx';

export function createActions(store: Store, vp: Viewport, saveNow: () => Promise<void> = async () => {}) {
  const commit = store.commit;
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

  const actions = {
    select,
    addSurface(kind: SurfaceKind) {
      const s = createSurface(kind);
      const t = vp.orbit.target;
      s.position = kind === 'floor' ? [t.x, 0, t.z] : [t.x, 0, t.z];
      commit(`Add ${s.name}`, (d) => { d.surfaces.push(s); });
      select([s.id]);
    },
    addProjector(model?: ProjectorModel, lensId?: string) {
      const p0 = store.project.value;
      const n = p0.projectors.length;
      const { at, target } = inFront();
      // Don't stack new projectors on one spot: step sideways past any already there.
      while (p0.projectors.some((x) => Math.hypot(x.position[0] - at[0], x.position[2] - at[2]) < 0.5)) at[0] += 0.8;
      let prj: Projector = createProjector({ layerId: p0.activeLayerId, color: PALETTE[n % PALETTE.length], name: `PJ ${n + 1}`, position: at });
      if (model) prj = applyModel(prj, model, lensId ?? model.lenses[0].id);
      Object.assign(prj, aimAt(prj, target));
      commit(`Add ${prj.name}`, (d) => { d.projectors.push(prj); });
      select([prj.id]);
      return prj;
    },
    addSeat() {
      const { at } = inFront(5);
      const s = createSeat({ position: [at[0], 0, at[2]], name: `Seat ${store.project.value.seats.length + 1}` });
      commit('Add seat', (d) => { d.seats.push(s); if (!d.settings.acuitySeatId) d.settings.acuitySeatId = s.id; });
      select([s.id]);
    },
    deleteSelection() {
      const ids = new Set(sel());
      if (!ids.size) return toast('Select something to delete');
      commit(ids.size === 1 ? 'Delete' : `Delete ${ids.size} items`, (d) => {
        d.surfaces = d.surfaces.filter((x) => !ids.has(x.id));
        d.projectors = d.projectors.filter((x) => !ids.has(x.id));
        d.seats = d.seats.filter((x) => !ids.has(x.id));
        d.measurements = d.measurements.filter((x) => !ids.has(x.id));
        const used = new Set(d.surfaces.map((s) => s.model?.assetId));
        for (const k of Object.keys(d.assets)) if (!used.has(k)) delete d.assets[k];
        if (d.settings.acuitySeatId && ids.has(d.settings.acuitySeatId)) d.settings.acuitySeatId = d.seats[0]?.id ?? null;
      });
      select([]);
    },
    duplicateSelection() {
      const ids = new Set(sel());
      if (!ids.size) return;
      const fresh: string[] = [];
      commit('Duplicate', (d) => {
        for (const list of [d.surfaces, d.projectors, d.seats] as { id: string; name: string; position: Vec3 }[][]) {
          for (const x of list.filter((y) => ids.has(y.id))) {
            const c = { ...structuredClone(x), id: newId('dup'), name: `${x.name} copy`, position: [x.position[0] + 0.5, x.position[1], x.position[2] + 0.5] as Vec3 };
            list.push(c); fresh.push(c.id);
          }
        }
      });
      select(fresh);
    },
    aimSelectedAt(point: Vec3) {
      const ids = new Set(sel());
      const targets = store.project.value.projectors.filter((p) => ids.has(p.id));
      if (!targets.length) return toast('Select a projector first');
      commit('Aim projector', (d) => { for (const p of d.projectors) if (ids.has(p.id)) Object.assign(p, aimAt(p, point)); });
    },
    hideSelection() {
      const ids = new Set(sel());
      commit('Hide', (d) => { for (const s of d.surfaces) if (ids.has(s.id)) s.visible = false; });
    },
    frameSelection: () => vp.frame(sel()),

    async importFiles(files: File[]) {
      for (const file of files) {
        const ext = extensionOf(file.name);
        if (ext === '.json' || ext === '.pjx') { await actions.openProjectFile(file); continue; }
        const mb = file.size / 1e6;
        const busy = toast(`Importing ${file.name}${mb > 100 ? ` (${mb.toFixed(0)} MB: this can take a while and use a lot of memory)` : ''}…`, 0);
        try {
          await saveNow(); // a crash on a huge file must not lose the last edits
          await new Promise((r) => setTimeout(r, 30)); // let the toast paint before parsing blocks the page
          const m = await loadModelFile(file);
          const holder = new THREE.Group();
          holder.scale.setScalar(unitScale(m.surfaceModel.units));
          holder.rotation.set(...upAxisRotation(m.surfaceModel.upAxis));
          holder.add(m.object);
          holder.updateMatrixWorld(true);
          const position = placementOffset(new THREE.Box3().setFromObject(holder), 'floor');
          const assetId = newId('asset');
          const parts = m.parts.length > 1 && m.parts.length <= 200 ? m.parts : [undefined];
          const surfaces = parts.map((part) => createSurface('model', { name: part ? `${file.name}: ${part}` : file.name, position, model: { assetId, ...m.surfaceModel, ...(part ? { part } : {}) } }));
          commit(`Import ${file.name}`, (d) => { d.assets[assetId] = m.asset; d.surfaces.push(...surfaces); });
          select(surfaces.map((s) => s.id));
          await vp.sync.whenLoaded();
          vp.frame(surfaces.map((s) => s.id));
          toast(`Imported ${file.name}${parts.length > 1 ? ` (${parts.length} parts)` : ''}`);
        } catch (err) { toast((err as Error).message, 8000); }
        finally { busy(); }
      }
    },
    async openProjectFile(file: File) {
      try {
        store.load(parseProject(await file.text()));
        vp.sync.whenLoaded().then(() => vp.frame());
        toast(`Opened ${file.name}`);
      } catch (err) { toast(`Could not open ${file.name}: ${(err as Error).message}`, 8000); }
    },
    saveProjectFile() {
      const p = store.project.value;
      download(`${p.name.replace(/[^\w-]+/g, '_') || 'project'}.pjx.json`, serializeProject(p));
    },
    setLayer(id: string) { commit('Switch layer', (d) => { d.activeLayerId = id; }); select([]); },
    activeProjectors: () => activeProjectors(store.project.value),
    allItems: () => allItems(store.project.value),
  };
  return actions;
}

export type Actions = ReturnType<typeof createActions>;
