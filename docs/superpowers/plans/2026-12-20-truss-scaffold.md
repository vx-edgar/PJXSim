# Truss and Scaffold Structures Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Five structure templates (truss line, truss circle, truss tower, goal post, Layher tower) as surface kinds whose fields accept only catalogue standards.

**Architecture:** New `SurfaceKind`s. Standards, snapping and piece lists are pure maths in `src/model/structures.ts`; one merged low-poly mesh per structure from `src/scene/structures.ts`, called by `buildSurfaceGeometry`. Everything else (move, anchor, undo, effectors, groups, save, shadows) is the existing surface path.

**Tech Stack:** TypeScript, three.js (`BufferGeometryUtils.mergeGeometries`), Preact, vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-20-truss-scaffold-design.md`

## Global Constraints
- Person sees Z up; data Y up (convert with `src/core/axes.ts`). Metres in data.
- Only standards are stored: every field snaps before `store.commit`.
- Every new control has a `src/ui/help-text.ts` entry (`e2e/help.spec.ts`).
- No weights or load figures. No schema bump (additive fields).
- Lite: one mesh per structure, tubes 6-sided, no per-tube objects. Edgar (2026-12-20): "make sure that it is lite".

## Review Focus
- Typed nonsense ("abc", "", "-3") in Diameter / Platform levels: keeps the previous value, no NaN stored. Test in Task 1.
- Platform level above H − 1.0 or below 0.5: dropped with a note, tower stays valid. Test in Task 1.
- Very long line (e.g. 60 m) or tall Layher tower (20 m): piece list correct, geometry builds under 100 ms. Tests in Tasks 1 and 2.
- Scale fields would break standards: structures hide Scale / Keep proportions. Check in Task 3 e2e.
- Mirror effector copy of a structure renders (flip) without inside-out faces: Task 3 e2e screenshot.

---

### Task 1: Standards, snapping, piece lists
**Files:** Create `src/model/structures.ts`; Test `tests/structures.test.ts`; Modify `src/model/types.ts` (SurfaceKind + `levels?: number[]`), `src/model/project.ts` (DEFAULT_PARAMS, LABEL).

**Interfaces (produces):**
- `STRUCTURE_KINDS = ['truss-line','truss-circle','truss-tower','goal-post','scaffold-tower'] as const`; `isStructure(kind: SurfaceKind): boolean`
- `TRUSS = { size: 0.29, chord: 0.048 }`; `TRUSS_PIECES = [4, 3, 2.5, 2, 1.5, 1, 0.5, 0.25]` (0.29/0.71 left out: lengths snap to 0.25 m)
- `CIRCLES: Record<number, number[]> = {2:[2],3:[4,8],4:[4],5:[8],6:[8,12],7:[8],8:[8],10:[12]}`
- `PLATES = { square: [0.6, 0.8, 1.0], round: [0.71] }` (params.plate 0 = square, 1 = round)
- `LAYHER = { bays: [0.73,1.09,1.4,1.57,2.07,2.57,3.07], decks: [0.32,0.61], tube: 0.0483, rosette: 0.5, standards: [4,3,2.5,2,1.5,1,0.5] }`
- `trussPieces(len: number): number[]` fewest pieces, longest first (DP on 0.25 grid); `snapLength(v: number, min = 0.5): number`
- `snapDiameter(text: string, prev: number): number`; `circleParts(d: number, wanted?: number): number`
- `snapToList(v: number, list: number[]): number`; `snapHeight(v: number): number` (0.5 steps, min 1.0)
- `parseLevels(text: string, height: number): { levels: number[]; dropped: number[] }` (each to 0.5 step, keep 0.5 ≤ l ≤ H − 1.0, sorted, unique)
- `ledgerLevels(h: number, levels: number[]): number[]` rings at 0.5, every 2.0, each platform, platform +0.5 and +1.0 (≤ h)
- `pieceList(s: Surface): { name: string; count: number }[]`
- `snapNote(before: number, after: number, pieces?: number[]): string | null` e.g. `"7.3 m → 7.25 m (4 + 3 + 0.25)"`
- DEFAULT_PARAMS: line `{length:6}` (position y 5 set by the add action), circle `{diameter:6, parts:8}`, tower `{height:4, plate:0, plateSize:0.8}`, goal post `{span:8, height:4, plate:0, plateSize:0.8}`, scaffold `{width:2.07, depth:2.07, height:3, deck:0.61}` + `levels:[2]`.

- [ ] Step 1: tests: `trussPieces(7.5) == [4,3,0.5]`; `trussPieces(60).reduce(sum) == 60`; `snapLength(7.3) == 7.25`; `snapLength(0.1) == 0.5`; `snapDiameter('5,6', 6) == 6`... (nearest of 2..10: `'9' → 8 or 10` = 10 by tie-up, `'abc' → prev`, `'' → prev`, `'-3' → prev`); `circleParts(6, 12) == 12`, `circleParts(5, 12) == 8`; `snapToList(2.2, LAYHER.bays) == 2.07`; `snapHeight(3.3) == 3.5`; `parseLevels('2, 4, 9, x', 6) == { levels:[2,4], dropped:[9] }`; `ledgerLevels(3,[2]) == [0.5,2,2.5,3]`; `pieceList` of default scaffold contains `{name:'Layher standard 3.0 m', count:4}` and `{name:'Base jack', count:4}`; circle 10 m → `{name:'Circle part 30° (Ø 10 m)', count:12}`.
- [ ] Step 2: `npx vitest run tests/structures.test.ts` → FAIL (module missing).
- [ ] Step 3: implement.
- [ ] Step 4: same command → PASS; `npx tsc --noEmit` clean.
- [ ] Step 5: commit "Structures: standard sizes, snapping and piece lists".

### Task 2: Geometry (lite)
**Files:** Create `src/scene/structures.ts`; Modify `src/scene/primitives.ts` (`default` → structure kinds call `buildStructure(s)`); Test `tests/structures-geometry.test.ts`.

**Interfaces:** consumes Task 1. Produces `buildStructure(s: Surface): THREE.BufferGeometry` (one merged, indexed geometry with normals).
Frames (data, Y up): line along X, bottom chords at y = 0, centred on x; circle centred on origin, bottom at y = 0, ring centre-line radius d/2 − 0.145; tower / goal post / Layher stand on y = 0, centred. Truss = 4 chords + one zig-zag diagonal per face per 0.29 m (r 0.009); chords r 0.024; tubes `CylinderGeometry(r, r, len, 6, 1, true)`. Circle: 8 chord steps per 45°. Goal post: two towers outside the span, 0.29 m corner boxes on top, beam between. Plates 0.01 m thick (box or 24-sided disc). Layher: 4 standards (r 0.024), ledgers at `ledgerLevels`, one diagonal per face per 2 m bay, decks (0.04 m box per deck, count floor(D / deck)), base jacks.
- [ ] Step 1: tests: default of each kind has > 0 triangles, bounding box: line 6 × 0.29 × 0.29; circle 6 m width ≈ 6.0; scaffold W/D ≈ 2.07 + 0.048, height ≈ 3 + jack; a 20 m Layher tower and 60 m line each build in < 100 ms and < 200k triangles.
- [ ] Step 2: run → FAIL. Step 3: implement. Step 4: run → PASS.
- [ ] Step 5: commit "Structures: one low-poly mesh per structure".

### Task 3: In the app (library, add, inspector, look, stats, wireframe, help, guide)
**Files:** Modify `src/ui/Library.tsx` (new "Structures" section of 5 tiles), `src/ui/TopBar.tsx` (SURFACES list), `src/actions.ts` (`addSurface` sets line/circle position y 5 and centre pivot `[0, 0.145, 0]`), `src/ui/Inspector.tsx` (`StructureFields` replaces `GeometryFields` for structures: dropdowns from Task 1 lists, text fields for Length/Span/Upright/Diameter/H/Platform levels that snap via Task 1 and toast `snapNote`; "Hang height" = shown Z of position for line/circle; read-only piece list), `src/scene/sync.ts` (structure meshes use one shared grey `MeshStandardMaterial` instead of the analysis material, stay on SURFACE_LAYER so they block light and are pickable; key includes `levels`), `src/ui/StatsPanel.tsx` + report stats (skip `isStructure`), `src/core/view-prefs.ts` (`structureWire = signal(false)`) and `src/ui/ViewBar.tsx` ("Wireframe" toggle, key none, sets material.wireframe), `src/ui/help-text.ts` (every new field, tile and toggle), `public/guide/04-surfaces-and-models.md` (new "Structures" part + picture `public/guide/img/structures.jpg`), `public/guide/00-whats-new.md`, `e2e/structures.spec.ts`.
- [ ] Step 1: e2e: add each template from Library → one scene item each; set Diameter "9" → field shows 10 and parts 12; Layher levels "2, 9" → shows "2"; Scale fields absent; Wireframe toggle on; mirror effector of a Layher tower shows 2 towers; screenshot `docs/truss-scaffold/*.jpg`.
- [ ] Step 2: run → FAIL. Step 3: implement. Step 4: `npx playwright test e2e/structures.spec.ts e2e/help.spec.ts --project=chromium` → PASS.
- [ ] Step 5: perf check: 40 Layher towers via a line effector, frame time in the browser recorded in the PR.
- [ ] Step 6: commit "Structures in the app".

### Task 4: Hand back
- [ ] `npm test`, `npm run build`, chromium e2e; screenshots to `/mnt/project-files/docs/truss-scaffold/`; review PDF in `docs/app-review/structures/`; republish the HTML preview; open the PR.
