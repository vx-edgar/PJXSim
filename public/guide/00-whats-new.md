# What's new

## 20 December 2026

- **Hang projectors from structures**: a projector or another structure can be a child of a truss or scaffold (Child of, or drag onto it in the scene list) and moves with it.
- **Deleting a ready-made set or an anchor deletes what is inside it**, like a group (a preset room's walls and floor go with it). Ungroup keeps the items.
- **Square truss**: a hung rectangle with a corner block on each corner. Type the outside **Width** and **Depth**; they snap to the nearest size you can build, corner blocks included.
- **Structures report**: the report has a Structures page (pull list of every truss and scaffold piece, and per structure), and **Structures CSV** saves the same list.
- **Structures** in the Library's Surfaces tab: Truss line, Corner block (right-angle corner, T or cross), Truss circle, Truss tower, Goal post and Layher tower. Their fields take only rental-stock sizes (30 cm square truss, Layher Allround), and the Inspector lists the pieces each one needs. They cast shadows, work with anchors, groups and effectors, and **Wire** in the view bar shows them as wireframe. See Surfaces and models.

## 19 December 2026

- **Fits a laptop screen.** At 1366 px wide the whole tool strip shows, view controls and analysis modes share one row, and the bottom bar is one row, so the 3D view gets most of the window. File tools (Home, Open, Save, Versions, Report, Settings, Guide) show as icons; hover one for its name. On a laptop, Top / Front / Side are on the view cube. The bigger bars stay on screens 1700 px and wider.
- **Library is a tab** of the left panel (Scene · Layers · Library), so it never covers the view. **Library** in the tool strip opens and closes it.
- Tooltips never sit on their own button.
- **Smoother drags with many projectors:** while you drag one, only its own shadow is redrawn; the others' shadows catch up a moment after you stop.
- **Opens faster:** the WebGPU renderer and the model importers load only when you use them.
- The Example sprinkle panel is off. Turn it on in `sprinkles/index.js` (see Sprinkles).

## 18 December 2026

- **Shift pad** in the projector's Lens section: the lens's real shift range for this projector, with a dot you drag. Ranges can be one-sided or have cut corners, as the data sheets draw them. The ET-D3QW200 on a PT-RQ50K now has its published range (vertical −8 % to +50 %, horizontal 0 to +17 %). My projectors and the spec CSV take an optional corner cut (shiftcuth, shiftcutv).
- Deleting a group now deletes everything inside it. Ungroup (Ctrl/⌘ ⇧ G) keeps the items.
- Right-click the shift pad, a shift slider or the H / V shift field to centre the shift (0 %).
- **Real projector bodies and lenses**: in My projectors, give a model its case size, chamfered or rounded corners, feet and lens axis from the data-sheet drawing, and each lens its barrel, protrusion and nodal point, with a 3D preview. Periscope and mirror (reverse) lenses turn the beam sideways or back over the body. Built-in lenses for small projectors stay fixed. The scene then shows the real case and lens, and they cast shadows.
- **Read a PDF…** in the projector editor reads a Panasonic spec sheet or lens manual offline: case size, throw ratio and nodal point from the throw formula, shift for this projector, barrel steps and protrusion.

## 17 December 2026

- **Home** opens when you start PJX Sim, sized to 60% of your screen. In the desktop app it is a window of its own, and the main window opens once you pick a project; closing Home at start-up quits. It has a Continue card for your latest project, start tiles, recent projects with search, and buttons for What's new, Check for updates and the User guide.
- **User guide** inside the app: press F1, Guide in the tool strip, or User guide on Home.
- **Tooltips on every button and field**, plus an **Info** panel at the bottom right that explains whatever is under the mouse, with its shortcut.
- Sprinkles can add tooltip and Info text for their own controls.
- Right-click a seat for **View from seat**. The Measurements folder in the Scene list now shows a ruler, not an anchor.
- An **imported model goes into its own group**, named after the file, and the size check card has **Position** and **Rotation** fields.
- A selected surface or model part is tinted blue, so you can see which one you are working on. A click inside a seat view takes you back to the view you came from. Shadow in Coverage is dark grey with red stripes.
- **Surface content**: give a surface an image or a video (Content section). It shows only where a projector with the new **Surface content** test pattern lights it. Picking Video as a test pattern asks for the file at once and switches to Coverage. Tool bar icons are red, and inspector sections are red and fold shut.
- A video you picked loads again by itself in the same browser. **Play / Pause** for each video sits at the top centre of the view, with **Play all / Pause all** under it when there is more than one video. Surface content is never upside down or mirrored (glTF and SketchUp models, curved screens, domes, mirrored copies).
- Beam labels stay the same size on screen, in regular weight. Under the "+" you see the estimated lux and pixel size in mm.
- The report's **Date** is the day you make it unless you type one in.
- A projector's case now casts a shadow when it stands in another projector's beam.
- Hold **Alt** when you start dragging a move or rotate handle to leave a copy behind. The app icon and name sit at the top centre of the window.
- **Projector table import**: Model import also reads a projector table (.csv or .txt) exported from Mapping Matter. Each row becomes a projector with its position, aim, throw ratio, lens shift, resolution and lumens.

## 16 December 2026

- **Desktop app** for Mac and Windows. **Check for updates** installs the latest signed build and restarts.
- **Video**: a linked video plays on a surface, or through a projector as its test pattern.
- **WebGPU renderer (beta)** in Settings → Graphics. Settings also shows which graphics chip is drawing, and has a **Fast view** option.
- **Beams** are off by default: the **Beams** button (B) shows them all, and the selected projector always shows its own.
- Light and shadow only show on the side of a face that both you and the lens can see.
- Big models are much faster: surface stats are cached, and a click no longer stalls the view.

## 15 December 2026

- First release of the rebuilt app: projectors and lenses from manufacturers' data sheets (Panasonic first), model import (OBJ, GLB, DAE, FBX, SKP), coverage, overlap, pixel size, brightness estimates and sharpness, a multi-page report and a full CSV.
- **Z is up** everywhere you see coordinates.
- Groups, anchors, components with linked instances, live line, circle and symmetry copies, display layers and design options.
- Measurements with snapping, a view cube, saved views, seats, typed exact moves, the action ring on right-click, and test patterns.
