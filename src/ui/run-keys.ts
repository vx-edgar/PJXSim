// What each shortcut does (its keys and their checks: core/keys.ts), and the one listener for them. Escape and W A S D are fixed: scene/interact.ts.
import { app, overlay, reportOpen } from './app-parts';
import { holderOf, KEY_GROUPS, keyFrom } from '../core/keys';
import { gizmoSpace, measuring, oneFloor, tool, typing, type Tool } from '../scene/interact';
import { defaults, toggleBeams, toggleProxy, toggleRuler, toggleSimplify } from '../store/defaults';
import { dimensionsOn, shadowsOn, structureWire, type PaneLook } from '../core/view-prefs';
import { IMPORT_ACCEPT, OPEN_ACCEPT, pickFiles } from '../actions';
import { looking } from '../drive/config';
import type { AnalysisMode, SurfaceKind } from '../model/types';
import type { ViewKind } from '../scene/viewport';
import { clearanceOn } from './Clearance';
import { goHome } from './StartScreen';
import { openGuide } from './guide-open';
import { openSpread } from './SpreadPicker';
import { fitAll, zoomBy } from './ViewCube';

const pickTool = (t: Tool) => () => { if (measuring()) tool.value = 'move'; tool.value = t; app.refreshHandles(); }; // by way of Move: a measurement or tape begun is dropped
const view = (v: ViewKind) => () => app.vp.setView(v);
const mode = (m: AnalysisMode) => () => { const at = app.store.project.value.settings.mode; if ((at === 'acuity' ? 'pixels' : at) !== m) app.store.commit('Analysis mode', (d) => { d.settings.mode = m; }, { merge: 'mode' }); }; // Acuity is under Pixels
const surface = (kind: SurfaceKind) => () => { app.actions.addSurface(kind); };
// Split view: the active view has its own Beams, Boxy and X-ray.
const look = (k: keyof PaneLook, all: () => void) => () => { const { vp } = app, i = vp.activePane.value; if (vp.layout.value === 'one') all(); else vp.setPaneLook(i, { [k]: !vp.paneLooks.value[i][k] }); };

export const RUN: Record<string, () => unknown> = {
  move: pickTool('move'), rotate: pickTool('rotate'), scale: pickTool('scale'), pivot: pickTool('pivot'), select: pickTool('select'), measure: pickTool('measure'), tape: pickTool('tape'), angle: pickTool('angle'), arc: pickTool('arc'),
  snap: () => app.store.commit('Snap', (d) => { d.settings.snap.on = !d.settings.snap.on; }, { merge: 'snap' }), axes: () => { gizmoSpace.value = gizmoSpace.value === 'world' ? 'local' : 'world'; },
  frame: () => app.actions.frameSelection(), fitAll, extents: () => app.vp.frame(), zoomIn: () => zoomBy(0.8), zoomOut: () => zoomBy(1.25),
  persp: view('persp'), iso: view('iso'), top: view('top'), front: view('front'), side: view('side'), grid: () => { app.vp.showGrid.value = !app.vp.showGrid.value; }, ruler: toggleRuler, dimensions: () => { dimensionsOn.value = !dimensionsOn.value; },
  beams: look('beams', toggleBeams), xray: look('wire', () => { structureWire.value = !structureWire.value; }), boxy: look('proxy', toggleProxy), simplify: toggleSimplify, saveView: () => app.actions.saveView(),
  coverage: mode('coverage'), overlap: mode('overlap'), pixels: mode('pixels'), brightness: mode('brightness'), cameras: mode('cameras'),
  blend: () => app.store.commit('Blend', (d) => { d.settings.blend = !d.settings.blend; }), shadows: () => { shadowsOn.value = !shadowsOn.value; }, clearance: () => { clearanceOn.value = !clearanceOn.value; },
  undo: () => app.store.undo(), redo: () => app.store.redo(), cut: () => app.actions.cutSelection(), copy: () => app.actions.copySelection(), paste: () => app.actions.paste(), duplicate: () => app.actions.duplicateSelection(),
  enabled: () => app.actions.toggleEnabled(), delete: () => app.actions.deleteSelection(),
  'add.model': async () => { const fs = await pickFiles(IMPORT_ACCEPT, true); if (fs.length) app.actions.importFiles(fs); }, 'add.projector': () => app.actions.addProjector(), 'add.seat': () => app.actions.addSeat(),
  ...Object.fromEntries((['wall', 'floor', 'box', 'column', 'curved', 'dome', 'sphere', 'screen', 'truss-line', 'truss-corner', 'truss-square', 'truss-circle', 'truss-tower', 'goal-post', 'scaffold-tower'] as const).map((k) => [`add.${k}`, surface(k)])),
  'add.plan': () => app.actions.addSurface('floor', { name: 'Floor plan' }),
  anchor: () => app.actions.addNode('anchor', true), group: () => app.actions.addNode('group'), ungroup: () => app.actions.ungroup(), component: () => app.actions.makeComponent(),
  line: () => openSpread('line'), circle: () => openSpread('circle'), symmetry: () => { overlay.value = 'symmetry'; }, relativeDimension: () => app.actions.autoDimensions('relative'), originDimension: () => app.actions.autoDimensions('origin'), relativeSelected: () => app.actions.autoDimensions('relative', true), originSelected: () => app.actions.autoDimensions('origin', true),
  home: goHome, open: async () => { const [f] = await pickFiles(OPEN_ACCEPT); if (f) app.actions.openProjectFile(f); }, save: () => app.actions.saveProjectFile(), saveAs: () => app.actions.saveProjectFile(true), saveCopy: () => app.actions.saveCopy(),
  versions: () => { overlay.value = 'versions'; }, map: () => { overlay.value = 'map'; }, report: () => { reportOpen.value = true; }, share: () => { overlay.value = 'share'; }, settings: () => { overlay.value = 'defaults'; }, guide: () => openGuide(),
};
export const EDITS = new Set([...KEY_GROUPS.Add, ...KEY_GROUPS.Arrange].map(([id]) => id).concat('share')); // off while only looking, as their buttons are
const REPEATS = ['undo', 'redo', 'paste', 'duplicate', 'delete', 'zoomIn', 'zoomOut']; // go on while the key is held
const ANYWHERE = ['save', 'saveAs', 'guide']; // also while typing and with a window open

export function installShortcuts() {
  window.addEventListener('keydown', (e) => {
    const key = keyFrom(e), id = key && holderOf(key);
    if (!id) return;
    if (typing()) { // a plain letter is text
      if (!ANYWHERE.includes(id) || !/^(mod\+|f\d)/.test(key)) return;
      if (id !== 'guide') (document.activeElement as HTMLElement).blur(); // leaving the field keeps what was typed
    } else if (overlay.value && !ANYWHERE.includes(id)) return;
    if (id === 'paste' && key === 'mod+v' && oneFloor(app.store)) return; // a floor: the paste event (scene/interact.ts), which can hold a picture
    e.preventDefault();
    if (e.repeat && !REPEATS.includes(id)) return;
    if (looking.value && EDITS.has(id)) return app.store.guard?.refused();
    void RUN[id]();
  });
}
