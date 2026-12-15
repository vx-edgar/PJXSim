# PJX Sim Phase 1 (Projection Core) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild PJX Sim from scratch as a TypeScript app that covers the whole phase 1 "projection core" of the design, works smoothly on Edgar's Mac, and ships with a checklist Edgar ticks off as he tests.

**Architecture:** One project object (plain JSON-able data) lives in a store that does every edit through `commit(label, recipe)`, which gives undo / redo and autosave for free. A scene-sync layer turns the project into three.js objects; a single analysis shader colours every surface from per-projector uniforms and shadow maps. Preact renders the panels around the viewport. Pure maths (frustum, photometry, wizard placement, stats, CSV) has no DOM or three.js scene access and is unit-tested.

**Tech Stack:** TypeScript 5, Vite 6, three.js (latest r17x+/r18x on npm), Preact 10 + @preact/signals, idb-keyval, openskp, Vitest, @playwright/test.

**Spec:** `/mnt/project-files/docs/superpowers/specs/2026-12-15-pjx-sim-rebuild-design.md` (copy into the repo as `docs/superpowers/specs/` in Task 1).

## Global Constraints

- Repo: `github.com/vx-edgar/PJXSim`. Until Claude's GitHub App has access, work in a local git repo and push when access arrives.
- `npm run build` → static `dist/` that opens from any simple server and works offline. No CDN, no backend.
- Units: metres in scene and files; degrees in the UI, radians in code; pixel size in mm.
- Every lux / nits figure on screen, in the report and CSV is labelled "estimate".
- No artificial caps: no projector limit; shadow maps spread over as many atlas textures as needed.
- Original name (PJX Sim), look, wording and data. Nothing copied from Mapping Matter or Experience Designer. Library specs come from manufacturers' public spec sheets, each entry with its `source` URL.
- Library: about 60 models, Panasonic first with all its interchangeable lenses.
- Import: OBJ, GLB, glTF, DAE, FBX, SKP (via `openskp`). File pickers accept all of them; drop-anywhere import.
- Performance: 60 fps dragging a projector with 16 projectors and a 200k-triangle model on an Apple Silicon Mac; during drag only the moved projector's shadow map is redrawn (may be half resolution).
- Desktop browsers with WebGL 2: Chrome, Edge, Safari, Firefox.
- Sprinkles: plain JS under `public/sprinkles/`, loaded at runtime, no build needed.

## Review Focus

1. **Safari on macOS** (Edgar's browser is unknown, his machine is a Mac): pointer events, file pickers, IndexedDB and float render targets must work there. Playwright smoke runs on WebKit as well as Chromium (Task 17).
2. **A huge or broken model file** (200 MB FBX, corrupt SKP, an OBJ in millimetres): import must not freeze the page silently or wipe the project; it shows progress, then either a scaled model or a clear error. Test in Task 7.
3. **Refreshing mid-edit or closing the tab**: the last change is in autosave. Test in Task 4 (autosave flush on `visibilitychange` / `pagehide`).
4. **Opening an old `.pjx.json` from the first build** (schema 1, flat `projectors` list, radians, base64 models): opens with everything in one layer "Option A". Test in Task 3.
5. **Lens limits**: a projector set to a zoom or shift outside its lens range (by typing, by CSV, or after switching lens) is clamped with a visible warning, never silently wrong. Test in Task 5.

---

## File structure

```
package.json  vite.config.ts  tsconfig.json  playwright.config.ts  index.html
docs/superpowers/{specs,plans}/          design + this plan
public/sprinkles/index.js                list of sprinkles (plain JS)
public/sprinkles/example/index.js
public/sprinkles/types.d.ts              types for app API (autocomplete)
src/main.tsx                             boot: store, viewport, UI, sprinkles
src/core/vec.ts                          Vec3 helpers
src/core/ids.ts                          newId(prefix)
src/model/types.ts                       all project data types
src/model/projector.ts                   createProjector, basis, toLocal, aimAt, clampToLens
src/model/frustum.ts                     frustumAtUnit, imageSizeAt, projectPoint, rayDirection, cornersAt
src/model/photometry.ts                  luxAt, nitsFromLux, pixelSizeAt, pixelDensityAt, acuityAt
src/model/project.ts                     emptyProject, createSurface, createSeat, createLayer, activeProjectors
src/model/file.ts                        serializeProject, parseProject (+ v1→v2 migration)
src/store/store.ts                       createStore (commit / undo / redo / select / subscribe)
src/store/autosave.ts                    autosave + recent projects + history (IndexedDB)
src/library/types.ts                     ProjectorModel, LensSpec
src/library/data/panasonic.json          Panasonic models + lenses (with source URLs)
src/library/data/other.json              other brands
src/library/library.ts                   allModels, searchModels, custom models (IndexedDB), import/export JSON
src/library/csv.ts                       parseSpecCsv (generic + Mapping Matter CSV columns)
src/importers/load.ts                    loadModelFile(File) → ImportedModel (dispatch by extension)
src/importers/helper.ts                  guessUnits, unitScale, upAxisRotation, placementOffset
src/scene/primitives.ts                  geometry for wall, box, column, curved, dome, floor
src/scene/viewport.ts                    renderer, cameras, controls, view modes, render loop
src/scene/sync.ts                        project → three objects (surfaces, projector gizmos, seats, measures)
src/scene/interact.ts                    pick, select, drag-to-move, transform handles, snap, aim, context menu
src/scene/measure.ts                     measure tool
src/analysis/shader.ts                   analysis ShaderMaterial (all modes)
src/analysis/shadowmaps.ts               depth maps per projector across N atlases
src/analysis/stats.ts                    sampleSurface + surfaceStats (CPU)
src/presets/presets.ts                   buildPreset(kind, dims) → Surface[]
src/presets/placement.ts                 placeProjectors(...) → Projector[]
src/report/csv.ts                        equipmentCsv
src/report/report.ts                     openReport (A4 landscape HTML + print)
src/sprinkles/host.ts                    createAppApi, loadSprinkles
src/ui/*.tsx                             App, TopBar, StartScreen, Wizard, Outliner, Library, Inspector,
                                         StatsPanel, ViewBar, Legend, Readout, ContextMenu, Toasts, LayerMenu
src/ui/style.css                         original dark UI
tests/*.test.ts                          Vitest unit tests
e2e/smoke.spec.ts                        Playwright smoke (chromium + webkit)
```

---

### Task 1: Scaffold, maths port, CI

**Files:**
- Create: `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `src/main.tsx` (renders "PJX Sim" only), `src/core/vec.ts`, `src/core/ids.ts`, `src/model/types.ts`, `src/model/projector.ts`, `src/model/frustum.ts`, `.github/workflows/ci.yml`, `README.md`, `CLAUDE.md` (from `/mnt/project-files/docs/CLAUDE.md`, updated for the new stack and phases), `docs/superpowers/specs/…`, `docs/superpowers/plans/…`
- Test: `tests/frustum.test.ts`

**Interfaces:**
- Produces (in `src/model/types.ts`):

```ts
export type Vec3 = [number, number, number];
export interface LensRef { modelId: string | null; lensId: string | null; }
export interface LensLimits { throwMin: number; throwMax: number; shiftHMin: number; shiftHMax: number; shiftVMin: number; shiftVMax: number; }
export interface Projector {
  id: string; name: string; color: string; layerId: string;
  position: Vec3; pan: number; tilt: number; roll: number;        // radians
  throwRatio: number; shiftH: number; shiftV: number;             // shift in % of image W / H
  lumens: number; resX: number; resY: number;
  brand: string; model: string; lensName: string;                 // copied specs, file stays self-contained
  limits: LensLimits; ref: LensRef;
}
export type SurfaceKind = 'wall' | 'box' | 'column' | 'curved' | 'dome' | 'floor' | 'model';
export interface Surface {
  id: string; name: string; kind: SurfaceKind; visible: boolean;
  position: Vec3; rotation: Vec3; params: Record<string, number>; // metres / degrees per kind
  model?: { format: string; fileName: string; data: string; units: Units; upAxis: 'y' | 'z'; part?: string };
}
export type Units = 'mm' | 'cm' | 'm' | 'in' | 'ft';
export interface Seat { id: string; name: string; position: Vec3; eyeHeight: number; }   // position on floor
export interface Measurement { id: string; a: Vec3; b: Vec3; }
export interface Layer { id: string; name: string; }
export type AnalysisMode = 'coverage' | 'overlap' | 'pixels' | 'brightness' | 'acuity';
export interface Settings { mode: AnalysisMode; pixelUnit: 'mm' | 'px/m'; brightnessUnit: 'lux' | 'nits';
  ranges: Record<'pixels' | 'brightness', [number, number]>; efficiency: number;
  snap: { on: boolean; move: number; rotateDeg: number }; acuitySeatId: string | null; }
export interface Project { schemaVersion: 2; id: string; name: string; surfaces: Surface[]; projectors: Projector[];
  seats: Seat[]; measurements: Measurement[]; layers: Layer[]; activeLayerId: string; settings: Settings;
  sprinkles: Record<string, unknown>; }
```

- Produces: `basis(p): {right, up, forward}`, `toLocal(p, point)`, `aimAt(p, target): {pan, tilt}`, `frustumAtUnit(p)`, `imageSizeAt(p, d)`, `projectPoint(p, point)`, `rayDirection(p, u, v)`, `cornersAt(p, d)` — same maths and conventions as the old `src/projectors/*.js` (pan about +Y, tilt about +X, aim along −Z at zero, Euler order YXZ).

- [ ] **Step 1:** `npm create vite@latest . -- --template preact-ts`, then `npm i three @preact/signals idb-keyval openskp` and `npm i -D @types/three vitest @playwright/test`. Scripts: `dev`, `build`, `preview`, `test` (vitest run), `e2e` (playwright test). Vite `base: './'` so `dist/` works from any folder.
- [ ] **Step 2: Write the failing tests** in `tests/frustum.test.ts`, ported from the old `tests/index.js`: default orientation aims down −Z; throw ratio 1 at 5 m → 5 m wide, 5×1080/1920 high; shiftV 50 → `bottom == 0`; points in / out of beam and behind the lens; `aimAt` points the axis at the target.
- [ ] **Step 3:** Run `npx vitest run tests/frustum.test.ts` → FAIL (modules missing).
- [ ] **Step 4:** Port `projector.ts` / `frustum.ts` / `vec.ts` to TypeScript.
- [ ] **Step 5:** Run → PASS. `npm run build` succeeds.
- [ ] **Step 6:** CI workflow: on push, `npm ci && npm test && npm run build`. Commit `scaffold app and port projector maths`.

### Task 2: Photometry

**Files:** Create `src/model/photometry.ts`. Test `tests/photometry.test.ts`.

**Interfaces:**
- Produces: `luxAt(p, point, normal, efficiency=1): number`, `nitsFromLux(lux): number` (= lux / π), `pixelSizeAt(p, point, normal): number | null` (mm), `pixelDensityAt(...)` (px/m = 1000 / pixelSizeAt), `acuityAt(p, point, normal, eye: Vec3): number | null` = pixel size in arcminutes seen from `eye` (pixel size / distance(eye, point), in arcmin).

- [ ] **Step 1:** Port the old lux / pixel tests (square-on wall uniform; efficiency 0.8 scales; back face = 0 / null; oblique 60° halves lux, pixel area doubles). Add: `nitsFromLux(Math.PI * 100) === 100`; `pixelDensityAt` at TR 1, 5 m, 1920 px wide = 384 px/m; `acuityAt` with a 2.604 mm pixel seen from 10 m ≈ 0.895 arcmin.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS. **Step 5:** Commit.

### Task 3: Project model and file format

**Files:** Create `src/model/project.ts`, `src/model/file.ts`. Test `tests/file.test.ts` (+ fixture `tests/fixtures/v1-sample.pjx.json` exported from the old build's `sampleProject()` via `serialize`).

**Interfaces:**
- Produces: `emptyProject(): Project` (one layer "Option A"), `createSurface(kind, fields?)`, `createSeat(fields?)`, `createLayer(name)`, `activeProjectors(project)`, `serializeProject(p): string`, `parseProject(text): Project` (throws `Error` with a human message).

- [ ] **Step 1: Failing tests:** round-trip equals input; `parseProject('{}')` throws "Not a PJX Sim project file"; schema 3 throws "saved by a newer version"; v1 fixture opens with 2 projectors in layer "Option A", surfaces keep size, `type:'wall' width:8` becomes `kind:'wall' params.width 8`, model surfaces keep their base64.
- [ ] **Step 2–4:** fail, implement (migration v1→v2 in `file.ts`), pass. Projectors from v1 get `limits` = their own `throwMin/throwMax` and shift ±100, `brand:'Custom'`.
- [ ] **Step 5:** Commit.

### Task 4: Store, undo / redo, autosave

**Files:** Create `src/store/store.ts`, `src/store/autosave.ts`. Test `tests/store.test.ts` (uses `fake-indexeddb` dev dep for autosave).

**Interfaces:**
- Produces:

```ts
createStore(initial: Project): Store
interface Store {
  project: ReadonlySignal<Project>; selection: Signal<string[]>;
  commit(label: string, recipe: (draft: Project) => void, opts?: { merge?: string }): void; // merge key coalesces drags into one undo step
  undo(): void; redo(): void; canUndo: ReadonlySignal<boolean>; canRedo: ReadonlySignal<boolean>;
  load(p: Project): void;   // clears history
  subscribe(fn: (p: Project, label: string) => void): () => void;
}
autosave.start(store): void; listRecent(): Promise<RecentEntry[]>; openRecent(id): Promise<Project>;
listHistory(projectId): Promise<{ at: number; label: string }[]>; restore(projectId, at): Promise<Project>;
```

- Undo stores whole-project snapshots (`structuredClone`), capped at 200 steps; model base64 strings are shared, not copied (keep them in a side map keyed by surface id so snapshots stay small).
- Autosave writes 800 ms after the last commit and immediately on `pagehide` / `visibilitychange: hidden`; keeps the last 20 versions per project.

- [ ] **Step 1: Failing tests:** commit then undo restores; redo re-applies; three commits with the same `merge` key undo in one step; new commit clears redo; 201 commits keep 200; autosave after commit + flush → `listRecent()` has the project; 25 saves keep 20 history entries; `restore` returns the earlier version.
- [ ] **Step 2–4:** fail, implement, pass. **Step 5:** Commit.

### Task 5: Projector library

**Files:** Create `src/library/types.ts`, `src/library/data/panasonic.json`, `src/library/data/other.json`, `src/library/library.ts`, `src/library/csv.ts`. Modify `src/model/projector.ts` (add `applyModel`, `clampToLens`). Test `tests/library.test.ts`.

**Interfaces:**

```ts
interface LensSpec { id: string; name: string; throwMin: number; throwMax: number;
  shiftHMin: number; shiftHMax: number; shiftVMin: number; shiftVMax: number; fixed?: boolean; }
interface ProjectorModel { id: string; brand: string; model: string; lumens: number; resX: number; resY: number;
  lenses: LensSpec[]; source: string; custom?: boolean; }
allModels(): ProjectorModel[]; searchModels(q: string, f?: { brand?: string; minLumens?: number; minResX?: number }): ProjectorModel[];
saveCustomModel(m), deleteCustomModel(id), exportCustomModels(): string, importCustomModels(json): number
parseSpecCsv(text: string): { models: ProjectorModel[]; skipped: { line: number; reason: string }[] }
applyModel(p: Projector, m: ProjectorModel, lensId: string): Projector   // sets specs, limits, clamps
clampToLens(p: Projector): { projector: Projector; clamped: ('throw' | 'shiftH' | 'shiftV')[] }
```

- **Data:** research from Panasonic's public spec sheets (panasonic.net/cns/projector and pro-av.panasonic.net). Panasonic first: the current 1-chip DLP (PT-RQ / RZ / REQ / REZ / FRQ series), 3-chip DLP (PT-RQ50K, RQ35K, RZ34K, RQ25K, RZ24K and similar) and LCD laser (PT-MZ / MZ*K) installation models, each with every compatible lens (ET-D75LE*, ET-D3L*, ET-EM*, ET-C1*, …) and its throw range and lens-shift range. Then about 25 models from Epson, Barco, Christie, Sony, Sharp/NEC. Each model has a `source` URL. If a site is unreachable from the build environment, use the web-fetch tool; never guess a number (leave the model out and list it in the PR).
- CSV: header-driven, case-insensitive. Generic columns `brand, model, lumens, resX, resY, lens, throwMin, throwMax, shiftHMin, shiftHMax, shiftVMin, shiftVMax`. Also accept Mapping Matter's projector CSV export column names (map them; read from their export, do not copy their data). Rows with the same brand+model merge into one model with several lenses.

- [ ] **Step 1: Failing tests:** every library model has ≥1 lens, `throwMin ≤ throwMax`, `source` starts with `https://`, ids unique; Panasonic models come first in `allModels()`; `searchModels('rq35')` finds PT-RQ35K; `clampToLens` with throw 5 on a 1.3–1.7 lens → 1.7 and `['throw']`; `applyModel` on a lens switch clamps; CSV with two lens rows for one model → 1 model, 2 lenses; a row with `lumens=abc` → skipped with its line number.
- [ ] **Step 2–4:** fail, implement, pass. **Step 5:** Commit.

### Task 6: Viewport, primitives and scene sync

**Files:** Create `src/scene/primitives.ts`, `src/scene/viewport.ts`, `src/scene/sync.ts`. Test `tests/primitives.test.ts`.

**Interfaces:**
- `buildSurfaceGeometry(s: Surface): THREE.BufferGeometry` (wall: W×H plane; box; column: radius, height; curved: radius, angleDeg, height, facing inward; dome: radius, hemisphere facing inward; floor: W×D).
- `createViewport(el: HTMLElement): Viewport` with `scene`, `renderer`, `setView(v: 'persp'|'top'|'front'|'side'|{lens:string}|{seat:string})`, `frame(ids?: string[])`, `probe(origin, dir)`, `screenshot(): string` (PNG data URL), `onFrame(fn)`.
- `createSync(store, viewport): { objectFor(id): THREE.Object3D | undefined; idFor(obj): string | undefined }` — rebuilds only changed items.
- Lens view uses the projector's off-axis frustum (port `placeCamera` from old `shadows.js`). Seat view: camera at seat position + eyeHeight, looking at the centre of all surfaces.

- [ ] **Step 1: Failing tests:** wall 6×3.5 geometry bbox is 6×3.5×0; curved radius 6 angle 90 normals point to the centre; dome radius 5 bbox height 5.
- [ ] **Step 2–4:** fail, implement, pass. **Step 5:** `npm run dev`, load a project with each surface kind, switch every view; screenshot each. Commit.

### Task 7: Import (all formats) and model helper

**Files:** Create `src/importers/load.ts`, `src/importers/helper.ts`. Test `tests/importers.test.ts` with small fixtures in `tests/fixtures/` (cube.obj, cube.glb, cube.dae, cube.fbx, a small .skp from the openskp repo's test files).

**Interfaces:**

```ts
const MODEL_EXTENSIONS = ['.obj', '.glb', '.gltf', '.dae', '.fbx', '.skp'];
loadModelFile(file: File, onProgress?: (f: number) => void): Promise<{ object: THREE.Object3D; parts: string[]; surfaceModel: Surface['model'] }>
parseEmbedded(model: Surface['model']): Promise<THREE.Object3D>
guessUnits(maxExtent: number): Units   // >500 → mm, >50 → cm, else m (same rule as old units.js)
unitScale(u: Units): number; upAxisRotation(up: 'y'|'z'): Vec3; placementOffset(box, 'floor'|'centre'|'none'): Vec3
```

- Loaders: three's `OBJLoader`, `GLTFLoader`, `ColladaLoader`, `FBXLoader`; SKP via `openskp` (convert to GLB in the browser, then `GLTFLoader`). Run SKP and FBX parsing in a Web Worker if they block > 200 ms on the fixtures; otherwise main thread with progress.
- Each top-level mesh group becomes a part: the import creates one `model` surface per part (name from the file, `model.part` set), so parts can be hidden or selected separately. Stays one surface when there is one part.
- Errors: unsupported extension → "PJX Sim can't open .xyz files. Use OBJ, GLB, glTF, DAE, FBX or SKP."; SKP parse failure → "This SketchUp file couldn't be read. In SketchUp, use File → Export → 3D Model → COLLADA (.dae) and import that."

- [ ] **Step 1: Failing tests:** each fixture loads (Node with `three` loaders on ArrayBuffers; skip FBX/DAE in Node only if they need DOM, and cover them in e2e instead); `guessUnits(2000) === 'mm'`; `unitScale('in') === 0.0254`; Z-up rotation is −90° about X; unsupported `.3ds` throws the message above; a corrupt `.skp` throws the SketchUp message.
- [ ] **Step 2–4:** fail, implement, pass. **Step 5:** Commit.

### Task 8: Interaction — select, drag, handles, snap, delete, aim, context menu

**Files:** Create `src/scene/interact.ts`, `src/ui/ContextMenu.tsx`. Test `tests/snap.test.ts`.

**Interfaces:**
- `createInteraction(store, viewport, sync): { setTool(t: 'select'|'move'|'rotate'|'measure'): void }`.
- `snapValue(v: number, step: number): number`, `snapVec(v: Vec3, step): Vec3`, `dragPlaneFor(obj, hitNormal): THREE.Plane` (pure, tested).

Behaviour (fixes the old build's failures):
- Click selects, with an outline highlight. Shift-click adds to the selection. Click on empty space clears it.
- Drag a selected surface or projector body directly: it slides on the floor plane (vertical surfaces on a plane through their base), commits with `merge: 'drag:<id>'` so one undo step per drag.
- W / E switch move / rotate handles (three `TransformControls`); snapping uses `settings.snap` (0.1 m, 15°); hold Shift to toggle snapping temporarily.
- Delete / Backspace delete the selection (not when typing in a field). Ctrl/Cmd+Z / Shift+Z undo / redo; Ctrl/Cmd+D duplicate; F frame; Esc clear.
- Alt-click a surface with a projector selected → `aimAt` that point.
- Right-click → menu: Delete, Duplicate, Aim selected projector here, Frame, Hide.

- [ ] **Step 1: Failing tests:** `snapValue(0.26, 0.1) === 0.3`; `snapValue(-0.04, 0.1) === 0` (no −0); 15° snap of 22° → 15°; floor drag plane normal is +Y.
- [ ] **Step 2–4:** fail, implement, pass.
- [ ] **Step 5:** Playwright check (added to `e2e/smoke.spec.ts` in Task 17, written now): select the wall by clicking it, drag it 60 px, its x changes; press Delete, surface count drops; Ctrl+Z brings it back. Commit.

### Task 9: Measure tool and seats

**Files:** Create `src/scene/measure.ts`; modify `src/scene/sync.ts` (seat and measurement objects). Test `tests/measure.test.ts`.

- `snapToVertex(hit, object, pxRadius, camera): Vec3` — nearest vertex within 12 px, else the hit point.
- M starts measuring: two clicks add a `Measurement`; label shows metres to 2 decimals, always facing the camera. Seats: "+ Seat" places one at the view centre on the floor; eye height default 1.2 m.

- [ ] **Step 1: Failing tests:** distance label for a=(0,0,0), b=(3,4,0) is "5.00 m"; snap picks a vertex 5 px away and ignores one 20 px away.
- [ ] **Step 2–4:** fail, implement, pass. **Step 5:** Commit.

### Task 10: Analysis shader and unlimited shadow maps

**Files:** Create `src/analysis/shader.ts`, `src/analysis/shadowmaps.ts`.

**Interfaces:**
- `createShadowMaps(renderer): { render(scene, projectors, opts?: { only?: string; lowRes?: boolean }): void; textures: THREE.Texture[]; slotFor(id): { atlas: number; tile: number } }` — 16 tiles of 1024² per 4096² atlas; adds atlases as projectors grow; `only` redraws one projector (used while dragging, `lowRes` at 512²).
- `createAnalysisMaterial(): THREE.ShaderMaterial` + `updateAnalysisUniforms(mat, project, shadowmaps, seat?)`. Projector data goes into a float `DataTexture` (one row per projector), so there's no fixed array size in GLSL.
- Modes: coverage (projector colour, stripes in blend zones, hatching in shadow), overlap (0 / 1 / 2 / 3+), pixels (mm or px/m), brightness (lux or nits, sum across projectors), acuity (arcmin from the acuity seat: < 1 fine green, 1–2 borderline amber, > 2 visible red).
- The per-point maths must match `photometry.ts`. Keep a comment pointing to it.

- [ ] **Step 1:** Write `tests/shader-parity.test.ts`: render a 64×64 off-screen view of a square-on wall in brightness mode with headless WebGL via Playwright (in e2e) and compare the centre pixel's decoded value with `luxAt` within 1 %. (Put this in `e2e/analysis.spec.ts`; read back a float render target.)
- [ ] **Step 2–4:** fail, implement, pass. **Step 5:** Performance check: e2e script with 16 projectors and a 200k-triangle generated mesh, drag a projector for 2 s, log average frame time in Chromium (target ≤ 16.7 ms; record the number in the PR). Commit.

### Task 11: Surface stats and hover readout

**Files:** Create `src/analysis/stats.ts`, `src/ui/StatsPanel.tsx`, `src/ui/Readout.tsx`. Test `tests/stats.test.ts`.

**Interfaces:**
- `sampleSurface(geometry: THREE.BufferGeometry, matrixWorld, spacing = 0.1): { point: Vec3; normal: Vec3; area: number }[]` (area-weighted, ≤ 20 000 samples; spacing grows for big surfaces).
- `surfaceStats(samples, projectors, occluded: (lens, point) => boolean, efficiency): { coveredPct; blendPct; shadowPct; lux: {min, avg, max}; pixelMm: {min, avg, max} }` (min / avg / max over covered samples).
- Recomputed 300 ms after the last commit, in a Web Worker if over 50 ms.

- [ ] **Step 1: Failing tests:** 4×2 m wall fully lit by one projector → covered 100 %, blend 0, lux min≈avg≈max = lumens / area; two projectors overlapping by half the wall → blend 50 %; occluder function returning true for x < 0 → shadow 50 %.
- [ ] **Step 2–4:** fail, implement, pass. **Step 5:** Commit.

### Task 12: Presets and projector placement wizard

**Files:** Create `src/presets/presets.ts`, `src/presets/placement.ts`, `src/ui/Wizard.tsx`. Test `tests/placement.test.ts`.

**Interfaces:**
- `buildPreset(kind: 'flat'|'curved'|'dome'|'room'|'building', dims: Record<string, number>): Surface[]`
- `placeProjectors(opts: { target: 'flat'|'curved'|'dome'|'room'|'building'; dims; model: ProjectorModel; lensId: string; count: number; overlapPct: number; arrangement: 'row'|'ring' }): Projector[]` — row: image widths tile the target width with `overlapPct` overlap, throw distance from the lens's mid throw ratio, aimed at the surface centre line; ring: evenly around a centre, each aimed outward at its sector.

- [ ] **Step 1: Failing tests:** flat 10 × 3 m, 2 projectors, 15 % overlap → image widths w with `2w − 0.15w = 10`, centres at ±(w − 0.15w)/2, both aimed square-on; computed image height ≥ 3 m or the wizard reports "Image is shorter than the wall: add a row or pick a wider lens"; room 10×8×4 with 4 projectors in a ring → one per wall, each aimed at its wall centre.
- [ ] **Step 2–4:** fail, implement, pass. **Step 5:** Commit.

### Task 13: UI shell and panels

**Files:** Create `src/ui/App.tsx`, `TopBar.tsx`, `StartScreen.tsx`, `Outliner.tsx`, `Library.tsx`, `Inspector.tsx`, `ViewBar.tsx`, `Legend.tsx`, `LayerMenu.tsx`, `Toasts.tsx`, `style.css`. Modify `src/main.tsx`.

Layout as in the spec's sketch. Key rules:
- Start screen on first launch and on "New": Recent projects (from autosave, with thumbnails from `viewport.screenshot()`), Open file…, Import model…, New from preset (opens Wizard), Empty project.
- Window-wide drag-and-drop: `.pjx.json` opens, model files import.
- Inspector for projectors: model / lens dropdowns from the library, number fields in degrees, zoom and shift sliders bounded by `limits`, an amber warning when clamped (from `clampToLens`), read-only throw distance and image W × H at the aimed surface (`viewport.probe` along `rayDirection(p, .5, .5)`). Delete button.
- Inspector for model surfaces: units, up axis, "Put on floor", "Centre", visible.
- Library panel: search box, brand filter, list; click a model → adds a projector with that model's first lens in front of the current view; "My projectors" tab with add / edit / import JSON / import CSV / export.
- Layer menu: switch, new, duplicate, rename, delete (not the last).
- Project menu → "Earlier versions…": lists `listHistory()` and restores one (as an undoable commit).
- Brightness unit toggle lux / nits and pixel unit toggle mm / px/m in the legend; range editable.
- Every brightness label reads "… (estimate)".
- Original look: dark neutral UI, one accent colour, our own icons (inline SVG drawn for this app).

- [ ] **Step 1:** Implement components against the store; no unit tests here (covered by e2e in Task 17).
- [ ] **Step 2:** `npm run dev`; walk through: start screen → preset → add 2 Panasonic projectors from the library → switch layer → undo. Screenshot each screen at deviceScaleFactor 1 and look at them. Commit.

### Task 14: Report and CSV

**Files:** Create `src/report/csv.ts`, `src/report/report.ts`. Test `tests/csv.test.ts`.

**Interfaces:**
- `equipmentCsv(project: Project, layerId: string): string` — columns `layer,name,brand,model,lens,lumens,resX,resY,x_m,y_m,z_m,pan_deg,tilt_deg,roll_deg,throw_ratio,shift_h_pct,shift_v_pct`, then a blank line and `brand,model,lens,quantity`. Values with commas or quotes are quoted.
- `openReport(app)` — one A4 landscape page: project and layer name, date, viewport screenshot with legend, projector table, stats of every visible surface, sprinkle sections, footer "Brightness figures are planning estimates, not site measurements."

- [ ] **Step 1: Failing tests:** CSV header exact; pan 0.5236 rad prints `30.0`; projector named `PJ "A", left` is quoted as `"PJ ""A"", left"`; quantity row counts 2 identical models as 2.
- [ ] **Step 2–4:** fail, implement, pass. **Step 5:** e2e check in Task 17 that the report's print layout is one page (`page.pdf()` page count = 1 in Chromium). Commit.

### Task 15: Sprinkles host

**Files:** Create `src/sprinkles/host.ts`, `public/sprinkles/index.js`, `public/sprinkles/example/index.js`, `public/sprinkles/types.d.ts`.

**Interfaces:** `createAppApi(store, viewport, ui): App` exposing `state.get()`, `state.subscribe()`, `state.select(id)`, `commands.run(label, fn)` (→ `store.commit`), `three`, `scene`, `viewport.probe()`, `library.all()`, `library.addCustom(m)`, `ui.addPanel({id,title,render(el, app)})`, `ui.toast(text)`, `analysis.register({id,label,compute(sample, projectors)})`, `report.addSection({id, render(app)})`. `loadSprinkles(app)` imports `./sprinkles/index.js` at runtime (`/* @vite-ignore */`); a sprinkle that throws is skipped with a toast.

- [ ] **Step 1:** Port the example sprinkle to the new API (`commands.run` instead of `state.update`; active-layer projectors via `app.state.activeProjectors()`).
- [ ] **Step 2:** e2e: example panel shows "2 projectors · 24,000 lm total" on the 2-projector preset; editing its notes then Ctrl+Z restores them. Commit.

### Task 16: Edgar's phase 1 checklist page

**Files:** Create `docs/checklists/phase-1.md` (source list), published as a claude.ai artifact (tickable, ticks saved).

- [ ] **Step 1:** One item per user-visible behaviour in the spec's phase 1, each "Do X. Expect Y." in plain words, grouped: Start and import, Moving and editing, Projectors and library, Views, Analysis, Layers, Saving, Report and CSV, Sprinkles. Must include: drag an object to move it; Delete key; import each of OBJ, GLB, DAE, FBX, SKP; drop a file on the window; undo after each kind of edit; refresh the page and find the project in Recent.
- [ ] **Step 2:** Publish the artifact; link it in the PR and in the thread.

### Task 17: End-to-end smoke, build check, release

**Files:** Create `playwright.config.ts` (projects: chromium, webkit), `e2e/smoke.spec.ts`, `e2e/analysis.spec.ts` (from Task 10).

- [ ] **Step 1:** Smoke: start screen → flat preset 10×3 with 2 Panasonic projectors at 15 % → every analysis mode renders without console errors → select + drag + Delete + undo → import each fixture → measure → seat → acuity mode → layer duplicate → reload page → project in Recent → save file → reopen → identical JSON → report is 1 PDF page → CSV downloads.
- [ ] **Step 2:** `npm run e2e` passes on chromium and webkit.
- [ ] **Step 3:** `npm run build && npx serve dist` (or `python3 -m http.server` in `dist/`) opens and works with the network off.
- [ ] **Step 4:** Zip `dist/` to `/mnt/project-files/pjx-sim-v2.zip` with a one-page "How to run on Mac" README. Commit, push, open PR, request Edgar's review.
