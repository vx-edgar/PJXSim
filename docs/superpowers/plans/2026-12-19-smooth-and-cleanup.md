# Smooth and clean-up (review items 1–10) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make PJX Sim fit and feel smooth on a 1366 px laptop, start faster, stay fluid with 16+ projectors, and leave one clean `main` branch with no demo panel or leftover secret files.

**Architecture:** Branch work first (Task 1), so every later task builds on one source. Layout tasks change only `src/ui/*` and `src/ui/style.css`; checks are Playwright e2e specs at fixed window sizes. Performance tasks change `src/analysis/shadowmaps.ts`, `src/scene/interact.ts` and the Vite build split, measured with a repeatable e2e timing spec.

**Tech Stack:** TypeScript, Vite 8, three.js 0.187, Preact + signals, Vitest, Playwright.

**Spec:** Review checklist rows 1–10: Sheet https://claude.ai/artifact/VsyuhWM35eJuGP8QEVPyPX, copy `docs/checklists/app-review.md`. Screenshots: `/mnt/project-files/docs/app-review/1-wide-1600.png`, `2-laptop-1366.png`.

## Global Constraints

- Follow `CLAUDE.md`: every edit through `store.commit`; Z up only at the UI edge; every visible control keeps a `help-text.ts` entry (`e2e/help.spec.ts`).
- No new dependency. UI stays neutral greys.
- Laptop target: 1366 × 768 window (browser chrome excluded: test at viewport 1366 × 700). Wide target: 1600 × 900.
- Nothing removed that a person uses: the Library keeps its Surfaces tab, search and filters; the sprinkle API stays.
- Each task ends with `npm test`, `npm run build`, and the e2e specs it touches green.

## Review Focus

- A project saved before the change (library open/floating, `pjx:libOpen` in localStorage) opens with the Library in its new place, no error.
- Window narrower than 1366 (e.g. 1280 or a split screen at 1100): toolbar groups collapse to icons, nothing overlaps or is unreachable.
- Tooltip near the right or bottom edge of the window still shows fully and never sits on its own button.
- Dragging a projector while the Brightness or Pixel size heatmap is on (not only Coverage) stays light, and the final picture after release equals the picture before the change.
- First import of an SKP or a PDF after the lazy-load change still works offline in the desktop (Tauri) build, where chunks load from the app bundle.

---

### Task 1: One branch: merge everything into main (row 10) and purge seal files (row 9)

Facts found on 2026-12-19: `claude/code-check-fixes` (PR 10) holds all branches except `claude/project-thread-cbr36z` (PR 8 merge, 4 commits: mouse pan/orbit swap, group selection, measurement ends follow surfaces). A test merge of the two is clean. `seal.cjs` and `pk.json` were removed on PR 10 but still sit in 9 other branch tips and in history.

**Files:** none in `src`; git only. Modify: `CLAUDE.md` (one line: "work branches start from main").

- [ ] **Step 1:** On a new branch from `claude/code-check-fixes`, `git merge origin/claude/project-thread-cbr36z`. Expected: no conflicts.
- [ ] **Step 2:** Run `npm ci && npm test && npm run build && npm run e2e`. Expected: all pass. Fix only merge breakage.
- [ ] **Step 3:** `git ls-files | grep -iE 'seal|pk\.json|sodium'`. Expected: empty.
- [ ] **Step 4:** Open one PR into `main` (title "Merge all work into main"). Edgar merges it.
- [ ] **Step 5 (needs Edgar's go: deletes branches):** after the merge, delete the 11 old `claude/*` branches on GitHub. Old PRs 1–10 close as merged/superseded.
- [ ] **Step 6 (needs Edgar's go, optional):** if any secret was ever sealed with `pk.json`, the history still has it: rotate that secret. Rewriting public history is not planned (forks and clones keep it anyway).
- [ ] **Step 7:** Update the preview artifact and memory to say `main` is the one source.

### Task 2: Remove the Example sprinkle from the default load (row 8)

**Files:**
- Modify: `public/sprinkles/index.js` (drop `'./example/index.js'` from the list; keep the folder as a documented sample)
- Modify: `public/guide/` sprinkles chapter, `CLAUDE.md` Sprinkles section (say how to turn the example on)
- Test: `e2e/smoke.spec.ts`

- [ ] **Step 1: Write the failing test** `test('no example sprinkle panel by default')`: open the app, select a projector, `expect(page.getByText('Example sprinkle')).toHaveCount(0)`.
- [ ] **Step 2:** `npx playwright test e2e/smoke.spec.ts -g "example sprinkle" --trace off`. Expected: FAIL.
- [ ] **Step 3:** Remove the line. Any existing test that relied on the example (search `Example sprinkle` and `Nearest projector` in `e2e/`) loads it explicitly through a test-only helper `loadSprinkle(page, '/sprinkles/example/index.js')` in `e2e/helpers.ts`.
- [ ] **Step 4:** Run the spec and the whole `e2e/` sprinkle tests. Expected: PASS.
- [ ] **Step 5:** Commit "Example sprinkle no longer loads by default".

### Task 3: Compact toolbar at 1366 px (row 1)

**Files:**
- Modify: `src/ui/TopBar.tsx` (`ActionBar`), `src/ui/style.css` (`.actionbar`, `.act-group`, `.act-name`)
- Test: Create `e2e/layout.spec.ts`

**Interfaces:** Produces CSS custom property `--compact` behaviour via a container query on `.actionbar`; no JS API.

- [ ] **Step 1: Write the failing tests** in `e2e/layout.spec.ts`, viewport 1366 × 700:
  - `toolbar fits`: for every `.act-group`, `box.x + box.width <= 1366`, and `.actionbar` has `scrollWidth <= clientWidth`.
  - `view is the biggest part`: `.viewport` area ≥ 55 % of the window area.
- [ ] **Step 2:** Run. Expected: FAIL (Organise group past the edge, viewport smaller).
- [ ] **Step 3:** Implement: below 1500 px wide, `.act-name` group labels hide and buttons show icon only (label kept as `aria-label` + tooltip); `.act` height 26 px, padding 0 6px. Use `@container` on `.actionbar` (`container-type: inline-size`), no JS resize listener.
- [ ] **Step 4:** Run `e2e/layout.spec.ts` and `e2e/help.spec.ts`. Expected: PASS.
- [ ] **Step 5:** Screenshot at 1366 and 1600 (deviceScaleFactor 2) to `/mnt/project-files/docs/app-review/after/`. Commit "Compact toolbar on laptop screens".

### Task 4: View controls in one row (row 2)

**Files:**
- Modify: `src/ui/ViewBar.tsx`, `src/ui/App.tsx` (where the view bar, analysis bar and bottom bar mount), `src/ui/style.css`
- Test: `e2e/layout.spec.ts`

- [ ] **Step 1: Failing test** `one row of view controls`: at 1366 × 700, all of `[aria-label=View]`, `[aria-label=Analysis]`, the grid, beams and saved-views buttons share one `.viewbar` whose height ≤ 36 px; the 3D view is ≥ 80 px taller than before (record the old height in the test as a constant measured on the current build).
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Merge the rows into one `.viewbar` flex row: View segment, Analysis segment, then toggles; overflow moves into a "More" `Menu` (existing `src/ui/Menu.tsx`) instead of wrapping.
- [ ] **Step 4:** Run layout, help, navigation and analysis specs. Expected: PASS.
- [ ] **Step 5:** Commit "View controls in one row".

### Task 5: Library as a left-panel tab (row 3)

**Files:**
- Modify: `src/ui/Library.tsx` (export `LibraryPanel` without the floating frame; drop drag/resize/collapse code of `FloatingLibrary`), `src/ui/Outliner.tsx` (tab strip: Scene · Layers · Library), `src/ui/App.tsx` (remove `<FloatingLibrary />` from `.viewport-wrap`), `src/ui/TopBar.tsx` (the Add › Library button now selects the Library tab), `src/ui/help-text.ts`, `public/guide/` library chapter
- Test: `e2e/layout.spec.ts`, existing library tests in `e2e/journey.spec.ts`

**Interfaces:** Produces `leftTab: Signal<'scene' | 'layers' | 'library'>` in `src/ui/app-parts.ts`, persisted in localStorage key `pjx:leftTab`; old key `pjx:libOpen` is ignored and removed on boot.

- [ ] **Step 1: Failing tests:** `library does not cover the view` (open Library, no element of the Library intersects `.viewport` box); `beam labels visible` (select a projector, the W/H label elements are not under any panel: `document.elementFromPoint` at their centre returns the label).
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement the tab; dragging a model from the Library tab onto the 3D view still adds it (keep the existing drag data type).
- [ ] **Step 4:** Run layout, journey, help specs. Expected: PASS.
- [ ] **Step 5:** Commit "Library lives as a tab in the left panel".

### Task 6: One type scale (row 4) and tooltip placement (row 5)

**Files:**
- Modify: `src/ui/style.css` (add `--fs-s: 11px; --fs-m: 12.5px; --fs-l: 14px;` in `:root` and replace every literal `font-size` in toolbar, panels and inspector with one of them; headings in Guide/Home/report dialog keep their sizes), `src/ui/help.ts` (`installHelp` tooltip position)
- Test: `e2e/layout.spec.ts`

**Interfaces:** Produces `placeTip(target: DOMRect, tip: {w: number; h: number}, win: {w: number; h: number}): {x: number; y: number}` exported from `src/ui/help.ts`.

- [ ] **Step 1: Failing unit test** `tests/help-tip.test.ts`:
  - `placeTip({x:100,y:100,width:30,height:28},{w:120,h:40},{w:1366,h:700})` → tip below, `y >= 128 + 4`, never overlapping the target rect.
  - target at the bottom edge (`y: 680`) → tip above (`y + 40 <= 680 - 4`).
  - target at the right edge (`x: 1350`) → `x + 120 <= 1366`.
- [ ] **Step 2: Failing e2e** `same text size`: computed `font-size` of `.act`, `.inspector label`, `.inspector input`, `.outliner .row` are all in `{11px, 12.5px}`.
- [ ] **Step 3:** Run both. Expected: FAIL.
- [ ] **Step 4:** Implement `placeTip` (below, else above, clamped to the window, 4 px gap) and the type scale.
- [ ] **Step 5:** Run unit + layout + help specs. Expected: PASS.
- [ ] **Step 6:** Commit "One text size scale; tooltips never cover their button".

### Task 7: Smooth drag with 16+ projectors (row 6)

The review measured 0.6 ms of JS per drag frame; the cost is shadow-map redraws and the analysis shader. Already: only the moved projector's shadow layer is redrawn during a drag (`src/analysis/shadowmaps.ts`).

**Files:**
- Modify: `src/analysis/shadowmaps.ts` (drag resolution), `src/scene/interact.ts` (drag start/end hooks), `src/analysis/shader.ts` (uniform `uDragging`)
- Create: `e2e/perf.spec.ts`

**Interfaces:**
- Produces `setDragQuality(on: boolean): void` in `src/analysis/shadowmaps.ts`: on = the moved projector's shadow layer renders at 1/4 of its resolution (512 instead of 2048 if that is the current size; read the constant there) and the shader skips the soft-shadow taps; off = one full redraw.
- `interact.ts` calls `setDragQuality(true)` on gizmo/handle drag start and `false` on release.

- [ ] **Step 1: Write the timing spec** `e2e/perf.spec.ts`: load fixture `e2e/fixtures/sixteen-projectors.pjx.json` (create it: 16 projectors on a 20 m building model from existing fixtures), drag one projector 60 frames via mouse moves, read `performance.now()` deltas from a `requestAnimationFrame` probe. Record median frame time and log it; assert the final rendered image after release equals a screenshot taken with the change switched off (`toHaveScreenshot` with `maxDiffPixelRatio: 0.002`).
- [ ] **Step 2:** Run before the change; save the median in the spec as `BASELINE_MS` comment. (Container has a software GPU: the number only compares before/after here.)
- [ ] **Step 3:** Implement `setDragQuality`.
- [ ] **Step 4:** Run. Expected: median frame time ≤ 0.6 × baseline; screenshot equal after release.
- [ ] **Step 5:** Commit "Lighter shadows while dragging, full detail on release".
- [ ] **Step 6:** Ask Edgar to drag a projector in a 16-projector project on his Mac and say if it is smooth (the only real-GPU check).

### Task 8: Faster start (row 7)

`pdfjs-dist` and `openskp` are already dynamic imports. The 2 MB main chunk needs measuring first.

**Files:**
- Modify: `vite.config.ts` (`build.rollupOptions.output.manualChunks` only if the measurement needs it), `src/scene/projector-mesh.ts` (`three-bvh-csg` loaded on first real-body mesh), `src/ui/App.tsx` (lazy `ReportDialog`, `Guide`, `HardwareEditor`, `Wizard` via `import()` on first open)
- Test: Create `tests/bundle-size.test.ts` (reads `dist/assets/*.js` after build)

- [ ] **Step 1:** `npx vite build --mode production` then list chunk sizes; write the top 5 modules in the main chunk into the PR text (use `rollup-plugin-visualizer`? no: no new dependency; use `build.reportCompressedSize` and `--debug` module list).
- [ ] **Step 2: Failing test** `main chunk under 1.2 MB` (uncompressed) in `tests/bundle-size.test.ts`, skipped when `dist/` is absent.
- [ ] **Step 3:** Move the measured big modules behind `import()`.
- [ ] **Step 4:** `npm run build && npm test`. Expected: PASS. Then `npm run e2e` (report, guide, hardware editor, import specs) PASS.
- [ ] **Step 5:** Build the desktop app (`npm run desktop:build` in CI) and open an SKP and a PDF offline. Expected: both import.
- [ ] **Step 6:** Commit "Load the report, guide, editors and CSG only when first used".

### Task 9: Tick and show

- [ ] Tick rows 1–10 in the Sheet and `docs/checklists/app-review.md` once each passes on screen.
- [ ] Republish the HTML preview artifact (memory `html-preview.md`).
- [ ] Post before/after screenshots at 1366 and 1600 to Edgar.
