# PJX Sim rebuild: design

Date: 2026-12-15. Owner: Edgar. Status: draft for Edgar's approval. Updated 2026-12-15 for "everything, in phases" and more import formats.

## Intent

Edgar wants to start PJX Sim over so that the first version feels close to a real tool he would use to plan a projection mapping job, not a demo. It should take the combined best of disguise Mapping Matter and VIOSO Experience Designer, with its own name, look, wording and code. Edgar will add his own features ("sprinkles") on top.

The current build (in `/mnt/project-files/pjx-sim/`) covers the v1 list but feels like a prototype: projectors are typed in by hand, there's no undo, rotation is typed rather than dragged, you can't look through a lens, it's capped at 8 projectors, there's no autosave and it isn't in a repo.

## Goals

A browser app where a projection designer can:

1. Start a project from a preset (flat wall, curved screen, dome, room, building box) or from an imported model.
2. Pick real projectors and lenses from a built-in library, or define their own.
3. Place and aim projectors by dragging, snapping and typing, with undo.
4. Look through any projector's lens, or from an audience seat.
5. See coverage, overlap, shadows, pixel size and brightness on every surface, with numbers (min / avg / max) per surface.
6. Keep two or more layout options in one project and switch between them.
7. Never lose work (autosave), and reopen recent projects quickly.
8. Hand off a one-page PDF report and a CSV equipment list.

## Scope and phases

Edgar wants "a full working app without limits", with every feature of both apps, built in phases (decided 2026-12-15). Each phase ends with a working, released app.

1. **Phase 1, projection core:** everything under "What Edgar sees" below.
2. **Phase 2, advanced projection:** auto-optimise (search projector count, model, lens, position and overlap against targets for brightness and pixel size), warp and blend preview with a test grid or your own image or video on the surfaces, previz video export (recorded fly-through), scene export as GLB / OBJ, screen gain per surface, ambient light (contrast estimate), calibration camera placement with a coverage check, and projection mirrors.
3. **Phase 3, LED walls:** an LED tile library (pitch, tile size, resolution, nits), LED walls built from tiles on any surface, pixel pitch and viewer acuity for LED, and LED in the report and CSV next to projection.
4. **Phase 4, sharing:** cloud projects with sign-in, read-only share links (optionally password-protected, revocable) and revision history, then multi-user editing. This needs hosting and a database, so its design gets confirmed with Edgar before it starts.

Out of all phases unless Edgar asks: media server playback and live show control.

**Edgar's checklist:** each phase ships with a checklist page Edgar ticks off one item at a time while testing. Each item is one thing to try and what should happen (for example: "Import a .skp file. The building appears at the right size, and each part is listed."). Ticks are saved, and items are added as each feature lands.

## Anti-goals (a failure even if it works)

- It looks or reads like a copy of either app: their layouts, icons, wording, file formats or projector data.
- A brightness figure that reads as a measurement. Every lux / nits figure is labelled "estimate".
- An artificial cap. Limits come only from the machine's speed, and the app says when it's getting slow rather than refusing.
- Losing someone's work: a refresh, crash or bad file must never wipe a project.
- The view stutters while dragging a projector in a normal scene (see Performance).

## Constraints

- **Stack (Edgar picked option B, 2026-12-15):** TypeScript + Vite + three.js + Preact. `npm run build` produces a static `dist/` folder that opens with any simple server. This replaces the earlier no-build plain-JS stack.
- Units are metres in the scene and in files. Angles are degrees in the UI, radians in code. Pixel size is shown in mm.
- Desktop browsers with WebGL 2 (Chrome, Edge, Safari, Firefox). No mobile layout.
- Runs fully offline; no backend, no sign-in. three.js is bundled, not loaded from a CDN.
- Keep the tested maths from the current build (frustum, lens shift, aim, lux and pixel-size formulas) and port it to TypeScript with its tests.
- Projector data comes from manufacturers' public spec sheets, typed in by us. Nothing is copied from Mapping Matter or Experience Designer.

## Lessons from the old build

Edgar couldn't move, delete or import anything in the old build on his Mac. In a test browser those actions do work, but only in ways that are hard to find: you could move things only by grabbing small arrow handles, Delete was a toolbar button with no key, and the file picker greyed out every format except OBJ, GLB and glTF (so .dae, .fbx and .skp files couldn't be picked). The rebuild must make each of these obvious:

- Click an object to select it, with a clear highlight, and drag the object itself to slide it along the floor or its wall. Handles are there for precise moves.
- Delete and Backspace keys, a right-click menu with Delete / Duplicate / Aim at, and a Delete button in the inspector.
- Import from a button, from the start screen, or by dropping a file anywhere on the window. Every supported format can be picked, and an unsupported file gets a clear message.

## Approaches considered

- **A. Plain JS + three.js, no build (the current stack).** Simplest to run and to add sprinkles, but a UI this size (library, layers, undo, wizard, report) is hard to keep tidy without components, and nothing catches mistakes before runtime.
- **B. TypeScript + Vite + three.js + Preact. Picked by Edgar.** Types and components keep a big app solid. It still ships as a static folder, and sprinkles stay plain JS loaded at runtime.
- **C. Desktop app (Electron or Tauri).** Real file access and an installer, but heavy packaging for little gain now. Dropped.

## What Edgar sees (phase 1)

```
┌───────────────────────────────────────────────────────────────────────────┐
│ PJX Sim  [Project name]  New Open Save Report CSV │ Undo Redo │ Layer: A ▾ │
├──────────────┬────────────────────────────────────────────┬───────────────┤
│ SCENE        │ [Persp][Top][Front][Side][Lens ▾][Seat ▾]  │ INSPECTOR     │
│  Surfaces    │ [Coverage][Overlap][Pixels][Brightness]    │ selected item │
│  Projectors  │ [Acuity]                                   │ fields, units │
│  Seats       │                                            │               │
│  Measures    │              3D viewport                   │ SURFACE STATS │
│──────────────│                                            │ min/avg/max   │
│ LIBRARY      │                                            │ % covered ... │
│  search…     │                                   legend   │               │
│  Brand/model │ Move(W) Rotate(E) Snap ▣ 0.1 m / 15°  Measure(M)          │
└──────────────┴────────────────────────────────────────────┴───────────────┘
```

### Start screen

A start screen shows **Recent projects** (from autosave), **Open file…**, **Import model…**, and **New from preset**. The preset wizard asks:

1. Shape and size in metres: flat wall (W × H), curved screen (radius, angle, height), dome (radius), room (W × D × H, which walls), building box (W × D × H).
2. Optional: projectors. Pick a library model and lens, the number of projectors (in a row, or in a ring for domes and rooms), and the target blend overlap (default 15 %). The wizard places them at the distance their throw ratio needs, spaced to hit that overlap, aimed at the surface. This is simple placement, not optimisation.

### Scene

- Surfaces: wall, box, column, curved screen, dome, floor; plus imported models and whole scenes in OBJ, GLB, glTF, DAE (Collada), FBX and SketchUp SKP. SKP uses the MIT-licensed `openskp` library (reverse-engineered, so an odd file can fail: the app then explains and suggests a DAE export from SketchUp). Imported scenes keep their parts as separate, nameable surfaces, so you can hide or select one wall of a building.
- **Model helper** on import: units (mm / cm / m / in / ft, guessed from size), up-axis (Y-up or Z-up), and "put on floor / centre on origin". Models are embedded in the project file.
- Move and rotate handles (keys W / E), snapping to a grid (default 0.1 m and 15°, toggle), and exact values in the inspector.
- **Aim at point:** with a projector selected, Alt-click a surface to aim the lens there.
- **Measure tool (M):** click two points (snapping to vertices) to get a distance. Measurements are saved with the project and appear in the report screenshot.
- Undo / redo (Ctrl+Z / Ctrl+Shift+Z) for every edit, including wizard and import. Other keys: Delete, F (frame selection), Ctrl+S (save file).

### Projectors and the library

- **Built-in library:** a starter set of about 60 current projector models. Panasonic comes first (Edgar, 2026-12-15): its current installation and large-venue range with every interchangeable lens (ET-D75LE / ET-EMx / ET-D3Lx and similar series), then other major brands, typed in from public spec sheets. Each has brand, model, lumens, native resolution, and its lenses (name, throw-ratio range, H and V lens-shift range). Search by name; filter by brand, lumens and resolution.
- **Import specs from CSV**, including Mapping Matter's projector CSV export, to add many models at once.
- **My projectors:** custom models saved in the browser, with export / import as JSON so Edgar can move them between machines.
- A projector in the scene keeps a copy of its specs, so a project file opens the same even if the library changes.
- Inspector fields: model and lens (dropdowns), position, pan / tilt / roll, zoom (throw ratio, clamped to the lens range), lens shift (clamped to the lens range, with a warning when at the limit), lumens, resolution, colour. Read-only: throw distance to the aimed surface, image width × height there.
- No fixed limit on projectors. Shadow maps go into as many atlas textures as needed.

### Views

- Perspective (orbit / pan / zoom) and orthographic Top, Front, Side.
- **Through a projector's lens:** the view matches its frustum exactly, including lens shift.
- **Seats:** audience eyepoints placed in the scene (position, eye height default 1.2 m seated). "View from seat" puts the camera there.

### Analysis

Modes, one at a time, drawn live on every surface:

- **Coverage:** each projector's colour; blend zones striped; shadowed areas hatched.
- **Overlap:** 0 / 1 / 2 / 3+ projectors.
- **Pixels:** pixel size in mm, or pixel density in px/m (toggle).
- **Brightness:** lux or nits (toggle), labelled "estimate". Nits = lux / π for a matte surface (gain 1; gain is out of scope).
- **Acuity:** from the selected seat, whether a projected pixel is finer than 1 arcminute (the 20/20 eye limit), coloured fine / borderline / visible.

Legend with an adjustable range. Hover any surface for a readout of each projector's lux and pixel size there.

**Surface stats** in the inspector for the selected surface: % covered, % in blend zones, % shadowed, min / avg / max brightness and pixel size. Computed by sampling the surface on the CPU, updated after edits settle.

Maths stays as in the current build:

- Throw ratio = throw distance / image width. Lens shift is % of image width (H) or height (V) from the lens axis.
- Lux estimate = (lumens × efficiency) / image area at that depth × cos(incidence) / cos(off-axis). Efficiency defaults to 1.
- Pixel size = square root of one pixel's footprint on the surface, in mm.

### Layers (layout options)

Surfaces, seats and measurements are shared. Projectors belong to a layer ("Option A", "Option B"…). The layer menu in the top bar switches, duplicates, renames and deletes layers. Only the active layer's projectors are shown and analysed.

### Projects and saving

- **Autosave** to the browser's local database (IndexedDB) a moment after each change, with the last 20 autosaves per project kept as history ("Restore earlier version").
- **Save / Open** a `.pjx.json` file. It opens files from the current build (schema 1) through a migration.
- If a file can't be read, show why and keep the current project untouched.

### Report and CSV

- **Report:** one A4 landscape page for the active layer: project and layer name, date, a large viewport screenshot (current view and mode, with legend), a projector table (model, lens, throw ratio, distance, image size, lumens, resolution, position, aim), surface stats, and the estimate disclaimer. Printed to PDF through the browser.
- **CSV equipment list:** one row per projector (layer, name, brand, model, lens, lumens, resolution, x / y / z, pan / tilt / roll, throw ratio, shift), plus a quantity summary per model.

### Sprinkles

Same idea as today, carried over: `sprinkles/` holds plain JS folders listed in `sprinkles/index.js`, copied into `dist/` as-is and loaded at runtime, so adding one needs no build. `setup(app)` gets:

- `app.state` (get, subscribe, select) and `app.commands.run(label, fn)` for undoable edits
- `app.three` (the bundled three.js, because sprinkles can't import it by name) and `app.scene`, `app.viewport.probe()`
- `app.library` (list, add custom)
- `app.ui.addPanel()`, `app.ui.toast()`
- `app.analysis.register()` for hover readout lines
- `app.report.addSection()`
- Data under `project.sprinkles[id]`. A sprinkle that throws is skipped with a message.

TypeScript types for `app` ship in `sprinkles/types.d.ts` so Edgar gets autocomplete.

## Performance

Live analysis while dragging a projector, at 60 fps on an Apple Silicon Mac (Edgar's machine) with 16 projectors and a 200k-triangle model (more projectors work, at a lower frame rate). Shadows use one depth map per projector on the GPU, as now.

Designer's call: during a drag, only the moved projector's depth map is redrawn, and it may drop to a lower resolution until the mouse is released. That's acceptable; a visible stutter is not. Older integrated-GPU laptops should work but may run below 60 fps.

## Quality checks

- Unit tests (Vitest) for the maths, undo / redo, file migration from schema 1, and the wizard's placement.
- One browser smoke test (Playwright): start from a preset, add projectors, switch every analysis mode, undo, save, reopen, export the report.
- `npm run build` output opens from a simple server and works offline.

## Calls made by the designer (Claude), for Edgar to check

- The app keeps the name PJX Sim.
- About 60 projectors in the starter library plus CSV import, since the big libraries in both apps can't be copied.
- Default snap 0.1 m and 15°; default overlap 15 %; seated eye height 1.2 m.
- Display units are metres only (feet are a later sprinkle if needed).
- Autosave history kept at 20 versions per project.
- A simpler shadow map is fine while dragging (see Performance).
- The current build stays untouched as a fallback until the rebuild replaces it.

## Left to the builder

Folder layout, state library (or none), how undo snapshots are stored, the exact list of starter projectors, styling details within an original dark UI, and how surface sampling is spaced.
