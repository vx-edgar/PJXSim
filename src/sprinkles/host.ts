// The API sprinkles get. Sprinkles are plain JS under public/sprinkles/, loaded at runtime (no build).
import * as THREE from 'three';
import { signal } from '@preact/signals';
import type { App as Core } from '../ui/app-parts';
import { sprinklePanels } from '../ui/app-parts';
import { toast } from '../actions';
import { allModels, saveCustomModel } from '../library/library';
import { libVersion } from '../ui/Library';
import { activeProjectors } from '../model/project';
import { registerHelp, type HelpEntry } from '../ui/help';
import type { Project, Projector, Vec3 } from '../model/types';
import type { ProjectorModel } from '../library/types';

export interface ReadoutLine { id: string; label: string; compute(sample: { point: Vec3; normal: Vec3 }, projectors: Projector[]): string; }
export interface ReportSection { id: string; render(app: unknown): string; }
export const readoutLines = signal<ReadoutLine[]>([]);
export const reportSections = signal<ReportSection[]>([]);

export function createAppApi(core: Core) {
  const { store, vp } = core;
  const api = {
    state: {
      get: (): Project => store.project.value,
      subscribe: (fn: (p: Project) => void) => store.subscribe((p) => fn(p)),
      select: (id: string | string[]) => { core.actions.select(Array.isArray(id) ? id : [id]); core.refreshHandles(); },
      activeProjectors: () => activeProjectors(store.project.value),
    },
    commands: { run: (label: string, fn: (draft: Project) => void) => store.commit(label, fn) },
    three: THREE,
    scene: vp.scene,
    viewport: { probe: vp.probe, screenshot: vp.screenshot },
    library: {
      all: (): ProjectorModel[] => allModels(),
      addCustom: async (m: ProjectorModel) => { await saveCustomModel(m); libVersion.value++; },
    },
    ui: {
      addPanel: (p: { id: string; title: string; render: (el: HTMLElement, app: unknown) => void | (() => void) }) => {
        sprinklePanels.value = [...sprinklePanels.value.filter((x) => x.id !== p.id), { id: p.id, title: p.title, render: (el) => p.render(el, api) }];
      },
      toast: (text: string) => toast(text),
    },
    analysis: { register: (l: ReadoutLine) => { readoutLines.value = [...readoutLines.value.filter((x) => x.id !== l.id), l]; } },
    // Tooltip + Info panel text: id is a data-help value or a control's name, e.g. help.register('my-button', { tip, desc, key }).
    help: { register: (id: string, e: HelpEntry) => registerHelp(id, e) },
    report: { addSection: (s: ReportSection) => { reportSections.value = [...reportSections.value.filter((x) => x.id !== s.id), s]; } },
  };
  return api;
}
export type SprinkleApi = ReturnType<typeof createAppApi>;

export async function loadSprinkles(core: Core) {
  const api = createAppApi(core);
  const base = new URL('sprinkles/', document.baseURI).href;
  let list: { default?: string[] };
  try { list = await import(/* @vite-ignore */ `${base}index.js`); } catch { return; } // no sprinkles folder: fine
  for (const path of list.default ?? []) {
    try {
      const mod = await import(/* @vite-ignore */ new URL(path, base).href);
      const s = mod.default;
      if (!s || typeof s.setup !== 'function') throw new Error('no default export with setup(app)');
      s.setup(api);
    } catch (e) {
      toast(`Sprinkle ${path} was skipped: ${(e as Error).message}`, 8000);
    }
  }
}
