// The one project store. Every edit goes through commit(), which gives undo / redo and autosave.
// Committed projects are never mutated: commit clones, the recipe edits the clone.
import { signal, computed, type Signal, type ReadonlySignal } from '@preact/signals';
import type { Project } from '../model/types';
import { lookOnly } from './look';
import { dimensionsOn, shadowsOn } from '../core/view-prefs';

const LIMIT = 200;

// Deep copy of plain data. Strings and Blobs (pictures, models) are shared, not copied, so snapshots stay small.
export function clone<T>(v: T): T {
  if (Array.isArray(v)) return v.map(clone) as T;
  if (v && typeof v === 'object' && !(v instanceof Blob)) {
    const out: any = {};
    for (const k in v) out[k] = clone((v as any)[k]);
    return out;
  }
  return v;
}

export interface Store {
  project: ReadonlySignal<Project>;
  selection: Signal<string[]>;
  open: Signal<string | null>; // the group or component being edited in place (a component's copies all change), like double-clicking into one in SketchUp
  commit(label: string, recipe: (draft: Project) => void, opts?: { merge?: string; amend?: boolean }): void; // amend: fold into the last step (follow-up the app makes itself)
  rename(name: string): void; // the project itself: no undo step, so Undo never brings back a name that another file may have by now
  undo(): void; redo(): void;
  endMerge(): void; // a drag or slide ended: the next commit is its own undo step
  withMerge(key: string, fn: () => void): void; // commits inside fn without their own merge key fold into one step under key
  canUndo: ReadonlySignal<boolean>; canRedo: ReadonlySignal<boolean>;
  load(p: Project, history?: { past: Project[]; future: Project[] }): void;
  close(p: Project): void; // no project open: p is an empty one, not kept unless it is worked on
  peek(p: Project): void; // on screen for a moment (a picture of another option): no edit, no undo step, not saved
  look(p: Project): void; // the same project shown another way, or as its editor has it now, while only looking: no undo step, not saved
  guard?: { on(): boolean; refused(): void }; // on: only looking, so an edit is refused unless it only changes how things look (store/look.ts)
  history(): { past: Project[]; future: Project[] }; // for keeping undo across a page reload
  subscribe(fn: (p: Project, label: string) => void): () => void;
}

// normalise runs on every committed draft (e.g. keep locked projectors aimed); it must be idempotent.
export function createStore(initial: Project, normalise: (draft: Project) => void = () => {}): Store {
  const project = signal(initial);
  const selection = signal<string[]>([]);
  const open = signal<string | null>(null);
  const past = signal<Project[]>([]);
  const future = signal<Project[]>([]);
  const listeners = new Set<(p: Project, label: string) => void>();
  let lastMerge: string | undefined, scopeMerge: string | undefined;

  const set = (p: Project, label: string) => {
    project.value = p;
    const ids = new Set([...p.surfaces, ...p.projectors, ...p.seats, ...p.cameras, ...p.measurements, ...p.nodes, ...p.effectors, ...p.instances].map((x) => x.id));
    if (selection.value.some((id) => !ids.has(id))) selection.value = selection.value.filter((id) => ids.has(id));
    if (open.value && !p.nodes.some((n) => n.id === open.value && (n.component || n.type === 'group'))) open.value = null;
    for (const fn of listeners) fn(p, label);
  };

  // What Undo leaves alone: the name, and the shares (a client still has the link after an Undo here).
  const kept = (p: Project): Project => {
    const { name, shares } = project.value;
    return p.name === name && (p.shares === shares || JSON.stringify(p.shares) === JSON.stringify(shares)) ? p : { ...p, name, shares };
  };

  const guarded = () => { if (!store.guard?.on()) return false; store.guard.refused(); return true; };

  const fresh = (p: Project, label: string, h?: { past: Project[]; future: Project[] }) => {
    past.value = h?.past ?? []; future.value = h?.future ?? []; lastMerge = undefined; selection.value = []; open.value = null;
    if (p.id !== project.value.id) { shadowsOn.value = false; dimensionsOn.value = true; } // the same project coming in again (someone else's save) leaves the switches alone
    set(p, label);
  };

  const store: Store = {
    project, selection, open,
    canUndo: computed(() => past.value.length > 0),
    canRedo: computed(() => future.value.length > 0),
    commit(label, recipe, opts) {
      const draft = clone(project.value);
      recipe(draft);
      if (store.guard?.on()) {
        const p = lookOnly(project.value, draft);
        if (p) set(p, 'look'); else { store.guard.refused(); queueMicrotask(() => set({ ...project.value }, 'look')); } // the same again: a field shows its old value, and nothing that was not added stays selected
        return;
      }
      normalise(draft);
      if (opts?.amend) { set(draft, label); return; }
      const merge = opts?.merge ?? scopeMerge;
      if (!(merge && merge === lastMerge)) past.value = [...past.value, project.value].slice(-LIMIT);
      lastMerge = merge;
      future.value = [];
      set(draft, label);
    },
    rename(name) { store.commit('Rename project', (d) => { d.name = name; }, { amend: true }); },
    undo() {
      if (guarded()) return;
      const prev = past.value.at(-1);
      if (!prev) return;
      past.value = past.value.slice(0, -1);
      future.value = [project.value, ...future.value];
      lastMerge = undefined;
      set(kept(prev), 'undo');
    },
    redo() {
      if (guarded()) return;
      const next = future.value[0];
      if (!next) return;
      future.value = future.value.slice(1);
      past.value = [...past.value, project.value];
      lastMerge = undefined;
      set(kept(next), 'redo');
    },
    load(p, h) { fresh(p, 'load', h); },
    close(p) { fresh(p, 'close'); },
    peek(p) { project.value = p; },
    look(p) { set(p, 'look'); },
    history: () => ({ past: past.value, future: future.value }),
    endMerge() { lastMerge = undefined; },
    withMerge(key, fn) { scopeMerge = key; try { fn(); } finally { scopeMerge = undefined; } },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
  return store;
}
