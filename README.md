# PJX Sim

A browser app for planning projection mapping: put projectors around a 3D scene and see coverage, blends, shadows, pixel size, brightness and sharpness before going on site. Brightness figures are planning estimates, not site measurements.

## Use it

- **On a Mac, from the zip:** unzip, double-click `Start PJX Sim.command` (see `HOW-TO-RUN-ON-MAC.txt`).
- **On Windows, from the zip:** unzip, double-click `Start PJX Sim.bat` (see `HOW-TO-RUN-ON-WINDOWS.txt`). Nothing to install: it uses PowerShell.
- **Desktop app (Mac / Windows):** install the `.dmg` (Mac) or `.exe` / `.msi` (Windows) from the draft release **desktop-latest** on the GitHub Releases page (rebuilt on every push). The builds are not code-signed yet: on a Mac, right-click the app → Open the first time (or run `xattr -cr "/Applications/PJX Sim.app"`); on Windows, choose More info → Run anyway.
- **Slow view?** Settings → Graphics shows which GPU draws the view. Try Fast view, or Renderer → WebGPU (beta) and Restart the 3D view. While you move, the view redraws at most ~30 times a second.
- **From source:** `npm ci`, then `npm run dev` and open the address it prints.

## Keys

| Key | Does |
| --- | --- |
| T / R / P | move handles / rotate handles / move the anchor point |
| W A S D (Shift faster) | fly the camera; middle mouse pans, wheel zooms |
| G | grid on / off |
| B | all projector beams on / off (a selected projector always shows its beam) |
| H | switch the selection on / off |
| ⌘C ⌘X ⌘V ⌘D | copy, cut, paste, duplicate |
| ⌘G / ⇧⌘G | group / ungroup |
| F, Delete, ⌘Z / ⇧⌘Z, M, Q | frame, delete, undo / redo, measure, select-only |

Clicking selects; things move only with the handles. Number fields apply as you type, and you can drag a field's label sideways to scrub it.

## Develop

| Command | What it does |
| --- | --- |
| `npm run dev` | dev server with hot reload |
| `npm test` | unit tests (Vitest): maths, file format, undo, library, importers, placement, stats, CSV |
| `npm run e2e` | browser tests (Playwright, Chromium and WebKit) against the production build |
| `npm run build` | type-check and build the static app into `dist/` |
| `npm run desktop` | the desktop app (Tauri) with hot reload; needs Rust (rustup.rs) |
| `npm run desktop:build` | desktop installers for this computer into `src-tauri/target/release/bundle/` |

`dist/` runs from any static web server and works offline. Add your own features as sprinkles in `public/sprinkles/` (plain JS, no build): copy `example/`, list it in `index.js`. `types.d.ts` gives autocomplete for the `app` object.

The web version is at https://vx-edgar.github.io/PJXSim/, updated with each release (`.github/workflows/web.yml`).

## Where things are

- `src-tauri` the desktop shell (Tauri 2, Rust): one window running `dist/`, native save dialog, report opened in the default browser. Inside the desktop app, `isDesktop` in `src/actions.ts` is true. Sprinkles are built into the desktop app, so a new sprinkle needs a new desktop build.

- `src/scene/scale-reference.ts` person / 1 m cube / car beside the model to check import units (view helpers, never saved)
- `src/model` pure maths and data: projector frustum, photometry, project file (schema 2, opens schema 1 files), `scene.ts` (anchors, groups, effectors, components / instances, anchor points: everything resolves through `resolveScene`), clipboard
- `src/store` undo / redo store and autosave to IndexedDB (recent projects, 20 earlier versions each)
- `src/library` projector models: Panasonic first, then other brands, plus your own (CSV or by hand)
- `src/importers` OBJ, GLB / glTF, DAE, FBX and SketchUp (via `openskp`)
- `src/scene` 3D view, scene sync, mouse and keys
- `src/analysis` the analysis shader, shadow maps, surface stats
- `src/ui` the Preact panels; `src/report` multi-page report (saved views, photometric pages, schedules) and full-parameter CSV; `src/sprinkles` sprinkle host
- `docs/checklists/phase-1.md` the checks to tick before calling phase 1 done

Plan and design: `docs/superpowers/`.
