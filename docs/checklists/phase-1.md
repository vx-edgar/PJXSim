# PJxSim phase 1: test checklist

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
- Drag a .pjx project file onto the window. Expect it to open.

## Moving and editing
- Click an object in the 3D view. Expect it highlighted, listed as selected, and its fields in the inspector.
- Drag the object itself (not the arrows). Expect it NOT to move: the view orbits instead.
- Drag an arrow of the handles. Expect the object to move along that axis, snapping to 0.1 m.
- Press R, then drag a rotation ring. Expect it to turn in 15° steps. Press T to go back to moving.
- Press Delete (or Backspace). Expect the object gone.
- Press ⌘Z. Expect it back. Press ⌘⇧Z. Expect it gone again.
- Right-click an object. Expect a menu with Frame, Duplicate, Hide and Delete.
- Press ⌘D on a selection. Expect a copy next to it.
- Type a new width for a wall in the inspector. Expect the wall to resize; ⌘Z puts it back.
- Click a surface's eye icon in the scene list. Expect it hidden and left out of the stats.
- Press M and click two points on a surface. Expect a measurement in metres, snapping to corners nearby.

## Projectors and library
- Search the library for "RZ" and filter by Panasonic. Expect only matching Panasonic models.
- Pick **Digital Projection** in the library and download it. Expect 23 projectors under their series, each with its real body and lenses and no logos.
- Click a model in the library. Expect a projector added in front of the view, with its first lens.
- Open "Lenses" under a model and click a lens. Expect a projector with that lens.
- Change a projector's lens in the inspector to one with a different zoom range. Expect the zoom kept inside the new lens, with an amber note if it had to change.
- Click Lens in the inspector. Expect the shortest throw first, a bar (or a dot, without zoom) for the range of each lens, and a dashed line at the throw ratio now.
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
- Choose Through lens → a projector. Expect the view from that lens, matching its beam, in a frame of the projector's own aspect ratio whatever the window's shape.
- Add a seat (Add → Seat), then From seat → that seat. Expect the view from its eye height.
- Press F with something selected. Expect the view to frame it.

## Analysis
- Pick Coverage. Expect the Aurora look where light lands, brighter where two blend, dark where something blocks the light.
- Put a box between a projector and the wall. Expect its shadow on the wall and "In shadow" above 0 % in Surface stats.
- Pick Overlap. Expect green for one projector, yellow for two, red for three or more.
- Pick Pixels, switch Size and Density in the legend and edit the range numbers. Expect the colours to follow.
- Pick Brightness and switch lux and nits. Expect the legend labelled "estimate" and the colours to follow.
- Add a seat and pick Pixels, then Acuity. Expect green where pixels are too small to see from that seat.
- Hover a lit surface. Expect each projector's lux and pixel size at that point, and the total.
- Surface stats: select one surface. Expect lit, blend and shadow percentages and min / avg / max for that surface only.

## Design options (layers)
- Option menu → Duplicate this option. Expect a copy that looks the same.
- In the copy, move an anchor, change an array's count and move a wall, then switch back to Option A. Expect nothing changed there.
- Pick a wall, Placement › Option, another option. Expect it gone here and there at the same place.
- Open a project saved by 1.3.0 with two options. Expect both to look as before.
- Move a projector in the copy, then switch back to Option A. Expect A unchanged.
- Rename and delete an option. Expect the last option can't be deleted.

## Saving
- Make a change, refresh the page. Expect the project exactly as you left it.
- Project → New or recent…. Expect your project in Recent projects with a picture.
- Home: press Duplicate on a project. Expect a “… copy” first in the list with the same picture; edit the copy and the original stays as it was.
- Project → Earlier versions…, restore one. Expect the older state; ⌘Z returns to now.
- ⌘S. Expect a .pjx file downloaded. Open it with Project → Open file…. Expect the same project.
- Preview installed as an app: ⌘S / Ctrl S, allow files. Expect a .pjx in Downloads; change something, save again and expect the same file updated. Save as gives "name (2).pjx".
- Desktop app: ⌘S / Ctrl S asks where the first time. Change something: the amber light by the project name comes on. ⌘S again: no dialog, "Saved …", light off. Quit, open the project again from Home, change it, ⌘S: still no dialog.
- Desktop app: Save as (⇧⌘S) to a new file. Expect the next ⌘S to write to the new one.
- Open a .pjx.json saved by the first PJxSim build. Expect it to open, with its projectors in "Option A".
- Desktop app: double-click a .pjx file in Explorer or Finder. Expect the PJxSim icon on the file, and the project open with no Home window.
- Desktop app: when a newer build is out, **Update to …** shows in the title bar and on Home, with **(pre-release)** for a test build. Change something, press it: the app installs, restarts with the same project open in the same view, and your change is still there. Try it with a project you never saved to a file.

## Report and CSV
- Pick Brightness, then Saved views → type a name → Save current view. Expect it listed; clicking it later brings back the camera and the analysis.
- Press Shift+V. Expect "Saved View n in Views" and the view in the Views list.
- Project → Report (PDF) and CSV… → Open report. Expect A4 landscape pages: summary (with **Projectors used**: quantity per model and lens, and the total), your views, brightness and pixel-size pages with stepped scales, surfaces, projector schedule, lenses, and each lens view. "Print or save as PDF" gives one PDF page per sheet.
- In the same dialog, Download CSV. Expect every projector and lens parameter, plus throw distance, image size, pixel size and lux (estimate) at the image centre.

## Sprinkles
- Look at the right column, then add or delete a projector. Expect an "Example sprinkle" panel with the projector count and total lumens, updating as you go.
- Type a note in it, click away, press ⌘Z. Expect the note undone.
- Hover a surface. Expect a "Nearest projector" line from the sprinkle.
- Open the report. Expect your note in it.
- Remove the example line from sprinkles/index.js and reload. Expect the panel gone, nothing else broken.

## On your Mac
- Open in Safari. Expect everything above to work, including file pickers and drag and drop.
- With 16 projectors and a big model, drag a projector. Expect smooth movement.

## Round 2 (Edgar's list)
- Type in a number field (e.g. X or Pan) without pressing Enter. Expect the 3D view to follow as you type; one ⌘Z undoes the whole edit.
- Drag sideways on a field's label (e.g. "X"). Expect the value to scrub; Shift for bigger steps.
- Import a very large model (a building). Expect the whole model in view after import.
- Press G or the Grid button. Expect the grid hidden / shown, remembered next time.
- Hold W, A, S or D over the 3D view. Expect to fly forward / left / back / right; Shift is faster.
- Drag with the middle mouse button. Expect the view to pan.
- Look at the app. Expect neutral greys with no blue or warm tint.
- Click the eye next to a projector or surface (or press H with it selected). Expect it switched off: no light, not in stats or report.
- Select a surface → Placement → Layer → another option. Expect it to show only on that option.
- Type in "Filter by name". Expect the scene list narrowed to matching names.
- Look at the scene list. Expect a heading with a count for each type (Projectors, Surfaces, People…). The button beside the search opens the type and folder lists.
- Select a projector and click Position in the inspector. Expect Position open and Lens folded shut; the button with two arrows at the top folds everything.
- ⌘C, ⌘V on a selection. Expect a copy next to it; ⌘X removes it, ⌘V brings it back.
- Add → Blank anchor. Drag a surface row onto it in the scene list, or use "Child of" in the inspector. Expect it listed under the anchor; moving or turning the anchor carries it.
- Select two items → ⌘G. Expect a group; a click in the view on either item selects the group. ⇧⌘G ungroups.
- Select a projector → Circular array. Expect 6 copies round a centre; change Count / Angle and the source. Expect the copies to follow. Bake into a group. Expect real copies in a group.
- Put a line array inside another line array, with Show projector ID ticked on the projector. Expect one count over all copies (PJ 2, PJ 2.2, PJ 2.3…), short on the wall and in the readout.
- Select a projector → Line array. Expect Position and Rotation like an anchor: moving it carries the source and the row, turning it turns the row (also with T / R handles). Try Symmetry the same way as Circular array.
- Select a projector → Image. Expect a floating panel with a thumbnail per pattern; pick UV colour grid: the panel closes and stays closed when you select another projector. Open it again, pick Radar and change its Colour.
- With Scan grid, Diagonal scan or Radar showing in Coverage, keep the mouse still. Expect the pattern to run smoothly by itself; the same as a surface's own test pattern.
- Add a Dome or a Sphere, select a projector → Image. Expect a Dome and globe group (not there without one); pick each of the six (the second three move by themselves). Expect it on the dome or globe only, readable and joined across projectors; walls and floor stay black.
- Select a projector → Image → Grid. Expect a grid in its image on the surface; with several selected, one click sets all.
- Select a surface → press P and drag the handles. Expect only the anchor point to move; then R and turning turns about it.
- Press P and drag an arrow. Expect the distance by the cursor, then a number box: type 1.5 and press Enter. The anchor point lands exactly 1.5 m from where it started, the item stays put.
- Press P and drag a square towards a corner of the wall. Expect the point to jump onto the corner with a green cross, and to let go again when you pull away.
- Select a group → Make component → Place a copy twice. Expect no "master": every copy looks the same in the scene list and inspector.
- Double-click any copy in the view (or Edit component). Expect a blue box, a bar "Editing … all 3 copies change", and its parts clickable; change one and every copy follows. Esc or a click outside closes it.
- On one copy: Scale this copy 150 %, Flip X, then Reset scale. Expect only that copy to change.
- Make unique on a copy, then edit it. Expect the others not to follow. Explode a copy. Expect loose items; the other copies stay. ⌘C / ⌘V a copy. Expect another linked copy.
- Add → Components. Expect each component with its copy count; Place a copy, Select copies, and Replace selected (with copies of another component selected) work.
- Tool strip → Settings, change the snap steps. Start a new project. Expect them used.
- Pick Brightness or Pixels. Expect a stepped legend: bands with values and a bar for the share of lit surface in each; a maximum typed under Scale spreads the scene over the steps; "steps" changes the band count (or a plain ramp).
- Import a model whose units you don't know. Expect a person (1.75 m), a 1 m cube and a car (4.5 m) beside it, and its size in the inspector; change File units until it looks right. View bar → Scale picks one, all or none.

## Round 3 (Edgar's list)
- Look at any position field. Expect Z to be height (Z up, like Mapping Matter); the vertical handle is blue, the depth handle green. Older project files open unchanged.
- Click a group or an imported model. Expect a highlight box round all of it.
- Make a change, refresh the page, press ⌘Z. Expect the change undone (undo survives a refresh).
- Arrow Up/Down in a number field. Expect steps of 1 (10 for lengths in mm, 100 for lumens); Shift ten times that, Ctrl / Cmd a tenth.
- Add a surface, projector, seat or anchor. Expect it at 0, 0, 0. Inspector → Duplicate 1 m along ±X / ±Y / ±Z.
- Bottom bar → World / Object. Expect the handles to follow world axes or the object's own.
- Measure tool (T) → choose Snap to (corners, object edges, image edges) and the second point direction (Free, X, Y, Z). Expect a coloured dot telling which snap is active; measurements land in a "Measurements" folder with a gizmo, note, text size and text override.
- Scene list: drag rows before / after / into folders, open and close folders, the eye on every row, filter by type or by folder, Ctrl / Cmd and Shift multiselect (also in the view).
- Toolbar → Symmetry. Expect a picker with X / Y / Z pictures; the plane starts at 0, 0, 0 on X and also mirrors anchors with their contents.
- Select a projector. Expect a "+" where its image centre hits a surface; Lock aim keeps it pointing there when you move it.
- [x] Lock a projector's aim, then make a line array of it and move or turn the array. Expect each copy to keep its own aim point, moving with the array. The crosshair with a padlock on every projector in the Scene list locks and unlocks the aim, the lock beside it the item itself.
- Hover an image edge of the selected projector. Expect a resize cursor; drag to change the throw. A library lens turns the edge orange at its limit; "Custom lens" has no limits and lists library lenses that fit.
- Image → Grid: change cells, line width, colours, circle, cross; show projector ID, logo, border colour and width; Image uploads your own pattern. With Blend on, the border stays at full strength across the overlap.
- Trackpad: two fingers pan, pinch zooms. A mouse wheel still zooms.
- View cube top right: click a face for that flat view, drag to turn, ISO, 3D returns to where you were. From a seat: W A S D look around; Saved views keeps seat views.
- Any element or symmetry / array → Make component. An anchor stays an anchor.
- Drag the inner edge of the left or right pane to resize (double-click resets).
- Import a model → choose File units (mm, cm, m, inch, ft) and the size reference (person, box, car, all).

## Round 4 (Edgar's list)
- Keys: V select only, M move, R rotate, P anchor point, T measure, N turns snap on and off. The bottom bar shows each key.
- Draw a measurement. Expect a 3D arrowhead at both ends; click it to select it and move it with its gizmo.
- Aim a projector at empty space and select it. Drag a corner or side of its beam rectangle in the air: the image grows or shrinks and the throw ratio follows. Custom lens: no limit. Library lens: stops at its range and the beam turns orange.

## Round 5 (Edgar's list)
- Tool strip → Surface. Expect the list to open over the view (it was hidden inside the strip) and add the shape you pick.
- Import a model. Expect a "Check the size" card: pick Units (mm, cm, m, inch, ft) and Compare with (person, box, car, all) until it looks right, then Confirm size. The person, box and car go away.
- Mouse wheel in the 3D view. Expect zoom in and out, also with a smooth-scrolling mouse. Trackpad two-finger swipe still pans.

## Round 6 (Edgar's list)
- Toolbar → Symmetry on an imported model or an uneven shape. Expect the copy to be a true mirror image (flipped), not a turned copy. A projector copy is only placed and aimed mirrored; its image is never flipped.
- Select any surface or model → Geometry. Expect its sizes (W / D / H for a model, the shape's own sizes otherwise) and Scale X / Y / Z %. With Keep proportions on, changing one changes the rest in step; off, each changes alone.
- Select a projector. Expect its beam rectangle labelled: width on the top edge, height on the left edge, throw ratio at the top-left corner.
- Drag that projector sideways, parallel to a flat wall. Expect every label to go along with the beam.
- Toolbar → Circle on a selection. Expect the ring centred on 0, 0, 0 until you move it.
- Give a projector a test pattern, then switch analysis. Expect the pattern only in Coverage; Overlap, Pixels and Brightness look as they did without it.

## Round 7 (Edgar's list)
- Tool strip → Settings (was Defaults) → Units: mm, cm, m, inch. Expect every length field and readout (sizes, positions, throw distance, image size, measurements, beam labels, snap step) in that unit; saved files keep metres. Millimetres by default (metres until 1.7.0).
- Settings → View → Projector beams off. Expect no beam lines, except on the projector you select.
- Hover the "+" where a projector's image centre lands. Expect it to grow and turn white. Drag it over a surface to re-aim; click it for a pop-out with the aim point (X, Y, Z) and Locked / Unlocked beside it.
- Scene panel → Layers tab: Add layer, rename it, pick its colour. Scene tab: click the dot on a row to put it (or the whole selection) on a layer; the inspector's Placement has Layer too. Hide a layer: its elements vanish and give no light. Lock it: they can't be clicked in the view. The count selects what is on the layer. Options stay in the top right (the inspector calls them Option).
- Brightness or Pixels with steps on. Expect the legend's steps in clearly different colours (deep blue low to red high), and the surfaces blending smoothly between them with the projected value.
- [ ] Select a dimension, open its inspector and change Colour. Only that dimension changes; "Use default" brings it back.
- [ ] Settings > Look > Dimensions: the colour changes every dimension that has no colour of its own.
- [ ] Select a dimension: no white box, the line turns thicker. Click away and it is thin again.

### Round 8
- [ ] Brightness on an imported model: the legend's bars match the colours you see, and the scale stays at 0 to 500 lux until you type another maximum.
- [ ] Pixels, Size and Density: the scale stays at 0 to 10 mm and 0 to 500 px/m until you type another maximum; each keeps its own when you switch.
- [ ] Open a project from before 1.8.4: Brightness runs from 0 to 500 lux in Rainbow colours. Type 1000 and pick Ember, close and open it: both stay.
- [ ] Type a maximum ("to") below the highest value: everything above it is dotted in Brightness, Pixel size and Pixel density, and the legend has a dotted row with its share. Contrast has none.
- [ ] Drag a move arrow or a rotate ring: the distance or angle shows by the cursor.
- [ ] After a drag, type a number and Enter: it moves or turns exactly that far, in the direction you dragged (a positive number). Click an arrow or ring without dragging: a box opens there to type into; a negative number goes the other way.
- [ ] Select a projector: width, height and throw-ratio labels are half the old size.
- [ ] Right-click in the view: round action buttons around the cursor (Lock / Unlock, Frame, Duplicate, Delete, More…; on a projector also View from projector, Lock aim, Aim point…). On empty space: Lock all / Unlock all.
- [x] A locked item can't be moved, turned, scaled, edited (typed numbers too), re-aimed or deleted. A click finds it in the Scene list, with a border but no colour over it; the lock icon there, or **Unlock** at the top of the inspector, unlocks it.
- [ ] Click a projector's "+": the same ring opens, with the aim lock in it.
- [ ] The tool strip and the bottom bar are 1.25x bigger.

## Export to other 3D apps (20 December)

- [ ] Tool strip > Export lists SketchUp, AutoCAD DXF, FBX, OBJ, COLLADA, STL and glTF; hovering one says which apps open it.
- [ ] Export SketchUp: the .skp opens in SketchUp with your groups nested as in PJxSim, each projector a group (body, lens, beam), display layers as tags, and the wall as one face.
- [ ] Export DXF: opens in AutoCAD in millimetres, Z up, on your display layers. Save As DWG works there.
- [ ] Export FBX: opens in 3ds Max / Blender at the right size (a 10 m wall is 10 m) with named objects nested under your groups and projector colours; in Max/Maya your display layers show as layers.
- [ ] Tick "Include projector beams": each projector's beam comes out as a see-through pyramid on the Beams layer, inside its projector's group.
- [ ] Hidden items and projectors on other design options are not exported.

## Projector stacks (23 December)

- [ ] Select a projector: Stack and Placement are in Projector, Anchor point is in Position, Image centre is in Aim / Rotation, and Image comes right after it.
- [ ] Select a projector > Projector > Stack > 3. Two more cases appear on top; the Scene list shows 3 × its lumens and the brightness goes up three times.
- [ ] Others go: Top, Bottom, Left, Right. The original projector stays where it is.
- [ ] The gap is the maker's clearance for those sides. Type a smaller one: it goes back to that clearance, with a message.
- [ ] Lens shift needed: one line per projector, orange when the lens can't do it.
- [ ] Report and equipment list count all the projectors in the stack.

## Room, doors, screens and UV maps (23 December)

- [ ] Add > Ready-made sets > Room: type Length, Depth and Wall height; the walls and floor stay joined.
- [ ] Untick a wall under Accepts light: no light shows on it and the figures leave it out.
- [ ] Select the room > tick Door: it stands open at 45° with a real opening. Change its wall, place, size and angle in the room's inspector; untick it and the wall is whole again.
- [ ] Add > Motorized screens: pick a size; only the white area takes light.
- [ ] Import a model with a UV map, select its group > Content > Choose an image: the picture follows your UV map on every part.
- [ ] View bar > Wire: surfaces and models turn see-through with their edges drawn; light, shadows and figures stay the same.
- [ ] Bottom of the left panel > selection dropdown: pick Projectors and click one behind a wall: only the projector is selected. All beside it selects every projector.
- [ ] Duplicate a projector that is inside an anchor or an array (Ctrl/⌘ D, paste or Alt-drag): a pop-up asks Keep inside or Place in the scene, and the copy goes there.
- [ ] View bar > layout button > Four views: Top, Front, Right and Perspective show together. Change a pane's view from its list, then click, zoom and drag handles in each pane.

## Calibration cameras (23 December)

- [ ] Add > Calibration cameras lists the nine VIOSO kits with the same figures as VIOSO's table; CK_QXX-4 has six lenses.
- [ ] Add one, move it, hold Alt and click a wall: it aims there. Child of a truss: it moves with the truss.
- [ ] Look through camera: the frame is its true field of view, whatever the window's shape.
- [ ] View bar > Cameras: each camera's colour shows what it sees, stripes where two do, red stripes behind an obstacle.
- [ ] Inspector > Projector images it sees: the share seen goes down when you put a column in the way.
- [ ] Report and Cameras CSV list the cameras and what they see.

## People (23 December)

- [ ] Add > People > Man, standing: he appears at 0, 0, 0 in a dark suit. Move him into a beam: his shadow falls on the screen behind.
- [ ] Inspector > Figure, Pose, Height: change him to a woman or a child, seated, taller or shorter.
- [ ] View from this person: you look through their eyes, the way they face. W A S D look around, a click goes back.
- [ ] Zoom in and out: faces and cloth are sharp close up and simplify far away, without you doing anything.
- [ ] Bottom of the left panel > selection dropdown > People: clicks pick only people.

## Solo (23 December)

- [ ] Right-click a projector and press **SOLO** under its name: only that one lights the surfaces, and a note at the top of the view says so.
- [ ] Right-click it again and press **SOLO**, or press **Turn off solo**: the others shine again.
- [ ] Make a line or circle array of projectors and press **SOLO** on one of the copies: only that copy shines; the original, the other copies and everything else are dark.

## Scale handles (23 December)

- [ ] Select a wall and press **E**: red, green and blue handles with a box in the middle. Drag the red one: only the width changes and a label shows the percentage. Type 150 and press Enter: it becomes 150 %.
- [ ] Hold **Shift** while dragging: the whole wall grows. Let go of Shift during the drag: only that direction is changed again.

## Saved views (23 December)

- [ ] View bar > Views: click a saved view, move the camera, open the list again: that view is highlighted, so you know which one to update.
- [ ] View bar > Views: go to a saved view, move the camera or change the analysis mode, then press **Update** (the round arrow) beside it. Click the view later: it opens as you left it. Undo brings the old one back.
- [ ] Press **Rename** (the pencil) beside a saved view, type a name and press Enter: the list and the report use the new name. Escape keeps the old one.
- [ ] Turn Wire on and Grid off, save a view, then turn them back. Click the view: Wire is on and Grid is off again. The same for Beams, Boxy, Scale and Blend.
- [ ] Click a view saved in an older project: the camera moves and the display switches stay as they are.
- [ ] Press **PNG** (the picture) beside a saved view: a wide picture of it is saved, as the view was stored, and the 3D view stays as it was. The same on the desktop app (it asks where) and on the iPad.
- [ ] Report: each saved view's picture shows its own look, and the 3D view afterwards is as you left it.

## Logo on the report (23 December)

- [ ] Report > **Add a logo…**: pick your logo. Open the Technical report: it is in the title block of every page, and larger on page 1.
- [ ] Switch to Presentation and open it: the logo is on the cover, the Thank you page and the top right of the other pages.
- [ ] Untick **Show logo** and open either layout: no logo. Save the project and open it again: the logo and the tick are as you left them.

## Tape and guides (23 December)

- [ ] Press **Shift + T**, click the side edge of a wall, move across the wall, type 2.5 and press Enter: an endless dotted line stands 2.5 m from that edge.
- [ ] Click a corner, move away into empty space and click: a dotted line ends in a small +. Type 4 and press Enter: it becomes 4 m long.
- [ ] Type a unit, such as 250cm: it is read as 2.5 m.
- [ ] Press **T** and move over a guide: Measure snaps to it.
- [ ] Scene list > Guides: the eye hides them all; deleting the folder removes them.

## Dimensions stay linked (23 December)

- [ ] Measure the width of a box from corner to corner (**T**), move the dimension above it (**M**): both ends move, the line stays straight.
- [ ] Change the box's width, then its height: the dimension grows and shrinks with it at both ends.
- [ ] Lock the second point to **X** and measure to another object: the line stops level with the corner under the cursor and follows both objects.

## Slice a dome (23 December)

- [ ] Add a **Dome**, select it and type 180 in **Slice** (inspector, Geometry): half the dome stays, open to the front. 90 leaves a quarter, 360 brings back the whole dome.
- [ ] Turn the slice with **Rotation Z**: it opens the way you turned it.
- [ ] Open a project made earlier with a dome: it is still whole and Slice reads 360.

## Add into the selected anchor (23 December)

- [ ] Add an **Anchor**, move it, keep it selected and add a projector: it goes inside the anchor, on the anchor, and its Position reads 0, 0, 0.
- [ ] Select the anchor again and add a box or import a model: the same.
- [ ] Move and turn the anchor: everything inside follows and the Position numbers stay the same.
- [ ] Drag the projector out of the anchor in the Scene list: it stays in place and its Position counts from the scene again.

## Select and edit together
- Bottom of the left panel → pick Projectors in the selection dropdown. Expect every projector selected at once; the same for Surfaces, Structures and every other type.
- With them selected, change Image. Expect the pattern on all of them.
- Give two projectors different Lumens, select both. Expect "Mixed"; type 20000. Expect 20,000 on both, and one ⌘Z brings both old values back.

## Share preview (23 December)

- [ ] Put an image on one surface and a video on another, press **Share preview** and double-click the saved `.pjxV.html`: it opens in your browser, both show, and the video plays in its true colours.
- [ ] Turn off the internet and open it again: it still works.
- [ ] Drag, right-drag and scroll: the view moves. Click things and press Delete: nothing changes.
- [ ] Press **Lux** and point at a surface: the lux shows by the cursor. Press **Pixel density**: the pixel pitch shows.
- [ ] The **Lux**, **Contrast** and **Pixel density** scales each show a histogram and the share of each step.
- [ ] Press **Contrast** and point at a surface: the ratio shows (such as 7.8:1, readable). Move the ambient light slider: it changes.
- [ ] Press **Ambient light** and drag the slider from Blackout to Retail / mall: the picture washes out and the contrast drops; the lux under the pointer stays the same. Click a place name: the slider jumps there.
- [ ] Press **Edge blending**, **Beams** and **X-ray**: each goes on and off.
- [ ] Press **Views**: your saved views are there, and each opens as you saved it.
- [ ] Press **Equipment**: models, quantities and total match the first page of the Technical report. Press **Report**: the whole report opens.
- [ ] In PJxSim, press the star beside a saved view and save a new file: it opens on that view, and **Reset view** returns to it.
- [ ] Try it on the Mac (Safari and Chrome) and on Windows (Edge or Chrome).
- [ ] Save a share preview of a show with a big imported model and no video: the message says less than 10 MB, and the model, its image and the report look as before.

## Relative brightness in Coverage

- [ ] Two projectors of the same model and throw ratio on one wall, one twice as far: in Coverage the closer one is clearly brighter.
- [ ] Same distance, one with half the lumens: it is dimmer. Raise its lumens: it catches up.
- [ ] Give both a white test pattern: the same difference shows in the picture.
- [ ] Move the brightest one closer: the others get dimmer, because they are compared with it.

## Coverage looks

- [ ] Settings › Coverage look: Aurora is picked. Pick each of the other looks: Coverage and its key change at once.
- [ ] Image panel: the looks are not listed there.
- [ ] Pick Projector colours: each spot takes the colour of its projector again.
- [ ] Export a report and a share preview: both show the look you picked.

## Active layer

- [ ] Layers tab: add two layers and click one. Its row is marked, and its name shows at the foot of the left panel, beside **Everything**.
- [ ] Add a projector, a wall, a room and an imported model: each has that layer's colour on its dot in the Scene tab.
- [ ] Pick the other layer at the foot of the left panel and add a seat: it goes on that one.
- [ ] Hide the active layer: the foot of the left panel says **hidden** beside its name.
- [ ] Duplicate an item from another layer: the copy stays on the layer of the original.

## Tool bars on smaller windows (24 December)

- [ ] Make the window narrower step by step, down to a small laptop size: Coverage to Cameras, Symmetry, Blend and Clearance stay on screen the whole time.

## Shared folder on Google Drive (24 December)

First do the steps in the guide: Shared folder on Google Drive, Set it up.

- [ ] Settings, Shared folder: paste the link and the IDs, sign in. It shows your address.
- [ ] Save a new project: it asks where. Choose Shared folder, and the file is in the folder on Google Drive.
- [ ] Paste the setup code on the Windows PC and on the iPad, sign in: Home lists the same project, with its picture.
- [ ] Open a project your partner has open: it says who has it. Open to look works, and Save is refused.
- [ ] While you only look: the mouse pointer is a padlock over the 3D view (on the iPad: an amber View only beside Ask to edit). Click a wall or projector. No handles, grey fields, no right-click menu, and Delete does nothing.
- [ ] Your partner moves something and switches the option: both show on your screen within a second, without a Save.
- [ ] Your partner switches to an option or zone that stands somewhere else: your view turns to it and is never blank. They import a model: a message says it shows after their next Save, and then it does.
- [ ] Your partner moves the mouse over the 3D view: their cursor, with their name, follows on your screen in real time.
- [ ] Ask to edit, and your partner approves: your handles and fields work, and now they only look.
- [ ] Change something in a shared project and press Home without saving: "Released" shows, and your partner can press Edit and has your last change.
- [ ] Press Home in any project: nothing is open behind it. Open on the big card brings the project back as you left it, and Undo still works.
- [ ] Turn the internet off, change something, Save: "Waiting to upload". Turn it on: it uploads by itself.
- [ ] Change the same project on two devices: Save asks which one to keep. Keep both gives two files.
- [ ] After a handover, press Versions and Add as option on a snapshot: a new option with that person's whole scene opens, and Option A is unchanged. Undo takes it back. While you are only looking, the button is off.

## Share links (24 December)

- [ ] Share preview, Preview: you see the client's page before anything is sent.
- [ ] Snapshot link with a PIN: opens on a phone or another computer after the PIN. Change the project and Save: the snapshot stays the same.
- [ ] Tick two options: the client switches between them. An option you did not tick is not there.
- [ ] Shared so far shows the PIN again. Switch a link off: it no longer opens, and its line stays with the date. Switch it on: the same link and PIN open again. The bin asks first, then takes the share away for good.
- [ ] File › Versions, Add snapshot with a name. Share preview, Change version on a snapshot link, pick it: the same link shows it, and an open page changes within seconds. Change it back the same way.
- [ ] File › Versions, the bin on a snapshot: it asks first, then the snapshot is gone, also after a restart. In the shared folder the bin is off on a snapshot someone else made.
- [ ] Live link, with the live cursor set up: the client sees your cursor with your name, and a projector moves on their screen while you drag it. Press Live to pause: nothing moves there any more.

## Access codes (24 December)

- [ ] Settings → Access codes, signed in with the owner's Google account: Make 30 codes shows 30 different codes; Copy the free codes copies them all.
- [ ] After the lock is on: the web link asks for Google sign-in. The owner gets in without a code.
- [ ] A second Google account types a code and gets in; the owner's list shows its address. A third account can't use the same code.
- [ ] The second account signs in on another device: no code asked.
- [ ] Cancel that code: the second account is locked out the next time PJxSim starts. Allow again lets it back in.
- [ ] Sign in to the shared folder with an account it is not shared with: Home and Save say that this account can't open the folder. Share the folder with it as Editor, press Save again: it saves.
- [ ] After an hour, when Home says Not signed in: Save shows "Waiting: sign in to upload". Sign in on Home: it changes to "Saved to Shared folder" by itself.
- [ ] On Home, Shared folder: a project you saved has a bin button, one saved first by the other person has none. Delete yours: it leaves Home (also the big card and On this device), and its file is in the Archive folder inside the shared folder.
- [ ] Download that file from Archive in Google Drive and open it with Open a project file: the project is back on this device.
- [ ] Home, the two buttons beside Search: Thumbnails and List. Shared projects show author, date and hour. Reload: your choice is still on.
- [ ] Home, the filters above the projects: Date, Year and Author show only matching projects; Clear shows all again. Author lists everyone with a project in the shared folder.
- [ ] Home is taller and narrower, and the search box is bigger.
- [ ] Home shows the version beside PJxSim. Clicking the picture on the Continue card opens the project; Duplicate still makes a copy.

## PJxSim on an iPad (24 December)

- [ ] Open https://vx-edgar.github.io/PJXSim/ in Safari on the iPad: Home opens. From a preset → Create project shows the wall and its projectors.
- [ ] Share → Add to Home Screen: the PJxSim icon appears, and it opens full screen.
- [ ] Save a project on the Mac into iCloud Drive and open it on the iPad with Open. Then the same way back.
- [ ] Open report on the iPad, from Safari and from the Home Screen icon. **Back to PJxSim** at the top left returns to the same project; it isn't on the PDF.
- [ ] On the iPad, press and hold a projector in the 3D view: the round action buttons open, and stay when you lift the finger. Sliding or pinching still moves the view.
- [ ] On the iPad, tool bars show icons only, and every button, menu line and field is easy to hit with a finger and with the Pencil.
- [ ] On the iPad, move, turn and scale something with its handles: no text box, no keyboard.
- [ ] Scene list: the arrow left of a group or an effector is easy to see and tap; it opens and closes it.
- [ ] Turn the iPad upright (any size, also zoomed out in Safari): the tools are down the left edge, the Scene list and the inspector in one column on the right.
- [ ] On its side, and on the Mac and Windows, press Left panel (far left of the title bar) and Right panel (beside Undo): each panel goes away and comes back. They stay as you left them after closing the app.
- [ ] Tap the handle in the middle of a panel's inner edge: the panel hides, and the handle waits at the window's edge. Tap it again, or drag it inwards: the panel is back. Drag it to resize; drag it to the edge to hide.
- [ ] iPad on its side, both panels open: the view bar is one row on an 11-inch or bigger. Tap Coverage at its end and pick Overlap: the colours and the button change.
- [ ] Upright, press Side panel (beside Undo): the column goes away and the 3D view gets its room. Press it again: it is back.
- [ ] Upright, drag the bar under the list down and up: the list gets taller and shorter, and stays so after closing the app.
- [ ] Scroll the inspector with a finger that starts on a field's label: the value doesn't change.

## Number fields (25 December)

- [ ] On the Mac and on Windows, press on a number in the inspector and drag up, then down: the value goes up, then down. One Undo takes the whole drag back.
- [ ] The same with Shift held (coarse) and with Ctrl held (fine). On the Mac no right-click menu opens with Ctrl.
- [ ] Click a number: two small arrows open beside it. Press, hold and drag them.
- [ ] On the iPad, tap a number: it gets bigger, with big arrows and no keyboard. Tap it again: the keyboard opens. Tap the number between them for steps of 1, 0.1 or 10.
- [ ] On the iPad, drag sideways on a number with a finger, and in any direction with the Pencil: it changes and the keyboard stays away.
- [ ] On the iPad, drag a number and a slider in the inspector, also up and down after a short hold: the panel stays still. A quick swipe that starts on a number still scrolls the panel.
- [ ] Select a projector and shift its lens: the round arrow beside each shift slider puts it back to 0.
- [ ] In the Scene list, right-click an item, or press and hold it on the iPad: a menu opens with Lock and Delete in it; on a locked item it says Unlock. Scrolling the list and dragging a row still work.
- [ ] On the iPad, press Check for updates in Settings: it says you have the latest version and Settings stays open. When a newer version is out, the page reloads and comes back to Settings, and your last change is still in the project. Without internet it says so and nothing reloads.
- [ ] On the iPad, press Rotate: three sliders are under the rings. Slide X: the red ring lights up, the item turns and the real angle beside the slider matches the inspector; one Undo takes it back.
- [ ] On the iPad, open Scale, Views or a tool's menu: the lines are tall and easy to hit.
- [ ] Choose Four views: X-ray, Beams and Boxy are under each view and change only that one.

## Throw ratio used in the report (25 December)

- [ ] Open the report in both layouts: the lens list shows one throw ratio for each projector, then the range of its lens.

## Front or rear projection (25 December)

- [ ] Select a wall, press Rear under Projection: from the projector's side the image turns faint, from the other side it is bright and a test pattern reads the right way round.
- [ ] The same on a motorized screen. Front puts it back; Undo too.

## Accent colour (25 December)

- [ ] Settings, Look: pick another Accent colour. The icons and section titles change at once, and stay after closing the app. Red puts it back.
- [ ] Press the last circle and pick any colour, also a very dark one: the icons stay visible.

## Taller Continue card, scrolling projects (25 December)

- [ ] On Home the big card is 1.5 times taller, on the computer and on the iPad.
- [ ] Scroll the projects, as thumbnails and as a list: the big card, the start buttons and Search stay in place.

## Rename a project on Home (25 December)

- [ ] On Home press Rename on the big card, type a name, press Enter: the card and the title bar show it.
- [ ] Press the pencil on a thumbnail, then on a line of the list. Escape keeps the old name; a click elsewhere keeps the new one. The project stays in its place in the list.
- [ ] Shared folder: rename a project. The file in Google Drive has the new name, and the other person sees it too.

## Google sign-in kept (25 December)

- [ ] On the iPad, sign in on Home, close PJxSim completely and open it again: the shared projects are there without signing in.
- [ ] After the web client secret is in Settings and you signed in once: open PJxSim on the iPad two hours later. The shared projects are there without signing in.
- [ ] Settings, Shared folder, Sign out on this device: opening it again asks for Google.

## Starred view leads the reports (25 December)

- [ ] Star a saved view and open the report in both layouts: that view is the big picture on the first page, also when it is not ticked under Views.
- [ ] Clear the star: the first page is as before.

## Author name (25 December)

- [ ] Settings, Shared folder: type a name in Author name and press Enter. Home shows it as the author of your projects, old ones too.
- [ ] The other person's Home shows it after up to half a minute, and so do your other devices.
- [ ] Clear the field: the name of your Google account is back.

## Floor plan (25 December)

- [ ] Surface › Floor plan, then Choose a plan… and a file: the drawing lies on the floor, the right way round seen from above, with the picture's proportions.
- [ ] Type the real width under Geometry and measure a length you know on the drawing: it is right.
- [ ] Type 0.8 as the width, then the real width again: the drawing keeps its shape.
- [ ] Untick Show picture: plain grey floor. Tick it: the drawing is back.
- [ ] Point a projector at it: Coverage and Brightness show on the plan, with its lines still readable.
- [ ] Save, close and open the project: the drawing is still there. It is in a share preview too, unless hidden.
- [ ] Choose a JPEG: the picture window opens. Crop it, rotate it, change brightness and contrast, tick Grayscale, then Use picture: the floor takes the new proportions.
- [ ] Edit picture… opens it with the same settings; Reset all and Use picture brings the first picture and size back.
- [ ] Copy a screenshot, open the picture window with Choose a plan…, and paste with Paste picture, then with ⌘V. With the window shut and the floor selected, ⌘V opens it with the screenshot.
- [ ] Copy a floor plan with ⌘C and press ⌘V: you get a second floor, not an old screenshot.
- [ ] Select a very big floor plan and look at it from far, at any angle: one even blue, no blocks or stripes.
- [ ] Right-click a floor plan, also one in a group: **Edit picture…** opens the picture window with its settings.
- [ ] Move, rotate and scale it with the handles: the blue goes away while you drag, the handles stay, and it is back when you let go.

## PDF floor plan (27 December)

- [ ] Choose a plan…, Choose a file… and a PDF with several pages: its pages show, and a click opens one.
- [ ] Type the drawing scale: the window shows the real width. Use picture, then measure a length you know on the drawing: it is right.
- [ ] Crop the page first: the drawing keeps the same scale.
- [ ] Try a scanned PDF, and one on the iPad.

## Gain (25 December)

- [ ] Select a wall, type Gain 0.3: it gets darker in Coverage, the nits drop to a third, the lux and the contrast stay.
- [ ] Select several surfaces, or a group: one Gain goes on all of them.
- [ ] Add a motorized screen: Fabric and Gain come from the maker (Projecta 1.0, Elite MaxWhite 1.1). Pick Datalux on an Elpro Concept: 1.5.
- [ ] Select a wall, pick Facades under Material and slide: the name and the gain change, and the picture gets darker or brighter. One Undo takes back one slide.
- [ ] Select several walls and pick a material: all of them get it. Type a gain: the slider goes away.
- [ ] The technical report shows each surface's gain; the CSV has surface_gain and nits_centre_estimate at the end.
- [ ] Open a share preview and press **Nits**: the scale is in nits, and pointing at a surface shows its nits, lux and gain.

## Open source licenses (26 December)

- [ ] Settings, About, Open source licenses: the parts are listed; press one and its license opens.
- [ ] Make a share preview, open it and press Licenses at the bottom: the notices show, and Escape or Close goes back.

## Home window (26 December)

- [ ] Desktop app: press Home. Only the Home window is on screen; the main window comes back when you open a project, or when you close Home.
- [ ] Desktop app on the Mac: do the same with the main window in full screen (the green button). No empty black screen stays behind, and it goes back to full screen.
- [ ] Drag Home bigger and smaller, on the desktop and in the browser: the projects and buttons rearrange to fit. Close and open it: the size is kept.
- [ ] In the browser nothing of the stage shows behind Home.
- [ ] Press **Settings** in Home's side menu, change the accent colour and close Settings: Home is back, in the new colour. In the desktop app too.
- [ ] Each project says how many options it has, also in the shared folder (there, after it was saved once).

## Zones (26 December)

- [ ] Open a project with a model and press Zones, New zone with the same model: the model is there without the projectors, and the menu says Zone 2. Pick Zone 1: the projectors are back, from the same camera.
- [ ] New empty zone, then import another model: the other zones don't change.
- [ ] Rename, duplicate and delete a zone; Undo brings a deleted zone back.
- [ ] Save, close and open the project: every zone is there.
- [ ] Report, Open all zone reports: a tab for each zone, with its own name, projectors, views and page numbers. Print or save as PDF saves the zone you see, in both layouts, on the desktop and on the iPad.
- [ ] Share preview: tick two of three zones. The client can open those two, and the third is nowhere in the file.
- [ ] Shared folder: while you look on, open another zone, and see the other person's changes arrive in theirs.

## Projection inside a dome in the report (26 December)

- [ ] Open the report of a dome lit on its inside: Plan and Elevation show the dome as lines with the projection in it, and the line under them starts with **X-ray**. The same in the Presentation layout.
- [ ] A view that already shows the lit side, such as the 3D view through the opening, looks as before.
- [ ] Back in the project, the 3D view is as you left it: no X-ray, the same selection.

## Technical report: checks, plan and section (26 December)

- [ ] Report > Technical: fill in **Details** and **Targets**, open it. Page 1 shows the details and a **Checks** table with PASS or FAIL; every page has the document number and revision.
- [ ] Put a person in front of the wall in a beam: **People clear of the beams** says FAIL with the name.
- [ ] The **Plan** and **Section** page: compare two dimensions with the **Measure** tool.
- [ ] A building lit from the front: **Lit** is about what you see on the front, no longer a third.

## Technical report: any facade (26 December)

- [ ] A building with parts at different depths: the **Faces** page gives each a letter, its size and how far it stands out. Compare one step with the **Measure** tool.
- [ ] **Each projector on each face**: the distances match the 3D view, also with different lenses.
- [ ] Fill in **Light loss to allow** and **Evenness of 9 points**: page 1 checks them and names the weakest face; **To close before approval** lists what is open.
- [ ] A building with ledges and window sides: **Curved and small parts** is in the **Faces** table, but no check on page 1 names its letter.
- [ ] **Checks** on page 1 has **Average** and **Weakest face** next to each other; the averages match the figures at the top.
- [ ] **Room left in each lens**: a zoom outside its range is red.
- [ ] **Loads**: compare the power and weight of one projector with the maker's sheet.
- [ ] **Approval** is off in a new report. Tick it: the last page has your assumptions, revision and room to sign.

## Technical report: domes inside and outside (26 December)

- [ ] A dome with projectors inside and outside: page 1 shows **inside** and **outside** next to each other, not one average.
- [ ] **Inside, looking straight up**: the front is at the bottom, left and right change places. Compare one image with the 3D view.
- [ ] **Outside**: the four sides and from above match the 3D view.
- [ ] **Section through both rigs**: compare two distances with the **Measure** tool.
- [ ] The **content size** of each side is what your content team expects.
- [ ] **Design against site** has 13 points for each side.
- [ ] One of your own imported domes gets the same pages.

## Pixel stretch, density and acuity (27 December)

- [ ] **Pixels** in the view bar, then **Size**, **Density**, **Stretch** and **Acuity** in the legend: each changes the colours.
- [ ] Turn a projector to a steep angle in **Stretch**: green turns yellow, then red. A wall 60° off square reads about 2.
- [ ] Hold the mouse over a lit spot: the pixel's long and short side, stretch, density and acuity from your seat.
- [ ] **Surface stats**, both reports and the CSV list the stretch.

## Pages of your own in the Presentation report (27 December)

- [ ] **Report**, **Presentation**, **Add a page**: each of the six templates opens its editor on the right.
- [ ] Pick a saved view and another analysis in **Colours**: the small picture follows, and the report shows the same.
- [ ] **Your own picture…** takes a photo. Duplicate, move and delete a page.
- [ ] Paste a table from Excel.
- [ ] **Save as my default**, then a new project: the pages are there, without this job's pictures.

## Warp preview (27 December)

- [ ] Select a projector, **Warp preview…**: the bent picture on the left, the stage with it on the right. The same from its right-click menu.
- [ ] **Warp** off: the flat picture, and how it would land. **Blend** on: soft edges in the overlap.
- [ ] **Grid**: straight lines on the wall.
- [ ] **Stage seen from** a seat.
- [ ] **Save as PNG**: the size is the projector's own resolution.

## Live NDI source (27 December, Mac and Windows app)

- [ ] Install NDI Tools, start **Test Patterns** (or your media server's NDI output). Select a surface, **Content**, **NDI source…**: the source is in the list.
- [ ] Pick it, with the projector on **Surface content**: the picture moves on the surface. How smooth is 1080p?
- [ ] Turn the view and drag a projector while it plays: the app stays quick.
- [ ] Stop the source and start it again: the picture comes back by itself.
- [ ] Without NDI Tools the window says what to install, and the link opens.
- [ ] The same project on the web or iPad shows a card with the source's name.

## Loading icon and autosave (27 December)

- [ ] Press **Save**: its icon spins, and turns back when the save is done.
- [ ] **Settings**, **Working**, **Autosave**, 1 min. Change something in a saved project and wait: the amber light goes off by itself, with no message and no dialog.

## Simplify button (28 December)

- [ ] **Simplify** beside Boxy is on. Orbit with a big model and a scaffold: both get simpler, and are back in full when you stop.
- [ ] Turn it off and orbit: both stay in full detail. Close and open the app: it is still off.
- [ ] The projector button is called **Boxy** (it was Proxy), also under each view in split view.
- [ ] The view bar has four groups: camera, what shows (Grid, Beams, Scale), how it is drawn (X-ray, Boxy, Simplify), analysis.

## Trusses and scaffolds as boxes while moving (28 December)

- [ ] With trusses and scaffolds in the scene, orbit, pan and zoom: they are plain see-through boxes, and every tube is back when you stop.
- [ ] Drag a scaffold: the same, and its shadow on the wall stays that of the tubes.

## Big models that move like small ones (27 December)

- [ ] Open a project with a big model. Orbit, pan and zoom: it moves at once, a little plainer, and is sharp again when you stop.
- [ ] Drag the model, then the big floor plan: smooth, with the light and the shadows following.
- [ ] Hold the mouse still while dragging: after a moment the picture gets sharp.
- [ ] Let go: no freeze; Surface stats says **updating…** and fills in by itself.
- [ ] The same in **X-ray**, with a picture or video on the model, and in a share preview.

## Less memory (27 December)

- [ ] On the 8K display, make the window full screen and open your biggest project. Activity Monitor, **Memory**, shows PJX Sim well under what it was (2.31 GB).
- [ ] The still picture on that display is a little softer than before. Check that lines and text in the 3D view are still sharp enough for you.
- [ ] Open three projects one after another: the memory goes back down, not up each time.
- [ ] Replace a floor plan's picture, then **Undo**: the old picture is back.

## Interface size (27 December)

- [ ] On the 4K screen: **Settings**, **Look**, **Interface size**, pick **Airy**, then **Comfy**. Text, buttons, panels and the labels in the 3D view grow at once.
- [ ] Close the app and open it again: the size is kept, on Home too.
- [ ] Right-click in the 3D view and in the scene list: the ring and the menu open at the mouse.
- [ ] On the iPad: the same three sizes. **Tight** looks as before.
- [ ] Make a report in **Comfy**: it looks the same as in **Tight**.

## Fold the legend (27 December)

- [ ] Press **Brightness**: the legend is open. Press its arrow: only the title stays. Press the title: it opens again.
- [ ] The same in **Coverage**, **Overlap**, **Pixels** (all five maps) and **Cameras**.
- [ ] Fold it, then switch to another analysis: the new legend is open.

## Shadows on / off (27 December)

- [ ] Put something between a projector and the wall: the place where the light is blocked stays plain, with no coverage on it. Press **Shadows** beside **Blend**: clear stripes there. Press it again: the stripes go.
- [ ] With shadows on, open another project, start a new one, or close the app and open it again: shadows are off, no stripes.
- [ ] With shadows off, make a report: its pictures and figures still have the stripes.

## Saving to the shared folder (27 December)

- [ ] Press **Save** on a project with a big model: the Save icon stops at once, the amber light goes off, and the title bar says **Uploading to Shared folder**, then **Saved to Shared folder**.
- [ ] Change something and save again during the upload: no question, and the other device gets the last version.
- [ ] Save, go straight to **Home** and open the project again: it opens at once and is still yours to edit.
- [ ] On the Mac and on Windows: save, then close the window during the upload. It goes away at once, and the project reaches the other device by itself.
- [ ] On the Mac: the same with ⌘Q. Click PJxSim in the Dock during the upload: the window comes back.
- [ ] Turn off the internet and save: **Waiting to upload**. Turn it on again: it goes up by itself.
- [ ] Import a model of 100 to 300 MB, move something, wait a few seconds, close PJxSim and open it again: the model and the change are there.

## Big sites, up to 500 metres (28 December)

- [ ] Open your project with the most model parts. Orbit, then drag a projector: smoother than in 1.5.2, with the shadow following.
- [ ] A project with many projectors, scaffolding and trusses: drag one projector. Smooth, and the right shadows once you let go.
- [ ] Click one part of a model with up to 200 parts, hide it and put content on it: only that part changes.
- [ ] Import an FBX file from Blender, 3ds Max or Maya: right size at once, without changing **Units**.
- [ ] Export the scene to SketchUp or FBX: the model's parts are still separate, with their names.
- [ ] The same on a Windows PC and on the iPad.

## Three ways to save (28 December)

- [ ] Rest the mouse on **Save**: after a moment a list opens with **Save as** and **Save a copy**. Move away: it closes.
- [ ] Click **Save** straight away: it saves, and no list opens.
- [ ] **Save a copy** in the shared folder: the copy shows on **Home** with a picture, and you are still in your own project.
- [ ] **Save as**: from then on **Save** writes to the new file.
- [ ] On the iPad: press and hold **Save**. The list opens and nothing is saved until you choose.

## Report beside the stage (28 December)

- [ ] Press **File › Report**: the pages stand under the 3D view and the report panel is on the right. Orbit, select and move things: the stage works as usual, and the page pictures follow once you rest.
- [ ] Close the report with **×**: the inspector is back.
- [ ] **Views**, then **This view**: the picture shows in the panel, ticked. Open the report: the view is in it, in both layouts.
- [ ] **Views**: drag a picture to another place and rename one with the pencil. The report and the **Saved views** list have the new order and name; undo puts them back.
- [ ] Presentation: drag a page left or right in the strip; a line shows where it lands. On the iPad, drag it by the dots. Undo puts it back.
- [ ] In a project with zones, choose another one under **Zone** in the report panel: its scene comes on the stage, and the views and texts are that zone's.
- [ ] Click a page: its fields open on the right and its tick stays as it was. Only the checkbox changes the tick.
- [ ] With no ambient light, the contrast page says **needs ambient light** under **Pages**. Set one: the page is in the strip.
- [ ] Technical, **Light and pixels**: untick **Sharpness** only. The report has the other maps, without sharpness.
- [ ] Press the **eye** on a page: only that page opens in your browser, as large as the window. On the Mac app it opens in your default browser.
- [ ] Presentation: click **Projection coverage**, change its title, note, picture and points, then preview it. **Reset** puts it back.
- [ ] On the iPad, wide and upright: open the report, pick a page, add a view.
- [ ] In **Technical**, open **Settings** at the top of the report panel, pick another **Size** and **Portrait**, then **Open report** and **Print or save as PDF**: the PDF has that paper, and nothing is cut off.
- [ ] **Settings**, **Style**: pick **Classic** for the Presentation and **Drawing sheet** for the Technical report. Open both: each has its own look, and the project remembers it after saving and opening again.
- [ ] **Settings**, **Background**: pick **Light** and **Dark** for each layout, in both styles: the pages, the tables and the disclaimers change, the pictures of the stage stay dark.
- [ ] A large project (20 projectors or more), both reports: no text or table outside a page, no cropped picture, long tables go on on the next page.
- [ ] Both reports, in **Drawing sheet**: every page has a thin frame and a title block with project, sheet, client, location, document, revision, date and page.
- [ ] Technical, up to four projectors: the schedule has a column for each, with its own picture through the lens, apart from the next.
- [ ] Both reports: under every view is a one-line colour legend that matches its picture.
- [ ] Both reports: the first page has the general disclaimer in italics, and the brightness, contrast and pixel pages each have their own line at the bottom.

## Inspector icons in the accent colour (28 December)

- [ ] Select a projector: the icons of the sections on the right are in the accent colour. Pick another **Accent colour** in Settings: they follow at once.

## Sharpness map and focus distance (28 December)

- [ ] **Pixels › Sharpness**: a facade lit from the side by a long lens goes smoothly from green to red. There are no hard steps.
- [ ] **Size**, **Density**, **Stretch** and **Acuity**: smooth colours too, in the view, the legend and the report.
- [ ] Hold the mouse over a lit spot: the sharpness in %, and the blur in pixels and mm.
- [ ] Select a projector, **Lens › Focus**: type a **Focus distance** and the green moves. Tick **Focus on the image centre** and it is back on the +.
- [ ] A projector without published lens figures shows grey stripes, not a guess.
- [ ] Technical report: a **Sharpness** page and the table **Focus of each lens**.

## Progress bars (28 December)

- [ ] Import a big model: a bar runs along in the bottom left corner until the model is in.
- [ ] **Open report**: the new tab shows a bar with a percentage, then the report.
- [ ] Save a project with a big model to the shared folder: a bar with a percentage in the bottom left corner. Then **Release edit**: a bar until it says Released.
- [ ] Desktop app: save a big project to a file, and go to **Home** from a shared project: the bar shows there too.

## Wireframe is called X-ray (28 December)

- [ ] The view bar, split view and a share preview all say **X-ray**, and the view looks as it did before.
- [ ] Open a saved view that was saved with Wireframe on: it opens with **X-ray** on.

## Cleaner layout (28 December)

- [ ] Tool strip: **File**, Home, Save and the wrench on the left, Organise and Copies in the middle. **File** has Open, Save as, Versions, Report, Share preview, Export 3D and Guide; Export 3D opens its formats under it.
- [ ] Press the small arrow at the end of a group: it folds to one button, and stays folded after a restart.
- [ ] **Add** tab: Model, Projector, Surface, Structure, Seat. Surface and Structure open their lists in place; the rows under **From the library** open one at a time.
- [ ] **World / Object** is above the 3D cube and changes the handles of a turned projector.
- [ ] Rest the mouse on the cube: ISO, 3D and the zoom buttons show.
- [ ] The lock and eye of a row in the Scene list show when you point at it or select it; a locked or hidden item keeps showing it.
- [ ] Settings: six tabs. Each row shows what it is set to and opens in place. Close it with × and open it again: it is where you left it.
- [ ] iPad, both ways up: every bar is one row, and nothing is cut off.

## Your own shortcuts (28 December)

- [ ] **Settings › Shortcuts**: click **Coverage** under Analysis, press **1**: it says Free. Saved. Close Settings and press 1: Coverage is on.
- [ ] Click **Move**, press **R**: it says Rotate uses R. **Use it here** moves the key, and Rotate says Add.
- [ ] Click **Measure**, press **⌘ T**: refused, with the reason. The desktop app refuses the same keys.
- [ ] The tooltip of a button and the File menu show the new key.
- [ ] Restart the app: your keys are still there. **Reset shortcuts** puts the built-in ones back.
- [ ] **Reset shortcuts**, then try the built-in keys: ⇧ 1 to ⇧ 4 change the analysis, ⇧ 5 Shadows, ⇧ 6 Blend, X X-ray, + and - zoom, Ctrl/⌘ F fits all, ⇧ F the extents, \ World / Object.
- [ ] First publish the new database rules (guide, chapter 35). Then change a key on the Mac and open PJxSim on the iPad with the same Google account: the key is there, and Settings › Shortcuts says who it is saved with.
- [ ] Sign in with another account: that person has the built-in keys, and yours are untouched.

## Selections in the accent colour (28 December)

- [ ] Select a projector: its row in the Scene list, its **On** tick box and its chosen pattern are in the accent colour, not white or grey.
- [ ] Split the view: the active view has an accent coloured frame. Switches in Settings that are on are in the accent colour too.
- [ ] Right-click a projector and press **SOLO**: the button is still white.

## Number fields and mm (29 December)

- [ ] Lengths are in mm: select a wall, **Width mm** says for example 10000. A project you made before is still the same size.
- [ ] Press on any number and drag up, then down: it changes, also the sizes of a truss or scaffold, **Snap distance**, and **from** / **to** in the Brightness legend. **⌘ Z** takes the whole drag back.
- [ ] Drag a number up, down, left and right, as far as you like: the pointer stays put, no screen edge stops it, and the value shows at the top of the 3D view.
- [ ] While you drag, hold **Shift**: it goes faster. Hold **Ctrl**: slower, also on **Projectors in the stack** and the length of a truss.
- [ ] In the Mac app, drag a number to the right for longer than the screen is wide: the pointer is hidden, the value goes on, and the pointer is back where you pressed.
- [ ] Turn the mouse wheel over a number, also over one you are typing in: the panel scrolls and the number stays.
- [ ] Right-click a number: its default is back (position and angles 0, scale 100 %, lumens as in the maker's sheet).
- [ ] On the iPad, tap a number, then the round arrow between the big arrows: the default is back.
- [ ] **Settings › Working › Units**: pick **m**, close PJxSim and open it again: it is still m.

## The view stops with the mouse (29 December)

- [ ] Drag to slide the view, **Shift + left drag** to orbit, and drag the view cube: each time the view stops the moment your mouse does.

## Orbit and pan speed, and the zoom (29 December)

- [ ] On a computer, open Brightness and make the window lower: the speed slider stays under the cube at the right edge and the legend moves left.
- [ ] Drag the slider under the view cube up: the same drag orbits and pans further. Down: finer. Right-click it: 1× again.
- [ ] Close PJxSim and open it again: the slider is where you left it.
- [ ] Turn the wheel in on a wall for a long time: the zoom keeps going, through the wall, without **Zoom extents**.
- [ ] On the iPad: the slider changes one-finger orbit and two-finger pan, and a new pinch carries on where the last one slowed.

## New Move, Rotate and Scale handles (29 December)

- [ ] Select a wall and press **M**, **R**, then **E**: thin flat lines with a diamond at the end, half rings with a diamond and a yellow ring with degree marks outside, and open boxes. Red is X, green is Y, blue is Z, and each line points the way that axis counts up.
- [ ] Drag a line: it lights up, the others fade, and a dashed line shows where the wall came from.
- [ ] Drag a ring: a dial with marks opens, and the filled part grows as you turn.
- [ ] On the iPad: the same handles are solid and thicker. Drag one with your finger.
- [ ] On the iPad, choose **From seat** and push the joystick at the bottom left: the view turns that way, faster the further you push, and stops when you let go. A tap elsewhere goes back.

## Project map (29 December)

- [ ] In a project with zones, press **Map** at the top right: every zone and option is there, with what it holds and a small plan, and the coloured line and frame show the open one.
- [ ] Click an option of another zone: that zone and option open. Undo goes back.
- [ ] Rest the mouse on the page button of an option: a tooltip shows. Press it: the option opens with the report panel.
- [ ] Add options and zones: the map grows, and scrolls once it is taller than the window. Try it on the iPad too.

## Closed groups stay closed (29 December)

- [ ] Close a group and an effector in the Scene list, open the **Add** tab, then go back to **Scene**: both are still closed. They are also closed after you restart PJxSim.

## Presentation as PowerPoint (29 December)

- [ ] **File › Report**, Presentation, small arrow beside **Open report**, **Save as PowerPoint**: a `.pptx` file is saved, on the Mac, on the web and on the iPad.
- [ ] Open it in PowerPoint: no repair message, one slide for each page, and it looks like the PDF. Click a title, a list and a table: you can type in them.
- [ ] The same with **Classic** and **Light**, and with your logo.

## Diagonal in inches and Info (29 December)

- [ ] Select a projector: the beam shows the diagonal in inches, beside a slanted arrow, at the top right corner of its image.
- [ ] Type a size in **Diagonal "** under **Lens** in the inspector: the lens zooms to it and the projector stays where it is. Type a size the lens can't reach: it stops at its limit, the value on the beam turns amber and a note says so.
- [ ] Right-click a projector and press the small *i*: the values on the beam go; press it again and they come back, both at once, without moving the mouse. The same for **Boxy**. On the iPad: press and hold.

## Smaller videos in share previews (29 December)

- [ ] Share a project with a big video, as a file and as a link: the bar says **Making the videos smaller…**, and the page is much smaller than the video.
- [ ] Open it in Chrome, in Safari and on the iPad: the video plays, loops without a gap, and looks as good as in PJxSim.
- [ ] Share the same project again: the video is not made smaller a second time.
- [ ] The same from the desktop app on the Mac and on Windows, once with a ProRes video.
- [ ] The video in your project is untouched: same file, same size.

## Imported models in the Scene list (29 December)

- [ ] Import a model: it stands under **Imported models** in the Scene list, not under Anchors and groups. A group you make of other items is still under Anchors and groups.

## Start of the share preview (29 December)

- [ ] Star a saved view and make a share preview: it opens on that view as you saved it.
- [ ] Clear the star and turn the stage any way you like: the share preview opens in 3D from the front, with the whole stage in sight, and **Reset view** goes back there.

## No stripes in the share preview (29 December)

- [ ] Put something between a projector and the wall, with **Shadows** on, and make a share preview: the blocked place is plain there, with no stripes, also in the picture you see while it opens.

## Ruler and crosshair (29 December)

- [ ] Press **Ruler** beside Grid: rulers stand along the top and left of the view and the mouse becomes a crosshair as wide as the view, with its place marked on both rulers.
- [ ] In 3D, press **Ruler**: the view turns to ISO at the same angle. Press it again: 3D is back.
- [ ] Change **Settings › Working › Units**: the rulers follow.
- [ ] In Top, Front and Side the marks read the same X, Y and Z as the hover box.
- [ ] In 3D, select a wall: 0 is at its middle, and the top left says **Sizes true at** its name.
- [ ] iPad: touch the view and the crosshair goes there.

## Settings on every device (29 December)

- [ ] Change the accent colour, the units and the interface size on the Mac. Open PJxSim on the iPad with the same Google account: they are the same.
- [ ] Change one of them on the iPad and go back to PJxSim on the Mac: it follows.
- [ ] The line at the bottom of **Look**, **View**, **Working** and **Shortcuts** says **Saved with** your address.

## Cleaner look (29 December, evening)

- [ ] Select a wall in **Brightness**: its colours stay the colours of the legend.
- [ ] A new empty project shows its first steps on the stage, and the project's totals on the right.
- [ ] **Brightness**: each row is filled in its true colour, fading out at its share. Pick an ambient light from the list in the panel.
- [ ] Make the window small: when the panel would cover more than 20% of the 3D view, it turns low and wide by itself.
- [ ] iPad: one rail under the cube; tap 3D / ISO and World / Object: the icon changes to what is on. With a mouse the controls are as in 1.7.2.
- [ ] iPad: press zoom or speed in the rail and slide: a big slider (75 % of the view) pops out and closes when let go.

## Duplicate in the shared folder (30 December)

- [ ] Home, Shared folder: point at a project and press the copy button. Expect a “… copy” first in the list with the same picture; edit and save the copy, and the original stays as it was.

## Invert a floor plan (30 December)

- [ ] Select a floor plan, press **Edit picture…** and tick **Invert**: a drawing with white lines on black becomes black on white. Untick it: it is as it came.

## Silver and metallic surfaces from a seat (30 December)

- [ ] Give a wall with two blended projectors the material **Silver cinema screen**, add a seat at the left and one at the right, and press **From seat**: the image on your side is the brighter one, and it changes over with the other seat.
- [ ] The same wall in **Matte white screen** looks the same from both seats.
- [ ] In a seat view point at the wall: the hover box says **Gain from this seat**.
- [ ] Type a **Half-gain angle**: smaller makes the hot spot narrower, 0 makes the surface matte.
- [ ] 3D, Top, Front and the lens views look as before.

## Glass (30 December)

- [ ] Select a wall, **Material › Glass**: **Clear** is picked, gain 0.05 and transparency 87 % fill in, and you see through it.
- [ ] Press **Frosted**, then **Perforated sticker**: gain and transparency change by themselves.
- [ ] Put a person or a wall behind the glass, in the beam: it gets light through the glass, less through the sticker than through clear glass.
- [ ] Set glass to **Perforated sticker**: in Coverage it looks like a white film, with or without light, and shows the image clearly; from behind it is black.
- [ ] **Frosted** with **Projection › Rear**: the image is bright from the side away from the projector.
- [ ] Type your own **Transparency (%)**. **Undo** brings the old one back.
- [ ] Import a model, choose **Model parts** at the bottom of the left panel, click a window, Shift-click two more, press **Glass**: only those turn to glass.
- [ ] iPad: the same with taps, without Shift.

## Select several on the iPad (30 December)

- [ ] iPad: press **Select several** beside **All**, tap a truss, then its projectors, in the view and in the Scene list: each one is added.
- [ ] Tap one again: it lets go. A tap beside everything, a drag or a pinch changes nothing.
- [ ] Press the button again: the items stay selected, and the Move arrows between them move them all together. One **Undo** puts them back.
- [ ] With a mouse: Shift-click two items in the view, then drag the arrows between them: both move.

## Go inside a group (30 December)

- [ ] Open Brightness and click a surface: a line in your accent colour goes round it and its colours do not change.
- [ ] Double-click an imported model: a blue box and a bar with **Close group** show. Click a part: only that part is selected; Shift-click adds another.
- [ ] Press **Esc** twice, or click outside the model: the model is one again.
- [ ] Double-click a group in a group: each double-click goes one deeper, each **Esc** one back.
- [ ] iPad: double-tap the model, or press **Edit group** in the inspector, then tap a part.

## Window style: Classic and Modern (30 December)

- [ ] Desktop app: **Settings**, **Look**, **Window style**, pick **Modern**: the window changes at once. Pick **Classic**: it is back as before.
- [ ] On the Windows PC: everything stands where Classic has it, with a name under each button of the top bar, **Anchor** to **Duplicate** in the middle. Add a projector from **Add**.
- [ ] On the Windows PC: nothing selected, **Group** to **Duplicate** are grey; select a projector, **Through lens**, **Solo** and **Lock aim** come after them.
- [ ] On the Windows PC: the grey handles on the edges of the panels hide and show them. Settings is a window over the stage. Home has the same look.
- [ ] On a Mac: the stage goes on under the panels; the two panel buttons hide and show them.
- [ ] On a Mac: **Settings**, **Home**, **Undo**, **Report** and **Share** are buttons with their names in the tool bar; **⌘ ,** opens Settings.
- [ ] On a Mac: select a projector, a person, two items, a group, a component and an array in turn: the bar under the views changes with each, goes when nothing is selected, and steps aside while you drag a handle.
- [ ] Right-click an empty part of the stage: Insert opens at the mouse, and closes once something was added. On an item the round buttons open as before.
- [ ] Close the app and open it again: the choice is kept.
- [ ] On the web on a computer: no **Window style** in Settings, always Classic, also after you picked **Modern** in the desktop app.

## Map colours: Ember (30 December)

- [ ] **Settings**, **Look**, **Map colours**, pick **Ember**: Brightness, Pixel size and Density go from dark red to cream, with the legend and histogram.
- [ ] Open the report: its pictures and scales are in the same colours.
- [ ] Make a share preview with Brightness: it opens in the same colours.
- [ ] Pick **Rainbow**: everything is back as before.

## Surfaces page in the Technical report (30 December)

- [ ] Open **File › Report**, Technical: **Surfaces** is a page of its own in the strip, not ticked. **Open report**: no table of surfaces.
- [ ] Tick **Surfaces**: a message says how much time it adds. **Open report**: the table is there.
- [ ] With the Ajman project: the report without Surfaces opens quickly; with it, the bar keeps moving and the message was about right.

## Copy and paste between zones and options (30 December)

- [ ] iPad: press and hold a row in the Scene list, **Copy**. A **Paste** button shows at the top of the list.
- [ ] Open another zone, press **Paste**: the item is there, on the same spot. The same in another option.
- [ ] Computer: **⌘C** / **Ctrl+C**, open another zone or option, **⌘V** / **Ctrl+V**. Also by a right-click on the empty part of the list.
- [ ] Copy a component to a new empty zone: it comes with its parts.

## One name for one shared project (30 December)

- [ ] Open a shared project, **Save as** with a new name, then press **Undo**: the last edit goes, the new name stays.
- [ ] Type the name of another shared project in the title bar and save: yours gets a number.

## Projection on glass in the reports (30 December)

- [ ] Set a window to **Material › Glass** and open the Technical report: **Projection on glass** is there by itself, without saving a view: pictures from angles the app picks, figures, sharpness, downsides and what helps.
- [ ] Use clear glass, frosted glass and the sticker in one project: all of it on one page, no picture squeezed. In the Presentation too.
- [ ] Frosted glass set to **Front**: the page says so in red. Set it to **Rear** with the projector behind: the red line goes.
- [ ] A project without glass: no such page.
- [ ] Stand people behind frosted glass at different distances: the further back, the more they blur.
- [ ] Project on frosted glass from behind and walk past it (orbit): the image is brightest in line with the lens. Type 60 in **Half-gain angle**: the hot spot is much weaker.
- [ ] Set a wall to **Metal**, glossy, and project on it: the image has a hot spot that moves as you orbit, and people in front show as a blurred mirror image. Matt aluminium: softer.
- [ ] Switch that wall to **Brightness**: the mirror image is gone and the colours match the legend.

## Structures in the equipment list (30 December)

- [ ] Save a share preview of a project with towers and trusses, open it, press **Equipment**: one line for each type and size, with how many.
- [ ] Click **All pieces**: jacks, standards, ledgers and truss lengths open below. Click again: they fold.
- [ ] Technical report, **Structures** page: the same summary on top, then the pieces.

## Views of each share (30 December)

- [ ] Publish the new database rules once (guide: Shared folder, The live cursor).
- [ ] Make a snapshot link and open it in another browser: **File › Share preview** says **Viewed once**, with the time.
- [ ] Click it: the date and hour of each view.
- [ ] Reload the page at once: still once. **Preview** in PJxSim: not counted.
- [ ] Stop and start the link: the count goes on.

## Locked measuring picks up references (30 December)

- [ ] Press **T**, choose **Z**, click the foot of a wall, then move to the top corner of another object: the line stays upright and stops level with that corner, with a dotted line between the two.
- [ ] Do the same with **Tape**, and with a floor, a roof or a wall face instead of a corner.

## Dimensions in a share (30 December)

- [ ] Draw three dimensions, open **File › Share preview** and untick one: **Preview** shows the other two, and all three are still in your project.
- [ ] Make a **Live link** with one unticked, draw another and Save: the client sees the new one, not the unticked one.

## Projector border and ID in a share (30 December)

- [ ] Give one projector **Border round the image**, make a share preview and open it: **Projector border** is on. Press it: the border goes, press again: it is back on that projector only.
- [ ] Press **Projector ID**: every image shows its projector's name.

## Panasonic lenses put right (30 December)

- [ ] Add a PT-REQ15 with **ET-C1U090 · beam left**: the lens is bent and the beam leaves on the left side of the case.
- [ ] Add a PT-RZ990 with **ET-DLE035**: the image is above the projector, not centred on it.
- [ ] Open the lens list of a PT-RQ35K2 or PT-RQ25K: **ET-D3LES250** is there.
- [ ] Add a PT-REQ15 with **ET-C1T700**, a PT-MZ20KL with **ET-EMT850** and a PT-RQ7L with **ET-DLE020G**: each lens looks like the real one, not like a tube.
- [ ] Add a PT-VW360, a PT-LB426 and a PT-TW381R: the lens sits where the front of the real projector has it, and the TW381R has its hood.

## Panasonic projectors in more detail (31 December)

- [ ] Add a PT-RQ50K, a PT-REQ15, a PT-MZ20K and a PT-VMZ82: vents, buttons, sockets and screws are there, you can't see into the case, and there is no maker's logo.
- [ ] Add a PT-RZ990, a PT-LB426, a PT-VW360 and a PT-TW381R: a real case shape, not a box.
- [ ] Give a PT-RQ7 a few other lenses: each looks like the real one, front glass and rings included.
- [ ] Put 16 Panasonic projectors in a scene and orbit: as smooth as before.

## Barco projectors (30 December)

- [ ] In the library choose **Barco**: 67 projectors in series, from G50 to QDX.
- [ ] Add a **QDX-W45** with the **TLD+ 7.5-11.2**: at 7:1 and an image 3 m wide, the throw distance reads 21.58 m (7 × 3 m plus the 0.58 m of Barco's calculator).
- [ ] Search **UDX**: 7 projectors, the 4K40 FLEX, W40 FLEX and U40 among them, each with the real case and its TLD+ lens.
- [ ] Add an **I600-4K15** and try its lenses: each has its own shape, and with **ILD 0.37 UST 90°** the beam leaves on the right, seen from behind.
- [ ] Add a **QDX-4K45**: the lens sits left of the middle, seen from behind, and no maker's logo is on the case.
- [ ] Open the lenses of a G100-W22: each has its name and throw ratio.
- [ ] Give a G100 and a G50 their **UST 90°** lens: the lens is bent and the beam leaves to the side.
- [ ] Add a UDX, a UDM, an F80, an F70, an F400 and an FL40: each looks like the real one, with its lens on.

## Epson projectors (30 December)

- [ ] **Add › Projectors**, brand **Epson**. Expect 42 models in series, from EB-PU2220 to EB-L890, each with its lenses and their throw ratios.
- [ ] Add an EB-PU2220B. Expect the real case with the ELPLM15 standing 26 mm out, and no logos.
- [ ] Change its lens to ELPLX02. Expect the mirror head over the case and the beam going back over the projector, with the image starting level with the lens.
- [ ] Add an **EB-XQ2030B** and change its lens to ELPLX04H. Expect the lens standing up over the front and the beam leaving straight up from the case.
- [ ] Search `QL7000`. Expect 3840×2160 and the ELPLX02S.

## Christie projectors (30 December)

- [ ] Open **Add**, **Projectors** and pick **Christie**: ten series, 28 projectors.
- [ ] Add a 4K1000-KS, a DWU2400-JS, a DWU23-HS and a DWU1100-GS: each looks like the real projector and has its zoom lens on.
- [ ] Give the 4K1000-KS the **0.34–0.37:1** lens: the lens stands up and the beam leaves above the case.
- [ ] Give the DWU2400-JS the **0.46:1** lens: the beam leaves on the left side, seen from behind.
- [ ] Give the DWU1100-GS the **0.36:1** mirror lens: the beam goes back over the case.
- [ ] Add a Griffyn 4K50-RGB, an M 4K25-RGB, an Eclipse G3 and a Sapphire: the shape is right.
- [ ] Look for a logo on any of them: there is none.

## Projector brands as downloads (31 December)

- [ ] **Add › Projectors**: Panasonic is listed; Barco, Christie, Epson and Digital Projection are one line each with their size.
- [ ] Open a project with Barco projectors on a device without Barco: it opens, they are boxes of their true size, and a message offers **Download**.
- [ ] Press **Download**: a bar runs at the bottom left and the boxes become the real projectors. Lux and throw don't change.
- [ ] Close PJxSim, switch the internet off and open it again: the real projectors are still there.
- [ ] Desktop: the Mac and Windows installers are smaller than those of 1.8.0 (104 and 51 MB).

## Modern on the iPad (31 December)

- [ ] iPad: it opens in Modern, the 3D view fills the screen. **Settings**, **Look**, **Window style**, **Classic** brings the old layout back, and it stays after a restart.
- [ ] Select a projector and slide the lens ring: Zoom, Shift H, Shift V, Pan and Tilt follow your thumb. **Undo** takes the whole slide back.
- [ ] Select nothing: the inspector and the move tools step aside. Select a projector, two items, a person: each brings its own buttons over the tools.
- [ ] Orbit and pan on the stage: the bars and all panels fade, Scene and the inspector too, until you lift your finger. Drag a handle: the panels stay.
- [ ] Scene, Layers, Assets: only the open tab shows its name.
- [ ] Tap **Assets**, beside Scene and Layers, and add a projector or a surface from it.
- [ ] Turn the iPad upright: the tools stand down the left edge, the list and the inspector share one column.
- [ ] Tap the line under the project's name: save, report, share preview, options, zones and Settings are there.
- [ ] Measure something, open the report and try a split view: no bar lies on another.

## Lens ring on Mac and PC (31 December)

- [ ] Select one projector: the lens ring stands at the foot of the 3D view, in Classic and in Modern, on the Mac and on the PC.
- [ ] On the iPad pick **Classic** in Settings › Look and select one projector: the ring is there too. Slide it, press its lock, and hold the iPad both ways: it lies on no bar, panel or legend.
- [ ] Click **Zoom** and scroll over the ring: up is more. **Ctrl** is fine, **Shift** is coarse. The same with Shift H, Shift V, Pan and Tilt.
- [ ] Press the lock on the ring: it fades and nothing moves the projector. Press it again: it works again. The same on the iPad.
- [ ] Right-click a value on the ring, or tap it twice on the iPad: Shift, Pan and Tilt go to 0, Zoom to 1.5:1 or the nearest the lens can do. Two quick slides don't reset.
- [ ] **Undo** takes one whole turn of the wheel back.
- [ ] On the Mac, try it with a mouse and with the trackpad: the steps feel right.
- [ ] Open Brightness and Pixels: the legend and the ring don't lie on each other.

## Sony and Sharp NEC projectors (31 December)

- [ ] Download **Sony** and **Sharp NEC** at the end of the projector list, then add a Sony **VPL-GTZ380** and a Sharp NEC **NP-PV800UL**: each has its real case with its zoom lens on, and no logo.
- [ ] Change the lens of the NP-PV800UL to **NP50ZL**, then to **NP44ML-01LK**: first a big round front lens, then the mirror head, with the beam going back over the case.

## Groups inside groups (31 December)

- [ ] Group two items, then group that group with a third. Double-click twice to reach a single item: the bar at the top reads **Outer › Inner**, and the rest of the scene is dimmed.
- [ ] With the inner group open, add a projector, then paste something copied outside: both are in that group in the Scene list.
- [ ] Cut an item, press **Esc** until every group is closed, and paste: it is out of the group, on the same spot.
- [ ] Put a copy of one component inside another component, then edit the first one: it changes in every copy of both.

## Lens shift sliders in the Modern look (31 December)

- [ ] On the Mac (Modern) and the iPad, select a projector and open **Lens**: **Shift horizontal** and **Shift vertical** have a slider with its range, its value and the round arrow, as on Windows.

## Darker handle colours (31 December)

- [ ] Select a wall and press **M**, **R**, then **E**: the handles are a deep red, green and blue, not pastel. Drag one: it turns bright and the others fade.
- [ ] The same on the iPad with the solid handles.

## Marquee on the iPad (31 December)

- [ ] Press the arrow (**Select only**) and drag the Pencil over a few items, to the right: only what is all inside is selected, and the view stands still.
- [ ] Drag to the left: the line is dashed and whatever it touches is selected. The same with a finger.
- [ ] Two fingers still move and zoom the view. Press the arrow again: one finger turns the view as before.

## Border under the mouse and selection in the accent colour (31 December)

- [ ] Press **V** and move the mouse over a surface, a projector and a person: each gets a border before you click.
- [ ] Lock one: its border is dashed, and a click does not select it.
- [ ] Point at a group: the border goes round the whole group. Double-click it: now only the part under the mouse has the border.
- [ ] The same inside an imported model with many parts: click, and exactly the part with the border is selected.
- [ ] Click a part: it takes your accent colour. Move the mouse to another part: its border has the opposite colour.
- [ ] Pick another accent colour in **Settings › Look**: both colours change with it.
- [ ] Press **M**: no border under the mouse.

## Upright grid in the side views (31 December)

- [ ] Press **Front**, then **Back**, **Left** and **Right** on the view cube: the grid stands upright behind the scene, and its brighter line is the floor.
- [ ] Press **Top**, **ISO** and **3D**: the grid lies on the floor as before. **G** hides it in every view.

## Floor grid size (31 December)

- [ ] **Settings › View › Floor grid**: type 500 in **Square size** and 20000 in **Total size** (mm). The floor changes at once, and stays after a restart.
- [ ] Right-click each field: back to 1000 and 60000.

## Dimensions keep their size (31 December)

- [ ] Measure a wall with **T**, then zoom far out and close in: the text and arrows stay the same size. The same in Top and Front, and on the iPad.

## Hide all dimensions (31 December)

- [ ] Draw three dimensions and hide one with its eye in the Scene list. Press **Alt D** (⌥ D on the Mac): the other two go too. Press it again: those two are back, the hidden one is not.
- [ ] **Dims** in the view bar does the same; on the iPad it is **Dimensions** in the **Show** list.
- [ ] Hold **D** alone: the camera still flies. With **Alt D** it stays where it is.

## Measure and guides by finger or Pencil on the iPad (31 December)

- [ ] Press **Measure**, press on a corner, slide to another one and lift: the magnifier follows your finger, names what it has caught, and the dimension stays.
- [ ] Drag the round grip on one end to another corner: only that end moves, and Undo puts it back.
- [ ] The same with the Pencil, with your hand resting on the glass. On an iPad that feels the Pencil above the glass, the crosshair shows before you touch.
- [ ] Press **Guide**, pull from an edge, lift, and type the distance on the number pad.
- [ ] Two fingers move and zoom the view while measuring, and leave no point. Press **Measure** again: one finger turns the view.

## Click something locked (31 December)

- [ ] Lock a group in the Scene list, then click one of its parts in the 3D view: the group is selected and marked in the Scene list, its lock stays on, and no handles show.
- [ ] Press **Delete**: it stays, with a message to unlock first.
- [ ] Lock one item inside a group that is not locked, and click it: that item is selected, not the group.

## Double-click a copy to select its original (31 December)

- [ ] Make a **Line** of four projectors. Click the third: the line is selected. Double-click it: **PJ 1**, the original, is selected, in the view and in the Scene list.
- [ ] The same in a **Circle** and a **Symmetry**, and with a surface, a seat and a camera.
- [ ] With a group in the line: a double-click on a copy selects the group, and **Enter** goes inside it.

## Projection on metal in the reports, borders on the glass page (31 December)

- [ ] Set three walls of different sizes to **Material › Metal** and open the Technical report: **Projection on metal** is there by itself, all three in an amber border in the first picture, the largest one in the close-ups.
- [ ] The same in the Presentation. A project without metal: no such page.
- [ ] Set several windows to glass: **Projection on glass** has the same borders, and its close-ups and figures are of the largest window that gets light.

## Keys for Boxy and Simplify (31 December)

- [ ] Press **Ctrl B** (⌘ B on the Mac): **Boxy** goes on; again: off. **Alt S** (⌥ S) does the same for **Simplify**, and the camera stays where it is.

## Dimension size in Settings (31 December)

- [ ] **Settings › Look › Dimensions**: set **Text size** to 20. Every dimension without a size of its own gets bigger at once, and stays so after a restart.

## Home in the Modern look (31 December)

- [ ] On the iPad, press **Home**: the picture of your latest project fills the top of the screen, and the others are below it. Turn the iPad: everything still fits.
- [ ] The first time the big picture is a little soft; change something in that project, press **Home** again: it is sharp and as wide as the screen.
- [ ] Press **…** on a project: **Rename**, **Duplicate** and **Remove from list** do what they say. Under **Shared folder** the last one is **Delete**, only on your own projects.
- [ ] Desktop app, **Window style** on Modern: the same on the Mac and on the Windows PC. On Classic, Home is as it was.

## Map button in the Modern look (31 December)

- [ ] On the Mac: **Map** is in the tool bar, before the project's name. Press it: the project map opens.
- [ ] On the iPad: the map icon is at the top left, beside the Home arrow, on its side and upright.

## Collapse all (31 December)

- [ ] In the Scene list, press the button with two arrows beside the filter: every group, array and structure closes. Press it again: they all open. The same on the iPad.
- [ ] Select a projector and press the same button beside its name in the inspector: every section folds. Press it again: they all open.

## No jumps while moving on the iPad (31 December)

- [ ] On the iPad, select a floor plan and drag its handles with a finger, then with the Pencil: it follows, and the 3D view keeps its size.

## Settings button on the iPad (31 December)

- [ ] On the iPad: the wrench is at the top, right after **Arrange**, on its side and upright. Press it: Settings opens.

## Taps on the iPad (1 January)

- [ ] With the Pencil, tap a row in the Scene list once: it is selected, in the accent colour. Tap menus and buttons once: each one works at the first tap.
- [ ] Tap the empty part of the Scene list: nothing is selected.
- [ ] Double-tap with the Pencil on the bars and panels: the page does not zoom. A pinch with two fingers on a panel still zooms it, and the lists still scroll.

## Switch device, and release after 30 minutes (31 December)

- [ ] Open a shared project on the Mac, change something without saving, then open it on the iPad: no question, a bar while the Mac saves and releases, then you edit on the iPad with that change in it. The Mac shows **Edit here**.
- [ ] Press **Edit here** on the Mac: the same, the other way round.
- [ ] Put the iPad to sleep with the project open and open it on the Mac right away: after a little over a minute it says the iPad did not release it, and you choose.
- [ ] Leave a shared project open and unused for 30 minutes: the note says it was released, and the other person can press **Edit**.

## Dashboard (1 January)

- [ ] Home is called **Dashboard** everywhere: the button, the File menu, Settings › Shortcuts and the guide.
- [ ] On the iPad, the Mac, the Windows PC and the web: scroll down the projects. The big picture fades away and the projects fill the height; the **Search** row stays. Back at the top the picture is there again.

## Crash on the iPad (1 January)

- [ ] On the iPad: the page opens on the Dashboard, and a big project (Ajman building) opens and orbits without Safari closing the page.
- [ ] The still picture on the iPad is sharp enough (at most 2560 × 1440 there now).

## Throw calculator (1 January)

- [ ] On the Dashboard, **Throw calculator** opens; drag the projector, the screen and the round handle: the figures and the lens bars follow.
- [ ] Pick PT-RQ35K2 with ET-D3LEU100 and a 15.8 m wide image: it warns that the image is too big (600" at most) and one press puts it right.
- [ ] PT-RZ14K with ET-D3LEW10: drag the projector far up. It stops at 5550 mm, -66 %; in the front view it also stops left and right.
- [ ] With a lens chosen the projector stays inside its throw distance. Press **Free** and drag: the lens changes by itself, and a line says when none fits.
- [ ] Choose ET-D75LE95: the body stands between the lens and the screen. **Ceiling** hangs it upside down, and **Open in 3D** shows the same. Also with ELPLX02 on an Epson.
- [ ] Every measurement in the drawing has a letter; point at a size in the list and its line lights up.
- [ ] **Report** opens one page with the same drawing and letters; type a project name and save it as PDF.
- [ ] **Find a projector** lists every projector that can do the job; press one and it opens in the drawing.
- [ ] **Open in 3D** makes a project with the same distance, lens and image.
- [ ] Compare a few of your usual set-ups with Panasonic's own calculator.
- [ ] The same on the iPad, lying and upright, and in the desktop app.
- [ ] **Beams** on, on the iPad: the lines show over the coverage colours and with **Scene background** at 0, 50 and 100 %.

## Automatic dimension (1 January)

- [ ] **Automatic dimension › Relative dimension** measures a raised screen (width, height, clearance) and a row of projectors (distance to the screen, lens height, lens to lens).
- [ ] A dome and a sphere get radius, diameter and height; a curved screen gets width, arc length and degrees.
- [ ] Add a projector and press again: it is measured too. Move one: its dimensions follow.
- [ ] **From origin** gives X, Y and Z of every lens tip, in a folder for each projector.
- [ ] The same from **Arrange** on the iPad.
- [ ] Select one projector, or a screen, and pick **Relative, only selected** or **From origin, only selected**: only that is measured, the rest stays.

## Angle and Arc length (1 January)

- [ ] **Angle**: click the corner where two walls meet, then the foot of each wall: the degrees stay, with a dotted guide.
- [ ] Type the degrees and press Enter instead of the last click. The arrow keys turn the protractor, Ctrl leaves no guide, Esc starts over.
- [ ] Move the angle with its handles: the arc slides along its sides. Move the guide, or type another **Measured angle**: the two stay linked.
- [ ] **Arc length**: click both ends of a curved screen, then the curve between them.
- [ ] Both colours change under **Settings › Look › Dimensions**.
- [ ] The same on the iPad, with a finger and the Pencil.
