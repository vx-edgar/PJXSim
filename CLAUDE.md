# PJX Sim

An original browser app for planning projection mapping: put projectors around a 3D scene and see coverage, overlap, shadows, pixel size and brightness before going on site.

Inspired by tools such as Mapping Matter and VIOSO Experience Designer, but **not a copy**. Use our own name, UI, icons, wording and code. Never copy their screenshots, layouts, file formats, help text or branding.

Owner: Edgar. He adds his own features ("sprinkles") on top of the core, so the code must stay easy to extend.

## Working rules

- **Confirm scope with Edgar before building any big feature.** A big feature is anything that adds a new panel, a new file format, a new analysis mode, or touches more than a couple of modules.
- **Stay inside v1** (below). Items on the "Not in v1" list need Edgar's explicit ask.
- **Brightness numbers are planning estimates.** Every lux, nits or brightness figure in the UI and the report is labelled as an estimate, not a site measurement.
- **Units are metres** everywhere in the scene and in saved files. Angles are degrees in the UI and radians in code.
- Prefer the smallest change that works. Do not add dependencies for a few lines of code.

## v1 scope

1. **Scene**: import OBJ and GLB models, or add simple surfaces (wall, box, column, curved screen) sized in metres. Orbit, pan, zoom.
2. **Projectors**: several per project. Each has position, aim (pan / tilt / roll), throw ratio (or zoom range), lens shift (H / V, as % of image), lumens, native resolution and aspect ratio.
3. **Analysis on surfaces**:
   - beam coverage (frustum + where it lands)
   - shadows / occlusion
   - overlap between projectors (blend zones)
   - heatmaps: pixel size (mm per pixel) and illuminance (lux, estimate)
4. **Projects**: save and open a project file (JSON).
5. **Report**: export a one-page report with a screenshot, projector table and key figures.

## Not in v1 (only if Edgar asks)

LED walls, camera calibration, warping / blending output, media playback, team sharing / cloud sync.

## Proposed stack (confirm with Edgar before scaffolding)

- Plain JavaScript (ES modules) + [three.js](https://threejs.org/), loaded via an import map. No build step, so it opens straight from a static server.
- three.js loaders: `OBJLoader`, `GLTFLoader`.
- Report: render to an HTML page and use the browser's print to PDF.
- Tests: small assertion-based checks for the maths (`/tests`), runnable with Node.

## Layout

```
index.html            app shell, import map
src/
  main.js             boots the app, loads core modules and sprinkles
  core/
    state.js          single project state + change events
    units.js          metre / degree helpers
    project-io.js     save / open JSON, schema version + migrations
  scene/
    viewport.js       renderer, camera, controls
    surfaces.js       simple surface primitives
    importers.js      OBJ / GLB import, scale to metres
  projectors/
    projector.js      projector model (pure data + maths, no three.js UI)
    frustum.js        throw ratio, lens shift -> frustum
    gizmo.js          3D helper drawing
  analysis/
    coverage.js
    shadows.js
    overlap.js
    heatmap-pixel.js
    heatmap-lux.js    lux = lumens / area, clearly marked as estimate
  ui/                 panels, inspector, toolbar
  report/             one-page report
sprinkles/            Edgar's add-ons, one folder each
tests/
```

Keep maths (frustum, lux, pixel size) in pure functions with no DOM or three.js scene access, so it can be tested in Node.

## Sprinkles (extension points)

A sprinkle is a folder in `sprinkles/` with an `index.js` that exports:

```js
export default {
  id: 'my-sprinkle',
  name: 'My sprinkle',
  setup(app) {
    // app.state        read / update project, subscribe to changes
    // app.scene        add objects to the 3D view
    // app.ui.addPanel({ id, title, render })
    // app.analysis.register({ id, label, compute(surface, projectors) })
    // app.report.addSection({ id, render })
  },
};
```

- Sprinkles are listed in `sprinkles/index.js`; removing a line disables one.
- Core code never imports from `sprinkles/`.
- A sprinkle that stores data keeps it under `project.sprinkles[id]` in the project file, so unknown sprinkles don't break loading.

## Project file

- JSON, with a top-level `"schemaVersion"`. Bump it on any breaking change and add a migration in `project-io.js`.
- Imported models are embedded (base64) or referenced by relative path; say which in the file.
- Opening an older file must keep working.

## Maths conventions

- Throw ratio = throw distance / image width.
- Lens shift is a % of image height (V) or width (H), measured from the lens axis.
- Lux estimate = (lumens × optional efficiency factor) / lit area in m², adjusted for incidence angle. Surface gain and ambient light are out of scope unless Edgar asks.
- Pixel size = projected pixel footprint on the surface, in mm.

## Checks before handing work back

- Open the app, load a sample scene, add two projectors, confirm coverage, overlap and both heatmaps draw.
- Save, reload, reopen: the scene matches.
- Export the report and check it fits one page.
- Run `node tests/` for the maths checks.
