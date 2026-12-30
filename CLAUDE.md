# PJxSim

The name on screen is **PJxSim** (Edgar, 2026-12-24). The repo (`PJXSim`), the desktop app's file and installer names (`PJX Sim`, `productName` in `tauri.conf.json`) and `pjx:` keys keep the old spelling: updates and saved data depend on them.

An original browser app for planning projection mapping. Inspired by tools such as Mapping Matter and VIOSO Experience Designer, but **not a copy**: our own name, UI, icons, wording, data and code. Never copy their screenshots, layouts, file formats, help text or branding.

Owner: Edgar. He adds his own features ("sprinkles"), so the code must stay easy to extend.

## Working rules

- Confirm scope with Edgar before a big feature (a new panel, file format or analysis mode, or a change across many modules).
- Phases: 1 projection core (built), 2 advanced projection, 3 LED walls, 4 sharing (confirm hosting with Edgar first). Design: `docs/superpowers/specs/`.
- Every lux / nits figure in the UI, report and CSV is labelled an estimate.
- Axes: the person sees **Z up** (fields, gizmo colours, axis letters, report, CSV), like Mapping Matter. Data, project files, sprinkles and three.js stay **Y up**; convert only at the UI / export edge with `src/core/axes.ts` (`toUp`, `fromUp`, `rotToUp`, `axisFromUp`).
- Units: metres in scene and files, shown in the unit chosen in Settings (mm unless changed; `src/core/length.ts`); degrees in the UI, radians in code; lens shift in % of image width (H) / height (V); pixel size in mm.
- No artificial caps (projector count, model size). Library specs come from manufacturers' public sheets, each with its `source` URL. Panasonic first.
- Each phase ships a tickable checklist for Edgar (`docs/checklists/`, plus a claude.ai Sheet).
- Smallest change that works; no new dependency for a few lines.

## Stack

TypeScript + Vite + three.js + Preact (`@preact/signals`), idb-keyval, openskp. Builds to a static `dist/` (no backend, works offline). Sprinkles stay plain JS in `public/sprinkles/`, loaded at runtime.

Desktop app: Tauri 2 in `src-tauri/` wraps the same `dist/` (system webview: WebKit on Mac, WebView2 on Windows). Rust is only the shell plus Google's sign-in and its key in the system keychain (`src-tauri/src/google.rs`); ask Edgar before moving work into Rust. The version is `version` in `package.json` (Edgar's 1.0.0 is the first real one): before a build raise it, 1.0.1 for fixes, 1.1.0 for new features; pre-releases are ticked when starting the build. Each version is its own GitHub release and can never be changed once published, so a fix always needs a new number. Code that differs on desktop checks `isDesktop` (`src/actions.ts`).

Web version: `.github/workflows/web.yml` puts `dist/` on GitHub Pages (https://vx-edgar.github.io/PJXSim/) after each desktop release, or when run by hand from main. It is public.

## Architecture

- One project object (plain JSON) in `src/store/store.ts`. **Every edit goes through `store.commit(label, recipe, {merge})`**: that gives undo / redo and autosave. A `merge` key folds a drag or slider into one undo step.
- `src/scene/sync.ts` turns the project into three.js objects; `src/analysis/shader.ts` colours surfaces from per-projector data and an array of shadow maps (one layer per projector, redrawn only for the moved one during a drag).
- Maths with no DOM or scene access lives in `src/model`, `src/presets`, `src/analysis/stats.ts`, `src/report/csv.ts`, and is unit-tested. Keep the shader and `src/model/photometry.ts` in step (an e2e test checks they agree).
- Glass: `Surface.through` is the share of light and view that goes straight on. Such meshes (`panes` in `src/analysis/shadowmaps.ts`) stay out of the shadow maps; a second array holds the first pane each ray meets, and only that one counts. Figures from the makers are in `src/library/data/materials.ts`. Frosted glass (`isFrosted`) blurs what is behind it (`src/scene/frost.ts` draws that first, the shader reads it) and gives a rear projection a hot spot (`shineOf`), both from its half-gain angle. The reports' glass page is always one page: `src/report/glass.ts` picks its pictures and their angles.
- Model parts: a click with **Model parts** chosen picks one part (`togglePart` in `src/scene/interact.ts`); one inside a joined model becomes a surface of its own (`part`), and the joined one leaves it out (`without`).
- Imported models are stored once in `project.assets` as their own bytes (a `Blob`; pictures stay base64 text); surfaces point at them, optionally at one part. Never put a model through `JSON.stringify`, or read its bytes when the parts are enough.
- Elements keep world coordinates. Anchors / groups (`project.nodes`), effectors and component instances are resolved by `resolveScene()` in `src/model/scene.ts`: the view, stats, lens views, report and CSV all read it, never `project.projectors` directly (use `activeProjectors()`). Moving a node goes through `moveNode()`, which carries its members.
- Interface size (Settings): write lengths in `style.css` in px as drawn at Tight; the build turns them into rem (`tools/css-rem.ts`), so one font size on `<html>` scales them all. Sizes set in code go through `rem()` or `uiScale` (`src/core/view-prefs.ts`); places from the mouse stay px. Window widths go in `@container page`, never `@media`.
- Window style (Settings › Look): Classic is `TopBar`, `ActionBar`, `ViewBar`; Modern is `src/ui/Modern.tsx` + `modern.css`, loaded when chosen, in place of those three (Mac or Windows look by `navigator.platform`). Only in the desktop app: the web and the iPad are always Classic, without the choice, even when the account's settings say Modern. The panels are the same components, dressed by CSS under `.modern`. A new command goes in `RUN` and in both: a button in Classic, a line of a menu in Modern.
- Shortcuts: a button with a key has a line in `src/core/keys.ts` (name, built-in key, the check of a new one) and what it does in `src/ui/run-keys.ts`. Never write a key in a tooltip or menu: use `key: '@id'` in `help-text.ts` or `hintOf(id)`, since people change them in Settings.
- Settings (`defaults` in `src/store/defaults.ts`, shortcuts included) go with the Google account of the access lock: `src/access/my-settings.ts`, merged setting by setting in `carry.ts`, one text in `users/<uid>/keys` of the database (at most 8000 characters). A new field of `Defaults` is carried by itself; what belongs to one device (Claude connector, shared folder IDs) stays out of it.
- The report is worked on beside the stage (`reportOpen` in `app-parts.ts`, not `overlay`): `src/ui/ReportStrip.tsx` is the page strip under the 3D view, `ReportPanel.tsx` takes the inspector's place, `report-state.ts` is what both share. The stage stays in use, so nothing in them may assume the project stands still. The Technical pages and the parts a person can untick are `TECH_PAGES` in `src/report/design.ts`; a new one goes there. The page pictures are the real report, made in a hidden frame while the mouse is off the stage. What the person changed on a standard Presentation page is in `report.pages[].edit`; what each page offers is `PAGE_PARTS` in `src/report/pages.ts`.
- The contents of each report are written once (`src/report/report.ts`, `presentation.ts`); the two styles (Drawing sheet, Classic) and light / dark are only CSS and the page wrapper (`src/report/look.ts`). Colours come from the variables in `themeCss` (`src/report/layout.ts`), never fixed. Pictures go on `gridPages` / `gridHtml`, shot in the shape of their cell with `whole()`, never `object-fit: cover`. `layOut()` runs in the opened report: it moves what is too long to a next page and shrinks what still does not fit, so nothing runs outside; check a new page with many projectors (`e2e/report-layouts.spec.ts`).
- PowerPoint of the Presentation: `src/report/slides.ts` reads the laid-out pages (set in Arial) into slides and `src/report/pptx.ts` writes the file, so a page is still written once, in `presentation.ts`. A new page needs nothing more, but look at its slide (`e2e/report-pptx.spec.ts`).
- Report pages run only their own scripts: `GUARD` (a Content-Security-Policy) and `PRINT` in `src/report/report.ts`. No `onclick=` in report HTML; a project file can come from anyone.
- Leaving the page: `startAutosave` writes the last edit in one transaction on `pagehide`, and in localStorage (`pjx:left`) for when the database gets no turn (`recoverLeft` puts it back at the next start); on the desktop `src/ui/close-window.ts` is the only close handler (Tauri closes as soon as any handler lets it).
- Share preview (`.pjxV.html`): `src/share/` packs the visible scene, `src/viewer/` is the client's look-only page, built second (`vite.viewer.config.ts`) into `dist/client-page.json`. The viewer never imports `src/actions.ts`; new project fields that a client must not see are left out in `src/share/client-project.ts`.
- Snapshot links: which version a link shows is `Share.shows` and `kept` (`src/share/versions.ts`, `changeLink` in `src/drive/link.ts`); the file behind the link stays the same and only its content changes, and `public/view.html` looks every 10 s if it did. Snapshots by hand (Versions) are in `src/store/snapshots.ts`: in the shared folder, or in the browser. `borrow()` in `src/share/on-stage.ts` puts one on stage for its preview; whatever saves or sends by itself must check `held()`.
- Shared folder (`src/drive/`, loaded only when set up in Settings): projects as files in one Google Drive folder, share links in its `Client links`, the live cursor through a free Firebase database (`src/drive/live.ts` sends, `src/viewer/live.ts` listens, `src/share/live.ts` is the format). While someone else has a shared project open it can only be looked at: `store.guard` refuses every edit except a change of look (`src/store/look.ts`), and the editor's stage and cursor come in live (`src/drive/follow.ts`, `stage.ts`). The Home button saves, releases and closes the project (`goHome` in `StartScreen.tsx`). IDs and keys come from Settings, **never in the repo**. Save puts the project (without its models, which autosave keeps) in a waiting list on the device, and the upload follows by itself (`queue`, `goUp` and `sent` in `drive.ts`). Only free services. Design: `docs/superpowers/specs/2026-12-24-google-drive-design.md`; tests play Google with `e2e/fake-drive.ts`.
- Access codes (`src/access/`, `src/ui/AccessLock.tsx`, `AccessSettings.tsx`): a build with the GitHub secret `PJX_ACCESS` opens only after Google sign-in and a code; without it, for everyone. The codes live in the Firebase database and its rules decide (`tools/firebase/rules.json`, the same text as in guide chapter 35; check a change with `tools/firebase/check-rules.mjs`).
- Open source licenses: after changing `package.json` or `Cargo.toml` run `node tools/licenses/build.mjs` (needs cargo); it writes `public/licenses.json` for Settings and the share previews, and `tests/licenses.test.ts` fails when it is out of date. Nothing under GPL / AGPL goes in the app.
- Design options: `project.surfaces`, `.projectors`, `.nodes`… are the active option's own; the others wait in `layers[].stage`. Read or switch another one only through `src/model/options.ts` (`inOption`, `switchOption`, `everyStage`).
- Zones (projects inside the project): the project's own fields are the open zone's; the others wait in `zones[].data`. Read or switch another one only through `inZone` (`src/model/options.ts`) and `src/model/zones.ts`. Option ids are unique over all zones, so `inOption` and `everyOption` reach every zone. A new per-scene field of `Project` goes in `OF_ZONE`. Reports and share previews put each one on stage with `src/share/on-stage.ts`.
- Project map (Map, top right): `src/ui/ZoneMap.tsx`, its rows and counts in `src/model/zone-map.ts`, the outlines from above in `src/scene/footprint.ts`.
- Project file: plain JSON, or with models a package (one line, the JSON, the models' bytes). Write it with `projectBlob`, read it with `readProject` (`src/model/file.ts`), never through one text. `schemaVersion` 3, or 4 once it has zones. Bump it on a breaking change and add a migration in `src/model/file.ts`; older files must keep opening.

## Help and the user guide

- Every control has a tooltip and an Info panel text (bottom right) from `src/ui/help-text.ts`, found by the control's `data-help` id or its name (aria-label, field label, text, or `Group › Name`). A new button or field needs an entry; `e2e/help.spec.ts` fails on a visible control without one.
- The user guide is Markdown in `public/guide/` (order in `index.json`), shown by `src/ui/Guide.tsx` (F1). One `##` per feature: **What it is for**, **How to use it**, a picture. When a feature changes, update its part, its line in `02-all-features.md` and its picture (`node tools/guide/shots.mjs 04 18` retakes chapters 04 and 18); `tests/guide.test.ts` checks links, pictures and that list.
- The app opens on Home (`src/ui/StartScreen.tsx`); the last project loads behind it.

## Sprinkles

`public/sprinkles/<name>/index.js` exports `{ id, name, setup(app) }`, listed in `public/sprinkles/index.js` (the example in `public/sprinkles/example/` is off by default). `app` gives `state` (get, subscribe, select, activeProjectors), `commands.run(label, fn)` for undoable edits, `three`, `scene`, `viewport.probe()`, `library`, `ui.addPanel / toast`, `analysis.register` (hover readout lines), `report.addSection` and `help.register` (tooltip + Info panel text). Data lives under `project.sprinkles[id]`. A sprinkle that throws is skipped with a message. Core code never imports from sprinkles.

## Checks before handing work back

- `npm test`, `npm run build`, `npm run e2e` (WebKit needs a local Playwright WebKit install). GitHub runs the unit tests, the Chromium e2e tests and `cargo test` on every pull request.
- Walk the changed screens in a browser and look at screenshots.
- Tick the matching lines of `docs/checklists/phase-1.md`.
