# Truss and scaffold structures (design, 2026-12-20)

## Why
Edgar plans where projectors physically sit. Today a projector floats at any height. Rental venues build mounts from
30 cm square truss and Layher Allround scaffolding, so a plan should show those structures at real catalogue sizes,
cast their shadows into the beams, and carry the projectors that hang on them.

## Goals
- Five templates in the Library's Surfaces tab: **Truss line** (horizontal hang), **Truss circle** (round hang),
  **Truss tower**, **Goal post**, **Layher tower** (default 2 m class, with platform).
- Every size field accepts only manufacturers' standards (dropdown, or a typed value that snaps to the nearest standard).
- Changing a field redraws the structure in place (undoable like any edit).
- Tubes cast shadows in coverage and analysis, like any surface.
- The Inspector shows the piece list each structure is built from (e.g. "3.0 + 3.0 + 1.5 m").

## Non-goals (v1)
- No load, weight or ballast calculation, and no safety check. A rigger signs the structure off. (Any later weight
  figure is a planning estimate.)
- No free-form truss builder (corner by corner), no other profiles (triangle, 40 cm, 52 cm), no other scaffold brands.
- No parts list in the report or CSV yet (Inspector only).

## Anti-goals
- Accepting sizes no rental house stocks.
- Copying a maker's drawings or 3D files: geometry is our own, simplified, from published sizes.

## Standards (sources in /mnt/project-files/docs/truss-scaffold/research.md)
- Truss profile: 30 cm class square (Prolyte H30V / Global Truss F34 / Eurotruss FD34): 0.29 m outer, 48 mm chords.
- Straight pieces: 0.25, 0.29, 0.5, 0.71, 1.0, 1.5, 2.0, 2.5, 3.0, 4.0 m.
- Circles (Global Truss F34), outer diameter → parts: 2 m → 2×180°; 3 m → 4×90° or 8×45°; 4 m → 4×90°;
  5, 7, 8 m → 8×45°; 6 m → 8×45° or 12×30°; 10 m → 12×30°.
- Base plates: square 0.6, 0.8, 1.0 m; round Ø 0.71 m (to confirm per maker before shipping).
- Layher Allround: standards (uprights) 0.5 to 4.0 m, rosette every 0.5 m, tube 48.3 mm; ledgers / bay sizes
  0.73, 1.09, 1.40, 1.57, 2.07, 2.57, 3.07 m; decks 0.32 or 0.61 m wide; base jack 60 (0 to 0.41 m travel);
  guardrails at 0.5 and 1.0 m above a platform.

## Templates and fields (the person sees Z up; data stays Y up)
| Template | Fields |
|---|---|
| Truss line | Length (snaps to a sum of straight pieces), Hang height (bottom of truss above floor) |
| Truss circle | Diameter (typed text, snaps to 2/3/4/5/6/7/8/10 m), Parts (only where a size has two splits), Hang height |
| Truss tower | Height (sum of pieces), Base plate (Square / Round), Plate size (from the list for that shape) |
| Goal post | Span (length rule), Height (length rule), Base plate (Square / Round), Plate size; 2-way 90° corners on top |
| Layher tower | W and D (bay sizes), H (0.5 m steps), Platform levels (typed list, e.g. "2, 4": each on a 0.5 m step and at least 1.0 m below H for the guardrail), Deck width (0.32 / 0.61) |

Defaults: Truss line 6 m at 5 m; circle 6 m (8 parts) at 5 m; tower 4 m on 0.8 m square plate; goal post 8 m span,
4 m high, square 0.8 m; Layher tower 2.07 × 2.07 m, H 3.0 m, platform at 2.0 m, 0.61 m decks.

An invalid value is never stored: the field snaps and a short note says what it became ("7.3 m → 7.5 m (4 + 3 + 0.5)").

## Approaches
1. **New surface kinds with fields (picked).** One item per structure; geometry generated from its fields. Reuses
   move/rotate, undo, groups, save, layers, report views and shadows. Editing a size redraws it.
2. A template that places hundreds of separate tube surfaces in a group: can't be resized after placing, floods the scene list.
3. A sprinkle: keeps the core untouched but can't give proper fields, standard checks and help easily.
Edgar handed over the how; picked 1.

## How (decided)
- New `SurfaceKind`s: `truss-line`, `truss-circle`, `truss-tower`, `goal-post`, `scaffold-tower`. Numeric fields in
  `surface.params`; platform levels in a new optional `surface.levels?: number[]`. Additive, so no schema bump.
- Standard tables, snapping and piece lists: `src/model/structures.ts` (no three.js, unit-tested).
- Geometry from those: `src/scene/structures.ts`, called from `buildSurfaceGeometry` (`src/scene/primitives.ts`).
- Projectors hang on a structure with the existing groups / anchors (`project.nodes`).
- Anchor point: every structure has the usual custom anchor point (`surface.pivot`, P tool), so it moves and turns about any point Edgar sets. Default anchor: floor centre for towers, goal posts and Layher towers; centre of the truss for line and circle.
- Effectors (line, circle, mirror) copy structures like any surface (`resolveScene()` already copies surfaces), so a row of towers or a ring of truss with its projectors is one effector. Each copy keeps the source's fields; mirrored copies stay valid (structures are symmetric).
- Help text for every new field (`src/ui/help-text.ts`) and a user-guide chapter with a picture.

## Builder's calls (Claude's, for Edgar to check)
- Structures are drawn plain grey (no heatmap) and left out of the per-surface stats, so they don't count as lit area.
- Truss drawn as 4 chords plus zig-zag diagonals; Layher as uprights, ledgers at the base, each platform and every
  2 m, one diagonal per bay face, decks and guardrails. Simplified, not maker-exact.
- Length snapping: nearest length buildable from the straight pieces, fewest pieces first.
