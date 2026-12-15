# PJX Sim phase 1: test checklist

Tick each line once it behaves as described. Brightness numbers are planning estimates.

## Start and import
- Open the app for the first time. Expect the start screen with "New from a preset", "Import a 3D model", "Open a project file" and "Empty project".
- Click New from a preset, pick Flat wall, keep "Place projectors for me", click Create project. Expect a wall with two Panasonic projectors lighting it.
- In the wizard, try Curved screen, Dome, Room and Building. Expect each shape, and a warning in amber when the lens can't fill it.
- Add → 3D model… and pick an OBJ file. Expect it in the scene list, standing on the floor.
- Do the same with a GLB (or glTF) file. Expect it imported; a model with several parts lists each part.
- Do the same with a DAE (COLLADA) file. Expect it imported in metres.
- Do the same with an FBX file. Expect it imported; if it is the wrong size, change "File units" in the inspector.
- Do the same with a SketchUp SKP file. Expect it imported in metres.
- Try a SketchUp file from a recent SketchUp version that fails. Expect a clear message telling you to export COLLADA (.dae) instead, and the project untouched.
- Drag a model file from Finder onto the window. Expect "Drop to import", then the model.
- Drag a .pjx.json project file onto the window. Expect it to open.

## Moving and editing
- Click an object in the 3D view. Expect it highlighted, listed as selected, and its fields in the inspector.
- Drag the object itself (not the arrows). Expect it to slide along the floor, snapping to 0.1 m.
- Hold Shift while dragging. Expect snapping to switch off while held.
- Press E, then drag a rotation ring. Expect it to turn in 15° steps.
- Press Delete (or Backspace). Expect the object gone.
- Press ⌘Z. Expect it back. Press ⌘⇧Z. Expect it gone again.
- Right-click an object. Expect a menu with Frame, Duplicate, Hide and Delete.
- Press ⌘D on a selection. Expect a copy next to it.
- Type a new width for a wall in the inspector. Expect the wall to resize; ⌘Z puts it back.
- Click a surface's eye icon in the scene list. Expect it hidden and left out of the stats.
- Press M and click two points on a surface. Expect a measurement in metres, snapping to corners nearby.

## Projectors and library
- Search the library for "RZ" and filter by Panasonic. Expect only matching Panasonic models.
- Click a model in the library. Expect a projector added in front of the view, with its first lens.
- Open "Lenses" under a model and click a lens. Expect a projector with that lens.
- Change a projector's lens in the inspector to one with a different zoom range. Expect the zoom kept inside the new lens, with an amber note if it had to change.
- Type a throw ratio outside the lens range. Expect it set to the nearest limit with an amber note.
- Move the zoom and shift sliders. Expect the beam to change live; one ⌘Z undoes the whole slide.
- Select a projector, hold Alt (⌥) and click a surface. Expect the projector to aim there.
- Read Throw distance and Image size in the inspector. Expect them to match the wall (for example, image width = distance ÷ throw ratio).
- In My projectors, click New, fill in a projector and a lens, Save. Expect it listed and usable.
- In My projectors, Import CSV with a spec sheet (brand, model, lumens, resolution, throw ratio). Expect the rows added and a note about any skipped lines.
- Export list, then Import list in another browser. Expect the same projectors.
- Add more than 8 projectors. Expect all of them to light and cast shadows (there is no limit).

## Views
- Click Top, Front and Side. Expect flat views that fit the scene.
- Choose Through lens → a projector. Expect the view from that lens, matching its beam.
- Add a seat (Add → Seat), then From seat → that seat. Expect the view from its eye height.
- Press F with something selected. Expect the view to frame it.

## Analysis
- Pick Coverage. Expect each projector's colour where it lands, stripes where two blend, dark red where something blocks the light.
- Put a box between a projector and the wall. Expect its shadow on the wall and "In shadow" above 0 % in Surface stats.
- Pick Overlap. Expect green for one projector, yellow for two, red for three or more.
- Pick Pixel size, switch mm and px/m in the legend and edit the range numbers. Expect the colours to follow.
- Pick Brightness and switch lux and nits. Expect the legend labelled "estimate" and the colours to follow.
- Add a seat and pick Sharpness. Expect green where pixels are too small to see from that seat.
- Hover a lit surface. Expect each projector's lux and pixel size at that point, and the total.
- Surface stats: select one surface. Expect lit, blend and shadow percentages and min / avg / max for that surface only.

## Design options (layers)
- Option menu → Duplicate this option. Expect a copy with the same projectors.
- Move a projector in the copy, then switch back to Option A. Expect A unchanged.
- Rename and delete an option. Expect the last option can't be deleted.

## Saving
- Make a change, refresh the page. Expect the project exactly as you left it.
- Project → New or recent…. Expect your project in Recent projects with a picture.
- Project → Earlier versions…, restore one. Expect the older state; ⌘Z returns to now.
- ⌘S. Expect a .pjx.json file downloaded. Open it with Project → Open file…. Expect the same project.
- Open a .pjx.json saved by the first PJX Sim build. Expect it to open, with its projectors in "Option A".

## Report and CSV
- Project → One-page report…. Expect a new tab with a picture, projector table and surface figures, and "Print or save as PDF" making one A4 landscape page.
- Project → Equipment list (CSV). Expect a spreadsheet of the current option's projectors and lenses.

## Sprinkles
- Look at the right column, then add or delete a projector. Expect an "Example sprinkle" panel with the projector count and total lumens, updating as you go.
- Type a note in it, click away, press ⌘Z. Expect the note undone.
- Hover a surface. Expect a "Nearest projector" line from the sprinkle.
- Open the report. Expect your note in it.
- Remove the example line from sprinkles/index.js and reload. Expect the panel gone, nothing else broken.

## On your Mac
- Open in Safari. Expect everything above to work, including file pickers and drag and drop.
- With 16 projectors and a big model, drag a projector. Expect smooth movement.
